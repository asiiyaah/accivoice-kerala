"""District-scoped administration: state vs district admins, incident scoping, audit log."""

from test_incidents import client, main_module  # noqa: F401  shared app + database fixture

from app.services.districts import DISTRICT_CODES, district_for

KAKKANAD = (10.0159, 76.3419)  # Ernakulam (EKM)
KOZHIKODE = (11.2588, 75.7804)  # Kozhikode (KKD)


def admin(client, method, path, **kwargs):
    return client.request(method, path, headers=client.admin_headers, **kwargs)


def make_hospital(client, name, lat_lon, headers=None, **extra):
    body = {"name": name, "address": "Test", "latitude": lat_lon[0], "longitude": lat_lon[1], **extra}
    return client.post("/api/admin/hospitals", headers=headers or client.admin_headers, json=body)


def make_district_admin(client, district="EKM", email="ekm.admin@example.com"):
    response = admin(client, "POST", "/api/admin/district-admins", json={
        "name": f"{district} Admin", "email": email, "password": "district-admin-pass-1", "district": district,
    })
    assert response.status_code == 201, response.text
    headers = {"Authorization": f"Bearer {client.make_token(client.hospital_auth_user_id(email), email)}"}
    return response.json(), headers


def report(client, lat_lon, location="Test junction"):
    response = client.post("/api/incidents", json={
        "name": "Witness", "phone": "9847000000", "email": "witness@example.com",
        "location": location, "latitude": lat_lon[0], "longitude": lat_lon[1], "priority": "HIGH",
        "injury_reported": True,
    })
    assert response.status_code == 201, response.text
    return response.json()["incident_id"]


def test_district_lookup_uses_nearest_headquarters():
    assert len(DISTRICT_CODES) == 14
    assert district_for(*KAKKANAD) == "EKM"
    assert district_for(*KOZHIKODE) == "KKD"
    assert district_for(8.5241, 76.9366) == "TVM"
    assert district_for(None, None) is None
    assert district_for(51.5072, -0.1276) is None  # London: outside Kerala, not forced into a district


def test_districts_are_public_reference_data(client):
    districts = client.get("/api/districts").json()
    assert {d["code"] for d in districts} == set(DISTRICT_CODES)
    assert next(d for d in districts if d["code"] == "EKM")["headquarters"] == "Kakkanad"


def test_state_admin_hospital_district_derived_or_explicit(client):
    derived = make_hospital(client, "Derived Hospital", KAKKANAD)
    assert derived.status_code == 201 and derived.json()["district"] == "EKM"
    explicit = make_hospital(client, "Explicit Hospital", KAKKANAD, district="tsr")
    assert explicit.json()["district"] == "TSR"
    assert make_hospital(client, "Bad District", KAKKANAD, district="XYZ").status_code == 422


def test_district_admin_is_limited_to_own_district(client):
    ekm = make_hospital(client, "Ernakulam General", KAKKANAD).json()
    kkd = make_hospital(client, "Kozhikode General", KOZHIKODE).json()
    da, headers = make_district_admin(client)

    me = client.get("/api/auth/me", headers=headers).json()
    assert me["role"] == "DISTRICT_ADMIN" and me["district"] == "EKM"

    listed = client.get("/api/admin/hospitals", headers=headers).json()
    assert [h["id"] for h in listed] == [ekm["id"]]
    # Other districts' hospitals don't exist as far as this admin can tell.
    assert client.get(f"/api/admin/hospitals/{kkd['id']}", headers=headers).status_code == 404
    assert client.patch(f"/api/admin/hospitals/{kkd['id']}", headers=headers, json={"active": False}).status_code == 404
    assert client.post(f"/api/admin/hospitals/{kkd['id']}/users", headers=headers, json={
        "name": "X", "email": "x@kkd.example", "password": "hospital-pass-1234"}).status_code == 404

    # Creating: own district is forced; another district is refused.
    own = make_hospital(client, "New Ernakulam Clinic", KOZHIKODE, headers=headers)
    assert own.status_code == 201 and own.json()["district"] == "EKM"
    assert make_hospital(client, "Sneaky", KAKKANAD, headers=headers, district="KKD").status_code == 403
    assert client.patch(f"/api/admin/hospitals/{ekm['id']}", headers=headers, json={"district": "KKD"}).status_code == 403

    # Own hospitals: full management, including staff.
    assert client.patch(f"/api/admin/hospitals/{ekm['id']}", headers=headers, json={"phone": "0484"}).status_code == 200
    staff = client.post(f"/api/admin/hospitals/{ekm['id']}/users", headers=headers, json={
        "name": "Desk", "email": "desk@ekm.example", "password": "hospital-pass-1234"})
    assert staff.status_code == 201
    # ...but not staff of another district's hospital (created by the state admin).
    other_staff = admin(client, "POST", f"/api/admin/hospitals/{kkd['id']}/users", json={
        "name": "KKD Desk", "email": "desk@kkd.example", "password": "hospital-pass-1234"}).json()
    assert client.patch(f"/api/admin/users/{other_staff['id']}", headers=headers, json={"is_active": False}).status_code == 404
    assert client.patch(f"/api/admin/users/{staff.json()['id']}", headers=headers, json={"is_active": False}).status_code == 200


def test_only_state_admin_manages_district_admins(client):
    da, headers = make_district_admin(client)
    assert client.get("/api/admin/district-admins", headers=headers).status_code == 403
    assert client.post("/api/admin/district-admins", headers=headers, json={
        "name": "Y", "email": "y@example.com", "password": "district-admin-pass-1", "district": "EKM"}).status_code == 403
    assert client.post(f"/api/admin/users/{da['id']}/link-identity", headers=headers).status_code == 403
    assert client.get("/api/admin/district-admins", headers=client.police_headers).status_code == 403

    listed = admin(client, "GET", "/api/admin/district-admins").json()
    assert [u["email"] for u in listed] == ["ekm.admin@example.com"]
    assert admin(client, "POST", "/api/admin/district-admins", json={
        "name": "Z", "email": "z@example.com", "password": "district-admin-pass-1", "district": "NOPE"}).status_code == 422

    # Deactivation takes effect immediately on every admin endpoint.
    assert admin(client, "PATCH", f"/api/admin/district-admins/{da['id']}", json={"is_active": False}).status_code == 200
    assert client.get("/api/admin/hospitals", headers=headers).status_code == 403


def test_district_admin_sees_only_own_district_incidents_read_only(client):
    make_hospital(client, "Ernakulam General", KAKKANAD)
    ekm_incident = report(client, KAKKANAD, "Kakkanad Junction")
    kkd_incident = report(client, KOZHIKODE, "Kozhikode Beach Road")
    _, headers = make_district_admin(client)

    listed = client.get("/api/incidents", headers=headers).json()
    assert [i["id"] for i in listed] == [ekm_incident]
    assert listed[0]["district"] == "EKM"
    assert client.get(f"/api/incidents/{ekm_incident}", headers=headers).status_code == 200
    assert client.get(f"/api/incidents/{kkd_incident}", headers=headers).status_code == 404
    # A district parameter can't widen a district admin's scope.
    assert client.get("/api/incidents?district=KKD", headers=headers).json()[0]["id"] == ekm_incident

    # Separation of duties: admins configure, police respond.
    assert client.patch(f"/api/incidents/{ekm_incident}/response", headers=headers,
                        json={"police_status": "DISPATCHED"}).status_code == 403
    assert client.post(f"/api/incidents/{ekm_incident}/resolve", headers=headers).status_code == 403

    # Police see everything and can filter by district.
    police = client.get("/api/incidents?district=KKD", headers=client.police_headers).json()
    assert [i["id"] for i in police] == [kkd_incident]


def test_routing_ignores_district_boundaries(client):
    # The only hospital is registered under Thrissur, but it is the nearest to an
    # Ernakulam accident — it must still be assigned. Districts never limit routing.
    tsr = make_hospital(client, "Border Hospital", (10.0300, 76.3500), district="TSR", email="er@border.example").json()
    incident_id = report(client, KAKKANAD)
    incident = client.get(f"/api/incidents/{incident_id}", headers=client.police_headers).json()
    assert incident["district"] == "EKM"
    with client.testing_session_factory() as db:
        from app.models.incident import Incident
        assert db.get(Incident, incident_id).hospital_id == tsr["id"]


def test_audit_log_records_changes_and_is_district_scoped(client, monkeypatch):
    import app.routes.admin as admin_routes

    identity_updates = []
    monkeypatch.setattr(admin_routes, "update_supabase_auth_user", lambda uid, **changes: identity_updates.append((uid, changes)))
    ekm = make_hospital(client, "Ernakulam General", KAKKANAD).json()
    kkd = make_hospital(client, "Kozhikode General", KOZHIKODE).json()
    da, headers = make_district_admin(client)
    assert client.patch(f"/api/admin/hospitals/{ekm['id']}", headers=headers, json={"active": False}).status_code == 200
    assert admin(client, "PATCH", f"/api/admin/district-admins/{da['id']}",
                 json={"password": "new-district-pass-99"}).status_code == 200

    log = admin(client, "GET", "/api/admin/audit-log").json()
    actions = [entry["action"] for entry in log]
    assert actions[:2] == ["district_admin.password_reset", "hospital.deactivated"]
    assert {"hospital.created", "district_admin.created"} <= set(actions)
    deactivated = next(e for e in log if e["action"] == "hospital.deactivated")
    assert deactivated["actor_role"] == "DISTRICT_ADMIN" and deactivated["district"] == "EKM"
    assert deactivated["changes"] == {"active": {"from": True, "to": False}}
    reset = next(e for e in log if e["action"] == "district_admin.password_reset")
    assert reset["changes"] == {"password": "changed"}  # never the password itself
    assert identity_updates == [(client.hospital_auth_user_id(da['email']), {"password": "new-district-pass-99"})]
    assert "new-district-pass-99" not in str(log)

    # The district admin sees only Ernakulam's history (not Kozhikode's hospital creation).
    own_log = client.get("/api/admin/audit-log?district=KKD", headers=headers).json()
    assert own_log and all(entry["district"] == "EKM" for entry in own_log)
    assert all(entry["target_id"] != str(kkd["id"]) for entry in own_log)
    assert client.get("/api/admin/audit-log", headers=client.police_headers).status_code == 403
