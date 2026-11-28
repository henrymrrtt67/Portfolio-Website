const { test } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const request = require('supertest');
const { createCors } = require('../middleware/security');

const PAGES = 'https://henrymrrtt67.github.io';

/** A tiny app with the CORS middleware in front of one GET and one POST route. */
const appWith = (origins) => {
  const app = express();
  app.use(createCors(origins));
  app.get('/thing', (_req, res) => res.json({ ok: true }));
  app.post('/thing', (_req, res) => res.status(202).json({ ok: true }));
  return app;
};

test('allows the listed site to read responses', async () => {
  const res = await request(appWith(PAGES)).get('/thing').set('Origin', PAGES);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.headers['access-control-allow-origin'], PAGES);
  assert.match(res.headers.vary, /Origin/);
});

test('answers the listed site’s preflight with the headers the scripts send', async () => {
  const res = await request(appWith(PAGES))
    .options('/thing')
    .set('Origin', PAGES)
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'content-type, x-requested-with');

  assert.strictEqual(res.status, 204);
  assert.strictEqual(res.headers['access-control-allow-origin'], PAGES);
  assert.match(res.headers['access-control-allow-headers'], /X-Requested-With/);
  assert.match(res.headers['access-control-allow-methods'], /POST/);
  assert.match(res.headers['access-control-expose-headers'], /Retry-After/);
});

test('gives other sites no CORS headers, so browsers block them', async () => {
  const app = appWith(PAGES);
  const evil = await request(app).options('/thing').set('Origin', 'https://evil.example')
    .set('Access-Control-Request-Method', 'POST');
  assert.strictEqual(evil.headers['access-control-allow-origin'], undefined);

  // A look-alike domain isn't a match either
  const lookalike = await request(app).get('/thing').set('Origin', 'https://henrymrrtt67.github.io.evil.example');
  assert.strictEqual(lookalike.headers['access-control-allow-origin'], undefined);
});

test('accepts a comma-separated list and ignores trailing slashes', async () => {
  const app = appWith(` ${PAGES}/ , https://example.com `);
  for (const origin of [PAGES, 'https://example.com']) {
    const res = await request(app).get('/thing').set('Origin', origin);
    assert.strictEqual(res.headers['access-control-allow-origin'], origin);
  }
});

test('with no origins configured, nothing cross-site is allowed', async () => {
  const res = await request(appWith('')).get('/thing').set('Origin', PAGES);
  assert.strictEqual(res.headers['access-control-allow-origin'], undefined);
});

test('same-site requests without an Origin header work as before', async () => {
  const res = await request(appWith(PAGES)).post('/thing');
  assert.strictEqual(res.status, 202);
});
