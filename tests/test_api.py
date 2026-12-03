import pandas as pd
from ml.feature_engineering import make_features, row_for_timestamp


def test_feature_windows_use_only_prior_values():
    dates = pd.date_range("2024-01-01", periods=220, freq="h")
    frame = pd.DataFrame({"timestamp": dates, "Global_active_power": range(220)})
    X, y = make_features(frame)
    assert X.iloc[0]["lag_1"] == 167
    assert X.iloc[0]["lag_24"] == 144
    assert X.iloc[0]["roll_3"] == (165 + 166 + 167) / 3
    assert y.iloc[0] == 168


def test_inference_features_match_last_history_window():
    dates = pd.date_range("2024-01-01", periods=200, freq="h")
    history = pd.Series(range(200), index=dates, dtype=float)
    row = row_for_timestamp(dates[-1] + pd.Timedelta(hours=1), history).iloc[0]
    assert row["lag_1"] == 199
    assert row["lag_24"] == 176
    assert row["roll_3"] == 198
