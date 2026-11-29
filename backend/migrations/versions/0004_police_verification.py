"""Police verification of reports (police-first flow with injury pre-alerts)."""

from alembic import op
import sqlalchemy as sa

revision = "0004_police_verification"
down_revision = "0003_district_admin_and_audit"
branch_labels = None
depends_on = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    columns = {column["name"] for column in inspector.get_columns("incidents")}
    if "verification_status" not in columns:
        with op.batch_alter_table("incidents") as batch:
            batch.add_column(
                sa.Column("verification_status", sa.String(length=16), nullable=False, server_default="PENDING")
            )
        # Reports filed before this flow existed were already handled: treat them as verified.
        op.execute("UPDATE incidents SET verification_status = 'VERIFIED'")
    if "ix_incidents_verification_status" not in {index["name"] for index in inspector.get_indexes("incidents")}:
        op.create_index("ix_incidents_verification_status", "incidents", ["verification_status"])


def downgrade() -> None:
    op.drop_index("ix_incidents_verification_status", table_name="incidents")
    with op.batch_alter_table("incidents") as batch:
        batch.drop_column("verification_status")
