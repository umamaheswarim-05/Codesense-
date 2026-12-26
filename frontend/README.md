# CodeSense Frontend

React 19 (Create React App) + React Router 7, inline styles.

## Pages
- `/` Login / Register
- `/editor` Code editor - students only
- `/dashboard` Student dashboard (own data + ML risk score) - students only
- `/educator` Educator dashboard (all students, at-risk list) - educators only
- `/developer` Developer View, model comparison - developers only

Routes are protected in `src/App.js`; every API call goes through `authFetch` in `src/auth.js`, which attaches the JWT and logs out on an expired token.

## Run
```
npm install
npm start
```
Set `REACT_APP_API_URL` in `frontend/.env` (default `http://localhost:5000`).
