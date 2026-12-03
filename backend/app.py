from pathlib import Path
import json
import io
import logging
import os
import threading
import joblib
import pandas as pd
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from backend import database
from ml.feature_engineering import FEATURES, row_for_timestamp

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "dataset/processed/hourly_consumption.csv"
MODEL = ROOT / "models/model_pipeline.joblib"
METRICS = ROOT / "models/model_metrics.json"
app = FastAPI(title="EcoTrack AI", version="1.0.0",
              description="Household energy analytics and ML forecasts.")
logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"),
                    format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("ecotrack")
configured_origins = [x.strip() for x in os.getenv("CORS_ORIGINS", "").split(",") if x.strip()]
app.add_middleware(CORSMiddleware, allow_origins=configured_origins,
                   allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
database.initialize()
_model_cache = None
_model_mtime = None
_training_lock = threading.Lock()
_training_state = {"status": "idle", "message": "Training has not been requested."}


class PredictInput(BaseModel):
    hours: int = Field(default=24, ge=1, le=168)


class BatchInput(BaseModel):
    rows: list[dict[str, float]] = Field(min_length=1, max_length=500)


class SettingsInput(BaseModel):
    tariff: float = Field(ge=0, le=1000)


class SimulationInput(BaseModel):
    kwh: float = Field(gt=0, le=10000)
    reduction_percent: float = Field(ge=0, le=100)


def hourly_data():
    if not DATA.exists():
        raise HTTPException(503, "Hourly dataset not found. Run python -m ml.preprocess.")
    try:
        return pd.read_csv(DATA, parse_dates=["timestamp"])
    except Exception as exc:
        logger.exception("Could not read processed hourly dataset")
        raise HTTPException(500, "Processed data could not be read. Re-run python -m ml.preprocess.") from exc


def load_model():
    global _model_cache, _model_mtime
    if not MODEL.exists():
        raise HTTPException(503, "Trained model is missing. Run python -m ml.train or use Model Lab → Train model.")
    mtime = MODEL.stat().st_mtime
    if _model_cache is None or _model_mtime != mtime:
        try:
            _model_cache = joblib.load(MODEL)
            _model_mtime = mtime
            logger.info("Loaded trained model artifact: %s", MODEL)
        except Exception as exc:
            logger.exception("Could not load trained model")
            raise HTTPException(500, "Saved model could not be loaded. Retrain it from Model Lab.") from exc
    return _model_cache


def forecast(hours, persist=True):
    model = load_model()
    df = hourly_data()
    series = df.set_index("timestamp")["Global_active_power"].astype(float).asfreq("h")
    last_observed = series.last_valid_index()
    if last_observed is None:
        raise HTTPException(503, "No measured target observations are available.")
    series = series.loc[:last_observed]
    next_time = series.index[-1] + pd.Timedelta(hours=1)
    results = []
    for step in range(hours):
        at = next_time + pd.Timedelta(hours=step)
        features = row_for_timestamp(at, series)
        value = max(0.0, float(model.predict(features)[0]))
        series.loc[at] = value
        results.append({"timestamp": at.isoformat(), "power_kw": value, "energy_kwh": value})
        if persist:
            database.save_prediction(at.isoformat(), value)
    return results


@app.get("/health")
def health():
    return {"status": "ok", "model_loaded": MODEL.exists() and METRICS.exists(),
            "dataset_available": DATA.exists(),
            "dataset_path": str(DATA.relative_to(ROOT)),
            "model_path": str(MODEL.relative_to(ROOT))}


@app.get("/analytics/overview")
def overview():
    d = hourly_data().dropna(subset=["Global_active_power"])
    y = d["Global_active_power"]
    last = d.iloc[-1]
    return {"observations": len(d), "start": d.timestamp.min().isoformat(),
            "end": d.timestamp.max().isoformat(), "latest_kw": float(last.Global_active_power),
            "mean_kw": float(y.mean()), "peak_kw": float(y.max()),
            "estimated_hourly_cost": float(y.mean() * database.get_tariff()),
            "tariff": database.get_tariff()}


@app.get("/analytics/hourly")
def hourly(days: int = Query(default=14, ge=1, le=1460)):
    d = hourly_data().dropna(subset=["Global_active_power"])
    d = d.tail(24 * days)
    return [{"timestamp": r.timestamp.isoformat(),
             "power_kw": float(r.Global_active_power),
             "reactive_power_kw": None if pd.isna(r.Global_reactive_power) else float(r.Global_reactive_power),
             "voltage": None if pd.isna(r.Voltage) else float(r.Voltage),
             "intensity": None if pd.isna(r.Global_intensity) else float(r.Global_intensity),
             "sub_metering_1": None if pd.isna(r.Sub_metering_1) else float(r.Sub_metering_1),
             "sub_metering_2": None if pd.isna(r.Sub_metering_2) else float(r.Sub_metering_2),
             "sub_metering_3": None if pd.isna(r.Sub_metering_3) else float(r.Sub_metering_3)}
            for r in d.itertuples()]


@app.get("/analytics/consumption")
def consumption(days: int = Query(default=14, ge=1, le=1460)):
    frame = hourly_data().dropna(subset=["Global_active_power"]).tail(24 * days)
    return [{"timestamp": r.timestamp.isoformat(), "power_kw": float(r.Global_active_power)}
            for r in frame.itertuples()]


@app.get("/analytics/summary")
def summary():
    target = hourly_data().Global_active_power.dropna()
    return {"count": int(target.count()), "mean_kw": float(target.mean()),
            "median_kw": float(target.median()), "std_kw": float(target.std()),
            "min_kw": float(target.min()), "max_kw": float(target.max()),
            "q95_kw": float(target.quantile(.95))}


@app.get("/analytics/daily")
def daily(days: int = Query(default=90, ge=1, le=1460)):
    d = hourly_data().set_index("timestamp").Global_active_power.resample("D").mean().dropna().tail(days)
    return [{"date": str(k.date()), "power_kw": float(v)} for k, v in d.items()]


@app.get("/analytics/monthly")
def monthly():
    d = hourly_data().set_index("timestamp").Global_active_power.resample("MS").mean().dropna()
    return [{"month": str(k.date()), "power_kw": float(v)} for k, v in d.items()]


@app.get("/analytics/patterns")
def patterns():
    d = hourly_data().dropna(subset=["Global_active_power"]).copy()
    d["timestamp"] = pd.to_datetime(d.timestamp)
    d["hour"] = d.timestamp.dt.hour
    d["dayofweek"] = d.timestamp.dt.dayofweek
    return {"by_hour": d.groupby("hour").Global_active_power.mean().round(4).to_dict(),
            "by_weekday": d.groupby("dayofweek").Global_active_power.mean().round(4).to_dict()}


@app.get("/analytics/anomalies")
def anomalies():
    d = hourly_data().dropna(subset=["Global_active_power"]).tail(24 * 30).copy()
    mean, sd = d.Global_active_power.mean(), d.Global_active_power.std()
    d["deviation"] = (d.Global_active_power - mean) / max(sd, 1e-9)
    out = d[d.deviation.abs() >= 2.5].tail(100)
    return [{"timestamp": r.timestamp.isoformat(), "observed_kw": float(r.Global_active_power),
             "deviation_sigma": float(r.deviation),
             "severity": "high" if abs(r.deviation) >= 3.5 else "medium",
             "explanation": "Unusual reading relative to the recent 30-day mean; investigate context."}
            for r in out.itertuples()]


@app.get("/anomalies")
def anomaly_alias():
    return anomalies()


@app.post("/anomalies/detect")
def detect_anomalies():
    values = anomalies()
    return {"method": "30-day z-score", "threshold_sigma": 2.5,
            "count": len(values), "anomalies": values}


@app.post("/predict/hourly")
def predict_hourly(body: PredictInput):
    return forecast(1)[0]


@app.post("/predict/next-day")
def predict_next_day(body: PredictInput = PredictInput(hours=24)):
    values = forecast(body.hours)
    return {"forecast": values, "total_energy_kwh": sum(x["energy_kwh"] for x in values),
            "generated_at": pd.Timestamp.now().isoformat(), "horizon_hours": body.hours}


@app.get("/forecast")
def get_forecast(hours: int = Query(default=24, ge=1, le=168)):
    values = forecast(hours, persist=False)
    return {"forecast": values, "total_energy_kwh": sum(x["energy_kwh"] for x in values),
            "generated_at": pd.Timestamp.now().isoformat(), "horizon_hours": hours}


@app.post("/forecast/generate")
def generate_forecast(body: PredictInput = PredictInput(hours=24)):
    return predict_next_day(body)


@app.post("/predict/batch")
def predict_batch(body: BatchInput):
    if not MODEL.exists():
        raise HTTPException(503, "Trained pipeline not found. Run python -m ml.train.")
    rows = []
    for index, item in enumerate(body.rows):
        missing = set(FEATURES) - set(item)
        extra = set(item) - set(FEATURES)
        if missing or extra:
            raise HTTPException(422, {"row": index, "missing_features": sorted(missing),
                                      "unknown_features": sorted(extra)})
        rows.append({name: item[name] for name in FEATURES})
    model = joblib.load(MODEL)
    values = model.predict(pd.DataFrame(rows, columns=FEATURES))
    return {"count": len(values), "predictions_kw": [max(0.0, float(v)) for v in values]}


@app.get("/predict/history")
def prediction_history():
    return database.history()


@app.get("/model/performance")
def performance():
    if not METRICS.exists():
        raise HTTPException(503, "Train the model to generate measured metrics.")
    return json.loads(METRICS.read_text(encoding="utf-8"))


@app.get("/model/metrics")
def model_metrics_alias():
    return performance()


@app.get("/model/info")
def model_info():
    report = performance()
    return {"selected_model": report["selected_model"],
            "trained_at": pd.Timestamp(METRICS.stat().st_mtime, unit="s").isoformat(),
            "training_rows": report["split_sizes"]["train"],
            "validation_rows": report["split_sizes"]["validation"],
            "test_rows": report["split_sizes"]["test"],
            "test_period": report["test_period"],
            "artifact": MODEL.name, "artifact_bytes": MODEL.stat().st_size}


def _run_training():
    global _model_cache, _model_mtime
    try:
        with _training_lock:
            _training_state.update(status="running",
                                   message="Training with chronological validation and model comparison.")
            from ml.train import train
            result = train()
            _model_cache = None
            _model_mtime = None
            _training_state.update(status="complete", message="Training complete.",
                                   selected_model=result["selected_model"])
            logger.info("Model training completed: %s", result["selected_model"])
    except Exception as exc:
        _training_state.update(status="failed", message=str(exc))
        logger.exception("Model training failed")


@app.post("/model/train", status_code=202)
def start_training(background_tasks: BackgroundTasks):
    if not DATA.exists():
        raise HTTPException(503, "Processed data is missing. Run python -m ml.preprocess first.")
    if _training_state["status"] in {"queued", "running"}:
        raise HTTPException(409, "Model training is already queued or running.")
    _training_state.update(status="queued", message="Model training queued.")
    background_tasks.add_task(_run_training)
    return {"status": "queued", "message": "Training started. Poll /model/training-status for progress."}


@app.get("/model/training-status")
def training_status():
    return dict(_training_state)


@app.get("/model/features")
def features():
    p = ROOT / "models/feature_columns.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else []


@app.get("/model/importance")
def model_importance():
    p = ROOT / "models/feature_importance.json"
    if not p.exists():
        raise HTTPException(503, "Feature importance is unavailable. Train the model first.")
    return json.loads(p.read_text(encoding="utf-8"))


@app.get("/model/diagnostics/{name}")
def model_diagnostics(name: str):
    allowed = {"actual_vs_predicted.png", "residual_diagnostics.png",
               "model_comparison.png", "feature_importance.png"}
    if name not in allowed:
        raise HTTPException(404, "Diagnostic image not found.")
    path = ROOT / "reports" / name
    if not path.exists():
        raise HTTPException(404, "Diagnostic image has not been generated yet. Train the model first.")
    from fastapi.responses import FileResponse
    return FileResponse(path, media_type="image/png")


@app.get("/model/status")
def model_status():
    return {"available": MODEL.exists(), "artifact": str(MODEL.name)}


@app.get("/optimization/recommendations")
def recommendations():
    d = hourly_data().dropna(subset=["Global_active_power"]).copy()
    d["timestamp"] = pd.to_datetime(d.timestamp)
    peak_hour = int(d.groupby(d.timestamp.dt.hour).Global_active_power.mean().idxmax())
    return [{"title": "Review peak-period usage", "detail": f"Historical average power is highest around {peak_hour:02d}:00. Consider shifting flexible loads when practical.", "basis": "Measured hourly averages"},
            {"title": "Track standby consumption", "detail": "Compare overnight readings over several days to identify persistent baseline demand.", "basis": "General efficiency practice"}]


@app.post("/optimization/simulate")
def simulate(payload: SimulationInput):
    kwh = payload.kwh
    reduction = payload.reduction_percent
    tariff = database.get_tariff()
    saved = kwh * reduction / 100
    daily_cost = saved * tariff
    return {"baseline_kwh": kwh, "scenario_kwh": kwh - saved,
            "daily_energy_savings_kwh": saved, "monthly_energy_savings_kwh": saved * 30,
            "yearly_energy_savings_kwh": saved * 365,
            "estimated_savings": daily_cost, "daily_cost_savings": daily_cost,
            "monthly_cost_savings": daily_cost * 30, "yearly_cost_savings": daily_cost * 365,
            "tariff": tariff}


@app.get("/settings")
def get_settings():
    return {"tariff": database.get_tariff()}


@app.put("/settings")
def put_settings(body: SettingsInput):
    database.set_tariff(body.tariff)
    return {"tariff": body.tariff}


@app.get("/reports/export")
def export_report(kind: str = Query(default="hourly", pattern="^(hourly|daily|monthly|anomalies|predictions|metrics)$")):
    if kind == "metrics":
        return performance()
    if kind == "anomalies":
        d = pd.DataFrame(anomalies())
    elif kind == "predictions":
        d = pd.DataFrame(database.history(limit=10000))
    else:
        d = hourly_data()
        if kind == "daily":
            d = d.set_index("timestamp").resample("D").mean(numeric_only=True).dropna(how="all").reset_index()
        elif kind == "monthly":
            d = d.set_index("timestamp").resample("MS").mean(numeric_only=True).dropna(how="all").reset_index()
    stream = io.StringIO()
    d.to_csv(stream, index=False)
    stream.seek(0)
    return StreamingResponse(iter([stream.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f"attachment; filename=ecotrack-{kind}.csv"})
