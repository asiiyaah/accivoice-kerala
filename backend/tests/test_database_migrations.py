import os
from concurrent.futures import ThreadPoolExecutor
from datetime import timezone
from pathlib import Path

import pytest
from sqlalchemy import create_engine, event, inspect, select
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.schema import CreateTable

from app.database import Base, build_engine
from app.models.hospital import Hospital
from app.models.incident import Incident, IncidentEvent
from app.models.incident_claim import IncidentClaim
from app.models.reporter import Reporter
from app.models.user import User
from app.routes.incidents import next_incident_id
from app.time_utils import utc_now


def test_utc_now_returns_timezone_aware_utc():
    value = utc_now()
    assert value.tzinfo is not None
    assert value.utcoffset().total_seconds() == 0
    assert value.tzinfo == timezone.utc


def test_user_schema_supports_supabase_identity_without_local_password():
    users_sql = str(CreateTable(User.__table__).compile(dialect=postgresql.dialect()))
    assert "auth_user_id" in users_sql
    assert "password_hash VARCHAR(512)" in users_sql
    assert any(index.unique and [column.name for column in index.columns] == ["auth_user_id"] for index in User.__table__.indexes)


def test_supabase_auth_migration_adds_identity_and_preserves_legacy_data(tmp_path):
    from alembic import command
    from alembic.config import Config

    database = tmp_path / "auth-migration.db"
    url = f"sqlite:///{database.as_posix()}"
    migration_dir = Path(__file__).parents[1] / "migrations"
    migration_config = Config(str(migration_dir.parent / "alembic.ini"))
    migration_config.set_main_option("script_location", str(migration_dir))
    migration_config.set_main_option("sqlalchemy.url", url)
    migration_config.attributes["database_url"] = url
    command.upgrade(migration_config, "0001_initial")
    with create_engine(url).begin() as connection:
        connection.exec_driver_sql(
            "INSERT INTO hospitals (id,name,address,active,created_at,updated_at) "
            "VALUES (1,'Test Hospital','Kochi',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)"
        )
        connection.exec_driver_sql(
            "INSERT INTO users (id,name,email,password_hash,role,hospital_id,is_active,created_at) "
            "VALUES (1,'Old User','old@example.com','legacy-hash','REPORTER',NULL,1,CURRENT_TIMESTAMP)"
        )
    command.upgrade(migration_config, "head")
    migrated = create_engine(url)
    columns = {column["name"]: column for column in inspect(migrated).get_columns("users")}
    assert columns["auth_user_id"]["nullable"] is True
    assert columns["password_hash"]["nullable"] is True
    with migrated.connect() as connection:
        assert connection.exec_driver_sql("SELECT password_hash FROM users WHERE id=1").scalar() == "legacy-hash"
    command.downgrade(migration_config, "0001_initial")
    command.upgrade(migration_config, "head")
    migrated.dispose()


def test_all_orm_tables_compile_for_postgresql():
    rendered = {
        table.name: str(CreateTable(table).compile(dialect=postgresql.dialect()))
        for table in Base.metadata.sorted_tables
    }
    assert len(rendered) == 8
    assert "JSON" in rendered["incidents"]
    assert "JSON" in rendered["audit_log"]
    assert "ck_users_hospital_role_membership" in rendered["users"]
    assert "ON DELETE CASCADE" in rendered["incident_events"]
    assert "ON DELETE CASCADE" in rendered["guest_tracking_credentials"]


def test_supabase_engine_requires_ssl_and_keeps_stronger_ssl_modes():
    engine = build_engine(
        "postgresql://aws-example.pooler.supabase.com:5432/postgres"
    )
    assert engine.url.query["sslmode"] == "require"
    engine.dispose()

    engine = build_engine(
        "postgresql://aws-example.pooler.supabase.com:5432/postgres?sslmode=verify-full"
    )
    assert engine.url.query["sslmode"] == "verify-full"
    engine.dispose()


def test_incident_ids_are_atomically_reserved_in_sqlite(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'concurrent.db'}",
        connect_args={"check_same_thread": False, "timeout": 30},
    )
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine, autoflush=False, expire_on_commit=False)

    def reserve(_):
        with sessions() as db:
            incident_id = next_incident_id(db)
            db.commit()
            return incident_id

    with ThreadPoolExecutor(max_workers=12) as executor:
        incident_ids = list(executor.map(reserve, range(40)))
    assert len(incident_ids) == len(set(incident_ids)) == 40
    assert set(incident_ids) == {f"ACC-{number}" for number in range(1001, 1041)}
    engine.dispose()


def test_alembic_initial_revision_creates_all_seven_tables(tmp_path):
    pytest.importorskip("alembic")
    from alembic import command
    from alembic.config import Config

    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    config.attributes["database_url"] = f"sqlite:///{tmp_path / 'migrated.db'}"
    command.upgrade(config, "head")

    engine = build_engine(config.attributes["database_url"])
    tables = set(inspect(engine).get_table_names())
    assert {
        "users",
        "reporters",
        "incidents",
        "incident_events",
        "hospitals",
        "incident_claims",
        "guest_tracking_credentials",
        "alembic_version",
    } <= tables
    assert "incident_id_seq" not in tables
    assert inspect(engine).get_check_constraints("users")[0]["name"] == "ck_users_hospital_role_membership"
    engine.dispose()

    command.downgrade(config, "base")
    command.upgrade(config, "head")
    engine = build_engine(config.attributes["database_url"])
    assert set(inspect(engine).get_table_names()) >= {"users", "incidents", "guest_tracking_credentials"}
    engine.dispose()


def test_alembic_replaces_only_empty_partial_sqlite_schema(tmp_path):
    from alembic import command
    from alembic.config import Config

    database_url = f"sqlite:///{tmp_path / 'old-prototype.db'}"
    legacy_engine = create_engine(database_url)
    with legacy_engine.begin() as connection:
        connection.exec_driver_sql("CREATE TABLE incidents (id VARCHAR(32) PRIMARY KEY)")
        connection.exec_driver_sql(
            "CREATE TABLE incident_events (id INTEGER PRIMARY KEY, incident_id VARCHAR(32))"
        )
    legacy_engine.dispose()

    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    config.attributes["database_url"] = database_url
    command.upgrade(config, "head")
    engine = create_engine(database_url)
    assert set(inspect(engine).get_table_names()) >= {
        "users", "reporters", "incidents", "incident_events", "hospitals",
        "incident_claims", "guest_tracking_credentials", "alembic_version",
    }
    engine.dispose()

    populated_url = f"sqlite:///{tmp_path / 'populated-partial.db'}"
    populated_engine = create_engine(populated_url)
    with populated_engine.begin() as connection:
        connection.exec_driver_sql("CREATE TABLE incidents (id VARCHAR(32) PRIMARY KEY)")
        connection.exec_driver_sql("INSERT INTO incidents VALUES ('ACC-1001')")
    populated_engine.dispose()
    protected_config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    protected_config.attributes["database_url"] = populated_url
    with pytest.raises(RuntimeError, match="containing rows"):
        command.upgrade(protected_config, "head")
    populated_engine = create_engine(populated_url)
    with populated_engine.connect() as connection:
        assert connection.scalar(select(Incident.id)) == "ACC-1001"
    populated_engine.dispose()


def test_migrated_schema_preserves_unique_keys_hash_fields_and_event_cascade(tmp_path):
    pytest.importorskip("alembic")
    from alembic import command
    from alembic.config import Config

    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    config.attributes["database_url"] = f"sqlite:///{tmp_path / 'constraints.db'}"
    command.upgrade(config, "head")
    engine = create_engine(config.attributes["database_url"])

    @event.listens_for(engine, "connect")
    def enable_sqlite_foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

    sessions = sessionmaker(engine, expire_on_commit=False)
    with sessions() as db:
        hospital = Hospital(name="Test Hospital", address="Test", active=True)
        user = User(name="Tester", email="test@example.com", password_hash="x" * 64, role="HOSPITAL", hospital=hospital)
        reporter = Reporter(name="Reporter", email="reporter@example.com")
        db.add_all([hospital, user, reporter])
        db.flush()
        incident = Incident(id="ACC-1001", transcript="", location="Test", reporter_id=reporter.id, hospital_id=hospital.id)
        db.add(incident)
        db.flush()
        incident.timeline.append(IncidentEvent(event="ACCIDENT_REPORTED", message="Reported"))
        db.add(IncidentClaim(
            incident_id=incident.id,
            reporter_id=reporter.id,
            email=reporter.email,
            token_hash="a" * 64,
            expires_at=utc_now(),
        ))
        # A credential stores the digest-shaped value, never a raw opaque token.
        from app.models.guest_tracking_credential import GuestTrackingCredential
        db.add(GuestTrackingCredential(
            incident_id=incident.id,
            token_hash="b" * 64,
            expires_at=utc_now(),
        ))
        db.commit()

        db.execute(
            Incident.__table__.delete().where(Incident.id == "ACC-1001")
        )
        db.commit()
        assert db.scalar(select(IncidentEvent.id).where(IncidentEvent.incident_id == "ACC-1001")) is None
        assert db.scalar(select(IncidentClaim.id).where(IncidentClaim.incident_id == "ACC-1001")) is None

        db.add_all([
            Hospital(name="Unique Hospital", address="A", active=True),
            Hospital(name="Unique Hospital", address="B", active=True),
        ])
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    engine.dispose()


@pytest.mark.skipif(not os.getenv("TEST_POSTGRESQL_URL"), reason="disposable PostgreSQL URL not configured")
def test_postgresql_migration_and_schema_constraints():
    """Optional integration check; TEST_POSTGRESQL_URL must point to a disposable DB."""
    from alembic import command
    from alembic.config import Config

    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    config.attributes["database_url"] = os.environ["TEST_POSTGRESQL_URL"]
    command.upgrade(config, "head")
    engine = build_engine(config.attributes["database_url"])
    assert set(inspect(engine).get_table_names()) >= {
        "users", "reporters", "incidents", "incident_events", "hospitals",
        "incident_claims", "guest_tracking_credentials", "alembic_version",
    }
    assert inspect(engine).get_check_constraints("users")
    user_columns = {column["name"] for column in inspect(engine).get_columns("users")}
    assert "auth_user_id" in user_columns
    assert "password_hash" in user_columns
    engine.dispose()


def test_alembic_upgrade_is_safe_on_database_created_by_init_db(tmp_path):
    """Running `alembic upgrade head` on a local SQLite DB that the app already created
    (init_db) must not try to re-add existing columns or tables."""
    pytest.importorskip("alembic")
    from alembic import command
    from alembic.config import Config

    from app.database import init_db

    url = f"sqlite:///{tmp_path / 'app-created.db'}"
    engine = build_engine(url)
    init_db(engine)
    engine.dispose()

    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    config.attributes["database_url"] = url
    command.upgrade(config, "head")
    command.upgrade(config, "head")  # idempotent

    engine = build_engine(url)
    inspector = inspect(engine)
    assert {"district", "auth_user_id"} <= {column["name"] for column in inspector.get_columns("users")}
    assert inspector.has_table("audit_log")
    with engine.connect() as connection:
        assert connection.exec_driver_sql("SELECT version_num FROM alembic_version").scalar() == "0003_district_admin_and_audit"
    engine.dispose()
