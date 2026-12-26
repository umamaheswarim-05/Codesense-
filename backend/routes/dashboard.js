const express = require('express');
const { authenticate, allowRoles } = require('../middleware/auth');
const router = express.Router();

module.exports = (pool) => {
  // Student endpoints are protected and always use the logged-in student's ID.
  const studentOnly = [authenticate, allowRoles('student')];

  router.get('/stats', ...studentOnly, async (req, res) => {
    try {
      const userId = req.user.userId;
      const [total, success, errors] = await Promise.all([
        pool.query('SELECT COUNT(*) FROM executions WHERE user_id = $1', [userId]),
        pool.query('SELECT COUNT(*) FROM executions WHERE user_id = $1 AND is_success = true', [userId]),
        pool.query('SELECT COUNT(*) FROM executions WHERE user_id = $1 AND is_success = false', [userId]),
      ]);

      const totalCount = Number(total.rows[0].count);
      const successCount = Number(success.rows[0].count);
      const errorCount = Number(errors.rows[0].count);

      res.json({
        total_submissions: totalCount,
        successful_runs: successCount,
        errors_detected: errorCount,
        success_rate: totalCount > 0 ? Math.round((successCount / totalCount) * 100) : 0,
      });
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  router.get('/submissions', ...studentOnly, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT e.exec_id, e.language, e.is_success, e.executed_at, er.error_type
         FROM executions e
         LEFT JOIN errors er ON e.exec_id = er.exec_id
         WHERE e.user_id = $1
         ORDER BY e.executed_at DESC
         LIMIT 10`,
        [req.user.userId]
      );
      res.json(result.rows);
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  router.get('/errors', ...studentOnly, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT er.error_type, COUNT(*) as count
         FROM errors er
         JOIN executions e ON er.exec_id = e.exec_id
         WHERE e.user_id = $1
         GROUP BY er.error_type
         ORDER BY count DESC`,
        [req.user.userId]
      );
      res.json(result.rows);
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  // The student's own ML prediction (same value the educator sees).
  router.get('/risk', ...studentOnly, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT risk_score, risk_level, common_error
         FROM ml_predictions WHERE user_id = $1
         ORDER BY predicted_at DESC, prediction_id DESC LIMIT 1`,
        [req.user.userId]
      );
      res.json(result.rows[0] || null);
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  router.get('/languages', ...studentOnly, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT language, COUNT(*) as count
         FROM executions
         WHERE user_id = $1
         GROUP BY language
         ORDER BY count DESC`,
        [req.user.userId]
      );
      res.json(result.rows);
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  // Educator dashboard: educator only.
  const educatorOnly = [authenticate, allowRoles('educator')];

  router.get('/educator/stats', ...educatorOnly, async (req, res) => {
    try {
      const students = await pool.query("SELECT COUNT(*) FROM users WHERE role = 'student'");
      const todayExec = await pool.query("SELECT COUNT(*) FROM executions WHERE DATE(executed_at) = CURRENT_DATE");
      const atRisk = await pool.query(
        `SELECT COUNT(*) FROM (
           SELECT DISTINCT ON (user_id) risk_level FROM ml_predictions
           ORDER BY user_id, predicted_at DESC, prediction_id DESC
         ) latest WHERE risk_level IN ('High', 'Medium')`);
      const avgSuccess = await pool.query(
        `SELECT ROUND(AVG(CASE WHEN is_success THEN 100 ELSE 0 END)) as avg FROM executions`
      );

      res.json({
        total_students: Number(students.rows[0].count),
        submissions_today: Number(todayExec.rows[0].count),
        at_risk_count: Number(atRisk.rows[0].count),
        avg_success_rate: Number(avgSuccess.rows[0].avg) || 0,
      });
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  router.get('/educator/students', ...educatorOnly, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT u.user_id, u.first_name, u.last_name, u.email,
                COALESCE(x.total_submissions, 0)::int AS total_submissions,
                COALESCE(x.successful_runs, 0)::int   AS successful_runs,
                COALESCE(x.failed_runs, 0)::int       AS failed_runs,
                ml.risk_score, ml.risk_level, ml.common_error
         FROM users u
         LEFT JOIN (
           SELECT user_id,
                  COUNT(*) AS total_submissions,
                  COUNT(*) FILTER (WHERE is_success) AS successful_runs,
                  COUNT(*) FILTER (WHERE NOT is_success) AS failed_runs
           FROM executions GROUP BY user_id
         ) x ON x.user_id = u.user_id
         LEFT JOIN (
           SELECT DISTINCT ON (user_id) user_id, risk_score, risk_level, common_error
           FROM ml_predictions ORDER BY user_id, predicted_at DESC, prediction_id DESC
         ) ml ON ml.user_id = u.user_id
         WHERE u.role = 'student'
         ORDER BY u.first_name, u.last_name`
      );
      res.json(result.rows);
    } catch (err) {
      console.error('Educator students error:', err.message);
      res.status(500).json({ error: 'Failed to fetch student details' });
    }
  });

  router.get('/educator/at-risk', ...educatorOnly, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT u.first_name || ' ' || u.last_name as name,
                ml.risk_score, ml.risk_level, ml.common_error
         FROM (SELECT DISTINCT ON (user_id) * FROM ml_predictions
               ORDER BY user_id, predicted_at DESC, prediction_id DESC) ml
         JOIN users u ON ml.user_id = u.user_id
         ORDER BY ml.risk_score DESC`
      );
      res.json(result.rows);
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  router.get('/educator/languages', ...educatorOnly, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT language, COUNT(*) as count
         FROM executions
         GROUP BY language
         ORDER BY count DESC`
      );
      res.json(result.rows);
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  router.get('/educator/errors', ...educatorOnly, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT error_type, COUNT(*) as count
         FROM errors
         GROUP BY error_type
         ORDER BY count DESC`
      );
      res.json(result.rows);
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  return router;
};
