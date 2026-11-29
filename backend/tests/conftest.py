"""PostgreSQL-only test database fixtures with per-test schema isolation."""

import os
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine, make_url

from app import models  # noqa: F401 - register all ORM tables on Base.metadata
from app.config import settings
from app.database import Base, build_engine, normalize_database_url

_created_test_schemas: list[str] = []


@event.listens_for(Engine, "before_cursor_execute")
def _set_isolated_test_schema(connection, cursor, statement, parameters, context, executemany):
    """Set the schema in-session; Supabase poolers may ignore startup options."""
    options = connection.engine.url.query.get("options", "")
    prefix = "-csearch_path=accivoice_test_"
    if not options.startswith(prefix):
        return
    schema = options.removeprefix("-csearch_path=")
    if connection.info.get("accivoice_test_schema") == schema:
        return
    quoted_schema = connection.dialect.identifier_preparer.quote(schema)
    cursor.execute(f"SET search_path TO {quoted_schema}")
    connection.info["accivoice_test_schema"] = schema


def _test_database_url() -> str:
    value = os.getenv("TEST_POSTGRESQL_URL")
    if not value:
        # One-validation fallback: all DB-backed tests still run inside a unique
        # temporary schema, which is dropped in postgres_schema's finalizer.
        value = settings.database_url
    test_url = make_url(normalize_database_url(value))
    if test_url.get_backend_name() != "postgresql":
        pytest.fail("The PostgreSQL test target must use PostgreSQL.")

    application_url = make_url(normalize_database_url(settings.database_url))
    if os.getenv("TEST_POSTGRESQL_URL") and (test_url.host, test_url.database) == (application_url.host, application_url.database):
        pytest.fail("TEST_POSTGRESQL_URL must point to a database separate from DATABASE_URL.")
    return value


@pytest.fixture
def postgres_schema():
    """Create a disposable schema and yield its PostgreSQL URL."""
    database_url = _test_database_url()
    schema = f"accivoice_test_{uuid4().hex}"
    admin_engine = build_engine(database_url)
    schema_created = False
    try:
        with admin_engine.begin() as connection:
            connection.exec_driver_sql(f'CREATE SCHEMA "{schema}"')
        schema_created = True
        _created_test_schemas.append(schema)

        url = make_url(normalize_database_url(database_url))
        isolated_url = url.set(query={**url.query, "options": f"-csearch_path={schema}"})
        yield isolated_url.render_as_string(hide_password=False)
    finally:
        try:
            if schema_created:
                with admin_engine.begin() as connection:
                    connection.exec_driver_sql(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE')
        finally:
            admin_engine.dispose()


@pytest.fixture
def postgres_engine(postgres_schema):
    """Provide an empty ORM schema and sequence in an isolated PostgreSQL schema."""
    engine = build_engine(postgres_schema)
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        connection.exec_driver_sql("CREATE SEQUENCE incident_id_seq START WITH 1001")
    try:
        yield engine
    finally:
        engine.dispose()


def pytest_sessionfinish(session, exitstatus):
    reporter = session.config.pluginmanager.get_plugin("terminalreporter")
    if reporter is not None:
        reporter.write_line(f"Temporary PostgreSQL schemas created: {len(_created_test_schemas)}")
