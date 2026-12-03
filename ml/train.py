"""Chronological model comparison, CV, tuning, diagnostics and persistence."""
from pathlib import Path
import json
import warnings
import numpy as np
import pandas as pd
import joblib
from sklearn.base import clone
from sklearn.base import BaseEstimator, RegressorMixin
from sklearn.ensemble import (RandomForestRegressor, ExtraTreesRegressor,
    AdaBoostRegressor, GradientBoostingRegressor, HistGradientBoostingRegressor,
    VotingRegressor, StackingRegressor)
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import TimeSeriesSplit, RandomizedSearchCV
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeRegressor
from sklearn.inspection import permutation_importance
from ml.feature_engineering import FEATURES, make_features

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "dataset/processed/hourly_consumption.csv"
MODELS = ROOT / "models"
REPORTS = ROOT / "reports"
SEED = 42


class PreviousHourRegressor(BaseEstimator, RegressorMixin):
    """Persistence baseline whose output is the explicit previous-hour feature."""
    def fit(self, X, y):
        self.is_fitted_ = True
        return self

    def predict(self, X):
        # SimpleImputer in the shared pipeline emits a NumPy array. Features are
        # ordered by ml.feature_engineering.FEATURES; lag_1 is column index 6.
        if isinstance(X, pd.DataFrame):
            return np.asarray(X["lag_1"], dtype=float)
        return np.asarray(X, dtype=float)[:, 6]


def metric(y, pred):
    return {"mae": float(mean_absolute_error(y, pred)),
            "rmse": float(np.sqrt(mean_squared_error(y, pred))),
            "r2": float(r2_score(y, pred))}


def build_candidates():
    rf = RandomForestRegressor(n_estimators=100, min_samples_leaf=2, max_features=.8,
                               n_jobs=-1, random_state=SEED)
    gb = GradientBoostingRegressor(n_estimators=100, max_depth=2, random_state=SEED)
    ada = AdaBoostRegressor(estimator=DecisionTreeRegressor(max_depth=4),
                            n_estimators=60, random_state=SEED)
    hist = HistGradientBoostingRegressor(max_iter=120, l2_regularization=1.0,
                                         random_state=SEED)
    extra = ExtraTreesRegressor(n_estimators=100, min_samples_leaf=2, max_features=.8,
                                n_jobs=-1, random_state=SEED)
    voters = [("rf", clone(rf)), ("gb", clone(gb)), ("hist", clone(hist))]
    return {
        "Persistence (previous hour)": PreviousHourRegressor(),
        "Linear Regression": LinearRegression(),
        "HistGradientBoosting": hist,
        "Random Forest": rf,
        "Extra Trees": extra,
        "AdaBoost": ada,
        "Gradient Boosting": gb,
        "Voting Regressor": VotingRegressor(voters, n_jobs=-1),
        "Stacking Regressor": StackingRegressor(voters, final_estimator=LinearRegression(),
                                                  cv=3, n_jobs=-1)
    }


def pipeline(model):
    return Pipeline([("imputer", SimpleImputer(strategy="median")), ("model", model)])


def train():
    if not DATA.exists():
        raise FileNotFoundError("Run python -m ml.preprocess first.")
    hourly = pd.read_csv(DATA, parse_dates=["timestamp"])
    X, y = make_features(hourly)
    n = len(X)
    a, b = int(n * .70), int(n * .85)
    X_train, y_train = X.iloc[:a], y.iloc[:a]
    X_val, y_val = X.iloc[a:b], y.iloc[a:b]
    X_test, y_test = X.iloc[b:], y.iloc[b:]

    scores = {}
    validation_predictions = {}
    candidates = build_candidates()
    for name, estimator in candidates.items():
        fitted = pipeline(estimator).fit(X_train, y_train)
        pred = fitted.predict(X_val)
        validation_predictions[name] = pred
        scores[name] = metric(y_val, pred)
        print(f"{name}: validation MAE={scores[name]['mae']:.4f}")

    # Tune the leading practical tree ensemble with temporal CV; never expose test data.
    search_pipe = pipeline(HistGradientBoostingRegressor(random_state=SEED))
    search = RandomizedSearchCV(
        search_pipe,
        {"model__max_iter": [80, 120, 180], "model__learning_rate": [.04, .08, .12],
         "model__max_leaf_nodes": [15, 31], "model__l2_regularization": [0., 1., 4.]},
        n_iter=6, scoring="neg_mean_absolute_error",
        cv=TimeSeriesSplit(n_splits=3), random_state=SEED, n_jobs=-1, refit=True)
    search.fit(X_train, y_train)
    validation_predictions["Tuned HistGradientBoosting"] = search.best_estimator_.predict(X_val)
    scores["Tuned HistGradientBoosting"] = metric(y_val, validation_predictions["Tuned HistGradientBoosting"])

    selected_name = min(scores, key=lambda name: scores[name]["mae"])
    final_estimator = search.best_estimator_ if selected_name == "Tuned HistGradientBoosting" else pipeline(
        clone(candidates[selected_name]))
    # Refit selected pipeline on train + validation; test remains untouched.
    X_fit, y_fit = X.iloc[:b], y.iloc[:b]
    final_estimator.fit(X_fit, y_fit)
    test = metric(y_test, final_estimator.predict(X_test))
    cv = cross_validate_selected(final_estimator, X_train, y_train)
    # Error correlation and permutation importance are descriptive diagnostics; neither
    # changes selection, which was already made from validation MAE.
    error_frame = pd.DataFrame({k: y_val.to_numpy() - np.asarray(v)
                                for k, v in validation_predictions.items()})
    error_corr = error_frame.corr().round(4).fillna(0).to_dict()
    importance_model = search.best_estimator_ if selected_name == "Tuned HistGradientBoosting" else pipeline(
        clone(candidates[selected_name])).fit(X_train, y_train)
    perm = permutation_importance(importance_model, X_val, y_val,
                                  scoring="neg_mean_absolute_error", n_repeats=3,
                                  random_state=SEED, n_jobs=-1)
    importance = sorted([{"feature": name, "importance_mean": float(mean),
                          "importance_std": float(std)}
                         for name, mean, std in zip(FEATURES, perm.importances_mean, perm.importances_std)],
                        key=lambda x: x["importance_mean"], reverse=True)
    MODELS.mkdir(exist_ok=True)
    REPORTS.mkdir(exist_ok=True)
    joblib.dump(final_estimator, MODELS / "model_pipeline.joblib")
    # Backwards-compatible expected model artifact name.
    joblib.dump(final_estimator, MODELS / "energy_model.joblib")
    (MODELS / "feature_columns.json").write_text(json.dumps(FEATURES, indent=2))
    (MODELS / "feature_importance.json").write_text(json.dumps(importance, indent=2))
    result = {"selected_model": selected_name, "validation": scores,
              "test": test, "cross_validation": cv,
              "best_parameters": search.best_params_,
              "validation_error_correlation": error_corr,
              "split_sizes": {"train": len(X_train), "validation": len(X_val), "test": len(X_test)},
              "test_period": [str(y_test.index.min()), str(y_test.index.max())]}
    (MODELS / "model_metrics.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    actual = y_test.iloc[-500:]
    predicted = pd.Series(final_estimator.predict(X_test.iloc[-500:]), index=actual.index)
    pd.DataFrame({"actual_kw": actual, "predicted_kw": predicted,
                  "residual_kw": actual - predicted}).to_csv(REPORTS / "test_predictions.csv")
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        fig, ax = plt.subplots(figsize=(11, 4))
        ax.plot(actual.index, actual.values, label="Measured")
        ax.plot(predicted.index, predicted.values, label="Predicted")
        ax.set(title="Held-out test: measured vs predicted hourly active power",
               ylabel="Mean active power (kW)", xlabel="Timestamp")
        ax.legend(); fig.tight_layout(); fig.savefig(REPORTS / "actual_vs_predicted.png", dpi=140)
        plt.close(fig)
        residuals = actual - predicted
        fig, axes = plt.subplots(1, 2, figsize=(10, 4))
        axes[0].scatter(predicted, residuals, s=9, alpha=.45, color="#398b61")
        axes[0].axhline(0, color="#ad6657", linestyle="--")
        axes[0].set(title="Held-out residuals vs prediction", xlabel="Predicted kW", ylabel="Residual kW")
        axes[1].hist(residuals, bins=35, color="#75b58b", edgecolor="white")
        axes[1].set(title="Held-out prediction error", xlabel="Residual kW", ylabel="Hours")
        fig.tight_layout(); fig.savefig(REPORTS / "residual_diagnostics.png", dpi=140)
        plt.close(fig)
        comparison = pd.Series({k: v["mae"] for k, v in scores.items()}).sort_values()
        fig, ax = plt.subplots(figsize=(10, 5))
        comparison.plot(kind="barh", ax=ax, color="#5ca879")
        ax.set(title="Validation model comparison", xlabel="Mean absolute error (kW)", ylabel="Candidate")
        fig.tight_layout(); fig.savefig(REPORTS / "model_comparison.png", dpi=140)
        plt.close(fig)
        imp_frame = pd.DataFrame(importance).head(12).sort_values("importance_mean")
        fig, ax = plt.subplots(figsize=(8, 5))
        ax.barh(imp_frame.feature, imp_frame.importance_mean, color="#6689bb")
        ax.set(title="Permutation importance on validation data", xlabel="Increase in MAE when permuted", ylabel="Feature")
        fig.tight_layout(); fig.savefig(REPORTS / "feature_importance.png", dpi=140)
        plt.close(fig)
    except ImportError:
        warnings.warn("matplotlib unavailable; skipped diagnostic chart")
    print(json.dumps(result, indent=2))
    return result


def cross_validate_selected(model, X, y):
    rows = []
    for tr, va in TimeSeriesSplit(n_splits=3).split(X):
        fitted = clone(model).fit(X.iloc[tr], y.iloc[tr])
        rows.append(metric(y.iloc[va], fitted.predict(X.iloc[va])))
    return {"mae_mean": float(np.mean([x["mae"] for x in rows])),
            "mae_std": float(np.std([x["mae"] for x in rows])), "folds": rows}


if __name__ == "__main__":
    train()
