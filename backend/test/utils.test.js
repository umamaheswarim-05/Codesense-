const test = require('node:test');
const assert = require('node:assert');
const { rateLimit } = require('../utils/rateLimit');
const { refreshRiskPrediction } = require('../utils/riskUpdater');

test('rateLimit blocks after max hits', () => {
  const mw = rateLimit({ max: 2, windowMs: 1000 });
  const mkRes = () => { const r = { code: 200, set() {}, status(c) { r.code = c; return r; }, json() { return r; } }; return r; };
  let passed = 0;
  for (let i = 0; i < 4; i++) {
    const res = mkRes();
    mw({ ip: '1.1.1.1' }, res, () => { passed++; });
    if (i >= 2) assert.strictEqual(res.code, 429);
  }
  assert.strictEqual(passed, 2);
});

test('refreshRiskPrediction stores ML result', async () => {
  const calls = [];
  const pool = {
    async query(sql, params) {
      calls.push([sql.trim().split(/\s+/).slice(0, 2).join(' '), params]);
      if (/COUNT\(DISTINCT e\.exec_id\)::int AS total/.test(sql)) return { rows: [{ total: 8, ok: 3, failed: 5, kinds: 2 }] };
      if (/GROUP BY er\.error_type/.test(sql)) return { rows: [{ error_type: 'Runtime' }] };
      return { rows: [] };
    },
  };
  const realFetch = global.fetch;
  let url;
  global.fetch = async (u) => { url = u; return { ok: true, json: async () => ({ risk_level: 'High', risk_score: 77 }) }; };
  try {
    await refreshRiskPrediction(pool, 5);
  } finally { global.fetch = realFetch; }
  assert.match(url, /predict-risk\?total_submissions=8&successful_runs=3&failed_runs=5&distinct_error_types=2/);
  const insert = calls.find(([k]) => k === 'WITH removed');
  assert.deepStrictEqual(insert[1], [5, 77, 'High', 'Runtime']);
});

test('refreshRiskPrediction never throws when ML is down', async () => {
  const pool = { async query() { return { rows: [{ total: 1, ok: 0, failed: 1, kinds: 1 }] }; } };
  const realFetch = global.fetch;
  global.fetch = async () => { throw new Error('ECONNREFUSED'); };
  try { await refreshRiskPrediction(pool, 1); } finally { global.fetch = realFetch; }
});

test('rateLimit keyFn separates accounts behind the same IP', () => {
  const mw = rateLimit({ max: 1, windowMs: 1000, keyFn: (r) => r.key });
  const mkRes = () => { const r = { code: 200, set() {}, status(c) { r.code = c; return r; }, json() { return r; } }; return r; };
  let ok = 0;
  for (const key of ['a', 'b', 'a']) {
    const res = mkRes();
    mw({ key }, res, () => { ok++; });
  }
  assert.strictEqual(ok, 2); // 'a' once, 'b' once, second 'a' blocked
});
