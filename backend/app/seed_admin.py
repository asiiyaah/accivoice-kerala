"""Create the initial ADMIN account from environment-configured credentials."""

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal, engine, init_db, verify_postgresql_schema
from app.models.user import User
from app.services.auth import hash_password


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
            print(f"Admin account already exists: {existing.email}")
            return
        user = User(
            name=settings.admin_name.strip(),
            email=email,
            password_hash=hash_password(password),
            role="ADMIN",
        )
        db.add(user)
        db.commit()
        print(f"Created admin account: {user.email}")


if __name__ == "__main__":
    main()
