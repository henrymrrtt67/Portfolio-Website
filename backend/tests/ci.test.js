const { test } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { createCiService, toStatus } = require('../services/ci.service');

const WORKFLOW = { project: 'demo', repo: 'owner/demo', file: 'ci.yml', branch: 'main' };
const run = (fields) => ({
  status: 'completed',
  conclusion: 'success',
  updated_at: '2026-11-28T06:00:00Z',
  html_url: 'https://github.com/owner/demo/actions/runs/1',
  ...fields,
});

/** A fake fetch that answers with `runs` in order and records each call. */
const fakeGitHub = (...responses) => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const next = responses.length > 1 ? responses.shift() : responses[0];
    if (next instanceof Error) throw next;
    if (typeof next === 'number') return { ok: false, status: next, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ workflow_runs: next ? [next] : [] }) };
  };
  return { fetchImpl, calls };
};

test('maps GitHub runs to passing, failing, running and unknown', () => {
  assert.strictEqual(toStatus(WORKFLOW, run()).state, 'passing');
  assert.strictEqual(toStatus(WORKFLOW, run({ conclusion: 'failure' })).state, 'failing');
  assert.strictEqual(toStatus(WORKFLOW, run({ conclusion: 'timed_out' })).state, 'failing');
  assert.strictEqual(toStatus(WORKFLOW, run({ status: 'in_progress', conclusion: null })).state, 'running');
  assert.strictEqual(toStatus(WORKFLOW, run({ status: 'queued', conclusion: null })).state, 'running');
  assert.strictEqual(toStatus(WORKFLOW, run({ conclusion: 'cancelled' })).state, 'unknown');
  assert.strictEqual(toStatus(WORKFLOW, null).state, 'unknown');
});

test('links to the run, but never to a non-GitHub URL', () => {
  assert.strictEqual(toStatus(WORKFLOW, run()).url, 'https://github.com/owner/demo/actions/runs/1');
  const evil = toStatus(WORKFLOW, run({ html_url: 'https://evil.example/phish' }));
  assert.strictEqual(evil.url, 'https://github.com/owner/demo/actions/workflows/ci.yml');
});

test('asks GitHub for the latest run on the configured branch', async () => {
  const github = fakeGitHub(run());
  const service = createCiService({ workflows: [WORKFLOW], fetchImpl: github.fetchImpl, token: '' });

  const [status] = await service.getStatuses();

  assert.deepStrictEqual(status, {
    project: 'demo',
    state: 'passing',
    updatedAt: '2026-11-28T06:00:00Z',
    url: 'https://github.com/owner/demo/actions/runs/1',
  });
  assert.match(github.calls[0].url, /repos\/owner\/demo\/actions\/workflows\/ci\.yml\/runs\?branch=main&.*per_page=1/);
  assert.strictEqual(github.calls[0].options.headers.Authorization, undefined);
});

test('sends GITHUB_TOKEN when one is set', async () => {
  const github = fakeGitHub(run());
  const service = createCiService({ workflows: [WORKFLOW], fetchImpl: github.fetchImpl, token: 'abc' });
  await service.getStatuses();
  assert.strictEqual(github.calls[0].options.headers.Authorization, 'Bearer abc');
});

test('reuses the cached result until it expires', async () => {
  let time = 0;
  const github = fakeGitHub(run(), run({ conclusion: 'failure' }));
  const service = createCiService({
    workflows: [WORKFLOW], fetchImpl: github.fetchImpl, token: '', now: () => time, ttlMs: 1000,
  });

  assert.strictEqual((await service.getStatuses())[0].state, 'passing');
  time = 999;
  assert.strictEqual((await service.getStatuses())[0].state, 'passing');
  assert.strictEqual(github.calls.length, 1);

  time = 1000;
  assert.strictEqual((await service.getStatuses())[0].state, 'failing');
  assert.strictEqual(github.calls.length, 2);
});

test('concurrent requests share one call to GitHub', async () => {
  const github = fakeGitHub(run());
  const service = createCiService({ workflows: [WORKFLOW], fetchImpl: github.fetchImpl, token: '' });
  await Promise.all([service.getStatuses(), service.getStatuses(), service.getStatuses()]);
  assert.strictEqual(github.calls.length, 1);
});

test('keeps the last good status when GitHub fails, and retries sooner', async () => {
  let time = 0;
  const github = fakeGitHub(run(), 503, run({ status: 'in_progress', conclusion: null }));
  const service = createCiService({
    workflows: [WORKFLOW], fetchImpl: github.fetchImpl, token: '', now: () => time, ttlMs: 1000, retryMs: 100,
  });
  const errors = console.error;
  console.error = () => {};
  try {
    await service.getStatuses();
    time = 1000;
    assert.strictEqual((await service.getStatuses())[0].state, 'passing'); // GitHub 503: stale result kept
    time = 1100;
    assert.strictEqual((await service.getStatuses())[0].state, 'running'); // retried after retryMs
  } finally {
    console.error = errors;
  }
});

test('reports unknown when GitHub is unreachable and nothing is cached', async () => {
  const github = fakeGitHub(new Error('network down'));
  const service = createCiService({ workflows: [WORKFLOW], fetchImpl: github.fetchImpl, token: '' });
  const errors = console.error;
  console.error = () => {};
  try {
    const [status] = await service.getStatuses();
    assert.strictEqual(status.state, 'unknown');
    assert.strictEqual(status.url, 'https://github.com/owner/demo/actions/workflows/ci.yml');
  } finally {
    console.error = errors;
  }
});

test('GET /api/ci returns a status for each project card', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = fakeGitHub(run()).fetchImpl;
  try {
    const app = require('../app');
    const res = await request(app).get('/api/ci');

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.deepStrictEqual(res.body.data.map((s) => s.project), ['bullpen', 'basicpact']);
    assert.ok(res.body.data.every((s) => s.state === 'passing'));
    assert.strictEqual(res.headers['cache-control'], 'no-store');
  } finally {
    globalThis.fetch = realFetch;
  }
});

// ---------------------------------------------------------------------------
// Starting runs
// ---------------------------------------------------------------------------

const RUNNABLE = { ...WORKFLOW, dispatchable: true };

/**
 * A fake GitHub for starting runs. `latest` is what the runs list returns
 * (a function so it can change over time); `dispatchStatus` answers the start call.
 */
const fakeDispatchGitHub = ({ latest = () => run(), dispatchStatus = 204 } = {}) => {
  const dispatches = [];
  const fetchImpl = async (url, options = {}) => {
    if (options.method === 'POST') {
      dispatches.push({ url, options });
      return { ok: dispatchStatus < 300, status: dispatchStatus, json: async () => ({}) };
    }
    const latestRun = latest();
    return { ok: true, status: 200, json: async () => ({ workflow_runs: latestRun ? [latestRun] : [] }) };
  };
  return { fetchImpl, dispatches };
};

const quietly = async (fn) => {
  const errors = console.error;
  console.error = () => {};
  try { return await fn(); } finally { console.error = errors; }
};

test('starts a run on the main branch with the dispatch token', async () => {
  let time = Date.parse('2026-11-28T07:00:00Z');
  const github = fakeDispatchGitHub();
  const service = createCiService({
    workflows: [RUNNABLE], fetchImpl: github.fetchImpl, token: '', dispatchToken: 'run-token', now: () => time,
  });

  const status = await service.startRun('demo');

  assert.strictEqual(github.dispatches.length, 1);
  const { url, options } = github.dispatches[0];
  assert.strictEqual(url, 'https://api.github.com/repos/owner/demo/actions/workflows/ci.yml/dispatches');
  assert.strictEqual(options.headers.Authorization, 'Bearer run-token');
  assert.deepStrictEqual(JSON.parse(options.body), { ref: 'main' });
  assert.strictEqual(status.state, 'running');
  assert.strictEqual(status.canRun, true);
  assert.strictEqual(status.nextRunAt, '2026-11-28T07:10:00.000Z');
});

test('only dispatchable workflows can be started, and only with a token', async () => {
  const github = fakeDispatchGitHub();
  const notRunnable = createCiService({ workflows: [WORKFLOW], fetchImpl: github.fetchImpl, dispatchToken: 'x' });
  await assert.rejects(notRunnable.startRun('demo'), { statusCode: 404 });
  await assert.rejects(notRunnable.startRun('nope'), { statusCode: 404 });

  const noToken = createCiService({ workflows: [RUNNABLE], fetchImpl: github.fetchImpl, dispatchToken: '' });
  await assert.rejects(noToken.startRun('demo'), { statusCode: 503 });
  assert.strictEqual(github.dispatches.length, 0);

  // Without a token the status doesn't offer a run button
  const [status] = await noToken.getStatuses();
  assert.strictEqual(status.canRun, undefined);
});

test('enforces the site-wide cooldown between runs', async () => {
  let time = 0;
  const github = fakeDispatchGitHub();
  const service = createCiService({
    workflows: [RUNNABLE], fetchImpl: github.fetchImpl, dispatchToken: 'x', now: () => time, cooldownMs: 600000,
  });

  await service.startRun('demo');
  time = 599000;
  await assert.rejects(service.startRun('demo'), (err) => err.statusCode === 429 && err.retryAfter === 1);
  time = 600000;
  await service.startRun('demo');
  assert.strictEqual(github.dispatches.length, 2);
});

test('two clicks at the same moment start only one run', async () => {
  const github = fakeDispatchGitHub();
  const service = createCiService({ workflows: [RUNNABLE], fetchImpl: github.fetchImpl, dispatchToken: 'x' });
  const results = await Promise.allSettled([service.startRun('demo'), service.startRun('demo')]);
  assert.deepStrictEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  assert.strictEqual(github.dispatches.length, 1);
});

test('refuses to start while a build is already running, without a cooldown', async () => {
  let latest = run({ status: 'in_progress', conclusion: null });
  const github = fakeDispatchGitHub({ latest: () => latest });
  const service = createCiService({ workflows: [RUNNABLE], fetchImpl: github.fetchImpl, dispatchToken: 'x' });

  await assert.rejects(service.startRun('demo'), { statusCode: 409 });
  assert.strictEqual(github.dispatches.length, 0);

  latest = run();
  await service.startRun('demo'); // nothing was started, so no cooldown applies
  assert.strictEqual(github.dispatches.length, 1);
});

test('a refused start reports 502 and doesn’t start the cooldown', async () => {
  const github = fakeDispatchGitHub({ dispatchStatus: 403 });
  const service = createCiService({ workflows: [RUNNABLE], fetchImpl: github.fetchImpl, dispatchToken: 'x' });
  await quietly(() => assert.rejects(service.startRun('demo'), { statusCode: 502 }));
  const [status] = await service.getStatuses();
  assert.strictEqual(status.nextRunAt, null);
});

test('shows running until GitHub has created the new run', async () => {
  let time = Date.parse('2026-11-28T07:00:00Z');
  let latest = run({ created_at: '2026-11-28T06:00:00Z' });   // the old, finished run
  const github = fakeDispatchGitHub({ latest: () => latest });
  const service = createCiService({
    workflows: [RUNNABLE], fetchImpl: github.fetchImpl, dispatchToken: 'x', now: () => time,
  });

  await service.startRun('demo');
  time += 16000; // past the short re-check interval: GitHub still lists only the old run
  assert.strictEqual((await service.getStatuses())[0].state, 'running');

  latest = run({ created_at: '2026-11-28T07:00:20Z', conclusion: 'success' });
  time += 16000;
  assert.strictEqual((await service.getStatuses())[0].state, 'passing');
});

test('POST /api/ci/:project/run needs the site’s header and a valid project', async () => {
  const app = require('../app');
  const forbidden = await request(app).post('/api/ci/basicpact/run');
  assert.strictEqual(forbidden.status, 403);

  const invalid = await request(app).post('/api/ci/<script>/run').set('X-Requested-With', 'portfolio');
  assert.strictEqual(invalid.status, 400);

  // bullpen deploys to production, so it must never be startable
  const bullpen = await request(app).post('/api/ci/bullpen/run').set('X-Requested-With', 'portfolio');
  assert.strictEqual(bullpen.status, 404);
});
