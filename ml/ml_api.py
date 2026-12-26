"""CodeSense ML FastAPI service."""
import os

from dotenv import load_dotenv
from typing import List

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware

try:                       # started as a package:  uvicorn ml.ml_api:app   (from project root)
    from . import ml_core as core
except ImportError:        # started inside the ml folder:  uvicorn ml_api:app
    import ml_core as core

load_dotenv(core.BASE_DIR / ".env")

app = FastAPI(title="CodeSense ML API")
# Only the Node backend calls this service, but if a browser ever does, allow just our frontend.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_URL", "http://localhost:3000")],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

model, label_encoder = core.load_or_train()
core.benchmark()   # warm up: tuning results + every model are ready before the first request


class StudentStats(BaseModel):
    total_submissions: int = Field(..., ge=0)
    successful_runs: int = Field(..., ge=0)
    failed_runs: int = Field(..., ge=0)
    distinct_error_types: int = Field(..., ge=0)


class BatchRequest(BaseModel):
    students: List[StudentStats]


@app.get("/")
def root():
    return {"message": "CodeSense ML API is running", "model_loaded": model is not None}


@app.get("/predict-risk")
def predict_risk(
    total_submissions: int = Query(..., ge=0),
    successful_runs: int = Query(..., ge=0),
    failed_runs: int = Query(..., ge=0),
    distinct_error_types: int = Query(..., ge=0),
):
    X = core.make_student_frame(total_submissions, successful_runs, failed_runs, distinct_error_types)
    proba = model.predict_proba(X)[0]
    classes = list(label_encoder.inverse_transform(model.classes_))
    risk_level = classes[int(proba.argmax())]
    return {
        "risk_level": risk_level,
        "risk_score": core.risk_score_from_proba(proba, classes),
        "error_rate": round(float(X["error_rate"].iloc[0]), 2),
    }


@app.get("/compare-models")
def compare_models(
    total_submissions: int = Query(..., ge=0),
    successful_runs: int = Query(..., ge=0),
    failed_runs: int = Query(..., ge=0),
    distinct_error_types: int = Query(..., ge=0),
):
    try:
        return core.compare_models(total_submissions, successful_runs, failed_runs, distinct_error_types)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Model comparison failed: {exc}")


@app.post("/compare-batch")
def compare_batch(body: BatchRequest):
    """Compare every student in one request (used by the Developer View 'Overall comparison')."""
    try:
        return core.compare_batch([st.dict() for st in body.students])
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Batch comparison failed: {exc}")


@app.get("/dataset")
def dataset():
    """The synthetic dataset used for training / benchmarking (for the Developer View)."""
    return core.dataset_info()
