"""Create the local demo police account from environment-configured credentials."""

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal, engine, init_db, verify_postgresql_schema
from app.models.user import User
from app.services.auth import create_supabase_auth_user, find_confirmed_supabase_user


def main() -> None:
    password = settings.demo_police_password
    if not password or len(password) < 12:
        raise SystemExit("Set DEMO_POLICE_PASSWORD to a value of at least 12 characters before seeding.")

    if engine.dialect.name == "sqlite":
        init_db()
    else:
        verify_postgresql_schema()
    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == settings.demo_police_email.lower()))
        if existing is not None:
            if existing.role != "POLICE":
                raise SystemExit("The configured demo police email is already used by a non-police account.")
            if existing.auth_user_id:
                print(f"Police account already exists: {existing.email}")
                return
            identity = find_confirmed_supabase_user(existing.email)
            if identity is None:
                identity = create_supabase_auth_user(
                    existing.email, password, settings.demo_police_name.strip()
                )
            existing.auth_user_id = identity.get("id")
            if not existing.auth_user_id:
                raise SystemExit("Supabase did not return a police identity.")
            db.commit()
            print(f"Linked police account: {existing.email}")
            return
        identity = create_supabase_auth_user(
            settings.demo_police_email.strip().lower(), password, settings.demo_police_name.strip()
        )
        auth_user_id = identity.get("id")
        if not auth_user_id:
            raise SystemExit("Supabase did not return a police identity.")
        user = User(
            name=settings.demo_police_name,
            email=settings.demo_police_email.lower(),
            auth_user_id=auth_user_id,
            role="POLICE",
        )
        db.add(user)
        db.commit()
        print(f"Created demo police account: {user.email}")


if __name__ == "__main__":
    main()
