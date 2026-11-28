from app.services.email import MockEmailService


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
