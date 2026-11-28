"""Confirmation email abstraction with an in-memory local mock and SMTP backend."""

import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage
from typing import Protocol
from urllib.parse import urlencode

from app.config import settings


@dataclass(frozen=True)
class OutgoingEmail:
    recipient: str
    subject: str
    body: str


class EmailService(Protocol):
    def send_incident_confirmation(
        self, *, recipient: str, incident_id: str, status: str, setup_url: str
    ) -> None: ...

    def send_hospital_assignment(
        self,
        *,
        recipient: str,
        incident_id: str,
        location: str,
        priority: str,
        distance_km: float,
    ) -> None: ...


class MockEmailService:
    """Capture messages in memory for development and tests; do not log tokens."""

    def __init__(self) -> None:
        self.sent_messages: list[OutgoingEmail] = []

    def send_incident_confirmation(
        self, *, recipient: str, incident_id: str, status: str, setup_url: str
    ) -> None:
        self.sent_messages.append(
            OutgoingEmail(
                recipient=recipient,
                subject=f"AcciVoice report received: {incident_id}",
                body=(
                    "Your accident report has been received.\n\n"
                    f"Incident ID: {incident_id}\nStatus: {status}\n\n"
                    f"Use this secure link to set up or access tracking: {setup_url}\n"
                ),
            )
        )

    def send_hospital_assignment(
        self,
        *,
        recipient: str,
        incident_id: str,
        location: str,
        priority: str,
        distance_km: float,
    ) -> None:
        self.sent_messages.append(
            OutgoingEmail(
                recipient=recipient,
                subject=f"New AcciVoice incident assigned: {incident_id}",
                body=(
                    "A new accident incident has been assigned to your hospital.\n\n"
                    f"Incident ID: {incident_id}\n"
                    f"Reported location: {location}\n"
                    f"Priority: {priority}\n"
                    f"Approximate straight-line distance: {distance_km:.1f} km\n\n"
                    f"Review and respond in the hospital desk: {hospital_dashboard_url()}\n"
                ),
            )
        )


class SMTPEmailService:
    def _deliver(self, *, recipient: str, subject: str, body: str) -> None:
        if not settings.smtp_host or not settings.smtp_from_email:
            raise RuntimeError("SMTP_HOST and SMTP_FROM_EMAIL are required when EMAIL_MODE=smtp")
        message = EmailMessage()
        message["From"] = settings.smtp_from_email
        message["To"] = recipient
        message["Subject"] = subject
        message.set_content(body)
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            if settings.smtp_starttls:
                server.starttls(context=ssl.create_default_context())
            if settings.smtp_username:
                server.login(settings.smtp_username, settings.smtp_password or "")
            server.send_message(message)

    def send_incident_confirmation(
        self, *, recipient: str, incident_id: str, status: str, setup_url: str
    ) -> None:
        self._deliver(
            recipient=recipient,
            subject=f"AcciVoice report received: {incident_id}",
            body=(
                "Your accident report has been received.\n\n"
                f"Incident ID: {incident_id}\nStatus: {status}\n\n"
                f"Use this secure link to set up or access tracking: {setup_url}\n"
            ),
        )

    def send_hospital_assignment(
        self,
        *,
        recipient: str,
        incident_id: str,
        location: str,
        priority: str,
        distance_km: float,
    ) -> None:
        self._deliver(
            recipient=recipient,
            subject=f"New AcciVoice incident assigned: {incident_id}",
            body=(
                "A new accident incident has been assigned to your hospital.\n\n"
                f"Incident ID: {incident_id}\n"
                f"Reported location: {location}\n"
                f"Priority: {priority}\n"
                f"Approximate straight-line distance: {distance_km:.1f} km\n\n"
                f"Review and respond in the hospital desk: {hospital_dashboard_url()}\n"
            ),
        )


_mock_email_service = MockEmailService()


def get_email_service() -> EmailService:
    if settings.email_mode == "smtp":
        return SMTPEmailService()
    return _mock_email_service


def incident_setup_url(token: str | None) -> str:
    if token is None:
        return f"{settings.public_app_url.rstrip('/')}/login"
    fragment = urlencode({"claim_token": token})
    return f"{settings.public_app_url.rstrip('/')}/create-account#{fragment}"


def hospital_dashboard_url() -> str:
    return f"{settings.public_app_url.rstrip('/')}/hospital/login"
