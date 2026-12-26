require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing in backend/.env - login cannot work. Add any long random text and restart.');
  process.exit(1);
}

const app = express();
const frontendOrigin = process.env.FRONTEND_URL || 'http://localhost:3000';

app.use(cors({ origin: frontendOrigin, credentials: true }));
app.use(express.json({ limit: '200kb' }));

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'codesense',
});

pool.connect()
  .then(client => {
    console.log('PostgreSQL connected successfully');
    client.release();
  })
  .catch(err => console.error('Database connection error:', err.message));

app.use('/api/auth', require('./routes/auth')(pool));
app.use('/api/execute', require('./routes/execute')(pool));
app.use('/api/dashboard', require('./routes/dashboard')(pool));
app.use('/api/developer', require('./routes/developer')(pool));

app.get('/', (req, res) => {
  res.json({ message: 'CodeSense Backend is running!' });
});

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

// JSON error responses (instead of HTML stack traces)
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
  console.error('Unhandled error:', err && err.message);
  res.status(500).json({ error: 'Server error' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
