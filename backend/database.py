"""SQLite storage for user settings and prediction history (stdlib only)."""
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "ecotrack.sqlite3"


def connect():
    connection = sqlite3.connect(DB_PATH, timeout=15)
    connection.row_factory = sqlite3.Row
    return connection


def initialize():
    with connect() as c:
        c.execute("CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1), tariff REAL NOT NULL)")
        c.execute("INSERT OR IGNORE INTO settings(id,tariff) VALUES(1,0.25)")
        c.execute("""CREATE TABLE IF NOT EXISTS predictions
            (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL,
             forecast_at TEXT NOT NULL, power_kw REAL NOT NULL)""")


def get_tariff():
    with connect() as c:
        return float(c.execute("SELECT tariff FROM settings WHERE id=1").fetchone()["tariff"])


def set_tariff(value):
    with connect() as c:
        c.execute("UPDATE settings SET tariff=?", (value,))


def save_prediction(forecast_at, power_kw):
    with connect() as c:
        c.execute("INSERT INTO predictions(created_at,forecast_at,power_kw) VALUES(datetime('now'),?,?)",
                  (forecast_at, power_kw))


def history(limit=100):
    with connect() as c:
        rows = c.execute("SELECT * FROM predictions ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows]
