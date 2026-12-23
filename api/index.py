import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base, SessionLocal, engine, ensure_schema_columns  # noqa: E402
from app.main import app  # noqa: E402
from app.services.seeder import seed_default_boxes  # noqa: E402

# Ensure tables, columns, and default boxes exist on cold start (serverless safe).
try:
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)
    db = SessionLocal()
    try:
        seed_default_boxes(db)
    finally:
        db.close()
except Exception:
    # Lifespan or first request will retry; avoid crashing module import if DB is briefly waking up.
    pass

__all__ = ["app"]
