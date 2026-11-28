/**
 * Latest GitHub Actions run for each project's CI workflow.
 *
 * Results are cached so the page never calls GitHub directly and we stay well
 * under GitHub's unauthenticated limit of 60 requests an hour. Set GITHUB_TOKEN
 * to raise that limit to 5,000 (a token with no scopes is enough for public repos).
 *
 * Visitors can also start a run of any workflow marked `dispatchable`. That needs
 * GITHUB_DISPATCH_TOKEN: a fine-grained token for that repo only, with
 * "Actions: read and write". Runs are limited site-wide to one per cooldown.
 */

const HttpError = require('../utils/http-error');

/**
 * Only these workflows are ever fetched or started, so clients can't make us call
 * arbitrary URLs. Never mark a workflow that deploys anything as dispatchable.
 */
const WORKFLOWS = [
  { project: 'bullpen', repo: 'henrymrrtt67/news-accumulator', file: 'deploy.yml', branch: 'main' },
  { project: 'basicpact', repo: 'henrymrrtt67/BasicPact', file: 'ci.yml', branch: 'master', dispatchable: true },
];

const TTL_MS = 5 * 60 * 1000;           // how long a good result is reused
const RETRY_MS = 60 * 1000;             // how soon to retry after GitHub failed and we had nothing cached
const RUNNING_TTL_MS = 15 * 1000;       // re-check sooner while a build is running
const COOLDOWN_MS = 10 * 60 * 1000;     // site-wide gap between visitor-started runs
const PENDING_MS = 2 * 60 * 1000;       // how long to show "running" while GitHub creates the run
const TIMEOUT_MS = 5000;

const FAILED = new Set(['failure', 'timed_out', 'startup_failure', 'action_required']);

/** Turns a GitHub workflow run into the small shape the page needs. */
const toStatus = (workflow, run) => {
  const workflowUrl = `https://github.com/${workflow.repo}/actions/workflows/${workflow.file}`;
  if (!run) return { project: workflow.project, state: 'unknown', updatedAt: null, url: workflowUrl };

  let state = 'unknown';
  if (run.status !== 'completed') state = 'running';
  else if (run.conclusion === 'success') state = 'passing';
  else if (FAILED.has(run.conclusion)) state = 'failing';

  return {
    project: workflow.project,
    state,
    updatedAt: run.updated_at ?? null,
    url: typeof run.html_url === 'string' && run.html_url.startsWith('https://github.com/')
      ? run.html_url
      : workflowUrl,
  };
};

const createCiService = ({
  workflows = WORKFLOWS,
  fetchImpl = (...args) => globalThis.fetch(...args),
  token = process.env.GITHUB_TOKEN,
  dispatchToken = process.env.GITHUB_DISPATCH_TOKEN,
  now = Date.now,
  ttlMs = TTL_MS,
  retryMs = RETRY_MS,
  cooldownMs = COOLDOWN_MS,
} = {}) => {
  const cached = new Map();       // project -> { status, expires }
  const dispatchedAt = new Map(); // project -> time a visitor last started a run
  let inFlight = null;

  const headersFor = (authToken) => ({
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'portfolio-ci-status',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  });

  const fetchLatestRun = async (workflow) => {
    const url = `https://api.github.com/repos/${workflow.repo}/actions/workflows/${workflow.file}/runs`
      + `?branch=${encodeURIComponent(workflow.branch)}&exclude_pull_requests=true&per_page=1`;
    const res = await fetchImpl(url, { headers: headersFor(token), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`GitHub returned ${res.status} for ${workflow.repo}`);
    const body = await res.json();
    return body.workflow_runs?.[0] ?? null;
  };

  /**
   * GitHub takes a few seconds to create a run after it's started, so until a run
   * newer than our start shows up, keep reporting "running" instead of the old result.
   */
  const withPendingRun = (workflow, status, run) => {
    const started = dispatchedAt.get(workflow.project);
    if (started === undefined || now() - started > PENDING_MS) return status;
    const runCreated = Date.parse(run?.created_at ?? '');
    if (runCreated >= started - 5000) return status; // allow a little clock skew
    return { ...status, state: 'running', updatedAt: new Date(started).toISOString() };
  };

  /** Refreshes one workflow; on failure keeps the last good status if there is one. */
  const refresh = async (workflow) => {
    try {
      const run = await fetchLatestRun(workflow);
      const status = withPendingRun(workflow, toStatus(workflow, run), run);
      const ttl = status.state === 'running' ? Math.min(ttlMs, RUNNING_TTL_MS) : ttlMs;
      cached.set(workflow.project, { status, expires: now() + ttl });
    } catch (err) {
      console.error(`CI status for ${workflow.project}: ${err.message}`);
      const previous = cached.get(workflow.project);
      cached.set(workflow.project, {
        status: previous?.status ?? toStatus(workflow, null),
        expires: now() + retryMs,
      });
    }
  };

  const nextRunAt = (workflow) => {
    const started = dispatchedAt.get(workflow.project);
    return started !== undefined && now() - started < cooldownMs
      ? new Date(started + cooldownMs).toISOString()
      : null;
  };

  /** Adds whether visitors can start a run (worked out per request, never cached). */
  const withRunInfo = (workflow, status) => {
    if (!workflow.dispatchable || !dispatchToken) return status;
    return { ...status, canRun: true, nextRunAt: nextRunAt(workflow) };
  };

  /** Returns every project's status, refreshing only the ones whose cache has expired. */
  const getStatuses = async () => {
    const stale = workflows.filter((w) => !(cached.get(w.project)?.expires > now()));
    if (stale.length > 0) {
      // Concurrent requests share one refresh instead of each calling GitHub
      inFlight ??= Promise.all(stale.map(refresh)).finally(() => { inFlight = null; });
      await inFlight;
    }
    return workflows.map((w) => withRunInfo(w, cached.get(w.project).status));
  };

  /**
   * Starts a run of a dispatchable workflow on its main branch.
   * Throws HttpError 404 (not allowed), 503 (not set up), 429 (cooling down),
   * 409 (already running) or 502 (GitHub refused).
   */
  const startRun = async (project) => {
    const workflow = workflows.find((w) => w.project === project && w.dispatchable);
    if (!workflow) throw new HttpError(404, 'This project can’t be run from here');
    if (!dispatchToken) throw new HttpError(503, 'Running builds from the site isn’t set up');

    const waitUntil = nextRunAt(workflow);
    if (waitUntil) {
      const err = new HttpError(429, 'A build was started recently. Try again in a few minutes.');
      err.retryAfter = Math.ceil((Date.parse(waitUntil) - now()) / 1000);
      throw err;
    }

    // Claim the slot before awaiting anything, so two clicks at once can't both start a run
    const started = now();
    dispatchedAt.set(project, started);

    try {
      const current = toStatus(workflow, await fetchLatestRun(workflow));
      if (current.state === 'running') {
        throw new HttpError(409, 'A build is already running');
      }

      const url = `https://api.github.com/repos/${workflow.repo}/actions/workflows/${workflow.file}/dispatches`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { ...headersFor(dispatchToken), 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: workflow.branch }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        console.error(`Starting ${workflow.repo} ${workflow.file}: GitHub returned ${res.status}`);
        throw new HttpError(502, 'GitHub didn’t start the build');
      }
    } catch (err) {
      dispatchedAt.delete(project); // nothing started, so don't make visitors wait
      if (err instanceof HttpError) throw err;
      console.error(`Starting ${workflow.repo} ${workflow.file}: ${err.message}`);
      throw new HttpError(502, 'GitHub didn’t start the build');
    }

    // Show "running" straight away, and re-check GitHub soon
    const status = withPendingRun(workflow, toStatus(workflow, null), null);
    cached.set(project, { status, expires: now() + RUNNING_TTL_MS });
    return withRunInfo(workflow, status);
  };

  return { getStatuses, startRun };
};

module.exports = createCiService();
module.exports.createCiService = createCiService;
module.exports.toStatus = toStatus;
