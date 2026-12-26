const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('../utils/rateLimit');
const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ['student', 'educator', 'developer'];

const PASSWORD_LENGTH = 8;   // passwords are exactly 8 characters

// Seats per role (change in backend/.env). Students are unlimited.
const ROLE_LIMITS = {
  developer: Number(process.env.MAX_DEVELOPERS || 1),
  educator: Number(process.env.MAX_EDUCATORS || 3),
};

module.exports = (pool) => {
  // Login: limited per (IP + e-mail) so one wrong-password student cannot lock a whole lab/NAT.
  const loginLimiter = rateLimit({
    max: 10,
    message: 'Too many login attempts for this account. Please wait 15 minutes and try again.',
    keyFn: (req) => `${req.ip}|${String(req.body?.email || '').trim().toLowerCase()}`,
  });
  const registerLimiter = rateLimit({ max: 50, message: 'Too many sign-up attempts. Please try again later.' });

  // Which roles still have a free seat (the Register page greys out full roles).
  router.get('/role-availability', async (req, res) => {
    try {
      const rows = (await pool.query(`SELECT role, COUNT(*)::int AS n FROM users GROUP BY role`)).rows;
      const used = Object.fromEntries(rows.map((r) => [r.role, r.n]));
      const out = { student: { open: true } };
      for (const [role, max] of Object.entries(ROLE_LIMITS)) {
        out[role] = { open: (used[role] || 0) < max, used: used[role] || 0, max };
      }
      res.json(out);
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  // ===== REGISTER =====
  router.post('/register', registerLimiter, async (req, res) => {
    try {
      const { firstName, lastName, password, role } = req.body || {};
      const email = String(req.body?.email || '').trim().toLowerCase();

      if (!firstName || !lastName || !email || !password || !role) {
        return res.status(400).json({ error: 'All fields are required' });
      }
      if (!EMAIL_RE.test(email)) {
        return res.status(400).json({ error: 'Enter a valid email address' });
      }
      if (typeof password !== 'string' || password.length !== PASSWORD_LENGTH) {
        return res.status(400).json({ error: `Password must be exactly ${PASSWORD_LENGTH} characters` });
      }
      if (!ROLES.includes(role)) {
        return res.status(400).json({ error: 'Invalid role selected' });
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      const client = await pool.connect();
      let newUser;
      try {
        await client.query('BEGIN');
        // one registration at a time, so two people cannot both take the last developer/educator seat
        await client.query('SELECT pg_advisory_xact_lock(7001)');
        const existingUser = await client.query('SELECT 1 FROM users WHERE LOWER(email) = $1', [email]);
        if (existingUser.rows.length > 0) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Email already registered' });
        }
        if (ROLE_LIMITS[role] !== undefined) {
          const used = (await client.query('SELECT COUNT(*)::int AS n FROM users WHERE role = $1', [role])).rows[0].n;
          if (used >= ROLE_LIMITS[role]) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: `The ${role} seats are full (maximum ${ROLE_LIMITS[role]}). Ask the administrator.` });
          }
        }
        newUser = await client.query(
          `INSERT INTO users (first_name, last_name, email, password, role)
           VALUES ($1, $2, $3, $4, $5) RETURNING user_id, first_name, last_name, email, role`,
          [String(firstName).trim(), String(lastName).trim(), email, hashedPassword, role]
        );
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        client.release();
      }

      res.status(201).json({ message: 'User registered successfully', user: newUser.rows[0] });
    } catch (err) {
      console.error('Register error:', err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  // ===== LOGIN =====
  router.post('/login', loginLimiter, async (req, res) => {
    try {
      const { password } = req.body || {};
      const email = String(req.body?.email || '').trim().toLowerCase();

      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      const result = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [email]);
      if (result.rows.length === 0) {
        return res.status(400).json({ error: 'Invalid email or password' });
      }

      const user = result.rows[0];
      const validPassword = await bcrypt.compare(String(password), user.password);
      if (!validPassword) {
        return res.status(400).json({ error: 'Invalid email or password' });
      }

      const role = String(user.role || '').toLowerCase();
      if (!ROLES.includes(role)) {
        return res.status(403).json({ error: 'Your account has no valid role. Contact the administrator.' });
      }

      const token = jwt.sign(
        { userId: user.user_id, role },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
      );

      res.json({
        message: 'Login successful',
        token,
        user: {
          id: user.user_id,
          firstName: user.first_name,
          lastName: user.last_name,
          email: user.email,
          role,
        },
      });
    } catch (err) {
      console.error('Login error:', err.message);
      res.status(500).json({ error: 'Server error' });
    }
  });

  return router;
};
