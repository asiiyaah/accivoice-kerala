from app.models.incident import Incident, IncidentEvent


from test_incidents import client  # shared application and database fixture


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
    login = client.post("/api/auth/login", json={"email": email, "password": "hospital-password-123"})
    assert login.status_code == 200, login.text
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    return user, headers


def test_admin_hospital_management_and_user_provisioning(client):
    hospital = create_hospital(client)
    assert admin_call(client, "GET", "/api/admin/hospitals").json()[0]["id"] == hospital["id"]
    user, headers = create_hospital_user(client, hospital["id"])
    assert user["role"] == "HOSPITAL"
    assert user["hospital_id"] == hospital["id"]
    assert "password_hash" not in user
    assert client.get("/api/auth/me", headers=headers).json()["hospital_id"] == hospital["id"]

    disabled_user = admin_call(client, "PATCH", f"/api/admin/users/{user['id']}", json={"is_active": False})
    assert disabled_user.status_code == 200
    assert disabled_user.json()["is_active"] is False
    assert client.get("/api/hospital/incidents", headers=headers).status_code == 403
    assert admin_call(client, "PATCH", f"/api/admin/users/{user['id']}", json={"is_active": True}).status_code == 200

    deactivated = admin_call(client, "PATCH", f"/api/admin/hospitals/{hospital['id']}", json={"active": False})
    assert deactivated.status_code == 200
    assert deactivated.json()["active"] is False
    assert client.post("/api/auth/login", json={
        "email": "operator@hospital.example", "password": "hospital-password-123",
    }).status_code == 403


def test_only_admin_can_manage_hospitals_and_registration_is_reporter_only(client):
    hospital = create_hospital(client)
    reporter_user = client.post("/api/auth/register", json={
        "name": "Reporter", "email": "new-reporter@example.com", "password": "reporter-password-123",
    }).json()
    reporter_headers = {"Authorization": f"Bearer {reporter_user['access_token']}"}
    user, hospital_headers = create_hospital_user(client, hospital["id"])
    assert user["role"] == "HOSPITAL"

    body = {"name": "Rejected Hospital", "latitude": 10.0, "longitude": 76.0}
    assert client.post("/api/admin/hospitals", headers=reporter_headers, json=body).status_code == 403
    assert client.post("/api/admin/hospitals", headers=client.police_headers, json=body).status_code == 403
    assert client.post("/api/admin/hospitals", headers=hospital_headers, json=body).status_code == 403
    assert client.post("/api/auth/register", json={
        "name": "Escalation", "email": "admin-attempt@example.com", "password": "some-password-123",
        "role": "ADMIN",
    }).status_code == 422
    assert client.post("/api/auth/register", json={
        "name": "Escalation", "email": "hospital-attempt@example.com", "password": "some-password-123",
        "role": "HOSPITAL", "hospital_id": hospital["id"],
    }).status_code == 422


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
        assert len(hospital_events) == 5
        assert all(event.actor_id is not None for event in hospital_events)

    reporter_progress = client.get(
        f"/api/incidents/{incident_id}", headers=client.reporter_headers
    ).json()
    assert reporter_progress["hospital_status"] == "ACCEPTED"
    assert reporter_progress["ambulance_status"] == "ARRIVED"
    assert "transcript" not in reporter_progress
    assert all("message" not in event for event in reporter_progress["timeline"])
    assert all("private internal note" not in str(event) for event in reporter_progress["timeline"])


def test_police_cannot_change_hospital_or_ambulance_state(client):
    create_hospital(client)
    incident = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "witness@example.com",
        "location": "Kakkanad", "latitude": 10.0123, "longitude": 76.3567,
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
        "location": "Kakkanad", "latitude": 10.0123, "longitude": 76.3567,
    }).json()
    incident_id = incident["incident_id"]
    declined = client.post(
        f"/api/hospital/incidents/{incident_id}/decline", headers=headers, json={"message": "Capacity unavailable"}
    )
    assert declined.status_code == 200
    assert declined.json()["hospital_status"] == "DECLINED"
    assert declined.json()["timeline"][-1]["event"] == "HOSPITAL_DECLINED"
    assert client.post(
        f"/api/hospital/incidents/{incident_id}/ambulance/request", headers=headers, json={}
    ).status_code == 409
