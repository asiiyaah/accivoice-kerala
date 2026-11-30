"""Police-first flow: police verify every report; only injury reports pre-alert a hospital."""

from test_incidents import client, main_module, police_call, tracking_token_from_mock_email  # noqa: F401

from test_hospital_admin import create_hospital, create_hospital_user

KAKKANAD = {"location": "Kakkanad Junction", "latitude": 10.0123, "longitude": 76.3567}


def report(client, injury: bool, email="witness@example.com"):
    response = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": email,
        "transcript": "Two cars collided", "vehicles": ["car"], "priority": "HIGH" if injury else "MEDIUM",
        "injury_reported": injury, **KAKKANAD,
    })
    assert response.status_code == 201, response.text
    return response.json()


def test_report_without_injury_goes_to_police_only(client):
    hospital = create_hospital(client)
    _, hospital_headers = create_hospital_user(client, hospital["id"])
    body = report(client, injury=False)
    assert body["hospital"] is None
    assert body["hospital_status"] == "NOT_REQUIRED"
    assert body["verification_status"] == "PENDING"
    seen = police_call(client, "GET", f"/api/incidents/{body['incident_id']}").json()
    assert seen["verification_status"] == "PENDING" and seen["hospital_status"] == "NOT_REQUIRED"
    assert client.get(f"/api/hospital/incidents/{body['incident_id']}", headers=hospital_headers).status_code == 404
    assert client.get("/api/hospital/incidents", headers=hospital_headers).json() == []


def test_injury_report_pre_alerts_hospital_while_unverified(client):
    hospital = create_hospital(client)
    _, hospital_headers = create_hospital_user(client, hospital["id"])
    body = report(client, injury=True)
    assert body["hospital"]["id"] == hospital["id"] and body["hospital_status"] == "NOTIFIED"
    seen = client.get(f"/api/hospital/incidents/{body['incident_id']}", headers=hospital_headers).json()
    assert seen["verification_status"] == "PENDING"
    assert "pre-alerted" in seen["timeline"][-1]["message"]
    # The hospital can get ready (accept) without waiting for police.
    accepted = client.post(f"/api/hospital/incidents/{body['incident_id']}/accept", headers=hospital_headers, json={})
    assert accepted.status_code == 200 and accepted.json()["hospital_status"] == "ACCEPTED"


def test_police_verify_is_idempotent_and_police_only(client):
    incident_id = report(client, injury=False)["incident_id"]
    for headers in (client.reporter_headers, client.admin_headers):
        assert client.post(f"/api/incidents/{incident_id}/verify", headers=headers).status_code == 403
    first = police_call(client, "POST", f"/api/incidents/{incident_id}/verify").json()
    again = police_call(client, "POST", f"/api/incidents/{incident_id}/verify").json()
    assert first["verification_status"] == again["verification_status"] == "VERIFIED"
    assert [e["event"] for e in again["timeline"]].count("POLICE_VERIFIED") == 1


def test_dispatching_police_verifies_the_report(client):
    incident_id = report(client, injury=False)["incident_id"]
    body = police_call(client, "POST", f"/api/incidents/{incident_id}/police", json={"status": "DISPATCHED"}).json()
    assert body["verification_status"] == "VERIFIED"
    assert "POLICE_VERIFIED" in [e["event"] for e in body["timeline"]]


def test_rejecting_withdraws_hospital_and_closes_report(client):
    hospital = create_hospital(client)
    _, hospital_headers = create_hospital_user(client, hospital["id"])
    incident_id = report(client, injury=True)["incident_id"]
    assert police_call(client, "POST", f"/api/incidents/{incident_id}/reject", json={"reason": "NOPE"}).status_code == 422
    rejected = police_call(client, "POST", f"/api/incidents/{incident_id}/reject",
                           json={"reason": "FALSE_REPORT", "note": "Caller admitted prank"}).json()
    assert rejected["verification_status"] == "REJECTED"
    assert rejected["status"] == "RESOLVED"
    assert rejected["hospital_status"] == "WITHDRAWN"
    events = [e["event"] for e in rejected["timeline"]]
    assert events[-2:] == ["REPORT_REJECTED", "HOSPITAL_WITHDRAWN"]
    assert "false report" in rejected["timeline"][-2]["message"]
    # Nothing else can happen on a rejected report.
    assert client.post(f"/api/hospital/incidents/{incident_id}/accept", headers=hospital_headers, json={}).status_code == 409
    assert police_call(client, "POST", f"/api/incidents/{incident_id}/police", json={"status": "DISPATCHED"}).status_code == 409
    assert police_call(client, "POST", f"/api/incidents/{incident_id}/verify").status_code == 409
    assert police_call(client, "POST", f"/api/incidents/{incident_id}/request-hospital").status_code == 409


def test_verified_report_cannot_be_rejected(client):
    incident_id = report(client, injury=False)["incident_id"]
    police_call(client, "POST", f"/api/incidents/{incident_id}/verify")
    assert police_call(client, "POST", f"/api/incidents/{incident_id}/reject", json={"reason": "DUPLICATE"}).status_code == 409


def test_police_can_request_a_hospital_for_a_no_injury_report(client):
    incident_id = report(client, injury=False)["incident_id"]
    # No hospital in the system yet.
    assert police_call(client, "POST", f"/api/incidents/{incident_id}/request-hospital").status_code == 409
    hospital = create_hospital(client)
    _, hospital_headers = create_hospital_user(client, hospital["id"])
    body = police_call(client, "POST", f"/api/incidents/{incident_id}/request-hospital").json()
    assert body["hospital_status"] == "NOTIFIED" and body["verification_status"] == "VERIFIED"
    assert client.get(f"/api/hospital/incidents/{incident_id}", headers=hospital_headers).status_code == 200
    assert police_call(client, "POST", f"/api/incidents/{incident_id}/request-hospital").status_code == 409


def test_witness_tracking_shows_verification(client):
    incident_id = report(client, injury=False, email="tracker@example.com")["incident_id"]
    token = tracking_token_from_mock_email(client)
    police_call(client, "POST", f"/api/incidents/{incident_id}/verify")
    body = client.get(f"/api/incidents/{incident_id}/guest-tracking", headers={"X-Guest-Tracking-Token": token}).json()
    assert body["verification_status"] == "VERIFIED"
    assert "Police verified the report" in [e["message"] for e in body["timeline"]]


def test_police_see_witness_contact_to_call_back(client):
    incident_id = report(client, injury=False, email="callme@example.com")["incident_id"]
    detail = police_call(client, "GET", f"/api/incidents/{incident_id}").json()
    assert detail["witness"] == {"name": "Witness", "phone": "+15555550123"}
    listed = next(i for i in police_call(client, "GET", "/api/incidents").json() if i["id"] == incident_id)
    assert listed["witness"]["phone"] == "+15555550123"
    # Still there after a police action (the screen keeps showing it).
    verified = police_call(client, "POST", f"/api/incidents/{incident_id}/verify").json()
    assert verified["witness"]["name"] == "Witness"


def test_witness_contact_is_police_only(client):
    hospital = create_hospital(client)
    _, hospital_headers = create_hospital_user(client, hospital["id"])
    incident_id = report(client, injury=True, email="private@example.com")["incident_id"]
    admin_detail = client.get(f"/api/incidents/{incident_id}", headers=client.admin_headers).json()
    assert admin_detail["witness"] is None
    assert all(i["witness"] is None for i in client.get("/api/incidents", headers=client.admin_headers).json())
    hospital_detail = client.get(f"/api/hospital/incidents/{incident_id}", headers=hospital_headers).json()
    assert hospital_detail.get("witness") is None
    assert "+15555550123" not in str(hospital_detail) and "private@example.com" not in str(hospital_detail)
    accepted = client.post(f"/api/hospital/incidents/{incident_id}/accept", headers=hospital_headers, json={}).json()
    assert accepted.get("witness") is None


def test_ambulance_steps_must_follow_in_order_through_handover(client):
    hospital = create_hospital(client)
    _, headers = create_hospital_user(client, hospital["id"])
    incident_id = report(client, injury=True, email="order@example.com")["incident_id"]
    client.post(f"/api/hospital/incidents/{incident_id}/accept", headers=headers, json={})
    step = lambda action: client.post(f"/api/hospital/incidents/{incident_id}/ambulance/{action}", headers=headers, json={})
    # Can't skip ahead to the hospital handover.
    assert step("at-hospital").status_code == 409
    for action in ("request", "dispatch", "en-route", "arrived"):
        assert step(action).status_code == 200
    assert step("at-hospital").status_code == 409  # must be transporting first
    assert step("transporting").json()["ambulance_status"] == "TRANSPORTING"
    done = step("at-hospital").json()
    assert done["ambulance_status"] == "AT_HOSPITAL"
    token = tracking_token_from_mock_email(client)
    guest = client.get(f"/api/incidents/{incident_id}/guest-tracking", headers={"X-Guest-Tracking-Token": token}).json()
    messages = [e["message"] for e in guest["timeline"]]
    assert "Patient is being taken to hospital" in messages and "Patient handed over at the hospital" in messages


def test_minor_report_can_close_without_police_attendance(client):
    incident_id = report(client, injury=False, email="minor@example.com")["incident_id"]
    police_call(client, "POST", f"/api/incidents/{incident_id}/verify")
    closed = police_call(client, "POST", f"/api/incidents/{incident_id}/resolve").json()
    assert closed["status"] == "RESOLVED"
    assert closed["timeline"][-1]["message"] == "Incident resolved — closed without police attendance"


def test_attended_incident_resolves_normally_and_rejected_cannot_resolve(client):
    attended = report(client, injury=True, email="attended@example.com")["incident_id"]
    police_call(client, "POST", f"/api/incidents/{attended}/police", json={"status": "DISPATCHED"})
    closed = police_call(client, "POST", f"/api/incidents/{attended}/resolve").json()
    assert closed["timeline"][-1]["message"] == "Incident resolved"
    rejected = report(client, injury=False, email="rej@example.com")["incident_id"]
    police_call(client, "POST", f"/api/incidents/{rejected}/reject", json={"reason": "DUPLICATE"})
    assert police_call(client, "POST", f"/api/incidents/{rejected}/resolve").status_code == 409


def test_location_source_and_gps_accuracy_reach_police_and_hospital(client):
    hospital = create_hospital(client)
    _, hospital_headers = create_hospital_user(client, hospital["id"])
    body = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "gps@example.com", "transcript": "Crash",
        "injury_reported": True, "location_source": "GPS", "location_accuracy_m": 14, **KAKKANAD,
    })
    assert body.status_code == 201, body.text
    incident_id = body.json()["incident_id"]
    seen = police_call(client, "GET", f"/api/incidents/{incident_id}").json()
    assert (seen["location_source"], seen["location_accuracy_m"]) == ("GPS", 14)
    at_hospital = client.get(f"/api/hospital/incidents/{incident_id}", headers=hospital_headers).json()
    assert (at_hospital["location_source"], at_hospital["location_accuracy_m"]) == ("GPS", 14)


def test_location_source_is_dropped_without_coordinates_and_accuracy_only_for_gps(client):
    no_coords = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "nopos@example.com", "location": "Near the old bridge",
        "location_source": "GPS", "location_accuracy_m": 10,
    }).json()["incident_id"]
    seen = police_call(client, "GET", f"/api/incidents/{no_coords}").json()
    assert seen["location_source"] is None and seen["location_accuracy_m"] is None
    place = client.post("/api/incidents", json={
        "name": "Witness", "phone": "+15555550123", "email": "place@example.com",
        "location_source": "PLACE", "location_accuracy_m": 10, **KAKKANAD,
    }).json()["incident_id"]
    seen = police_call(client, "GET", f"/api/incidents/{place}").json()
    assert seen["location_source"] == "PLACE" and seen["location_accuracy_m"] is None
    bad = client.post("/api/incidents", json={
        "name": "W", "phone": "+15555550123", "email": "bad@example.com", "location_source": "GUESS", **KAKKANAD,
    })
    assert bad.status_code == 422
