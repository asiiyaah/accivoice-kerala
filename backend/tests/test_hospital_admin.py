from app.models.incident import Incident, IncidentEvent
from app.models.hospital import Hospital
from app.models.user import User
import app.routes.admin as admin_routes


from test_incidents import client, main_module  # shared application and database fixture
from app.services.email import get_email_service


def admin_call(client, method, path, **kwargs):
    return client.request(method, path, headers=client.admin_headers, **kwargs)


def create_hospital(client, name="Demo Hospital", latitude=10.0123, longitude=76.3567):
    response = admin_call(client, "POST", "/api/admin/hospitals", json={
        "name": name,
        "phone": "+914841234567",
        "email": f"{name.split()[0].lower()}@hospital.example",
        "address": "Kochi",
        "latitude": latitude,
        "longitude": longitude,
    })
    assert response.status_code == 201, response.text
    return response.json()


def create_hospital_user(client, hospital_id, email="operator@hospital.example"):
    response = admin_call(client, "POST", f"/api/admin/hospitals/{hospital_id}/users", json={
        "name": "Hospital Operator", "email": email, "password": "hospital-password-123",
    })
    assert response.status_code == 201, response.text
    user = response.json()
    assert user["role"] == "HOSPITAL"
    assert user["email"] == email
    headers = {"Authorization": f"Bearer {client.make_token(client.hospital_auth_user_id(email), email)}"}
    return user, headers


def test_admin_links_existing_staff_to_confirmed_supabase_identity(client, monkeypatch):
    with client.testing_session_factory() as db:
        hospital = Hospital(name="Legacy Hospital", address="Kochi", active=True)
        db.add(hospital)
        db.flush()
        staff = User(
            name="Legacy Operator", email="legacy@hospital.example", password_hash="legacy-hash",
            role="HOSPITAL", hospital_id=hospital.id, is_active=False,
        )
        db.add(staff)
        db.commit()
        staff_id, hospital_id = staff.id, hospital.id

    monkeypatch.setattr(
        admin_routes, "find_confirmed_supabase_user",
        lambda email: {"id": "verified-supabase-identity"} if email == "legacy@hospital.example" else None,
    )
    linked = admin_call(client, "POST", f"/api/admin/users/{staff_id}/link-identity")
    assert linked.status_code == 200, linked.text
    assert linked.json()["role"] == "HOSPITAL"
    assert linked.json()["hospital_id"] == hospital_id
    assert linked.json()["is_active"] is False
    with client.testing_session_factory() as db:
        stored = db.get(User, staff_id)
        assert stored.auth_user_id == "verified-supabase-identity"
        assert stored.password_hash == "legacy-hash"

    assert client.post(f"/api/admin/users/{staff_id}/link-identity", headers=client.reporter_headers).status_code == 403


def test_admin_hospital_management_and_user_provisioning(client):
    hospital = create_hospital(client)
    assert admin_call(client, "GET", "/api/admin/hospitals").json()[0]["id"] == hospital["id"]
    user, headers = create_hospital_user(client, hospital["id"])
    assert user["role"] == "HOSPITAL"
    assert user["hospital_id"] == hospital["id"]
    assert "password_hash" not in user
    me = client.get("/api/auth/me", headers=headers).json()
    assert me["hospital_id"] == hospital["id"]
    assert me["hospital_name"] == hospital["name"]
    users = admin_call(client, "GET", f"/api/admin/hospitals/{hospital['id']}/users")
    assert [listed["id"] for listed in users.json()] == [user["id"]]

    disabled_user = admin_call(client, "PATCH", f"/api/admin/users/{user['id']}", json={"is_active": False})
    assert disabled_user.status_code == 200
    assert disabled_user.json()["is_active"] is False
    assert client.get("/api/hospital/incidents", headers=headers).status_code == 403
    assert admin_call(client, "PATCH", f"/api/admin/users/{user['id']}", json={"is_active": True}).status_code == 200

    deactivated = admin_call(client, "PATCH", f"/api/admin/hospitals/{hospital['id']}", json={"active": False})
    assert deactivated.status_code == 200
    assert deactivated.json()["active"] is False
    assert client.get("/api/hospital/incidents", headers=headers).status_code == 403


def test_only_admin_can_manage_hospitals_and_registration_is_reporter_only(client):
    hospital = create_hospital(client)
    reporter_headers = {"Authorization": f"Bearer {client.make_token('new-reporter', 'new-reporter@example.com')}"}
    assert client.post("/api/auth/register", headers=reporter_headers, json={"name": "Reporter"}).status_code == 201
    user, hospital_headers = create_hospital_user(client, hospital["id"])
    assert user["role"] == "HOSPITAL"

    body = {"name": "Rejected Hospital", "latitude": 10.0, "longitude": 76.0}
    assert client.post("/api/admin/hospitals", headers=reporter_headers, json=body).status_code == 403
    assert client.post("/api/admin/hospitals", headers=client.police_headers, json=body).status_code == 403
    assert client.post("/api/admin/hospitals", headers=hospital_headers, json=body).status_code == 403
    assert client.post("/api/auth/register", headers=reporter_headers, json={"name": "Escalation", "role": "ADMIN"}).status_code == 422
    assert client.post("/api/auth/register", headers=reporter_headers, json={"name": "Escalation", "hospital_id": hospital["id"]}).status_code == 422


def test_hospital_incident_isolation_acceptance_and_ambulance_progress(client):
    hospital_a = create_hospital(client, "Hospital A", 10.0123, 76.3567)
    hospital_b = create_hospital(client, "Hospital B", 9.0, 77.0)
    _, headers_a = create_hospital_user(client, hospital_a["id"], "a@hospital.example")
    _, headers_b = create_hospital_user(client, hospital_b["id"], "b@hospital.example")

    report = client.post("/api/incidents", headers=client.reporter_headers, json={
        "name": "Test Reporter", "phone": "+15555550123", "email": "reporter-fixture@example.com",
        "location": "Kakkanad", "latitude": 10.0124, "longitude": 76.3568,
        "injury_reported": True, "transcript": "Rider has private medical details",
    })
    assert report.status_code == 201, report.text
    incident_id = report.json()["incident_id"]
    assert report.json()["hospital"] is None
    assert report.json()["hospital_status"] == "NOTIFIED"
    assert [event["event"] for event in report.json()["timeline"]][-2:] == [
        "HOSPITAL_ASSIGNED", "HOSPITAL_NOTIFIED",
    ]
    hospital_emails = [
        message for message in client.mock_email_service.sent_messages
        if message.recipient == hospital_a["email"]
    ]
    assert len(hospital_emails) == 1
    assert incident_id in hospital_emails[0].subject
    assert "Kakkanad" in hospital_emails[0].body
    assert "reporter-fixture@example.com" not in hospital_emails[0].body
    assert "+15555550123" not in hospital_emails[0].body
    assert "private medical details" not in hospital_emails[0].body
    with client.testing_session_factory() as db:
        incident = db.get(Incident, incident_id)
        assert incident.hospital_id == hospital_a["id"]
        assert incident.hospital_status == "NOTIFIED"

    admin_dashboard = admin_call(client, "GET", "/api/incidents").json()
    assert any(item["id"] == incident_id for item in admin_dashboard)
    assert [row["id"] for row in client.get("/api/hospital/incidents", headers=headers_a).json()] == [incident_id]
    assert client.get("/api/hospital/incidents", headers=headers_b).json() == []
    assert client.get(f"/api/hospital/incidents/{incident_id}", headers=headers_b).status_code == 404
    assert client.get("/api/incidents", headers=headers_a).status_code == 403
    assert client.post(
        f"/api/incidents/{incident_id}/police", headers=headers_a, json={"status": "DISPATCHED"}
    ).status_code == 403

    accepted = client.post(f"/api/hospital/incidents/{incident_id}/accept", headers=headers_a, json={
        "message": "Hospital accepted; private internal note",
    })
    assert accepted.status_code == 200
    assert accepted.json()["hospital_status"] == "ACCEPTED"
    steps = [
        ("request", "REQUESTED", "AMBULANCE_REQUESTED"),
        ("dispatch", "DISPATCHED", "AMBULANCE_DISPATCHED"),
        ("en-route", "EN_ROUTE", "AMBULANCE_EN_ROUTE"),
        ("arrived", "ARRIVED", "AMBULANCE_ARRIVED"),
        ("transporting", "TRANSPORTING", "AMBULANCE_TRANSPORTING"),
        ("at-hospital", "AT_HOSPITAL", "AMBULANCE_AT_HOSPITAL"),
    ]
    for action, expected_status, event_name in steps:
        result = client.post(
            f"/api/hospital/incidents/{incident_id}/ambulance/{action}",
            headers=headers_a,
            json={},
        )
        assert result.status_code == 200, result.text
        assert result.json()["ambulance_status"] == expected_status
        assert result.json()["timeline"][-1]["event"] == event_name

    with client.testing_session_factory() as db:
        events = db.query(IncidentEvent).filter_by(incident_id=incident_id).all()
        hospital_events = [event for event in events if event.actor_role == "HOSPITAL"]
        assert len(hospital_events) == 7
        assert all(event.actor_id is not None for event in hospital_events)

    reporter_progress = client.get(
        f"/api/incidents/{incident_id}", headers=client.reporter_headers
    ).json()
    assert reporter_progress["hospital"]["name"] == "Hospital A"
    assert reporter_progress["hospital"]["distance_km"] < 1
    assert "email" not in reporter_progress["hospital"] and "phone" not in reporter_progress["hospital"]
    assert reporter_progress["hospital_status"] == "ACCEPTED"
    assert reporter_progress["ambulance_status"] == "AT_HOSPITAL"
    assert "transcript" not in reporter_progress
    assert all("message" not in event for event in reporter_progress["timeline"])
    assert all("private internal note" not in str(event) for event in reporter_progress["timeline"])


def test_police_cannot_change_hospital_or_ambulance_state(client):
    create_hospital(client)
    incident = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "witness@example.com",
        "location": "Kakkanad", "latitude": 10.0123, "longitude": 76.3567, "injury_reported": True,
    }).json()
    incident_id = incident["incident_id"]
    assert client.post(
        f"/api/incidents/{incident_id}/ambulance", headers=client.police_headers, json={"status": "DISPATCHED"}
    ).status_code == 403
    assert client.post(
        f"/api/incidents/{incident_id}/hospital", headers=client.police_headers, json={"status": "ACCEPTED"}
    ).status_code == 403
    assert client.post(
        f"/api/incidents/{incident_id}/police", headers=client.police_headers, json={"status": "DISPATCHED"}
    ).json()["police_status"] == "DISPATCHED"
    assert client.post(
        f"/api/incidents/{incident_id}/traffic", headers=client.police_headers,
        json={"status": "DIVERSION_INITIATED"},
    ).json()["traffic_status"] == "DIVERSION_INITIATED"


def test_hospital_decline_is_timeline_visible_and_rejects_ambulance_actions(client):
    hospital = create_hospital(client)
    _, headers = create_hospital_user(client, hospital["id"])
    incident = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "decline@example.com",
        "location": "Kakkanad", "latitude": 10.0123, "longitude": 76.3567, "injury_reported": True,
    }).json()
    incident_id = incident["incident_id"]
    declined = client.post(
        f"/api/hospital/incidents/{incident_id}/decline", headers=headers, json={"message": "Capacity unavailable"}
    )
    assert declined.status_code == 200
    assert declined.json()["hospital_status"] == "PENDING"
    events = [event["event"] for event in declined.json()["timeline"]]
    assert "HOSPITAL_DECLINED" in events
    assert events[-1] == "HOSPITAL_REASSIGNMENT_PENDING"
    assert client.post(
        f"/api/hospital/incidents/{incident_id}/ambulance/request", headers=headers, json={}
    ).status_code == 404


def test_hospital_decline_reassigns_to_nearest_other_active_hospital(client):
    original = create_hospital(client, "Original Hospital", 10.0123, 76.3567)
    alternative = create_hospital(client, "Alternative Hospital", 10.02, 76.36)
    inactive = create_hospital(client, "Inactive Hospital", 10.0124, 76.3568)
    assert admin_call(
        client, "PATCH", f"/api/admin/hospitals/{inactive['id']}", json={"active": False}
    ).json()["active"] is False
    _, original_headers = create_hospital_user(client, original["id"], "original@hospital.example")
    _, alternative_headers = create_hospital_user(client, alternative["id"], "alternative@hospital.example")

    report = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "reassign@example.com",
        "location": "Kakkanad Junction", "latitude": 10.0123, "longitude": 76.3567,
        "injury_reported": True, "transcript": "Rider has private medical details",
    })
    assert report.status_code == 201, report.text
    incident_id = report.json()["incident_id"]
    assert report.json()["hospital"] is None

    declined = client.post(
        f"/api/hospital/incidents/{incident_id}/decline",
        headers=original_headers,
        json={"message": "Capacity unavailable"},
    )
    assert declined.status_code == 200, declined.text
    assert declined.json()["hospital_status"] == "NOTIFIED"
    events = declined.json()["timeline"]
    assert [event["event"] for event in events][-3:] == [
        "HOSPITAL_DECLINED", "HOSPITAL_REASSIGNED", "HOSPITAL_NOTIFIED",
    ]
    assert "Alternative Hospital" in events[-2]["message"]
    assert "private medical details" not in str(events[-2:])
    assert client.get(f"/api/hospital/incidents/{incident_id}", headers=original_headers).status_code == 404
    assert client.get(f"/api/hospital/incidents/{incident_id}", headers=alternative_headers).status_code == 200


def test_report_with_missing_coordinates_remains_unassigned_and_trackable(client):
    report = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "no-coordinates@example.com",
        "location": "Near the old bridge", "injury_reported": True,
    })
    assert report.status_code == 201, report.text
    body = report.json()
    assert body["hospital"] is None
    assert body["hospital_status"] == "PENDING"
    with client.testing_session_factory() as db:
        stored = db.get(Incident, body["incident_id"])
        assert stored.latitude is None
        assert stored.longitude is None
        assert stored.hospital_id is None
        assert stored.status == "REPORTED"


def test_hospital_locator_failure_does_not_undo_report(client, monkeypatch):
    import app.routes.incidents as incident_routes

    def broken_locator(*_args, **_kwargs):
        raise RuntimeError("hospital database lookup failed")

    monkeypatch.setattr(incident_routes, "find_nearest_hospital", broken_locator)
    report = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "lookup-failure@example.com",
        "location": "Kakkanad", "latitude": 10.0123, "longitude": 76.3567, "injury_reported": True,
    })
    assert report.status_code == 201, report.text
    assert report.json()["hospital"] is None
    assert report.json()["hospital_status"] == "PENDING"
    with client.testing_session_factory() as db:
        stored = db.get(Incident, report.json()["incident_id"])
        assert stored is not None
        assert stored.hospital_id is None
        assert stored.status == "REPORTED"


def test_hospital_notification_failure_does_not_undo_assignment(client):
    hospital = create_hospital(client)

    class FailingHospitalEmailService:
        def send_hospital_assignment(self, **_kwargs):
            raise RuntimeError("SMTP unavailable")

        def send_incident_confirmation(self, **_kwargs):
            pass

    main_module.app.dependency_overrides[get_email_service] = FailingHospitalEmailService
    report = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "notify-failure@example.com",
        "location": "Kakkanad", "latitude": 10.0123, "longitude": 76.3567, "injury_reported": True,
    })
    assert report.status_code == 201, report.text
    assert report.json()["hospital"] is None
    with client.testing_session_factory() as db:
        stored = db.get(Incident, report.json()["incident_id"])
        assert stored is not None
        assert stored.hospital_id == hospital["id"]
        assert stored.hospital_status == "NOTIFIED"
