-- CodeSense schema (safe to run many times)
CREATE TABLE IF NOT EXISTS users (
  user_id     SERIAL PRIMARY KEY,
  first_name  VARCHAR(100) NOT NULL,
  last_name   VARCHAR(100) NOT NULL DEFAULT '',
  email       VARCHAR(255) UNIQUE NOT NULL,
  password    VARCHAR(255) NOT NULL,
  role        VARCHAR(20)  NOT NULL DEFAULT 'student',
  created_at  TIMESTAMP DEFAULT NOW()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'student';

CREATE TABLE IF NOT EXISTS executions (
  exec_id      SERIAL PRIMARY KEY,
  user_id      INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
  language     VARCHAR(30) NOT NULL,
  code         TEXT,
  output       TEXT,
  is_success   BOOLEAN NOT NULL DEFAULT false,
  executed_at  TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS errors (
  error_id        SERIAL PRIMARY KEY,
  exec_id         INTEGER REFERENCES executions(exec_id) ON DELETE CASCADE,
  error_message   TEXT,
  error_type      VARCHAR(100),
  ai_explanation  TEXT,
  created_at      TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ml_predictions (
  prediction_id  SERIAL PRIMARY KEY,
  user_id        INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
  risk_score     INTEGER,
  risk_level     VARCHAR(20),
  common_error   VARCHAR(100),
  predicted_at   TIMESTAMP DEFAULT NOW()
);

-- Speed up the dashboard queries (safe to run many times)
CREATE INDEX IF NOT EXISTS idx_executions_user     ON executions(user_id);
CREATE INDEX IF NOT EXISTS idx_executions_time     ON executions(executed_at);
CREATE INDEX IF NOT EXISTS idx_errors_exec         ON errors(exec_id);
CREATE INDEX IF NOT EXISTS idx_ml_predictions_user ON ml_predictions(user_id);
CREATE INDEX IF NOT EXISTS idx_users_email_lower   ON users(LOWER(email));
