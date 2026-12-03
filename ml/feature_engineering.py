"""Leakage-safe, past-only time and consumption features."""
import pandas as pd
import numpy as np

LAGS = [1, 2, 3, 24, 48, 168]
ROLLS = [3, 6, 12, 24, 168]
FEATURES = ["hour", "day", "dayofweek", "month", "year", "is_weekend",
            "lag_1", "lag_2", "lag_3", "lag_24", "lag_48", "lag_168",
            "roll_3", "roll_6", "roll_12", "roll_24", "roll_168"]


def make_features(hourly):
    frame = hourly.copy()
    frame["timestamp"] = pd.to_datetime(frame["timestamp"])
    frame = frame.sort_values("timestamp").set_index("timestamp").asfreq("h")
    y = frame["Global_active_power"].astype(float)
    X = pd.DataFrame(index=frame.index)
    X["hour"] = X.index.hour
    X["day"] = X.index.day
    X["dayofweek"] = X.index.day_of_week
    X["month"] = X.index.month
    X["year"] = X.index.year
    X["is_weekend"] = (X.index.day_of_week >= 5).astype(int)
    for lag in LAGS:
        X[f"lag_{lag}"] = y.shift(lag)
    shifted = y.shift(1)
    for window in ROLLS:
        X[f"roll_{window}"] = shifted.rolling(window, min_periods=window).mean()
    valid = X.notna().all(axis=1) & y.notna()
    return X.loc[valid, FEATURES], y.loc[valid]


def row_for_timestamp(timestamp, history):
    """Build one inference row from timestamp and a timestamp-indexed target series."""
    t = pd.Timestamp(timestamp)
    values = history.sort_index()
    row = {"hour": t.hour, "day": t.day, "dayofweek": t.day_of_week,
           "month": t.month, "year": t.year, "is_weekend": int(t.day_of_week >= 5)}
    for lag in LAGS:
        row[f"lag_{lag}"] = float(values.iloc[-lag])
    for window in ROLLS:
        recent = values.iloc[-window:]
        row[f"roll_{window}"] = float(recent.mean()) if recent.notna().all() else np.nan
    return pd.DataFrame([row], columns=FEATURES)
