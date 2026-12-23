"""Launch an isolated FastAPI server backed by backend/e2e_test.db for Playwright E2E."""
import os
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_ROOT))

os.environ["ALLOWED_ORIGINS_STR"] = "http://127.0.0.1:5174,http://localhost:5174"
os.environ["APP_DEBUG"] = "true"
os.environ["APP_ENV"] = "development"
os.environ["RBAC_SEED_ON_STARTUP"] = "false"
os.environ["LOOKUPS_SEED_ON_STARTUP"] = "false"
os.environ["SUPER_ADMIN_SEED_ON_STARTUP"] = "false"
os.environ.setdefault("JWT_SECRET_KEY", "e2e-test-secret-key-at-least-32-chars-long")

from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
import uvicorn  # noqa: E402

from scripts.seed_e2e_db import DB_PATH, main as seed_main  # noqa: E402

# Seed a fresh isolated database on every E2E launch
seed_main()

from app.core.rate_limit import limiter  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402

sqlite_engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})
E2ESessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=sqlite_engine)


def _override_get_db():
    db = E2ESessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = _override_get_db
limiter.enabled = False

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8001, log_level="warning")
