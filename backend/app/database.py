"""SQLAlchemy engine, session dependency, and database initialization."""

from collections.abc import Generator
from datetime import datetime, timezone
import hashlib

from sqlalchemy import MetaData, Table, create_engine, inspect, select, text
from sqlalchemy.schema import CreateTable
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


def _make_incident_coordinates_nullable(target_engine: Engine) -> None:
    columns = {column["name"]: column for column in inspect(target_engine).get_columns("incidents")}
    coordinate_names = ("latitude", "longitude")
    if not all(name in columns for name in coordinate_names):
        return
    if all(columns[name]["nullable"] for name in coordinate_names):
        return
    if target_engine.dialect.name == "postgresql":
        with target_engine.begin() as connection:
            connection.exec_driver_sql(
                "ALTER TABLE incidents ALTER COLUMN latitude DROP NOT NULL, "
                "ALTER COLUMN longitude DROP NOT NULL"
            )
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


def init_db(target_engine: Engine = engine) -> None:
    # Import models before create_all so their tables are registered on Base.
    from app.models import GuestTrackingCredential, Hospital, Incident, IncidentClaim, Reporter, User, incident  # noqa: F401

    Base.metadata.create_all(bind=target_engine)
    # Additive compatibility updates for existing SQLite/PostgreSQL prototypes.
    for table_name, column_name, column_ddl in (
        ("users", "hospital_id", "INTEGER REFERENCES hospitals(id)"),
        ("users", "is_active", "BOOLEAN NOT NULL DEFAULT TRUE"),
        ("incidents", "hospital_id", "INTEGER REFERENCES hospitals(id)"),
        ("incident_events", "actor_role", "VARCHAR(16)"),
        ("incident_events", "actor_id", "INTEGER"),
    ):
        columns = {column["name"] for column in inspect(target_engine).get_columns(table_name)}
        if column_name not in columns:
            with target_engine.begin() as connection:
                connection.exec_driver_sql(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_ddl}")
    if target_engine.dialect.name == "postgresql":
        constraints = {item["name"] for item in inspect(target_engine).get_check_constraints("users")}
        if "ck_users_hospital_role_membership" not in constraints:
            with target_engine.begin() as connection:
                connection.exec_driver_sql(
                    "ALTER TABLE users ADD CONSTRAINT ck_users_hospital_role_membership "
                    "CHECK ((role = 'HOSPITAL' AND hospital_id IS NOT NULL) OR "
                    "(role <> 'HOSPITAL' AND hospital_id IS NULL)) NOT VALID"
                )
                connection.exec_driver_sql(
                    "ALTER TABLE users VALIDATE CONSTRAINT ck_users_hospital_role_membership"
                )
    with target_engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE INDEX IF NOT EXISTS ix_users_hospital_id ON users (hospital_id)"
        )
        connection.exec_driver_sql(
            "CREATE INDEX IF NOT EXISTS ix_incidents_hospital_id ON incidents (hospital_id)"
        )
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
        preparer = target_engine.dialect.identifier_preparer
        if target_engine.dialect.name == "postgresql":
            with target_engine.begin() as connection:
                for key in old_user_foreign_keys:
                    if key.get("name"):
                        connection.exec_driver_sql(
                            f"ALTER TABLE incidents DROP CONSTRAINT {preparer.quote(key['name'])}"
                        )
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
            now = datetime.now(timezone.utc).replace(tzinfo=None)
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

        if target_engine.dialect.name == "postgresql":
            with target_engine.begin() as connection:
                connection.exec_driver_sql(
                    "ALTER TABLE incidents ADD CONSTRAINT fk_incidents_reporter_id_reporters "
                    "FOREIGN KEY (reporter_id) REFERENCES reporters (id)"
                )
        elif target_engine.dialect.name == "sqlite":
            with target_engine.begin() as connection:
                connection.execute(text(
                    "INSERT INTO accivoice_schema_state (key, applied_at) "
                    "VALUES ('reporter_id_users_to_reporters', :applied_at)"
                ), {"applied_at": datetime.now(timezone.utc).replace(tzinfo=None)})
