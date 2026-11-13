const { test } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const app = require('../app');

test('GET /api/quizzes returns a list', async () => {
  const res = await request(app).get('/api/quizzes');

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  assert.ok(Array.isArray(res.body.data));
});

test('POST /api/quizzes without a name returns 400', async () => {
  const res = await request(app).post('/api/quizzes').send({});

  assert.strictEqual(res.status, 400);
  assert.strictEqual(res.body.success, false);
});

test('POST /api/quizzes creates a quiz', async () => {
  const res = await request(app)
    .post('/api/quizzes')
    .send({ name: 'Capitals', description: 'Geography quiz' });

  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.data.name, 'Capitals');
});