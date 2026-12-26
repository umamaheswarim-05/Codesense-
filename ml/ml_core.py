"""Shared ML code for CodeSense (used by ml_api.py, train_model.py and compare_algorithms.py).

Keeping the data generator, hyper-parameters and metrics in ONE place means the numbers shown in
the Developer View, printed by compare_algorithms.py and used for the real risk prediction always agree.
"""
from functools import lru_cache
from pathlib import Path
import hashlib
import json
import time

import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.base import clone
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_score,
                             recall_score, silhouette_score)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier

try:
    from .names import make_names
except ImportError:
    from names import make_names

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "risk_model.pkl"
ENCODER_PATH = BASE_DIR / "label_encoder.pkl"
TUNING_PATH = BASE_DIR / "tuning_results.json"   # cached hyper-parameter search (so start-up is instant)

FEATURES = ["total_submissions", "successful_runs", "failed_runs", "distinct_error_types", "error_rate"]
KMEANS_FEATURES = ["error_rate"]   # K-Means groups students by HOW OFTEN they fail (volume/noisy columns made clusters meaningless)
DATASET_SIZE = 1000   # rows of synthetic training data (change here, delete tuning_results.json, restart)
RISK_WEIGHT = {"Low": 20, "Medium": 55, "High": 90}
RISK_LEVELS = ["High", "Medium", "Low"]
MODEL_KEYS = ["random_forest", "logistic_regression", "decision_tree"]
MODEL_LABELS = {"random_forest": "Random Forest", "logistic_regression": "Logistic Regression",
                "decision_tree": "Decision Tree"}


# --------------------------------------------------------------------------------------
# Data
# --------------------------------------------------------------------------------------
ERROR_TYPES = ["Syntax", "Runtime", "Logic"]


def generate_realistic_data(n=DATASET_SIZE, seed=42):
    """Synthetic labelled data WITH noise and WITHOUT repeated rows.

    * Three kinds of learners (struggling / average / strong) give a realistic, non-uniform mix.
    * The risk label comes from the student's *true* error rate; the model only sees the *observed*
      one, which has measurement noise, binomial sampling noise (small samples are noisier) and a
      few erratic outliers. Without noise one feature separates the classes perfectly and every
      algorithm scores ~100%, which would make the comparison meaningless.
    * Every row is internally consistent (successful + failed = total, error_rate = failed / total,
      no error types without failures) so it matches what the database produces for real students.
    * No two rows have the same combination of the four counts (duplicates are re-drawn).
    """
    rng = np.random.RandomState(seed)
    rows, seen = [], set()
    while len(rows) < n:
        total = int(np.clip(rng.lognormal(4.0, 0.75), 5, 150))
        kind = rng.choice(3, p=[0.34, 0.36, 0.30])
        true_rate = float(rng.beta(*[(5.0, 2.6), (2.6, 3.6), (1.2, 6.5)][kind]))
        observed = true_rate + rng.normal(0, 0.035)             # measurement noise
        if rng.rand() < 0.02:                                   # erratic outlier student
            observed = rng.uniform(0, 1)
        observed = float(np.clip(observed, 0, 1))
        failed = int(rng.binomial(total, observed))             # sampling noise
        ok = total - failed
        cap = min(3, failed)
        types = 0 if cap == 0 else 1 + int(rng.binomial(cap - 1, float(np.clip(0.15 + 0.6 * observed, 0.1, 0.8))))
        key = (total, ok, failed, types)
        if key in seen:
            continue
        seen.add(key)
        rows.append({
            "total_submissions": total,
            "successful_runs": ok,
            "failed_runs": failed,
            "distinct_error_types": types,
            "error_rate": failed / total,
            "risk_level": "High" if true_rate >= 0.55 else "Medium" if true_rate >= 0.28 else "Low",
        })
    return pd.DataFrame(rows)


def add_error_mix(df, seed=11):
    """Split every student's failed runs into Syntax / Runtime / Logic (exactly `distinct_error_types`
    kinds are non-zero), so the database seed reproduces the very same statistics."""
    rng = np.random.RandomState(seed)
    mix = {t: [] for t in ERROR_TYPES}
    for failed, types in zip(df["failed_runs"], df["distinct_error_types"]):
        counts = np.zeros(3, dtype=int)
        if failed > 0:
            kinds = rng.choice(3, size=int(types), replace=False, p=[0.40, 0.38, 0.22] if types < 3 else None)
            counts[kinds] = 1
            extra = int(failed) - int(types)
            if extra > 0:
                counts[kinds] += rng.multinomial(extra, rng.dirichlet(np.ones(len(kinds)) * 0.8))
        for t, c in zip(ERROR_TYPES, counts):
            mix[t].append(int(c))
    out = df.copy()
    for t in ERROR_TYPES:
        out[f"{t.lower()}_errors"] = mix[t]
    return out


def make_student_frame(total_submissions, successful_runs, failed_runs, distinct_error_types):
    error_rate = failed_runs / total_submissions if total_submissions > 0 else 0.0
    return pd.DataFrame([{
        "total_submissions": total_submissions,
        "successful_runs": successful_runs,
        "failed_runs": failed_runs,
        "distinct_error_types": distinct_error_types,
        "error_rate": error_rate,
    }])[FEATURES]


def risk_score_from_proba(proba, classes):
    return int(sum(p * RISK_WEIGHT[c] for p, c in zip(proba, classes)))


# --------------------------------------------------------------------------------------
# Models: BEFORE tuning (library defaults) and AFTER hyper-parameter tuning (GridSearchCV)
# --------------------------------------------------------------------------------------
# The grids are intentionally small and sensible so the search finishes in a few seconds.
GRIDS = {
    "random_forest": {"n_estimators": [50, 150], "max_depth": [3, 5, 8, None], "min_samples_leaf": [1, 3]},
    "logistic_regression": {"logisticregression__C": [0.01, 0.1, 1, 10, 100]},
    "decision_tree": {"max_depth": [2, 3, 4, 5, 6, 8], "min_samples_leaf": [1, 3, 5, 10],
                      "criterion": ["gini", "entropy"]},
}
TUNING_VERSION = 3


def base_estimators():
    """BEFORE tuning: every model with its library-default settings."""
    return {
        "random_forest": RandomForestClassifier(random_state=42),
        "logistic_regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
        "decision_tree": DecisionTreeClassifier(random_state=42),
    }


def _plain(value):
    """numpy scalars -> plain python so the params can be stored as JSON."""
    return value.item() if hasattr(value, "item") else value


def _grid_size(grid):
    size = 1
    for values in grid.values():
        size *= len(values)
    return size


def _labelled_data(n=DATASET_SIZE):
    df = generate_realistic_data(n)
    le = LabelEncoder()
    y = le.fit_transform(df["risk_level"])
    return df, le, y


def _signature():
    """Changes whenever the data, the grids or the version change -> cached tuning is rebuilt."""
    payload = generate_realistic_data(DATASET_SIZE).to_csv(index=False) + json.dumps(GRIDS, sort_keys=True) + str(TUNING_VERSION)
    return hashlib.sha256(payload.encode()).hexdigest()[:16]


def run_tuning(n=DATASET_SIZE):
    """Honest before/after numbers.

    * BEFORE = default model, scored with 5-fold cross-validation.
    * AFTER  = grid-searched model, scored with NESTED cross-validation: the search runs inside every
      training fold only, so the score is never measured on data the search has already seen.
    Every one of the rows is predicted once by a model that never trained on it.
    """
    df, le, y = _labelled_data(n)
    X = df[FEATURES]
    outer = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    inner = StratifiedKFold(n_splits=3, shuffle=True, random_state=42)
    result = {}
    for key, est in base_estimators().items():
        search = GridSearchCV(clone(est), GRIDS[key], cv=inner, scoring="f1_weighted", n_jobs=-1)
        pred_before = cross_val_predict(clone(est), X, y, cv=outer)
        pred_after = cross_val_predict(search, X, y, cv=outer, n_jobs=1)
        best = clone(search).fit(X, y).best_params_
        result[key] = {
            "before": _metrics(y, pred_before),
            "after": _metrics(y, pred_after),
            "best_params": {k.split("__")[-1]: _plain(v) for k, v in best.items()},
            "search_space": {k.split("__")[-1]: [_plain(v) for v in vals] for k, vals in GRIDS[key].items()},
            "grid_size": _grid_size(GRIDS[key]),
            "confusion_before": confusion_matrix(y, pred_before).tolist(),
            "confusion_after": confusion_matrix(y, pred_after).tolist(),
        }
    return {"signature": _signature(), "classes": list(le.classes_), "models": result}


@lru_cache(maxsize=1)
def tuning():
    """Cached tuning results (tuning_results.json). Re-runs the search only if the file is missing or stale."""
    try:
        cached = json.loads(TUNING_PATH.read_text())
        if cached.get("signature") == _signature():
            return cached
    except (OSError, ValueError):
        pass
    data = run_tuning()
    try:
        TUNING_PATH.write_text(json.dumps(data, indent=2))
    except OSError as exc:
        print(f"Could not save tuning results: {exc}")
    return data


def build_models(tuned=False):
    """The three supervised models. tuned=False -> defaults; tuned=True -> best grid-search settings."""
    models = base_estimators()
    if tuned:
        for key, est in models.items():
            est.set_params(**{p if key != "logistic_regression" else f"logisticregression__{p}": v
                              for p, v in tuning()["models"][key]["best_params"].items()})
    return models


def train_risk_model(save=True, n=DATASET_SIZE):
    """The deployed risk model = the hyper-tuned Random Forest trained on all the rows."""
    df, le, y = _labelled_data(n)
    model = build_models(tuned=True)["random_forest"].fit(df[FEATURES], y)
    accuracy = tuning()["models"]["random_forest"]["after"]["accuracy"] / 100   # cross-validated, not in-sample
    if save:
        try:
            joblib.dump(model, MODEL_PATH)
            joblib.dump(le, ENCODER_PATH)
        except OSError as exc:  # read-only folder etc.: keep the in-memory model anyway
            print(f"Could not save model files: {exc}")
    return model, le, accuracy


def load_or_train():
    """Load risk_model.pkl; if it is missing or was saved with an incompatible scikit-learn
    version, quietly train a fresh one instead of crashing the whole ML service."""
    if MODEL_PATH.exists() and ENCODER_PATH.exists():
        try:
            model = joblib.load(MODEL_PATH)
            le = joblib.load(ENCODER_PATH)
            model.predict(make_student_frame(10, 5, 5, 1))  # smoke test
            return model, le
        except Exception as exc:
            print(f"Saved model could not be used ({exc.__class__.__name__}); training a new one...")
    model, le, acc = train_risk_model(save=True)
    print(f"Trained new risk model (cross-validated accuracy {acc:.1%}).")
    return model, le


# --------------------------------------------------------------------------------------
# Model comparison (Random Forest vs Logistic Regression vs Decision Tree + K-Means)
# --------------------------------------------------------------------------------------
def _metrics(y_true, y_pred):
    kw = dict(average="weighted", zero_division=0)
    return {
        "accuracy": round(accuracy_score(y_true, y_pred) * 100, 2),
        "precision": round(precision_score(y_true, y_pred, **kw) * 100, 2),
        "recall": round(recall_score(y_true, y_pred, **kw) * 100, 2),
        "f1_score": round(f1_score(y_true, y_pred, **kw) * 100, 2),
    }


@lru_cache(maxsize=1)
def benchmark():
    """Fit every model ONCE (before + after tuning) on the synthetic dataset and cache the result."""
    df, le, y = _labelled_data(DATASET_SIZE)
    X = df[FEATURES]
    tuned_info = tuning()["models"]

    fitted = {"before": {}, "after": {}}
    scores = {"before": {}, "after": {}}
    for stage, tuned in (("before", False), ("after", True)):
        for key, est in build_models(tuned=tuned).items():
            start = time.perf_counter()
            est.fit(X, y)
            train_ms = round((time.perf_counter() - start) * 1000, 2)
            fitted[stage][key] = est
            scores[stage][key] = {**tuned_info[key][stage], "train_time_ms": train_ms}

    # K-Means: scale first, then name each cluster by its average error rate so the label means something.
    scaler = StandardScaler().fit(df[KMEANS_FEATURES])
    X_scaled = scaler.transform(df[KMEANS_FEATURES])
    kmeans = KMeans(n_clusters=3, random_state=42, n_init=10).fit(X_scaled)
    centres = scaler.inverse_transform(kmeans.cluster_centers_)[:, 0]
    order = np.argsort(centres)  # lowest error rate first
    names = ["Low-error group", "Medium-error group", "High-error group"]
    cluster_labels = {int(cid): names[rank] for rank, cid in enumerate(order)}

    tmp = df.copy()
    tmp["cluster"] = kmeans.labels_
    cluster_profile = {}
    for cid in range(3):
        part = tmp[tmp["cluster"] == cid]
        cluster_profile[cid] = {
            "label": cluster_labels[cid],
            "students": int(len(part)),
            "avg_error_rate": round(float(part["error_rate"].mean()) * 100, 1),
            "avg_submissions": round(float(part["total_submissions"].mean()), 1),
            "avg_error_types": round(float(part["distinct_error_types"].mean()), 2),
        }
    kmeans_info = {
        "k": 3,
        "features": KMEANS_FEATURES,
        "silhouette": round(float(silhouette_score(X_scaled, kmeans.labels_)), 3),
        "inertia": round(float(kmeans.inertia_), 1),
        "profile": [cluster_profile[c] for c in sorted(cluster_profile, key=lambda c: cluster_profile[c]["avg_error_rate"])],
    }

    return {"le": le, "models": fitted, "scores": scores,
            "scaler": scaler, "kmeans": kmeans, "cluster_labels": cluster_labels,
            "cluster_profile": cluster_profile, "kmeans_info": kmeans_info}


def _predict_stage(est, le, frame):
    """Risk level + class probabilities (in %) for every row of `frame`."""
    proba = est.predict_proba(frame)
    classes = list(le.inverse_transform(est.classes_))
    out = []
    for row in proba:
        probs = {c: round(float(p) * 100, 1) for c, p in zip(classes, row)}
        level = classes[int(np.argmax(row))]
        out.append({"risk_level": level,
                    "probabilities": {lvl: probs.get(lvl, 0.0) for lvl in RISK_LEVELS},
                    "confidence": probs[level]})
    return out


def _kmeans_for(b, frame):
    scaled = b["scaler"].transform(frame[KMEANS_FEATURES])
    ids = b["kmeans"].predict(scaled)
    rows = []
    for i, cid in enumerate(ids):
        cid = int(cid)
        dist = float(np.linalg.norm(scaled[i] - b["kmeans"].cluster_centers_[cid]))
        rows.append({"cluster_id": cid, "cluster_label": b["cluster_labels"][cid],
                     "distance_to_centre": round(dist, 2), "cluster": b["cluster_profile"][cid]})
    return rows


def model_overview():
    """Everything that is the same for every student: metrics before/after and the tuned settings."""
    b = benchmark()
    info = tuning()["models"]
    return {
        key: {
            "label": MODEL_LABELS[key],
            "before": b["scores"]["before"][key],
            "after": b["scores"]["after"][key],
            "best_params": info[key]["best_params"],
            "search_space": info[key]["search_space"],
            "grid_size": info[key]["grid_size"],
        } for key in MODEL_KEYS
    }


DATA_NOTE = ("Accuracy / precision / recall / F1 are measured with 5-fold cross-validation on a synthetic "
             "benchmark dataset (1000 simulated students). Only the risk level and cluster are computed "
             "from the selected student's real statistics.")


def compare_models(total_submissions, successful_runs, failed_runs, distinct_error_types):
    b = benchmark()
    student = make_student_frame(total_submissions, successful_runs, failed_runs, distinct_error_types)
    overview = model_overview()

    models = {}
    for key in MODEL_KEYS:
        entry = {**overview[key]}
        for stage in ("before", "after"):
            start = time.perf_counter()
            pred = _predict_stage(b["models"][stage][key], b["le"], student)[0]
            pred_ms = round((time.perf_counter() - start) * 1000, 2)
            entry[stage] = {**overview[key][stage], **pred, "response_time_ms": pred_ms}
        models[key] = entry

    try:
        kmeans = {**_kmeans_for(b, student)[0], **b["kmeans_info"]}
    except Exception as exc:  # K-Means must never break the three classifiers
        kmeans = {"error": f"K-Means failed: {exc}"}
    return {"models": models, "kmeans": kmeans, "data_note": DATA_NOTE}


def compare_batch(students):
    """Predict many students in ONE call (instead of one HTTP request per student).
    `students` = list of dicts with the four count fields. Returns the shared model overview once."""
    b = benchmark()
    frames = pd.concat([make_student_frame(int(s["total_submissions"]), int(s["successful_runs"]),
                                           int(s["failed_runs"]), int(s["distinct_error_types"]))
                        for s in students], ignore_index=True) if students else None
    rows = [{} for _ in students]
    if frames is not None:
        for key in MODEL_KEYS:
            for stage in ("before", "after"):
                for i, pred in enumerate(_predict_stage(b["models"][stage][key], b["le"], frames)):
                    rows[i].setdefault(key, {})[stage] = pred
        for i, km in enumerate(_kmeans_for(b, frames)):
            rows[i]["kmeans"] = km["cluster_label"]
    return {"models": model_overview(), "students": rows, "kmeans": b["kmeans_info"], "data_note": DATA_NOTE}


# --------------------------------------------------------------------------------------
# The dataset (so it can be shown to the examiner)
# --------------------------------------------------------------------------------------
DATASET_PATH = BASE_DIR / "benchmark_dataset.csv"

def student_names(n):
    """n unique, repeatable full names (same list every run, so the viewer, the CSV and the database match)."""
    return [f"{f} {l}" for f, l in make_names(n)]


def full_dataset(n=DATASET_SIZE):
    """The synthetic dataset with a name for every student (no repeated names, no repeated rows)."""
    df = generate_realistic_data(n)
    df.insert(0, "name", student_names(len(df)))
    df["error_rate"] = df["error_rate"].round(3)
    return df


def dataset_info():
    """Return the exact synthetic dataset the models are trained/tested on + a summary."""
    df = full_dataset()
    counts = df["risk_level"].value_counts().to_dict()
    stats = {}
    for col in ["total_submissions", "successful_runs", "failed_runs", "distinct_error_types", "error_rate"]:
        stats[col] = {"min": round(float(df[col].min()), 3), "max": round(float(df[col].max()), 3),
                      "mean": round(float(df[col].mean()), 3)}
    return {
        "source": "synthetic (computer-generated)",
        "rows": int(len(df)),
        "features": FEATURES,
        "target": "risk_level",
        "split": "Scored with stratified 5-fold cross-validation: every row is predicted once by a model that never saw it. The models that score real students are then fitted on all 1000 rows.",
        "class_counts": {k: int(counts.get(k, 0)) for k in ["High", "Medium", "Low"]},
        "stats": stats,
        "label_rule": "risk_level = High if true error rate >= 55%, Medium if >= 28%, else Low "
                      "(the models only see the noisy observed error rate, so accuracy is not 100%)",
        "records": df.to_dict(orient="records"),
    }


def save_dataset_csv():
    full_dataset().to_csv(DATASET_PATH, index=False)
    return DATASET_PATH


SEED_PATH = BASE_DIR.parent / "database" / "seed_students.csv"


def export_seed_csv(path=SEED_PATH):
    """Write the file `npm run setup-db` loads: one row per synthetic student, with the e-mail login,
    the exact error mix and the risk the deployed model predicts for those statistics."""
    df = add_error_mix(full_dataset())
    model, le = load_or_train()
    classes = list(le.inverse_transform(model.classes_))
    proba = model.predict_proba(df[FEATURES])
    df["risk_level"] = [classes[int(p.argmax())] for p in proba]
    df["risk_score"] = [risk_score_from_proba(p, classes) for p in proba]
    mix = df[[f"{t.lower()}_errors" for t in ERROR_TYPES]].to_numpy()
    df["common_error"] = [ERROR_TYPES[int(r.argmax())] if r.sum() > 0 else "" for r in mix]
    parts = df["name"].str.split(" ", n=1, expand=True)
    df["first_name"], df["last_name"] = parts[0], parts[1]
    df["email"] = (df["first_name"] + "." + df["last_name"]).str.lower().str.replace(r"[^a-z.]", "", regex=True) + "@students.codesense.edu"
    assert df["email"].is_unique and df["name"].is_unique
    cols = ["first_name", "last_name", "email", "total_submissions", "successful_runs", "failed_runs",
            "distinct_error_types", "syntax_errors", "runtime_errors", "logic_errors",
            "risk_score", "risk_level", "common_error"]
    path.parent.mkdir(parents=True, exist_ok=True)
    df[cols].to_csv(path, index=False)
    return path
