"""SQLAlchemy engine and session configuration for PostgreSQL."""

from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


def normalize_database_url(database_url: str) -> str:
    """Select psycopg 3 for supported PostgreSQL URL forms."""
    if database_url.startswith("postgres://"):
        return "postgresql+psycopg://" + database_url[len("postgres://") :]
    if database_url.startswith("postgresql://"):
        return "postgresql+psycopg://" + database_url[len("postgresql://") :]
    return database_url


def build_engine(database_url: str, **engine_options):
    """Build a PostgreSQL SQLAlchemy engine with Supabase SSL defaults."""
    parsed_url = make_url(normalize_database_url(database_url))
    if parsed_url.get_backend_name() != "postgresql":
        raise ValueError("DATABASE_URL must use PostgreSQL")

    host = parsed_url.host or ""
    is_supabase = host.endswith(".supabase.co") or host.endswith(".pooler.supabase.com")
    if is_supabase:
        sslmode = parsed_url.query.get("sslmode")
        if sslmode not in {"require", "verify-ca", "verify-full"}:
            parsed_url = parsed_url.set(query={**parsed_url.query, "sslmode": "require"})
    return create_engine(parsed_url, pool_pre_ping=True, **engine_options)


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


def verify_postgresql_schema(target_engine: Engine = engine) -> None:
    """Fail fast when the application starts before its Alembic schema is applied."""
    if target_engine.dialect.name != "postgresql":
        raise RuntimeError("PostgreSQL schema verification requires a PostgreSQL engine")
    with target_engine.connect() as connection:
        if not inspect(connection).has_table("alembic_version"):
            raise RuntimeError("PostgreSQL schema is not initialized; run 'alembic upgrade head'")
        revision = connection.scalar(text("SELECT version_num FROM alembic_version"))
    from alembic.script import ScriptDirectory

    migrations_path = Path(__file__).resolve().parents[1] / "migrations"
    expected_heads = ScriptDirectory(str(migrations_path)).get_heads()
    if revision not in expected_heads:
        raise RuntimeError(
            f"PostgreSQL schema revision is {revision!r}; expected one of {expected_heads!r}. "
            "Run 'alembic upgrade head' before starting the application."
        )
