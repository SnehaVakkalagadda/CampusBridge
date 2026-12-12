from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "campusbridge.db"
SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"

# NullPool prevents stale unlinked SQLite file descriptors if init_db.py --reset runs while uvicorn is open
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=NullPool,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
