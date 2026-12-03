# EcoTrack AI — CA4 project report

## Abstract and problem
Describe the household electricity insight problem, users, regression target and project approval.

## Dataset and data quality
Source: UCI Individual Household Electric Power Consumption. Report actual source fields, time span, rows before/after cleaning, missing values, duplicate timestamps and limitations from dataset/processed/data_quality.json.

## EDA and preprocessing
Insert notebook plots and explain each. Explain timestamp conversion, invalid readings, hourly mean aggregation, excluded gaps, feature creation and leakage prevention.

## Experimental design
Describe chronological train/validation/test proportions and fixed random state. Include baseline and every model's actual validation metrics. Explain temporal cross-validation and randomized hyperparameter search.

## Model comparison and selection
The bundled chronological validation run selected Stacking Regressor (MAE 0.3640 kW, RMSE 0.5337 kW, R² 0.6420). It narrowly outperformed HistGradientBoosting (MAE 0.3677 kW) and Voting Regressor (MAE 0.3719 kW). AdaBoost performed poorly on this feature set (MAE 0.7978 kW). The complete comparison is in models/model_metrics.json. Pairwise validation residual correlations are also recorded there; high correlation indicates that model diversity did not eliminate shared errors.

## Final evaluation and error analysis
Held-out test performance was MAE 0.3142 kW, RMSE 0.4615 kW, R² 0.5761 for 4,899 hourly examples from 2010-04-14 through 2010-11-26. Three-fold training-only temporal CV MAE was 0.3763 ± 0.0456 kW. Review reports/test_predictions.csv and reports/residual_diagnostics.png for actual residual findings and high-error examples; do not infer causes from feature importance.

## Explainability
Report relevant feature importance or permutation importance from actual model outputs. Feature importance indicates predictive association, not causation.

## Saved pipeline and application
Document model_pipeline.joblib, API and frontend integration. Demonstrate a successful local prediction and explain the request/response.

## Results, ethics, limitations and future work
Discuss one-home historical coverage, tariff assumptions, privacy, anomaly language and improvements such as more diverse smart-meter data, weather/context features and validated prediction intervals.

## References
Hebrail, G. and Berard, A. (2006). Individual Household Electric Power Consumption. UCI Machine Learning Repository. DOI: 10.24432/C58K54.
