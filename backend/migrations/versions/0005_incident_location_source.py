"""Record where an incident's map position came from (GPS with accuracy, or a named place)."""

from alembic import op
import sqlalchemy as sa

revision = "0005_incident_location_source"
down_revision = "0004_police_verification"
branch_labels = None
depends_on = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("incidents")}
    with op.batch_alter_table("incidents") as batch:
        if "location_source" not in columns:
            batch.add_column(sa.Column("location_source", sa.String(length=8), nullable=True))
        if "location_accuracy_m" not in columns:
            batch.add_column(sa.Column("location_accuracy_m", sa.Integer(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("incidents") as batch:
        batch.drop_column("location_accuracy_m")
        batch.drop_column("location_source")
