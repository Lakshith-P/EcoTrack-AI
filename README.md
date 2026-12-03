# EcoTrack AI

An educational household electricity forecasting and optimization app using the UCI Individual Household Electric Power Consumption dataset. EcoTrack predicts hourly mean active power (kW); over one-hour intervals that is numerically equal to estimated kWh. Sub-meter channels are measurements, not a complete appliance breakdown.

## Run on Windows

From the extracted project root in PowerShell:

    py -3.12 -m venv .venv
    .\.venv\Scripts\Activate.ps1
    python -m pip install --upgrade pip
    pip install -r backend\requirements.txt
    python -m uvicorn backend.app:app --reload --host 127.0.0.1 --port 8000

The archive includes processed hourly data and the trained model, so you can start the API without retraining. To reproduce training, run these from the project root before starting the API:

    python -m ml.preprocess
    python -m ml.train

In a second PowerShell terminal:

    cd frontend
    npm.cmd install
    npm.cmd run dev

For the automated checks after installation, use a third terminal from the project root for pytest, then switch to frontend for the production build:

    python -m pytest
    cd frontend
    npm.cmd run build

Open http://localhost:5173; API docs are at http://127.0.0.1:8000/docs. Raw data is included at dataset/raw/household_power_consumption.txt.

## Method

The semicolon-delimited UCI data uses ? for missing values. ml.preprocess parses timestamps, reports quality, sorts, and aggregates measured active power into hourly means. ml.train creates strictly past-only lag and rolling features, performs chronological train/validation/test evaluation, TimeSeriesSplit CV and bounded randomized search. Candidates include persistence, Linear Regression, HistGradientBoosting, Random Forest, AdaBoost, Gradient Boosting, Voting and Stacking. Selection uses validation MAE; test is reserved for final evaluation. The fitted imputation plus estimator pipeline is persisted as models/model_pipeline.joblib and loaded by the API.

The API loads the included model and never retrains per request. Recursive multi-hour forecasts can drift, so treat them as decision support rather than a bill guarantee. The source covers one French household from 2006–2010 and may not represent another home or current appliance mix. Anomalies are unusual readings, not proof of a fault or theft.

## Endpoints

GET /health, /analytics/overview, /analytics/hourly, /analytics/daily, /analytics/monthly, /analytics/patterns, /analytics/anomalies, /model/performance, /model/features, /model/status, /predict/history, /optimization/recommendations, /settings; POST /predict/hourly, /predict/next-day, /predict/batch, /optimization/simulate; PUT /settings; GET /reports/export (CSV).

Three notebooks accompany the reproducible pipeline. The included artifacts were generated from the bundled UCI data. The current selected model is the Stacking Regressor (validation MAE 0.3640 kW); on the untouched chronological test split it achieved MAE 0.3142 kW, RMSE 0.4615 kW, and R² 0.5761. These metrics describe this one historical household and should not be presented as universal accuracy. The CA4 report requires learners to interpret the outputs and explain decisions in viva.

Dataset citation: Hebrail, G. and Berard, A. (2006), Individual Household Electric Power Consumption, UCI Machine Learning Repository, DOI: 10.24432/C58K54.
