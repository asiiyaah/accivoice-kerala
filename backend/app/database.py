"""SQLAlchemy engine, session dependency, and database initialization."""

from collections.abc import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


def normalize_database_url(database_url: str) -> str:
    """Select psycopg 3 for Render's standard PostgreSQL URL forms."""
    if database_url.startswith("postgres://"):
        return "postgresql+psycopg://" + database_url[len("postgres://") :]
    if database_url.startswith("postgresql://"):
        return "postgresql+psycopg://" + database_url[len("postgresql://") :]
    return database_url


def build_engine(database_url: str):
    """Build a SQLAlchemy engine with backend-specific connection options."""
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    return create_engine(normalize_database_url(database_url), connect_args=connect_args, pool_pre_ping=True)


engine = build_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db(target_engine: Engine = engine) -> None:
    # Import models before create_all so their tables are registered on Base.
    from app.models import incident  # noqa: F401

    Base.metadata.create_all(bind=target_engine)
    # create_all does not add new columns to an existing prototype database.
    if "reporter_id" not in {column["name"] for column in inspect(target_engine).get_columns("incidents")}:
        with target_engine.begin() as connection:
            connection.execute(text("ALTER TABLE incidents ADD COLUMN reporter_id INTEGER REFERENCES users(id)"))
