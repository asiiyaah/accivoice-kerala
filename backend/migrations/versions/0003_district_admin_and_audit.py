"""District scoping (hospitals, users, incidents), DISTRICT_ADMIN role and audit log."""

from alembic import op
import sqlalchemy as sa

revision = "0003_district_admin_and_audit"
down_revision = "0002_supabase_auth_identity"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Skip what already exists, so a partially upgraded database can be upgraded safely.
    inspector = sa.inspect(op.get_bind())
    for table in ("hospitals", "users", "incidents"):
        if "district" not in {column["name"] for column in inspector.get_columns(table)}:
            with op.batch_alter_table(table) as batch:
                batch.add_column(sa.Column("district", sa.String(length=8), nullable=True))
        if f"ix_{table}_district" not in {index["name"] for index in inspector.get_indexes(table)}:
            op.create_index(f"ix_{table}_district", table, ["district"])

    if not inspector.has_table("audit_log"):
        _create_audit_log()

    _backfill()


def _create_audit_log() -> None:
    op.create_table(
        "audit_log",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("actor_user_id", sa.Integer(), nullable=True),
        sa.Column("actor_email", sa.String(length=320), nullable=False),
        sa.Column("actor_role", sa.String(length=16), nullable=False),
        sa.Column("action", sa.String(length=64), nullable=False),
        sa.Column("target_type", sa.String(length=32), nullable=False),
        sa.Column("target_id", sa.String(length=64), nullable=False),
        sa.Column("district", sa.String(length=8), nullable=True),
        sa.Column("changes", sa.JSON(), nullable=False),
    )
    for column in ("created_at", "actor_user_id", "action", "district"):
        op.create_index(f"ix_audit_log_{column}", "audit_log", [column])


def _backfill() -> None:
    """Fill missing districts from existing coordinates (nearest district headquarters)."""
    from app.services.districts import district_for

    bind = op.get_bind()
    for table in ("hospitals", "incidents"):
        rows = bind.execute(
            sa.text(
                f"SELECT id, latitude, longitude FROM {table} "
                "WHERE district IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL"
            )
        ).fetchall()
        for row_id, latitude, longitude in rows:
            code = district_for(latitude, longitude)
            if code:
                bind.execute(sa.text(f"UPDATE {table} SET district = :code WHERE id = :id"), {"code": code, "id": row_id})


def downgrade() -> None:
    bind = op.get_bind()
    if bind.scalar(sa.text("SELECT COUNT(*) FROM users WHERE role = 'DISTRICT_ADMIN'")):
        raise RuntimeError("Remove or reassign DISTRICT_ADMIN users before downgrading")
    for column in ("created_at", "actor_user_id", "action", "district"):
        op.drop_index(f"ix_audit_log_{column}", table_name="audit_log")
    op.drop_table("audit_log")
    for table in ("incidents", "users", "hospitals"):
        op.drop_index(f"ix_{table}_district", table_name=table)
        with op.batch_alter_table(table) as batch:
            batch.drop_column("district")
