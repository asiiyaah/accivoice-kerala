"""Map application users to Supabase Auth and stop requiring local passwords."""

from alembic import op
import sqlalchemy as sa

revision = "0002_supabase_auth_identity"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A database created by app.database.init_db (local SQLite) may already have these
    # changes; only apply what is missing so the migration is safe to run on it.
    inspector = sa.inspect(op.get_bind())
    columns = {column["name"]: column for column in inspector.get_columns("users")}
    needs_column = "auth_user_id" not in columns
    needs_nullable = columns.get("password_hash", {}).get("nullable") is False
    if needs_column or needs_nullable:
        with op.batch_alter_table("users") as batch:
            if needs_column:
                batch.add_column(sa.Column("auth_user_id", sa.String(length=36), nullable=True))
            if needs_nullable:
                batch.alter_column("password_hash", existing_type=sa.String(length=512), nullable=True)
    if "ix_users_auth_user_id" not in {index["name"] for index in inspector.get_indexes("users")}:
        op.create_index("ix_users_auth_user_id", "users", ["auth_user_id"], unique=True)


def downgrade() -> None:
    bind = op.get_bind()
    if bind.scalar(sa.text("SELECT COUNT(*) FROM users WHERE password_hash IS NULL")):
        raise RuntimeError("Cannot downgrade while Supabase-backed users have no local password hash")
    op.drop_index("ix_users_auth_user_id", table_name="users")
    with op.batch_alter_table("users") as batch:
        batch.alter_column("password_hash", existing_type=sa.String(length=512), nullable=False)
        batch.drop_column("auth_user_id")
