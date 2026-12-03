"""Create a clean source archive without environments or generated artifacts."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "EcoTrack-AI-complete.zip"
SKIP_DIRS = {".venv", "node_modules", "__pycache__", ".pytest_cache", ".git",
             "_write_access_check", "dist"}
SKIP_FILES = {"ecotrack.sqlite3", DEST.name}

with ZipFile(DEST, "w", compression=ZIP_DEFLATED, compresslevel=6) as archive:
    for path in ROOT.rglob("*"):
        if not path.is_file() or path.name in SKIP_FILES:
            continue
        relative = path.relative_to(ROOT)
        if any(part in SKIP_DIRS for part in relative.parts):
            continue
        if path.suffix in {".pyc", ".pyo"}:
            continue
        archive.write(path, Path(ROOT.name) / relative)

print(f"Created {DEST} ({DEST.stat().st_size:,} bytes)")
