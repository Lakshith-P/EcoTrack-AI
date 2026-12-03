# Project documentation

## Problem and users

Households often see monthly billing totals without a view of when demand rises. EcoTrack presents hourly household active power history, a one-day recursive forecast, simple cost scenarios and unusual-reading flags. It is an educational decision-support demonstration for residents and students.

## Data and target

Source: UCI Individual Household Electric Power Consumption (DOI 10.24432/C58K54). It contains minute readings for one household in France, December 2006 to November 2010. The target is hourly mean Global_active_power in kW. For each one-hour aggregation interval, mean kW corresponds numerically to estimated kWh. The raw file is semicolon-delimited and uses ? for missing data. It is not a representative sample of all homes. Sub-metering fields cover named channels only and are not a complete end-use decomposition.

## Architecture

Preprocessing and modeling live in ml/. The persisted sklearn Pipeline holds median imputation and the selected estimator. FastAPI loads that artifact for inference and reads the processed observations for analytics; SQLite stores user tariff settings and forecast history. React + Vite calls the local API and renders measured series, forecast, estimates and settings. No external AI or paid service is required.

## Reproducibility

Use the commands in README.md from the project root. The raw dataset stays unchanged. Training uses a fixed seed, chronological 70/15/15 split and TimeSeriesSplit. Validation MAE selects from the measured candidates. A bounded RandomizedSearchCV tunes HistGradientBoosting on training observations. The final chosen pipeline is refit on train plus validation; test metrics are computed after selection. Inspect models/model_metrics.json after running training. No metric is prefilled.

## Limitations and responsible interpretation

The dataset is old and belongs to one French home. It has no weather, occupancy, tariff schedules or appliance-level ground truth. A forecast is not a guarantee or bill estimate. An anomaly only denotes an unusual reading and cannot identify a fault or theft. Tariffs are user-entered. Local deployment keeps usage data on the machine.

## CA4 checklist coverage

The notebook sequence documents project framing, data checks, exploration, feature engineering, chronological partitioning, multiple regression algorithms, ensemble comparison, temporal CV, hyperparameter search, feature analysis, residual analysis and saved-pipeline reload. Real numerical conclusions and final interpretation should be completed after the user's local training run.
