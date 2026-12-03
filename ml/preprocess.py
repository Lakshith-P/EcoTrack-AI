"""Reproducible cleaning and hourly aggregation for the UCI household dataset."""
from pathlib import Path
import json
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "dataset" / "raw" / "household_power_consumption.txt"
OUT = ROOT / "dataset" / "processed"
COLUMNS = ["Date", "Time", "Global_active_power", "Global_reactive_power",
           "Voltage", "Global_intensity", "Sub_metering_1",
           "Sub_metering_2", "Sub_metering_3"]


def load_raw(path=RAW):
    df = pd.read_csv(path, sep=";", na_values="?", dtype=str, low_memory=False)
    if list(df.columns) != COLUMNS:
        raise ValueError(f"Unexpected dataset columns: {list(df.columns)}")
    df["timestamp"] = pd.to_datetime(df["Date"] + " " + df["Time"],
                                     format="%d/%m/%Y %H:%M:%S", errors="coerce")
    for col in COLUMNS[2:]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    df = df.dropna(subset=["timestamp"]).sort_values("timestamp")
    return df


def preprocess(path=RAW):
    df = load_raw(path)
    quality = {"rows_raw": int(sum(1 for _ in open(path, encoding="utf-8", errors="replace")) - 1),
               "rows_valid_timestamp": int(len(df)),
               "missing_by_column": {k: int(v) for k, v in df.isna().sum().items()},
               "duplicate_timestamps": int(df["timestamp"].duplicated().sum()),
               "start": str(df.timestamp.min()), "end": str(df.timestamp.max())}
    df.loc[df.Global_active_power < 0, "Global_active_power"] = pd.NA
    hourly = df.set_index("timestamp")[COLUMNS[2:]].resample("h").mean()
    hourly.index.name = "timestamp"
    OUT.mkdir(parents=True, exist_ok=True)
    hourly.reset_index().to_csv(OUT / "hourly_consumption.csv", index=False)
    (OUT / "data_quality.json").write_text(json.dumps(quality, indent=2), encoding="utf-8")
    print(f"Wrote {len(hourly):,} hourly buckets to {OUT / 'hourly_consumption.csv'}")
    print(json.dumps(quality, indent=2))
    return hourly


if __name__ == "__main__":
    preprocess()
