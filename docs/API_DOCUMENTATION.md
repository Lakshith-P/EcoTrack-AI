# API reference

Run from repository root after preprocessing and model training: python -m uvicorn backend.app:app --reload --host 127.0.0.1 --port 8000. Open /docs for interactive OpenAPI documentation.

* GET /health — service, model artifact and processed data availability.
* GET /analytics/overview, /analytics/hourly, /analytics/daily, /analytics/monthly, /analytics/patterns — measured data summaries.
* GET /analytics/anomalies — recent readings at least 2.5 standard deviations from the 30-day mean.
* POST /predict/hourly — one recursively generated next-hour prediction.
* POST /predict/next-day — 24 hourly predictions and their estimated kWh sum.
* POST /predict/batch — infer 1–500 rows containing all feature names returned by GET /model/features. Unknown or missing fields return HTTP 422.
* GET /predict/history — recent prediction history from SQLite.
* GET /model/performance, /model/features, /model/status — generated metrics, feature names and artifact state.
* GET /optimization/recommendations, POST /optimization/simulate — measured peak-hour context and editable savings scenario.
* GET /settings, PUT /settings — persisted electricity tariff (currency units per kWh).
* GET /reports/export — processed hourly data as CSV.

Inputs are validated by Pydantic. Missing data or model artifacts return HTTP 503 with setup guidance. The API accepts local Vite origins on port 5173.
