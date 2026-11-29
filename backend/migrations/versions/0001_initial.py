"""Create the current AcciVoice schema and incident ID allocator."""

from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None

DOMAIN_TABLES = {
    "users",
    "reporters",
    "incidents",
    "incident_events",
    "hospitals",
    "incident_claims",
    "guest_tracking_credentials",
}


def _create_domain_schema() -> None:
    op.create_table(
        "hospitals",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("email", sa.String(length=320), nullable=True),
        sa.Column("address", sa.String(length=512), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_hospitals_name", "hospitals", ["name"], unique=True)
    op.create_index("ix_hospitals_active", "hospitals", ["active"], unique=False)

    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(length=128), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("password_hash", sa.String(length=512), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("hospital_id", sa.Integer(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "(role = 'HOSPITAL' AND hospital_id IS NOT NULL) OR "
            "(role != 'HOSPITAL' AND hospital_id IS NULL)",
            name="ck_users_hospital_role_membership",
        ),
        sa.ForeignKeyConstraint(["hospital_id"], ["hospitals.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_role", "users", ["role"], unique=False)
    op.create_index("ix_users_hospital_id", "users", ["hospital_id"], unique=False)

    op.create_table(
        "reporters",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(length=128), nullable=False),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_reporters_phone", "reporters", ["phone"], unique=False)
    op.create_index("ix_reporters_email", "reporters", ["email"], unique=False)
    op.create_index("ix_reporters_user_id", "reporters", ["user_id"], unique=False)

    op.create_table(
        "incidents",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("transcript", sa.Text(), nullable=False),
        sa.Column("location", sa.String(length=255), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("vehicles", sa.JSON(), nullable=False),
        sa.Column("injury_reported", sa.Boolean(), nullable=False),
        sa.Column("road_blocked", sa.Boolean(), nullable=False),
        sa.Column("priority", sa.String(length=16), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("police_status", sa.String(length=24), nullable=False),
        sa.Column("ambulance_status", sa.String(length=24), nullable=False),
        sa.Column("hospital_status", sa.String(length=24), nullable=False),
        sa.Column("traffic_status", sa.String(length=24), nullable=False),
        sa.Column("hospital_id", sa.Integer(), nullable=True),
        sa.Column("reporter_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["hospital_id"], ["hospitals.id"]),
        sa.ForeignKeyConstraint(["reporter_id"], ["reporters.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    for column in ("priority", "status", "hospital_id", "reporter_id"):
        op.create_index(f"ix_incidents_{column}", "incidents", [column], unique=False)

    op.create_table(
        "incident_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("incident_id", sa.String(length=32), nullable=False),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column("event", sa.String(length=64), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("actor_role", sa.String(length=16), nullable=True),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["incident_id"], ["incidents.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_incident_events_incident_id", "incident_events", ["incident_id"], unique=False)

    op.create_table(
        "incident_claims",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("incident_id", sa.String(length=32), nullable=False),
        sa.Column("reporter_id", sa.Integer(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["incident_id"], ["incidents.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reporter_id"], ["reporters.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_incident_claims_incident_id", "incident_claims", ["incident_id"], unique=True)
    op.create_index("ix_incident_claims_reporter_id", "incident_claims", ["reporter_id"], unique=False)
    op.create_index("ix_incident_claims_token_hash", "incident_claims", ["token_hash"], unique=True)
    op.create_index("ix_incident_claims_user_id", "incident_claims", ["user_id"], unique=False)

    op.create_table(
        "guest_tracking_credentials",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("incident_id", sa.String(length=32), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["incident_id"], ["incidents.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_guest_tracking_credentials_incident_id", "guest_tracking_credentials", ["incident_id"], unique=True
    )
    op.create_index(
        "ix_guest_tracking_credentials_token_hash", "guest_tracking_credentials", ["token_hash"], unique=True
    )
    op.create_index("ix_guest_tracking_credentials_expires_at", "guest_tracking_credentials", ["expires_at"])


def upgrade() -> None:
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())
    present = DOMAIN_TABLES & existing
    if present and present != DOMAIN_TABLES:
        if bind.dialect.name != "sqlite":
            raise RuntimeError(
                "The initial migration found a partial PostgreSQL schema. Reconcile it before migrating."
            )
        nonempty = [
            table for table in present
            if bind.scalar(sa.text(f'SELECT COUNT(*) FROM "{table}"'))
        ]
        if nonempty:
            raise RuntimeError(
                "The initial migration found a partial SQLite schema containing rows. "
                "Back it up and reconcile it before migrating."
            )
        # Early local prototypes can have only empty incidents/timeline tables.
        # Replace only an empty partial schema; never discard rows to migrate.
        for table in (
            "guest_tracking_credentials", "incident_claims", "incident_events",
            "incidents", "reporters", "users", "hospitals",
        ):
            if table in present:
                op.drop_table(table)
        present = set()
    if not present:
        _create_domain_schema()

    if bind.dialect.name == "postgresql":
        op.execute("CREATE SEQUENCE IF NOT EXISTS incident_id_seq START WITH 1001")
        op.execute(
            "SELECT setval('incident_id_seq', "
            "GREATEST(COALESCE(MAX(CAST(SUBSTRING(id FROM 5) AS BIGINT)), 1000), 1000), true) "
            "FROM incidents"
        )
    elif bind.dialect.name == "sqlite":
        if not sa.inspect(bind).has_table("accivoice_sequences"):
            op.create_table(
                "accivoice_sequences",
                sa.Column("name", sa.String(length=64), primary_key=True),
                sa.Column("last_value", sa.Integer(), nullable=False),
            )
        op.execute(
            "INSERT INTO accivoice_sequences (name, last_value) "
            "SELECT 'incident', COALESCE(MAX(CAST(SUBSTR(id, 5) AS INTEGER)), 1000) FROM incidents WHERE 1 "
            "ON CONFLICT(name) DO UPDATE SET last_value = "
            "MAX(accivoice_sequences.last_value, excluded.last_value)"
        )
    else:
        raise RuntimeError(f"Unsupported Alembic database dialect: {bind.dialect.name}")


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "sqlite":
        op.drop_table("accivoice_sequences")
    elif bind.dialect.name == "postgresql":
        op.execute("DROP SEQUENCE incident_id_seq")
    op.drop_table("guest_tracking_credentials")
    op.drop_table("incident_claims")
    op.drop_index("ix_incident_events_incident_id", table_name="incident_events")
    op.drop_table("incident_events")
    for column in ("priority", "status", "hospital_id", "reporter_id"):
        op.drop_index(f"ix_incidents_{column}", table_name="incidents")
    op.drop_table("incidents")
    for column in ("phone", "email", "user_id"):
        op.drop_index(f"ix_reporters_{column}", table_name="reporters")
    op.drop_table("reporters")
    for column in ("email", "role", "hospital_id"):
        op.drop_index(f"ix_users_{column}", table_name="users")
    op.drop_table("users")
    op.drop_index("ix_hospitals_active", table_name="hospitals")
    op.drop_index("ix_hospitals_name", table_name="hospitals")
    op.drop_table("hospitals")
