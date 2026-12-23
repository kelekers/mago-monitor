from collections.abc import Generator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


class Base(DeclarativeBase):
    pass


database_url = settings.normalized_database_url

connect_args: dict[str, object] = {}
if database_url.startswith("sqlite"):
    connect_args["check_same_thread"] = False

engine = create_engine(
    database_url,
    connect_args=connect_args,
    pool_pre_ping=True,
    future=True,
)


@event.listens_for(Engine, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
    if database_url.startswith("sqlite"):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def ensure_schema_columns(target_engine: Engine) -> None:
    """Safely add newly introduced columns on existing SQLite/PostgreSQL databases."""
    inspector = inspect(target_engine)
    if "batches" in inspector.get_table_names():
        existing_cols = {col["name"] for col in inspector.get_columns("batches")}
        if "initial_larvae_gram" not in existing_cols:
            with target_engine.begin() as conn:
                conn.execute(text("ALTER TABLE batches ADD COLUMN initial_larvae_gram FLOAT"))


SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    class_=Session,
)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
