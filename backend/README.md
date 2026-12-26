# CodeSense Backend

Node.js + Express 5 REST API.

## What it does
- Register / login (bcrypt + JWT, 24 h tokens, rate-limited, e-mail case-insensitive)
- Role enforcement on every route (`authenticate` + `allowRoles`)
- Runs student code through Judge0, stores each run in PostgreSQL, classifies errors (Syntax / Runtime / Logic) and adds a rule-based explanation
- Refreshes the student's ML risk prediction after each run (calls the ML service, best effort)
- Dashboards: student (own data only), educator (all students), developer (model comparison proxy)

## Endpoints
| Method & path | Role |
|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | public |
| `POST /api/execute/run` | student |
| `GET /api/dashboard/stats, /submissions, /errors, /languages, /risk` | student (own data) |
| `GET /api/dashboard/educator/stats, /students, /at-risk, /languages, /errors` | educator |
| `GET /api/developer/students, /student-stats/:id`, `POST /api/developer/compare` | developer |
| `GET /health` | public |

## Run
```
npm install
npm run setup-db     # creates DB + tables + staff + 1000 synthetic students
npm run dev
npm test             # unit tests
```

## .env
See `.env.example`. Required: `DB_PASSWORD`, `JWT_SECRET`. Optional: `ML_API_URL`, `JUDGE0_URL`, `FRONTEND_URL`.

## Folder
`routes/` API routes · `middleware/` JWT + roles · `utils/` error classifier, rate limiter, risk updater · `test/` unit tests · `setup-db.js` one-command DB setup
