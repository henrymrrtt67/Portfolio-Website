const { test } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const app = require('../app');

const RANDOM = '/api/quizzes/questions/random';
const answer = (id) => `/api/quizzes/questions/${id}/answer`;

test('responses carry security headers and hide Express', async () => {
  const res = await request(app).get(RANDOM);
  assert.strictEqual(res.headers['x-powered-by'], undefined);
  assert.strictEqual(res.headers['x-content-type-options'], 'nosniff');
  assert.match(res.headers['content-security-policy'], /default-src 'none'/);
});

test('rejects invalid exclude lists', async () => {
  assert.strictEqual((await request(app).get(RANDOM).query('exclude=<script>')).status, 400);
  assert.strictEqual((await request(app).get(RANDOM).query('exclude=q1&exclude=q2')).status, 400);
  const tooMany = Array.from({ length: 101 }, (_, i) => `q${i}`).join(',');
  assert.strictEqual((await request(app).get(RANDOM).query({ exclude: tooMany })).status, 400);
});

test('rejects invalid question ids and answer bodies', async () => {
  const longId = 'x'.repeat(33);
  assert.strictEqual((await request(app).post(answer(longId)).send({ answerId: 'a' })).status, 400);
  assert.strictEqual((await request(app).post(answer('q1')).send({ answerId: 123 })).status, 400);
  assert.strictEqual((await request(app).post(answer('q1')).send({ answerId: { $ne: null } })).status, 400);
});

test('malformed and oversized JSON get a clean 4xx without internals', async () => {
  const bad = await request(app).post(answer('q1')).set('Content-Type', 'application/json').send('{"answerId":');
  assert.strictEqual(bad.status, 400);
  assert.strictEqual(bad.body.message, 'Malformed JSON body');

  const big = await request(app).post(answer('q1')).send({ answerId: 'a', pad: 'x'.repeat(2000) });
  assert.strictEqual(big.status, 413);
});

test('unknown routes return JSON 404', async () => {
  const res = await request(app).get('/api/nope');
  assert.strictEqual(res.status, 404);
  assert.strictEqual(res.body.success, false);
});

// Keep last: exhausts this process's rate-limit budget
test('rate limits excessive requests with 429', async () => {
  let last;
  for (let i = 0; i < 110; i++) last = await request(app).get(RANDOM);
  assert.strictEqual(last.status, 429);
  assert.strictEqual(last.body.success, false);
});
