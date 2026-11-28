from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.reporter import Reporter
from app.models.user import User
from app.schemas.incident import IncidentCreate


def find_or_create_reporter(
    db: Session, payload: IncidentCreate, current_user: User | None
) -> Reporter:
    reporters_for_email = db.scalars(
        select(Reporter).where(Reporter.email == payload.email).order_by(Reporter.id)
    ).all()
    if current_user is not None:
        owned = next((reporter for reporter in reporters_for_email if reporter.user_id == current_user.id), None)
        if owned is not None:
            return owned
    if reporters_for_email:
        return reporters_for_email[0]

    # A phone match can reuse only an unlinked guest identity. A phone number
    # alone must never attach a new report to another user's account.
    reporter = db.scalar(
        select(Reporter)
        .where(Reporter.phone == payload.phone, Reporter.user_id.is_(None))
        .order_by(Reporter.id)
    )
    if reporter is not None:
        reporter.name = payload.name
        reporter.email = payload.email
        reporter.phone = payload.phone
        return reporter

    reporter = Reporter(name=payload.name, phone=payload.phone, email=payload.email)
    db.add(reporter)
    db.flush()
    return reporter
