"""
CodeSense - Random Forest model training script.
Trains the student-risk model, saves risk_model.pkl / label_encoder.pkl, then scores every real
student in PostgreSQL and stores the result in the ml_predictions table.

Run:  python train_model.py          (from the ml folder)
"""
import os

import joblib
import pandas as pd
import psycopg2
from dotenv import load_dotenv

try:
    from . import ml_core as core
except ImportError:
    import ml_core as core

load_dotenv(core.BASE_DIR / ".env")


def get_connection():
    return psycopg2.connect(
        user=os.getenv("DB_USER", "postgres"),
        password=os.getenv("DB_PASSWORD"),
        host=os.getenv("DB_HOST", "localhost"),
        port=os.getenv("DB_PORT", "5432"),
        database=os.getenv("DB_NAME", "codesense"),
    )


def build_dataset():
    conn = get_connection()
    query = """
        SELECT
            u.user_id,
            u.first_name || ' ' || u.last_name AS name,
            COUNT(DISTINCT e.exec_id) AS total_submissions,
            COUNT(DISTINCT e.exec_id) FILTER (WHERE e.is_success = true)  AS successful_runs,
            COUNT(DISTINCT e.exec_id) FILTER (WHERE e.is_success = false) AS failed_runs,
            COUNT(DISTINCT er.error_type) AS distinct_error_types,
            MODE() WITHIN GROUP (ORDER BY er.error_type) AS common_error
        FROM users u
        LEFT JOIN executions e ON u.user_id = e.user_id
        LEFT JOIN errors er ON e.exec_id = er.exec_id
        WHERE u.role = 'student'
        GROUP BY u.user_id, u.first_name, u.last_name
    """
    df = pd.read_sql(query, conn)
    conn.close()

    for col in ["total_submissions", "successful_runs", "failed_runs", "distinct_error_types"]:
        df[col] = df[col].fillna(0).astype(int)
    df["error_rate"] = df.apply(
        lambda r: r["failed_runs"] / r["total_submissions"] if r["total_submissions"] > 0 else 0.0, axis=1
    )
    return df


def train_model():
    print("Generating training dataset...")
    print("Training the hyper-tuned Random Forest (first run searches the best settings, a few seconds)...")
    model, le, accuracy = core.train_risk_model(save=True)
    print(f"Model trained. Cross-validated accuracy: {accuracy:.2%}  (synthetic data - see README)")
    print("Model saved as risk_model.pkl")
    return model, le


def predict_and_save():
    print("\nFetching real student data from database...")
    df = build_dataset()
    if df.empty:
        print("No students found in database.")
        return

    model = joblib.load(core.MODEL_PATH)
    le = joblib.load(core.ENCODER_PATH)
    classes = list(le.inverse_transform(model.classes_))

    conn = get_connection()
    cur = conn.cursor()
    for _, row in df.iterrows():
        if row["total_submissions"] == 0:
            continue

        X = core.make_student_frame(
            int(row["total_submissions"]), int(row["successful_runs"]),
            int(row["failed_runs"]), int(row["distinct_error_types"]),
        )
        proba = model.predict_proba(X)[0]
        risk_level = classes[int(proba.argmax())]
        risk_score = core.risk_score_from_proba(proba, classes)
        common_error = row["common_error"] if pd.notna(row["common_error"]) else None

        cur.execute("DELETE FROM ml_predictions WHERE user_id = %s", (int(row["user_id"]),))
        cur.execute(
            "INSERT INTO ml_predictions (user_id, risk_score, risk_level, common_error) VALUES (%s, %s, %s, %s)",
            (int(row["user_id"]), risk_score, risk_level, common_error),
        )
        print(f"  {row['name']}: Risk={risk_level} ({risk_score}%) | Submissions={row['total_submissions']} | ErrorRate={row['error_rate']:.0%}")

    conn.commit()
    cur.close()
    conn.close()
    print("\nPredictions saved to ml_predictions table.")


if __name__ == "__main__":
    train_model()
    predict_and_save()
    print("\nDone! (The backend also refreshes a student's prediction automatically after every run.)")
