"""Map application users to Supabase Auth and stop requiring local passwords."""

from alembic import op
import sqlalchemy as sa

revision = "0002_supabase_auth_identity"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("auth_user_id", sa.String(length=36), nullable=True))
        batch.alter_column("password_hash", existing_type=sa.String(length=512), nullable=True)
    op.create_index("ix_users_auth_user_id", "users", ["auth_user_id"], unique=True)


def downgrade() -> None:
    bind = op.get_bind()
    if bind.scalar(sa.text("SELECT COUNT(*) FROM users WHERE password_hash IS NULL")):
        raise RuntimeError("Cannot downgrade while Supabase-backed users have no local password hash")
    op.drop_index("ix_users_auth_user_id", table_name="users")
    with op.batch_alter_table("users") as batch:
        batch.alter_column("password_hash", existing_type=sa.String(length=512), nullable=False)
        batch.drop_column("auth_user_id")
