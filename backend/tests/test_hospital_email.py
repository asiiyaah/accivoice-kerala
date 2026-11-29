from app.services.email import MockEmailService, SMTPEmailService


def test_smtp_confirmation_includes_separate_guest_tracking_and_claim_links(monkeypatch):
    captured = {}
    service = SMTPEmailService()
    monkeypatch.setattr(service, "_deliver", lambda **message: captured.update(message))
    service.send_incident_confirmation(
        recipient="guest@example.com",
        incident_id="ACC-1001",
        status="REPORTED",
        setup_url="https://example.test/create-account#claim_token=claim-placeholder",
        tracking_url="https://example.test/track/ACC-1001#token=tracking-placeholder",
    )

    assert captured["recipient"] == "guest@example.com"
    assert "Track this incident securely without creating an account" in captured["body"]
    assert "https://example.test/track/ACC-1001#token=tracking-placeholder" in captured["body"]
    assert "Optional account setup and incident claim" in captured["body"]
    assert "https://example.test/create-account#claim_token=claim-placeholder" in captured["body"]
    assert "does not show contact or medical details" in captured["body"]


def test_mock_hospital_assignment_email_has_operational_details_only():
    email = MockEmailService()
    email.send_hospital_assignment(
        recipient="desk@hospital.example",
        incident_id="ACC-1001",
        location="Kakkanad Junction",
        priority="HIGH",
        distance_km=2.14,
    )

    message = email.sent_messages[0]
    assert message.recipient == "desk@hospital.example"
    assert message.subject == "New AcciVoice incident assigned: ACC-1001"
    assert "Kakkanad Junction" in message.body
    assert "Priority: HIGH" in message.body
    assert "Approximate straight-line distance: 2.1 km" in message.body
    assert "/hospital/login" in message.body
    assert "transcript" not in message.body.lower()
    assert "phone" not in message.body.lower()
    assert "email" not in message.body.lower()
