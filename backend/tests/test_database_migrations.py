from concurrent.futures import ThreadPoolExecutor
from datetime import timezone
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, select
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


MIGRATIONS_DIR = Path(__file__).parents[1] / "migrations"
ALEMBIC_INI = MIGRATIONS_DIR.parent / "alembic.ini"
HEAD_REVISION = "0005_incident_location_source"


def migration_config(database_url: str) -> Config:
    config = Config(str(ALEMBIC_INI))
    config.set_main_option("script_location", str(MIGRATIONS_DIR))
    config.attributes["database_url"] = database_url
    return config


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


def test_supabase_auth_migration_adds_identity_and_preserves_legacy_data(postgres_schema):
    config = migration_config(postgres_schema)
    command.upgrade(config, "0001_initial")
    engine = build_engine(postgres_schema)
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "INSERT INTO hospitals (id,name,address,active,created_at,updated_at) "
            "VALUES (1,'Test Hospital','Kochi',TRUE,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)"
        )
        connection.exec_driver_sql(
            "INSERT INTO users (id,name,email,password_hash,role,hospital_id,is_active,created_at) "
            "VALUES (1,'Old User','old@example.com','legacy-hash','REPORTER',NULL,TRUE,CURRENT_TIMESTAMP)"
        )
    command.upgrade(config, "head")
    columns = {column["name"]: column for column in inspect(engine).get_columns("users")}
    assert columns["auth_user_id"]["nullable"] is True
    assert columns["password_hash"]["nullable"] is True
    with engine.connect() as connection:
        assert connection.exec_driver_sql("SELECT password_hash FROM users WHERE id=1").scalar() == "legacy-hash"
    command.downgrade(config, "0001_initial")
    command.upgrade(config, "head")
    with engine.connect() as connection:
        assert connection.exec_driver_sql("SELECT version_num FROM alembic_version").scalar() == HEAD_REVISION
    engine.dispose()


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
    engine = build_engine("postgresql://aws-example.pooler.supabase.com:5432/postgres")
    assert engine.url.query["sslmode"] == "require"
    engine.dispose()

    engine = build_engine(
        "postgresql://aws-example.pooler.supabase.com:5432/postgres?sslmode=verify-full"
    )
    assert engine.url.query["sslmode"] == "verify-full"
    engine.dispose()


def test_incident_ids_are_atomically_reserved_from_postgresql_sequence(postgres_engine):
    sessions = sessionmaker(postgres_engine, autoflush=False, expire_on_commit=False)

    def reserve(_):
        with sessions() as db:
            incident_id = next_incident_id(db)
            db.commit()
            return incident_id

    with ThreadPoolExecutor(max_workers=12) as executor:
        incident_ids = list(executor.map(reserve, range(40)))
    assert len(incident_ids) == len(set(incident_ids)) == 40
    assert set(incident_ids) == {f"ACC-{number}" for number in range(1001, 1041)}


def test_alembic_initial_revision_creates_and_downgrades_postgresql_schema(postgres_schema):
    config = migration_config(postgres_schema)
    command.upgrade(config, "head")
    engine = build_engine(postgres_schema)
    assert {
        "users", "reporters", "incidents", "incident_events", "hospitals",
        "incident_claims", "guest_tracking_credentials", "alembic_version",
    } <= set(inspect(engine).get_table_names())
    assert "incident_id_seq" not in inspect(engine).get_table_names()
    with engine.connect() as connection:
        assert connection.exec_driver_sql("SELECT to_regclass('incident_id_seq')").scalar() == "incident_id_seq"
    assert inspect(engine).get_check_constraints("users")[0]["name"] == "ck_users_hospital_role_membership"
    for table in ("users", "hospitals", "incidents"):
        assert "district" in {column["name"] for column in inspect(engine).get_columns(table)}
    assert "audit_log" in inspect(engine).get_table_names()
    incident_columns = {column["name"] for column in inspect(engine).get_columns("incidents")}
    assert {"verification_status", "location_source", "location_accuracy_m"} <= incident_columns
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    with engine.connect() as connection:
        assert connection.exec_driver_sql("SELECT version_num FROM alembic_version").scalar() == HEAD_REVISION
    engine.dispose()


def test_migrated_schema_preserves_unique_keys_and_cascade_constraints(postgres_engine):
    sessions = sessionmaker(postgres_engine, expire_on_commit=False)
    with sessions() as db:
        hospital = Hospital(name="Test Hospital", address="Test", active=True)
        user = User(name="Tester", email="test@example.com", password_hash="x" * 64, role="HOSPITAL", hospital=hospital)
        reporter = Reporter(name="Reporter", email="reporter@example.com")
        db.add_all([user, reporter])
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
        from app.models.guest_tracking_credential import GuestTrackingCredential
        db.add(GuestTrackingCredential(
            incident_id=incident.id,
            token_hash="b" * 64,
            expires_at=utc_now(),
        ))
        db.commit()

        db.execute(Incident.__table__.delete().where(Incident.id == "ACC-1001"))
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
