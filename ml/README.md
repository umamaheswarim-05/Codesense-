# CodeSense ML Service

Python FastAPI service for student risk prediction and model comparison.

## Files
- `ml_core.py` - shared data generator, models, metrics, K-Means (single source of truth)
- `ml_api.py` - FastAPI server used by the Node backend
- `train_model.py` - trains the Random Forest, saves the `.pkl` files, scores real students into PostgreSQL
- `names.py` - name pools; every student gets a unique full name (never Suresh, Kumar, Vasanth or Sangeetha)
- `export_data.py` - regenerates `benchmark_dataset.csv`, the cached scores and `../database/seed_students.csv`
- `compare_algorithms.py` - prints the same comparison table/confusion matrices as the Developer View

## Run (from the project root)
```
pip install -r ml/requirements.txt
npm run dev                  # or:  node scripts/run-ml.js
npm run train-ml             # optional: retrain + refresh ml_predictions
```
Or inside this folder: `uvicorn ml_api:app --port 8000`.

## API
| Endpoint | Returns |
|---|---|
| `GET /` | health + `model_loaded` |
| `GET /predict-risk?total_submissions&successful_runs&failed_runs&distinct_error_types` | `risk_level`, `risk_score`, `error_rate` |
| `GET /compare-models?...same params...` | per model: `before` (defaults) and `after` (GridSearchCV-tuned) metrics, risk level, probabilities; K-Means cluster |
| `POST /compare-batch` `{students:[...]}` | same, for many students in one call |

## Notes
- `tuning_results.json` caches the grid search (delete it or run `python compare_algorithms.py --retune` to redo it).
- Scores: BEFORE = default settings, AFTER = nested cross-validation (no leakage). Gains are small because the data's noise caps accuracy around 83%.
- Training data is **synthetic**: 3 learner types, measurement noise, binomial sampling noise and ~2% erratic outliers. Rows are internally consistent (successful + failed = total, no error types without failures) and no two rows are identical. The same 1000 students are loaded into PostgreSQL by `npm run setup-db`, so the Developer View and the Educator dashboard show the same class; benchmark metrics are not real-world accuracy.
- If `risk_model.pkl` is missing or was saved by a different scikit-learn version, a new model is trained automatically.
- Models for the comparison are trained once and cached, so the Developer View responds instantly.
