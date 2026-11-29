"""Create the initial ADMIN account from environment-configured credentials."""

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal, engine, init_db, verify_postgresql_schema
from app.models.user import User
from app.services.auth import create_supabase_auth_user, find_confirmed_supabase_user


def main() -> None:
    password = settings.admin_password
    if not password or len(password) < 16:
        raise SystemExit("Set ADMIN_PASSWORD to a value of at least 16 characters before seeding.")
    email = settings.admin_email.strip().lower()
    if engine.dialect.name == "sqlite":
        init_db()
    else:
        verify_postgresql_schema()
    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == email))
        if existing is not None:
            if existing.role != "ADMIN":
                raise SystemExit("The configured admin email is already used by a non-admin account.")
            if existing.auth_user_id:
                print(f"Admin account already exists: {existing.email}")
                return
            identity = find_confirmed_supabase_user(email)
            if identity is None:
                identity = create_supabase_auth_user(email, password, settings.admin_name.strip())
            existing.auth_user_id = identity.get("id")
            if not existing.auth_user_id:
                raise SystemExit("Supabase did not return an admin identity.")
            db.commit()
            print(f"Linked admin account: {existing.email}")
            return
        identity = create_supabase_auth_user(email, password, settings.admin_name.strip())
        auth_user_id = identity.get("id")
        if not auth_user_id:
            raise SystemExit("Supabase did not return an admin identity.")
        user = User(
            name=settings.admin_name.strip(),
            email=email,
            auth_user_id=auth_user_id,
            role="ADMIN",
        )
        db.add(user)
        db.commit()
        print(f"Created admin account: {user.email}")


if __name__ == "__main__":
    main()
