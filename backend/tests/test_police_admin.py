"""Police officer accounts: managed by the state admin only, audited."""

from test_incidents import client, main_module  # noqa: F401  shared app + database fixture

from test_district_admin import make_district_admin


def admin(client, method, path, **kwargs):
    return client.request(method, path, headers=client.admin_headers, **kwargs)


def officer(name="Officer Anil", email="Anil.Officer@Example.com"):
    return {"name": name, "email": email, "password": "police-pass-12345"}


def test_state_admin_creates_lists_and_updates_police(client, monkeypatch):
    from app.routes import admin as admin_routes

    identity_updates = []
    monkeypatch.setattr(admin_routes, "update_supabase_auth_user", lambda uid, **ch: identity_updates.append((uid, ch)))

    created = admin(client, "POST", "/api/admin/police-users", json=officer())
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["role"] == "POLICE" and body["email"] == "anil.officer@example.com" and body["is_active"] is True

    # New officer can sign in and reach the control room list.
    headers = {"Authorization": f"Bearer {client.make_token(client.hospital_auth_user_id(body['email']), body['email'])}"}
    assert client.get("/api/incidents", headers=headers).status_code == 200

    listed = admin(client, "GET", "/api/admin/police-users").json()
    assert {u["email"] for u in listed} == {"police-fixture@example.com", "anil.officer@example.com"}

    assert admin(client, "POST", "/api/admin/police-users", json=officer(email="anil.officer@example.com")).status_code == 409
    assert admin(client, "POST", "/api/admin/police-users", json={**officer(email="x@y.example"), "password": "short"}).status_code == 422

    deactivated = admin(client, "PATCH", f"/api/admin/police-users/{body['id']}", json={"is_active": False})
    assert deactivated.status_code == 200 and deactivated.json()["is_active"] is False
    assert client.get("/api/incidents", headers=headers).status_code in (401, 403)

    reset = admin(client, "PATCH", f"/api/admin/police-users/{body['id']}", json={"password": "new-police-pass-123"})
    assert reset.status_code == 200
    assert identity_updates and identity_updates[-1][1] == {"password": "new-police-pass-123"}

    actions = [e["action"] for e in admin(client, "GET", "/api/admin/audit-log").json()]
    assert actions[:3] == ["police_user.password_reset", "police_user.deactivated", "police_user.created"]
    log = admin(client, "GET", "/api/admin/audit-log").json()
    assert "new-police-pass-123" not in str(log)


def test_police_patch_only_touches_police_accounts(client):
    da, _ = make_district_admin(client)
    assert admin(client, "PATCH", f"/api/admin/police-users/{da['id']}", json={"is_active": False}).status_code == 404
    assert admin(client, "PATCH", "/api/admin/police-users/999999", json={"is_active": False}).status_code == 404


def test_only_state_admin_manages_police(client):
    _, district_headers = make_district_admin(client)
    for headers in (district_headers, client.police_headers, client.reporter_headers):
        assert client.get("/api/admin/police-users", headers=headers).status_code == 403
        assert client.post("/api/admin/police-users", headers=headers, json=officer()).status_code == 403
    assert client.get("/api/admin/police-users").status_code == 401
