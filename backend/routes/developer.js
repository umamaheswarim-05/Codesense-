const express = require('express');
const axios = require('axios');
const { authenticate, allowRoles } = require('../middleware/auth');

const ML_API_URL = process.env.ML_API_URL || 'http://localhost:8000';

module.exports = (pool) => {
  const router = express.Router();
  // Developer View + model comparison: developer role only.
  const developerViewAccess = [authenticate, allowRoles('developer')];

  router.get('/students', ...developerViewAccess, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT user_id, first_name, last_name, email
         FROM users
         WHERE role = 'student'
         ORDER BY first_name, last_name`
      );
      res.json(result.rows);
    } catch (err) {
      console.error('Fetch students error:', err);
      res.status(500).json({ error: 'Failed to fetch students' });
    }
  });

  router.get('/student-stats/:id', ...developerViewAccess, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid student id' });
    }
    try {
      const result = await pool.query(
        `SELECT
          COUNT(DISTINCT e.exec_id) as total_submissions,
          COUNT(DISTINCT e.exec_id) FILTER (WHERE e.is_success = true) as successful_runs,
          COUNT(DISTINCT e.exec_id) FILTER (WHERE e.is_success = false) as failed_runs,
          COUNT(DISTINCT er.error_type) as distinct_error_types
        FROM executions e
        LEFT JOIN errors er ON e.exec_id = er.exec_id
        WHERE e.user_id = $1`,
        [id]
      );
      const row = result.rows[0];
      res.json({
        total_submissions: Number(row.total_submissions) || 0,
        successful_runs: Number(row.successful_runs) || 0,
        failed_runs: Number(row.failed_runs) || 0,
        distinct_error_types: Number(row.distinct_error_types) || 0,
      });
    } catch (err) {
      console.error('Student stats error:', err);
      res.status(500).json({ error: 'Failed to fetch student stats' });
    }
  });

  // Compare every student at once (Developer View -> "All Students Comparison").
  router.get('/compare-all', ...developerViewAccess, async (req, res) => {
    try {
      const rows = (await pool.query(
        `SELECT u.user_id, u.first_name, u.last_name, u.email,
                COUNT(DISTINCT e.exec_id)::int AS total_submissions,
                COUNT(DISTINCT e.exec_id) FILTER (WHERE e.is_success = true)::int  AS successful_runs,
                COUNT(DISTINCT e.exec_id) FILTER (WHERE e.is_success = false)::int AS failed_runs,
                COUNT(DISTINCT er.error_type)::int AS distinct_error_types
         FROM users u
         LEFT JOIN executions e ON e.user_id = u.user_id
         LEFT JOIN errors er ON er.exec_id = e.exec_id
         WHERE u.role = 'student'
         GROUP BY u.user_id, u.first_name, u.last_name, u.email
         ORDER BY u.first_name, u.last_name`
      )).rows;

      const students = rows.map((r) => ({
        user_id: r.user_id, name: `${r.first_name} ${r.last_name}`.trim(), email: r.email,
        total_submissions: r.total_submissions, successful_runs: r.successful_runs,
        failed_runs: r.failed_runs, distinct_error_types: r.distinct_error_types,
        error_rate: r.total_submissions > 0 ? Math.round((r.failed_runs / r.total_submissions) * 1000) / 10 : 0,
      }));

      // ONE request to the ML service for all students (the old code made one request per student).
      const active = students.filter((st) => st.total_submissions > 0);
      let ml = { models: null, students: [], data_note: null };
      if (active.length > 0) {
        ml = (await axios.post(`${ML_API_URL}/compare-batch`, {
          students: active.map((st) => ({
            total_submissions: st.total_submissions, successful_runs: st.successful_runs,
            failed_runs: st.failed_runs, distinct_error_types: st.distinct_error_types,
          })),
        }, { timeout: 60000 })).data;
      }
      const resultFor = new Map(active.map((st, i) => [st.user_id, ml.students[i]]));

      const KMEANS_TO_RISK = { 'High-error group': 'High', 'Medium-error group': 'Medium', 'Low-error group': 'Low' };
      const summary = { before: {}, after: {}, kmeans: { High: 0, Medium: 0, Low: 0 } };
      for (const key of ['random_forest', 'logistic_regression', 'decision_tree']) {
        summary.before[key] = { High: 0, Medium: 0, Low: 0 };
        summary.after[key] = { High: 0, Medium: 0, Low: 0 };
      }
      for (const res of resultFor.values()) {
        for (const key of ['random_forest', 'logistic_regression', 'decision_tree']) {
          summary.before[key][res[key].before.risk_level] += 1;
          summary.after[key][res[key].after.risk_level] += 1;
        }
        if (KMEANS_TO_RISK[res.kmeans]) summary.kmeans[KMEANS_TO_RISK[res.kmeans]] += 1;
      }

      res.json({
        students: students.map((st) => ({ ...st, results: resultFor.get(st.user_id) || null })),
        summary,
        models: ml.models,
        data_note: ml.data_note,
      });
    } catch (err) {
      const detail = (err.response && err.response.data && err.response.data.detail) || err.message;
      console.error('Compare-all error:', detail);
      res.status(502).json({ error: `Failed to compare all students - ${detail} (is the ML service running on port 8000?)` });
    }
  });

  // Dataset viewer: (1) the synthetic benchmark dataset the models are trained/tested on,
  // (2) the REAL student statistics from the database that get predicted.
  router.get('/dataset', ...developerViewAccess, async (req, res) => {
    let benchmark = null;
    let mlError = null;
    try {
      benchmark = (await axios.get(`${ML_API_URL}/dataset`, { timeout: 30000 })).data;
    } catch (err) {
      console.error('Dataset (ML) error:', err.message);
      mlError = 'Could not load the benchmark dataset (is the ML service running on port 8000?)';
    }
    try {
      const rows = (await pool.query(
        `SELECT u.user_id, u.first_name, u.last_name,
                COUNT(DISTINCT e.exec_id)::int AS total_submissions,
                COUNT(DISTINCT e.exec_id) FILTER (WHERE e.is_success = true)::int  AS successful_runs,
                COUNT(DISTINCT e.exec_id) FILTER (WHERE e.is_success = false)::int AS failed_runs,
                COUNT(DISTINCT er.error_type)::int AS distinct_error_types
         FROM users u
         LEFT JOIN executions e ON e.user_id = u.user_id
         LEFT JOIN errors er ON er.exec_id = e.exec_id
         WHERE u.role = 'student'
         GROUP BY u.user_id, u.first_name, u.last_name
         ORDER BY u.first_name, u.last_name`
      )).rows;
      const real_students = rows.map((r) => ({
        user_id: r.user_id,
        name: `${r.first_name} ${r.last_name}`.trim(),
        total_submissions: r.total_submissions,
        successful_runs: r.successful_runs,
        failed_runs: r.failed_runs,
        distinct_error_types: r.distinct_error_types,
        error_rate: r.total_submissions > 0 ? Math.round((r.failed_runs / r.total_submissions) * 1000) / 10 : 0,
      }));
      const users = (await pool.query(
        `SELECT user_id, first_name, last_name, email, role FROM users ORDER BY role, first_name, last_name`
      )).rows.map((u) => ({ user_id: u.user_id, name: `${u.first_name} ${u.last_name}`.trim(), email: u.email, role: u.role }));
      const role_counts = { student: 0, educator: 0, developer: 0 };
      users.forEach((u) => { if (role_counts[u.role] !== undefined) role_counts[u.role] += 1; });
      res.json({ benchmark, ml_error: mlError, real_students, users, role_counts });
    } catch (err) {
      console.error('Dataset (DB) error:', err);
      res.status(500).json({ error: 'Failed to load the dataset' });
    }
  });

  router.post('/compare', ...developerViewAccess, async (req, res) => {
    const { total_submissions, successful_runs, failed_runs, distinct_error_types } = req.body || {};
    const values = [total_submissions, successful_runs, failed_runs, distinct_error_types];

    if (values.some(v => !Number.isInteger(v) || v < 0)) {
      return res.status(400).json({ error: 'Student statistics must be non-negative whole numbers' });
    }

    try {
      const mlResponse = await axios.get(`${ML_API_URL}/compare-models`, {
        params: { total_submissions, successful_runs, failed_runs, distinct_error_types },
        timeout: 30000,
      });
      res.json(mlResponse.data);
    } catch (err) {
      const detail = (err.response && err.response.data && err.response.data.detail) || err.message;
      console.error('ML service compare error:', detail);
      res.status(502).json({ error: `ML service error - ${detail}. Make sure the ML service is running on port 8000 (npm run dev) and restart it after updating.` });
    }
  });

  return router;
};
