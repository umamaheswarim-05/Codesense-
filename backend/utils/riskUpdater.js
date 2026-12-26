// Keeps ml_predictions fresh: after every run, re-score that student using the ML service.
// Best-effort only: if the ML service is down, code execution still works.
const ML_API_URL = () => process.env.ML_API_URL || 'http://localhost:8000';

async function refreshRiskPrediction(pool, userId) {
  try {
    const stats = await pool.query(
      `SELECT COUNT(DISTINCT e.exec_id)::int AS total,
              COUNT(DISTINCT e.exec_id) FILTER (WHERE e.is_success)::int AS ok,
              COUNT(DISTINCT e.exec_id) FILTER (WHERE NOT e.is_success)::int AS failed,
              COUNT(DISTINCT er.error_type)::int AS kinds
       FROM executions e LEFT JOIN errors er ON er.exec_id = e.exec_id
       WHERE e.user_id = $1`,
      [userId]
    );
    const s = stats.rows[0];
    if (!s || s.total === 0) return;

    const common = await pool.query(
      `SELECT er.error_type FROM errors er JOIN executions e ON e.exec_id = er.exec_id
       WHERE e.user_id = $1 AND er.error_type IS NOT NULL
       GROUP BY er.error_type ORDER BY COUNT(*) DESC LIMIT 1`,
      [userId]
    );

    const params = new URLSearchParams({
      total_submissions: s.total, successful_runs: s.ok,
      failed_runs: s.failed, distinct_error_types: s.kinds,
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    let data;
    try {
      const r = await fetch(`${ML_API_URL()}/predict-risk?${params}`, { signal: controller.signal });
      if (!r.ok) return;
      data = await r.json();
    } finally {
      clearTimeout(timer);
    }
    if (!data || !data.risk_level) return;

    // One statement: replace the old prediction atomically (two runs finishing together cannot leave duplicates).
    await pool.query(
      `WITH removed AS (DELETE FROM ml_predictions WHERE user_id = $1)
       INSERT INTO ml_predictions (user_id, risk_score, risk_level, common_error) VALUES ($1,$2,$3,$4)`,
      [userId, data.risk_score, data.risk_level, common.rows[0] ? common.rows[0].error_type : null]
    );
  } catch (err) {
    console.warn('Risk refresh skipped:', err.message);
  }
}

module.exports = { refreshRiskPrediction };
