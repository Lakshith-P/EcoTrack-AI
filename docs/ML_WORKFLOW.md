# Machine learning workflow

1. Run ml.preprocess: parse UCI date/time, convert numeric columns, count missing readings and duplicate timestamps, sort chronologically and resample active power to hourly mean.
2. Run ml.train: create calendar features and past-only lags at 1, 2, 3, 24, 48 and 168 hours plus prior-window means at 3, 6, 12, 24 and 168 hours. Rows with unavailable history are removed.
3. Split chronologically into 70% training, 15% validation and 15% final test. Model comparisons use validation only. TimeSeriesSplit avoids shuffling temporal observations.
4. Compare persistence, linear regression, HistGradientBoosting, Random Forest, Extra Trees, AdaBoost, Gradient Boosting, Voting and Stacking. Tune a bounded HistGradientBoosting search using training-only temporal CV. The lowest validation MAE selects the final candidate.
5. Refit the selected pipeline on training plus validation data. Evaluate once on the held-out test set with MAE, RMSE and R-squared. Test output includes a prediction CSV and chart. CV fold metrics, comparison metrics, split sizes and tuned parameters are saved in models/model_metrics.json.
6. Save the preprocessing-plus-regressor sklearn Pipeline to model_pipeline.joblib. Reloaded by the API without retraining. The model feature vector comes from the same ml.feature_engineering functions used by the training workflow.

## Included run

The bundled run selected Stacking Regressor by validation MAE: 0.3640 kW (validation RMSE 0.5337 kW, R² 0.6420). Held-out test metrics were MAE 0.3142 kW, RMSE 0.4615 kW and R² 0.5761. Three-fold train-only temporal CV MAE was 0.3763 ± 0.0456 kW. The persisted metrics file contains the full candidate table, parameters, split sizes and residual-correlation matrix. Scores are specific to this time split and household.

Feature importance should be interpreted as predictive association, not cause. The dataset has no external covariates, and recursive forecasts feed predictions back as future lags, which compounds error over a day.
