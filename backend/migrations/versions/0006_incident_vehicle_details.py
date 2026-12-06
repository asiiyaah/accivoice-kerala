"""Add optional structured vehicle details to incidents."""

from alembic import op
import sqlalchemy as sa

revision = "0006_incident_vehicle_details"
down_revision = "0005_incident_location_source"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("incidents", sa.Column("vehicle_details", sa.JSON(), nullable=False, server_default="[]"))
    op.alter_column("incidents", "vehicle_details", server_default=None)


def downgrade() -> None:
    op.drop_column("incidents", "vehicle_details")
