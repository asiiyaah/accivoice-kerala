"""SQLAlchemy engine, session dependency, and database initialization."""

from collections.abc import Generator
import hashlib
from pathlib import Path

from sqlalchemy import MetaData, Table, create_engine, inspect, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.schema import CreateTable
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings
from app.time_utils import utc_now


def normalize_database_url(database_url: str) -> str:
    """Select psycopg 3 for supported PostgreSQL URL forms."""
    if database_url.startswith("postgres://"):
        return "postgresql+psycopg://" + database_url[len("postgres://") :]
    if database_url.startswith("postgresql://"):
        return "postgresql+psycopg://" + database_url[len("postgresql://") :]
    return database_url


def build_engine(database_url: str, **engine_options):
    """Build a SQLAlchemy engine with backend-specific connection options."""
    parsed_url = make_url(normalize_database_url(database_url))
    connect_args = {"check_same_thread": False} if parsed_url.get_backend_name() == "sqlite" else {}
    host = parsed_url.host or ""
    is_supabase = host.endswith(".supabase.co") or host.endswith(".pooler.supabase.com")
    if parsed_url.get_backend_name() == "postgresql" and is_supabase:
        sslmode = parsed_url.query.get("sslmode")
        if sslmode not in {"require", "verify-ca", "verify-full"}:
            parsed_url = parsed_url.set(query={**parsed_url.query, "sslmode": "require"})
    return create_engine(parsed_url, connect_args=connect_args, pool_pre_ping=True, **engine_options)


engine = build_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def _make_incident_coordinates_nullable(target_engine: Engine) -> None:
    columns = {column["name"]: column for column in inspect(target_engine).get_columns("incidents")}
    coordinate_names = ("latitude", "longitude")
    if not all(name in columns for name in coordinate_names):
        return
    if all(columns[name]["nullable"] for name in coordinate_names):
        return
    if target_engine.dialect.name != "sqlite":
        return

    # SQLite cannot drop NOT NULL in place. Rebuild from the reflected table so
    # prototype columns, constraints, data, indexes, and triggers are retained.
    with target_engine.connect() as connection:
        sqlite_objects = connection.exec_driver_sql(
            "SELECT sql FROM sqlite_master "
            "WHERE tbl_name = 'incidents' AND type IN ('index', 'trigger') AND sql IS NOT NULL"
        ).scalars().all()
        connection.commit()
        foreign_keys_enabled = bool(connection.exec_driver_sql("PRAGMA foreign_keys").scalar())
        connection.commit()
        connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
        connection.commit()
        try:
            with connection.begin():
                source_metadata = MetaData()
                existing = Table("incidents", source_metadata, autoload_with=connection)
                replacement_metadata = MetaData()
                inspector = inspect(connection)
                for foreign_key in inspector.get_foreign_keys("incidents"):
                    referred_table = foreign_key.get("referred_table")
                    if referred_table and referred_table not in replacement_metadata.tables:
                        Table(referred_table, replacement_metadata, autoload_with=connection)
                replacement = existing.to_metadata(
                    replacement_metadata,
                    name="incidents_nullable_migration",
                )
                replacement.c.latitude.nullable = True
                replacement.c.longitude.nullable = True
                connection.execute(CreateTable(replacement))

                quote = connection.dialect.identifier_preparer.quote
                names = [quote(column.name) for column in existing.columns]
                column_list = ", ".join(names)
                connection.exec_driver_sql(
                    f"INSERT INTO incidents_nullable_migration ({column_list}) "
                    f"SELECT {column_list} FROM incidents"
                )
                connection.exec_driver_sql("DROP TABLE incidents")
                connection.exec_driver_sql(
                    "ALTER TABLE incidents_nullable_migration RENAME TO incidents"
                )
                for sql in sqlite_objects:
                    connection.exec_driver_sql(sql)
        finally:
            connection.exec_driver_sql(
                f"PRAGMA foreign_keys={'ON' if foreign_keys_enabled else 'OFF'}"
            )
            connection.commit()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _backfill_districts(target_engine: Engine) -> None:
    """Fill missing hospital/incident districts from coordinates (nearest district HQ)."""
    from app.services.districts import district_for

    inspector = inspect(target_engine)
    with target_engine.begin() as connection:
        for table in ("hospitals", "incidents"):
            # Very old prototype schemas may predate coordinates; nothing to derive there.
            columns = {column["name"] for column in inspector.get_columns(table)}
            if not {"district", "latitude", "longitude"} <= columns:
                continue
            rows = connection.execute(text(
                f"SELECT id, latitude, longitude FROM {table} "
                "WHERE district IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL"
            )).fetchall()
            for row_id, latitude, longitude in rows:
                code = district_for(latitude, longitude)
                if code:
                    connection.execute(text(f"UPDATE {table} SET district = :code WHERE id = :id"), {"code": code, "id": row_id})


def init_db(target_engine: Engine = engine) -> None:
    """Initialize/upgrade a local SQLite database for development and tests.

    Production PostgreSQL schemas are managed exclusively by Alembic.
    """
    if target_engine.dialect.name != "sqlite":
        raise RuntimeError("init_db is SQLite-only; run 'alembic upgrade head' for PostgreSQL")

    # Import models before create_all so their tables are registered on Base.
    from app.models import AuditLog, GuestTrackingCredential, Hospital, Incident, IncidentClaim, Reporter, User, incident  # noqa: F401

    Base.metadata.create_all(bind=target_engine)
    user_columns = {column["name"]: column for column in inspect(target_engine).get_columns("users")}
    if "auth_user_id" not in user_columns or user_columns.get("password_hash", {}).get("nullable") is False:
        from alembic.migration import MigrationContext
        from alembic.operations import Operations
        from sqlalchemy import Column, String

        with target_engine.begin() as connection:
            operations = Operations(MigrationContext.configure(connection))
            with operations.batch_alter_table("users") as batch:
                if "auth_user_id" not in user_columns:
                    batch.add_column(Column("auth_user_id", String(36), nullable=True))
                if user_columns.get("password_hash", {}).get("nullable") is False:
                    batch.alter_column("password_hash", existing_type=String(512), nullable=True)
        with target_engine.begin() as connection:
            connection.exec_driver_sql(
                "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_auth_user_id ON users (auth_user_id)"
            )
    # Additive compatibility updates for existing SQLite/PostgreSQL prototypes.
    for table_name, column_name, column_ddl in (
        ("users", "hospital_id", "INTEGER REFERENCES hospitals(id)"),
        ("users", "is_active", "BOOLEAN NOT NULL DEFAULT TRUE"),
        ("incidents", "hospital_id", "INTEGER REFERENCES hospitals(id)"),
        ("incident_events", "actor_role", "VARCHAR(16)"),
        ("incident_events", "actor_id", "INTEGER"),
        ("hospitals", "district", "VARCHAR(8)"),
        ("users", "district", "VARCHAR(8)"),
        ("incidents", "district", "VARCHAR(8)"),
    ):
        columns = {column["name"] for column in inspect(target_engine).get_columns(table_name)}
        if column_name not in columns:
            with target_engine.begin() as connection:
                connection.exec_driver_sql(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_ddl}")
    with target_engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE INDEX IF NOT EXISTS ix_users_hospital_id ON users (hospital_id)"
        )
        connection.exec_driver_sql(
            "CREATE INDEX IF NOT EXISTS ix_incidents_hospital_id ON incidents (hospital_id)"
        )
        for table in ("hospitals", "users", "incidents"):
            connection.exec_driver_sql(f"CREATE INDEX IF NOT EXISTS ix_{table}_district ON {table} (district)")
    _backfill_districts(target_engine)
    # create_all does not add new columns to an existing prototype database.
    if "reporter_id" not in {column["name"] for column in inspect(target_engine).get_columns("incidents")}:
        with target_engine.begin() as connection:
            connection.execute(text("ALTER TABLE incidents ADD COLUMN reporter_id INTEGER REFERENCES reporters(id)"))
    _make_incident_coordinates_nullable(target_engine)

    # The auth feature originally pointed reporter_id at users. Preserve those
    # account-owned reports while moving the relationship to Reporter records.
    old_user_foreign_keys = [
        key for key in inspect(target_engine).get_foreign_keys("incidents")
        if key.get("constrained_columns") == ["reporter_id"] and key.get("referred_table") == "users"
    ]
    if old_user_foreign_keys and target_engine.dialect.name == "sqlite":
        with target_engine.begin() as connection:
            connection.execute(text(
                "CREATE TABLE IF NOT EXISTS accivoice_schema_state "
                "(key VARCHAR(100) PRIMARY KEY, applied_at TIMESTAMP NOT NULL)"
            ))
            migration_already_applied = connection.scalar(text(
                "SELECT 1 FROM accivoice_schema_state WHERE key = 'reporter_id_users_to_reporters'"
            )) is not None
        if migration_already_applied:
            old_user_foreign_keys = []
    if old_user_foreign_keys:
        with Session(target_engine) as db:
            owned_incidents = db.scalars(select(Incident).where(Incident.reporter_id.is_not(None))).all()
            old_user_ids = {incident.reporter_id for incident in owned_incidents}
            reporters_by_user: dict[int, Reporter] = {}
            users_by_id: dict[int, User] = {}
            for user_id in old_user_ids:
                user = db.get(User, user_id)
                if user is None:
                    continue
                reporter = db.scalar(select(Reporter).where(Reporter.user_id == user_id))
                if reporter is None:
                    reporter = Reporter(name=user.name, phone=None, email=user.email, user_id=user.id)
                    db.add(reporter)
                    db.flush()
                reporters_by_user[user_id] = reporter
                users_by_id[user_id] = user
            now = utc_now()
            for incident_record in owned_incidents:
                previous_user_id = incident_record.reporter_id
                reporter = reporters_by_user.get(previous_user_id)
                user = users_by_id.get(previous_user_id)
                if reporter is None or user is None:
                    incident_record.reporter_id = None
                    continue
                incident_record.reporter_id = reporter.id
                claim = db.scalar(
                    select(IncidentClaim).where(IncidentClaim.incident_id == incident_record.id)
                )
                if claim is None:
                    legacy_hash = hashlib.sha256(
                        f"legacy-incident:{incident_record.id}:user:{user.id}".encode()
                    ).hexdigest()
                    db.add(IncidentClaim(
                        incident_id=incident_record.id,
                        reporter_id=reporter.id,
                        email=user.email,
                        token_hash=legacy_hash,
                        expires_at=now,
                        claimed_at=now,
                        user_id=user.id,
                    ))
            db.commit()

        with target_engine.begin() as connection:
            connection.execute(text(
                "INSERT INTO accivoice_schema_state (key, applied_at) "
                "VALUES ('reporter_id_users_to_reporters', :applied_at)"
            ), {"applied_at": utc_now()})

    # A technical SQLite counter makes ID reservation atomic across concurrent
    # local requests without introducing a domain model/table.
    with target_engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE IF NOT EXISTS accivoice_sequences "
            "(name VARCHAR(64) PRIMARY KEY, last_value INTEGER NOT NULL)"
        )
        connection.execute(text(
            "INSERT INTO accivoice_sequences (name, last_value) "
            "SELECT 'incident', COALESCE(MAX(CAST(SUBSTR(id, 5) AS INTEGER)), 1000) FROM incidents WHERE 1 "
            "ON CONFLICT(name) DO UPDATE SET last_value = "
            "MAX(accivoice_sequences.last_value, excluded.last_value)"
        ))


def verify_postgresql_schema(target_engine: Engine = engine) -> None:
    """Fail fast when production starts before its Alembic migration is applied."""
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
