const { test } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const app = require('../app');

test('GET /api/quizzes/questions/random returns a question with 4 answers', async () => {
  const res = await request(app).get('/api/quizzes/questions/random');

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  assert.ok(res.body.data.id);
  assert.strictEqual(typeof res.body.data.question, 'string');
  assert.strictEqual(res.body.data.answers.length, 4);
  for (const a of res.body.data.answers) {
    assert.ok(a.id && a.text);
  }
  // The correct answer must not be leaked to the client
  assert.strictEqual(res.body.data.correctAnswerId, undefined);
});

test('POST /api/quizzes/questions/:id/answer tells you if you are right', async () => {
  // q1: "How many mammals lay eggs?" The answer is 5 (id 'd')
  const right = await request(app).post('/api/quizzes/questions/q1/answer').send({ answerId: 'd' });
  assert.strictEqual(right.status, 200);
  assert.strictEqual(right.body.data.correct, true);

  const wrong = await request(app).post('/api/quizzes/questions/q1/answer').send({ answerId: 'a' });
  assert.strictEqual(wrong.body.data.correct, false);
  assert.strictEqual(wrong.body.data.correctAnswerId, 'd');
});

test('POST answer without answerId returns 400, unknown question returns 404', async () => {
  const missing = await request(app).post('/api/quizzes/questions/q1/answer').send({});
  assert.strictEqual(missing.status, 400);

  const unknown = await request(app).post('/api/quizzes/questions/nope/answer').send({ answerId: 'a' });
  assert.strictEqual(unknown.status, 404);
});


test('GET random with exclude never repeats and returns null once all asked', async () => {
  const seen = [];
  for (;;) {
    const res = await request(app)
      .get('/api/quizzes/questions/random')
      .query(seen.length ? { exclude: seen.join(',') } : {});
    assert.strictEqual(res.status, 200);
    if (res.body.data === null) {
      assert.strictEqual(res.body.meta.remaining, 0);
      assert.strictEqual(seen.length, res.body.meta.total);
      break;
    }
    assert.ok(!seen.includes(res.body.data.id), 'question repeated');
    seen.push(res.body.data.id);
    assert.strictEqual(res.body.meta.remaining, res.body.meta.total - seen.length);
  }
});
