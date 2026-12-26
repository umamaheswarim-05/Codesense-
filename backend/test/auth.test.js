const test = require('node:test');
const assert = require('node:assert');
const express = require('express');

process.env.JWT_SECRET = 'test';
const authRouter = require('../routes/auth');

async function withServer(fn) {
  const inserted = [];
  const pool = { async query(sql, p) {
    if (/INSERT INTO users/.test(sql)) { inserted.push(p); return { rows: [{ user_id: 1, role: p[4] }] }; }
    if (/COUNT\(\*\)/.test(sql)) return { rows: [{ n: 0 }] };
    return { rows: [] };
  } };
  pool.connect = async () => ({ query: pool.query, release() {} });
  const app = express(); app.use(express.json()); app.use('/api/auth', authRouter(pool));
  const server = app.listen(0);
  try { await fn(`http://localhost:${server.address().port}/api/auth/register`, inserted); } finally { server.close(); }
}
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const base = { firstName: 'A', lastName: 'B', email: 'a@b.co', password: 'Abcd@123', role: 'developer' };

test('register needs NO access code (educator/developer included)', () => withServer(async (url, inserted) => {
  const r = await post(url, base);
  assert.strictEqual(r.status, 201);
  assert.strictEqual(inserted.length, 1);
}));

test('password must be exactly 8 characters', () => withServer(async (url) => {
  for (const password of ['short', 'Abcd@1234', '']) {
    const r = await post(url, { ...base, password });
    assert.strictEqual(r.status, 400, password);
  }
}));
