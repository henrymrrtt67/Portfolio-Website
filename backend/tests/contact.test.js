const { test } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { createContactService } = require('../services/contact.service');
const contactService = require('../services/contact.service');
const { contactBody } = require('../middleware/validate');
const app = require('../app');

const VALID = {
  name: 'Jane Smith',
  email: 'jane@example.com',
  subject: 'Contract role: .NET developer',
  message: 'Hi Henry, are you free next month?',
};

/** A fake mail transport that records what would have been sent. */
const fakeTransport = ({ fail = false } = {}) => {
  const sent = [];
  return {
    sent,
    sendMail: async (mail) => {
      if (fail) throw new Error('SMTP down');
      sent.push(mail);
    },
  };
};

/** Runs the contactBody validator on a body and returns { error, locals }. */
const validate = (body) => {
  const res = { locals: {} };
  let error = null;
  contactBody({ body }, res, (err) => { error = err ?? null; });
  return { error, locals: res.locals };
};

const quietly = async (fn) => {
  const errors = console.error;
  console.error = () => {};
  try { return await fn(); } finally { console.error = errors; }
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

test('accepts a valid message and trims it', () => {
  const { error, locals } = validate({
    name: '  Jane Smith ', email: ' jane@example.com', subject: ' Quick question ', message: ' Hi \n',
  });
  assert.strictEqual(error, null);
  assert.deepStrictEqual(locals.contact, {
    name: 'Jane Smith', email: 'jane@example.com', subject: 'Quick question', message: 'Hi',
  });
  assert.strictEqual(locals.isBot, false);
});

test('rejects missing, blank or non-text fields', () => {
  for (const key of ['name', 'email', 'subject', 'message']) {
    assert.strictEqual(validate({ ...VALID, [key]: undefined }).error.statusCode, 400, `missing ${key}`);
    assert.strictEqual(validate({ ...VALID, [key]: '   ' }).error.statusCode, 400, `blank ${key}`);
    assert.strictEqual(validate({ ...VALID, [key]: 42 }).error.statusCode, 400, `number ${key}`);
  }
});

test('rejects invalid email addresses', () => {
  for (const email of ['jane', 'jane@', '@example.com', 'jane@example', 'jane smith@example.com',
    'jane@example.com\nBcc: everyone@example.com', 'a@b.com, c@d.com', '<jane@example.com>']) {
    assert.strictEqual(validate({ ...VALID, email }).error?.statusCode, 400, email);
  }
});

test('rejects line breaks in the name, which could inject email headers', () => {
  const { error } = validate({ ...VALID, name: 'Jane\r\nBcc: everyone@example.com' });
  assert.strictEqual(error.statusCode, 400);
});

test('rejects line breaks in the subject, which could inject email headers', () => {
  const { error } = validate({ ...VALID, subject: 'Hello\r\nBcc: everyone@example.com' });
  assert.strictEqual(error.statusCode, 400);
});

test('rejects subjects over 150 characters', () => {
  assert.strictEqual(validate({ ...VALID, subject: 'x'.repeat(151) }).error.statusCode, 400);
  assert.strictEqual(validate({ ...VALID, subject: 'x'.repeat(150) }).error, null);
});

test('allows line breaks in the message', () => {
  assert.strictEqual(validate({ ...VALID, message: 'Line one\nLine two' }).error, null);
});

test('rejects fields over their length limits', () => {
  assert.strictEqual(validate({ ...VALID, name: 'x'.repeat(101) }).error.statusCode, 400);
  assert.strictEqual(validate({ ...VALID, message: 'x'.repeat(3001) }).error.statusCode, 400);
  assert.strictEqual(validate({ ...VALID, message: 'x'.repeat(3000) }).error, null);
});

test('flags submissions that fill in the hidden honeypot field', () => {
  assert.strictEqual(validate({ ...VALID, website: 'http://spam.example' }).locals.isBot, true);
  assert.strictEqual(validate({ ...VALID, website: '' }).locals.isBot, false);
});

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

test('emails the owner from their own address, with the visitor as Reply-To', async () => {
  const transport = fakeTransport();
  const service = createContactService({ user: 'owner@gmail.com', to: 'owner@gmail.com', transport });

  await service.send(VALID);

  assert.strictEqual(transport.sent.length, 1);
  const mail = transport.sent[0];
  assert.deepStrictEqual(mail.from, { name: 'Portfolio contact form', address: 'owner@gmail.com' });
  assert.strictEqual(mail.to, 'owner@gmail.com');
  assert.deepStrictEqual(mail.replyTo, { name: 'Jane Smith', address: 'jane@example.com' });
  assert.strictEqual(mail.subject, 'Portfolio: Contract role: .NET developer (from Jane Smith)');
  assert.match(mail.text, /Subject: Contract role: \.NET developer/);
  assert.match(mail.text, /^Hi Henry, are you free next month\?/);
  assert.match(mail.text, /From: Jane Smith <jane@example\.com>/);
  assert.strictEqual(mail.html, undefined);
});

test('reports 503 when Gmail isn’t configured', async () => {
  const service = createContactService({ user: '', pass: '', to: '' });
  assert.strictEqual(service.configured, false);
  await assert.rejects(service.send(VALID), { statusCode: 503 });
});

test('reports 502 without details when Gmail fails', async () => {
  const service = createContactService({ user: 'owner@gmail.com', to: 'owner@gmail.com', transport: fakeTransport({ fail: true }) });
  await quietly(() => assert.rejects(service.send(VALID), (err) => err.statusCode === 502 && !/SMTP/.test(err.message)));
});

// ---------------------------------------------------------------------------
// Route (the real route, with the service's send swapped for a fake)
// ---------------------------------------------------------------------------

const withFakeSend = async (fake, fn) => {
  const realSend = contactService.send;
  contactService.send = fake;
  try { return await fn(); } finally { contactService.send = realSend; }
};

const post = (body, header = true) => {
  const req = request(app).post('/api/contact');
  if (header) req.set('X-Requested-With', 'portfolio');
  return req.send(body);
};

test('POST /api/contact needs the site’s header', async () => {
  const res = await post(VALID, false);
  assert.strictEqual(res.status, 403);
});

test('POST /api/contact rejects invalid input with a helpful message', async () => {
  const res = await post({ ...VALID, email: 'not-an-email' });
  assert.strictEqual(res.status, 400);
  assert.strictEqual(res.body.message, 'Please enter a valid email address');
});

test('POST /api/contact accepts a message longer than the 1kb limit on other routes', async () => {
  const sent = [];
  await withFakeSend(async (m) => { sent.push(m); }, async () => {
    const res = await post({ ...VALID, message: 'x'.repeat(2500) });
    assert.strictEqual(res.status, 202);
  });
  assert.strictEqual(sent[0].message.length, 2500);
});

test('POST /api/contact pretends to succeed for bots but sends nothing', async () => {
  const sent = [];
  await withFakeSend(async (m) => { sent.push(m); }, async () => {
    const res = await post({ ...VALID, website: 'http://spam.example' });
    assert.strictEqual(res.status, 202);
  });
  assert.strictEqual(sent.length, 0);
});

test('POST /api/contact limits each visitor to 3 messages per 15 minutes', async () => {
  // The two tests above already used 2 of this process's 3 allowed messages
  await withFakeSend(async () => {}, async () => {
    assert.strictEqual((await post(VALID)).status, 202);
    const limited = await post(VALID);
    assert.strictEqual(limited.status, 429);
    assert.match(limited.body.message, /try again later/);
    // Invalid submissions are rejected for what they are, not counted
    assert.strictEqual((await post({ ...VALID, email: 'bad' })).status, 400);
  });
});
