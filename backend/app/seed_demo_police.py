"""Create the local demo police account from environment-configured credentials."""

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal, engine, init_db, verify_postgresql_schema
from app.models.user import User
from app.services.auth import hash_password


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
            print(f"Police account already exists: {existing.email}")
            return
        user = User(
            name=settings.demo_police_name,
            email=settings.demo_police_email.lower(),
            password_hash=hash_password(password),
            role="POLICE",
        )
        db.add(user)
        db.commit()
        print(f"Created demo police account: {user.email}")


if __name__ == "__main__":
    main()
