# CodeSense

AI-assisted code execution and learning-analytics platform (MSc project).

| Folder | What it is | Port |
|---|---|---|
| `frontend/` | React UI | 3000 |
| `backend/` | Node.js + Express REST API, PostgreSQL, JWT login | 5000 |
| `ml/` | Python FastAPI service (Random Forest risk model, model comparison) | 8000 |
| `database/` | `schema.sql` (all tables + indexes) | - |

## Role access

| Role | Can open |
|---|---|
| Student | Editor + **own** Student Dashboard only |
| Educator | Educator Dashboard (all students) only |
| Developer | Developer View + model comparison only |

Both the React routes **and** the backend APIs enforce this (a student cannot call educator APIs even with Postman).
Anyone can register as Student, Educator or Developer: there is **no access code**. Passwords are exactly **8 characters**.

## First-time setup (Windows / Mac / Linux)

Requirements: Node.js 18+, Python 3.9+, PostgreSQL running locally.

1. Copy the env files and fill in your PostgreSQL password:
   ```
   copy backend\.env.example backend\.env      (Mac/Linux: cp backend/.env.example backend/.env)
   copy ml\.env.example ml\.env
   copy frontend\.env.example frontend\.env
   ```
   In `backend/.env` set `DB_PASSWORD=` and `JWT_SECRET=` (any long random text). The server refuses to start without `JWT_SECRET`.
2. Install everything:
   ```
   npm install
   npm install --prefix frontend
   npm install --prefix backend
   pip install -r ml/requirements.txt
   ```
3. Create the database, tables and demo data (one command):
   ```
   npm run setup-db
   ```
4. Start all three services:
   ```
   npm run dev
   ```
   Open http://localhost:3000

### Logins (password for all: `Demo@123`)

| Role | Name | Email |
|---|---|---|
| Educator | Suresh | suresh@codesense.edu |
| Educator | Kumar | kumar@codesense.edu |
| Educator | Vasanth | vasanth@codesense.edu |
| Developer | Sangeetha | sangeetha@codesense.edu |
| Student | any of the 1000 synthetic students | `firstname.lastname@students.codesense.edu` (the Educator dashboard lists every email) |

`npm run setup-db` creates exactly these 3 educators and 1 developer (the seat limits in `backend/.env`), plus the 1000 synthetic students with about 65,000 code runs, so the Educator dashboard shows the full class. Old `*@demo.com` accounts are removed automatically.

## Developer View
- **Individual comparison** - one student, donut chart per algorithm (risk probabilities), answer below the chart.
- **Overall comparison** - all students, donut chart per algorithm (High / Medium / Low counts), answer below the chart.
- Each shows the chart **before hyper-tuning** first; the button *Apply hyper-parameter tuning* reveals the **after** chart.
- Each has its own note. Scores are 5-fold cross-validated on synthetic data (see `ml/README.md`).

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | frontend + backend + ML with auto-reload |
| `npm run setup-db` | create DB, tables, 3 educators, the developer and all 1000 synthetic students (safe to re-run) |
| `cd ml && python export_data.py` | regenerate the synthetic dataset, cached model scores and `database/seed_students.csv` |
| `npm run train-ml` | retrain the Random Forest and re-score every student |
| `npm test` | backend unit tests (error classifier, rate limiter, risk updater) |
| `cd ml && python compare_algorithms.py` | prints the same comparison numbers as the Developer View |

## How the ML part works (say this in the viva)

* The **risk model** is a Random Forest trained on a **synthetic** labelled dataset (1000 simulated students, with noise, no repeated names and no repeated rows).
  No real labelled history exists yet, so accuracy figures are benchmark numbers, not proof of real-world accuracy.
* The **input for each real student** is their own statistics (submissions, successes, failures, distinct error types, error rate) from PostgreSQL.
* After every code run the backend asks the ML service for a new prediction and saves it in `ml_predictions`,
  so the Educator and Student dashboards show the same, up-to-date value.
  If the ML service is down, code execution still works and the old prediction stays.
* **Developer View** compares Random Forest, Logistic Regression and Decision Tree (accuracy, precision, recall, F1 on the benchmark data)
  and K-Means grouping (scaled features; clusters named by average error rate).
* `risk_model.pkl` depends on the scikit-learn version. If it cannot be loaded, the ML service trains a new one automatically.
* Error explanations are **rule-based** (pattern matching on the compiler/runtime message). No external AI API is called.
* Code is executed on the public **Judge0 CE** service (internet required). Set `JUDGE0_URL` in `backend/.env` to use your own instance.

## Known limitations

* Judge0 public instance is rate-limited and uses older language versions (Python 3.8, Node 12, Java 13, GCC 9).
* Auto-filled program input counts `input()` / `cin` / `Scanner` calls statically, so programs that read input inside loops still need manual input.
* JWT is stored in browser `localStorage` (fine for a prototype; use httpOnly cookies for production).
* The rate limiter is in-memory (resets on restart, single server).
