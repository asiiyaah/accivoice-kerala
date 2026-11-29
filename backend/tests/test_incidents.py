import hashlib
import secrets
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.schema import CreateTable
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.main as main_module
from app.config import Settings
from app.database import Base, build_engine, get_db, init_db, normalize_database_url
from app.models.guest_tracking_credential import GuestTrackingCredential
from app.models.hospital import Hospital
from app.models.incident import Incident, IncidentEvent
from app.models.incident_claim import IncidentClaim, utc_now as claim_utc_now
from app.models.reporter import Reporter
from app.models.user import User
import app.routes.dependencies as auth_dependencies
import app.routes.admin as admin_routes
from app.services.email import MockEmailService, get_email_service
from jwt.exceptions import InvalidTokenError

TEST_PASSWORD_HASH = "legacy-test-password-hash"


@pytest.fixture
def client(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(engine)
    db = TestingSession()
    reporter = User(name="Test Reporter", email="reporter-fixture@example.com", auth_user_id="test-reporter", password_hash=TEST_PASSWORD_HASH, role="REPORTER")
    police = User(name="Test Officer", email="police-fixture@example.com", auth_user_id="test-police", password_hash=TEST_PASSWORD_HASH, role="POLICE")
    admin = User(name="Test Admin", email="admin-fixture@example.com", auth_user_id="test-admin", password_hash=TEST_PASSWORD_HASH, role="ADMIN")
    db.add_all([reporter, police, admin])
    db.commit()
    reporter_id, police_id, admin_id = reporter.id, police.id, admin.id
    db.close()

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    token_claims = {}
    def make_token(sub, email):
        token = secrets.token_urlsafe(24)
        token_claims[token] = {"sub": sub, "email": email}
        return token
    def fake_validate_token(token):
        try:
            return token_claims[token]
        except KeyError as exc:
            raise InvalidTokenError("Invalid test token") from exc

    monkeypatch.setattr(auth_dependencies, "validate_supabase_access_token", fake_validate_token)
    monkeypatch.setattr(
        admin_routes, "create_supabase_auth_user",
        lambda email, _password, _name: {"id": f"test-hospital:{email}"},
    )

    monkeypatch.setattr(main_module, "init_db", lambda: Base.metadata.create_all(engine))
    main_module.app.dependency_overrides[get_db] = override_get_db
    mock_email_service = MockEmailService()
    main_module.app.dependency_overrides[get_email_service] = lambda: mock_email_service
    with TestClient(main_module.app) as test_client:
        test_client.reporter_id = reporter_id
        test_client.make_token = make_token
        test_client.reporter_headers = {"Authorization": f"Bearer {make_token('test-reporter', 'reporter-fixture@example.com')}"}
        test_client.police_headers = {"Authorization": f"Bearer {make_token('test-police', 'police-fixture@example.com')}"}
        test_client.admin_headers = {"Authorization": f"Bearer {make_token('test-admin', 'admin-fixture@example.com')}"}
        test_client.testing_session_factory = TestingSession
        test_client.mock_email_service = mock_email_service
        yield test_client
    main_module.app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()


def create_incident(client):
    response = client.post("/api/incidents", headers=client.reporter_headers, json={
        "name": "Test Reporter", "phone": "+15555550123", "email": "reporter-fixture@example.com",
        "transcript": "Bike and car collision near Kakkanad",
        "location": "Kakkanad Junction", "latitude": 10.0123, "longitude": 76.3567,
        "vehicles": ["bike", "car"], "injury_reported": True,
        "road_blocked": True, "priority": "HIGH",
    })
    assert response.status_code == 201
    return response.json()


def create_guest_incident(client, email="guest@example.com", phone="+15555550456"):
    return client.post("/api/incidents", json={
        "name": "Guest Witness", "phone": phone, "email": email,
        "transcript": "A road accident was seen near Kakkanad",
        "location": "Kakkanad Junction", "latitude": 10.0123, "longitude": 76.3567,
        "vehicles": ["bike"], "injury_reported": True, "road_blocked": False, "priority": "HIGH",
    })


def police_call(client, method, path, **kwargs):
    return client.request(method, path, headers=client.police_headers, **kwargs)


def claim_token_from_mock_email(client):
    message = client.mock_email_service.sent_messages[-1]
    link = next(line for line in message.body.splitlines() if "create-account#" in line)
    return parse_qs(urlparse(link).fragment)["claim_token"][0]


def tracking_token_from_mock_email(client):
    message = client.mock_email_service.sent_messages[-1]
    link = next(line for line in message.body.splitlines() if "/track/" in line)
    return parse_qs(urlparse(link).fragment)["token"][0]


def test_reporter_registration_login_current_user_and_password_redaction(client):
    email = "new.reporter@example.com"
    headers = {"Authorization": f"Bearer {client.make_token('supabase-reporter', email)}"}
    registered = client.post("/api/auth/register", headers=headers, json={"name": "New Reporter"})
    assert registered.status_code == 201
    body = registered.json()
    assert body["email"] == "new.reporter@example.com"
    assert body["role"] == "REPORTER"
    assert "password_hash" not in body
    current_user = client.get("/api/auth/me", headers=headers)
    assert current_user.status_code == 200
    assert current_user.json() == body
    assert "password_hash" not in current_user.json()

    duplicate = client.post("/api/auth/register", headers=headers, json={"name": "New Reporter"})
    assert duplicate.status_code == 201
    police_escalation = client.post("/api/auth/register", headers=headers, json={"name": "New Reporter", "role": "POLICE"})
    assert police_escalation.status_code == 422
    assert client.post("/api/auth/login", json={}).status_code == 410
    with client.testing_session_factory() as db:
        stored = db.scalar(select(User).where(User.email == email))
        assert stored.auth_user_id == "supabase-reporter"
        assert stored.password_hash is None


def test_protected_endpoints_require_token_but_analysis_is_public(client):
    assert create_guest_incident(client).status_code == 201
    assert client.get("/api/incidents").status_code == 401
    assert client.get("/api/incidents/ACC-9999").status_code == 401
    assert client.post("/api/incidents/ACC-1001/police", json={"status": "DISPATCHED"}).status_code == 401
    assert client.post("/api/analyze", json={"transcript": "accident"}).status_code == 200


def test_guest_reporting_matches_reporters_and_sends_secure_claim_email(client):
    first = create_guest_incident(client)
    assert first.status_code == 201
    incident = first.json()
    assert incident["status"] == "REPORTED"
    assert incident["police_status"] == "PENDING"
    assert "email" not in incident and "phone" not in incident

    message = client.mock_email_service.sent_messages[-1]
    assert message.recipient == "guest@example.com"
    assert incident["incident_id"] in message.body
    assert "Track this incident securely without creating an account" in message.body
    assert "does not show contact or medical details" in message.body
    tracking_link = next(line for line in message.body.splitlines() if "/track/" in line)
    parsed_tracking_link = urlparse(tracking_link)
    assert parsed_tracking_link.query == ""
    assert parsed_tracking_link.fragment.startswith("token=")
    tracking_token = tracking_token_from_mock_email(client)
    token = claim_token_from_mock_email(client)
    assert tracking_token != token
    assert tracking_token not in str(incident)
    assert token not in str(incident)
    with client.testing_session_factory() as db:
        reporter = db.get(Reporter, db.get(Incident, incident["incident_id"]).reporter_id)
        claim = db.scalar(select(IncidentClaim).where(IncidentClaim.incident_id == incident["incident_id"]))
        tracking = db.scalar(select(GuestTrackingCredential).where(
            GuestTrackingCredential.incident_id == incident["incident_id"]
        ))
        assert reporter.user_id is None
        assert claim.token_hash == hashlib.sha256(token.encode()).hexdigest()
        assert claim.claimed_at is None
        assert tracking.token_hash == hashlib.sha256(tracking_token.encode()).hexdigest()
        assert tracking.token_hash != tracking_token

    second = create_guest_incident(client)
    assert second.status_code == 201
    with client.testing_session_factory() as db:
        reporters = db.scalars(select(Reporter).where(Reporter.email == "guest@example.com")).all()
        assert len(reporters) == 1


def test_guest_tracking_returns_only_safe_operational_fields_and_timeline(client):
    incident = create_guest_incident(client).json()
    token = tracking_token_from_mock_email(client)
    with client.testing_session_factory() as db:
        stored = db.get(Incident, incident["incident_id"])
        hospital = Hospital(
            name="Public Hospital Name", address="Kochi", phone="+914841234567",
            email="private-staff@example.com", latitude=10.02, longitude=76.36,
        )
        db.add(hospital)
        db.flush()
        stored.hospital_id = hospital.id
        stored.hospital_status = "ACCEPTED"
        db.add_all([
            IncidentEvent(
                incident_id=stored.id, event="HOSPITAL_ACCEPTED",
                message="private internal treatment note", actor_role="HOSPITAL", actor_id=999,
            ),
            IncidentEvent(
                incident_id=stored.id, event="OFFICER_VOICE_UPDATE",
                message="private voice transcript", actor_role="POLICE", actor_id=998,
            ),
            IncidentEvent(
                incident_id=stored.id, event="UNKNOWN_INTERNAL_EVENT",
                message="unknown private event", actor_role="ADMIN", actor_id=997,
            ),
        ])
        db.commit()

    response = client.get(
        f"/api/incidents/{incident['incident_id']}/guest-tracking",
        headers={"X-Guest-Tracking-Token": token},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {
        "incident_id", "location", "priority", "status", "police_status", "ambulance_status",
        "hospital_status", "traffic_status", "assigned_hospital_name", "created_at", "updated_at", "timeline",
    }
    assert body["incident_id"] == incident["incident_id"]
    assert body["assigned_hospital_name"] == "Public Hospital Name"
    assert "name" not in body and "phone" not in body and "email" not in body
    assert "transcript" not in body and "vehicles" not in body and "injury_reported" not in body
    assert "latitude" not in body and "longitude" not in body
    assert "hospital_id" not in body and "reporter_id" not in body and "actor_id" not in str(body)
    assert "private internal treatment note" not in str(body)
    assert "private voice transcript" not in str(body)
    assert "unknown private event" not in str(body)
    assert token not in str(body)
    assert all(set(event) == {"timestamp", "event", "message"} for event in body["timeline"])
    assert any(event["event"] == "HOSPITAL_ACCEPTED" for event in body["timeline"])
    assert all("private" not in event["message"] for event in body["timeline"])


def test_guest_tracking_requires_valid_incident_scoped_token(client):
    incident_a = create_guest_incident(client, email="guest-a@example.com").json()
    token_a = tracking_token_from_mock_email(client)
    incident_b = create_guest_incident(client, email="guest-b@example.com").json()

    endpoint_a = f"/api/incidents/{incident_a['incident_id']}/guest-tracking"
    endpoint_b = f"/api/incidents/{incident_b['incident_id']}/guest-tracking"
    assert client.get(endpoint_a).status_code == 404
    assert client.get(endpoint_a, headers={"X-Guest-Tracking-Token": secrets.token_urlsafe(32)}).status_code == 404
    assert client.get(f"{endpoint_a}?token={token_a}").status_code == 404
    assert client.get(endpoint_b, headers={"X-Guest-Tracking-Token": token_a}).status_code == 404


def test_expired_guest_tracking_token_is_rejected(client):
    incident = create_guest_incident(client).json()
    token = tracking_token_from_mock_email(client)
    with client.testing_session_factory() as db:
        credential = db.scalar(select(GuestTrackingCredential).where(
            GuestTrackingCredential.incident_id == incident["incident_id"]
        ))
        credential.expires_at = claim_utc_now() - timedelta(minutes=1)
        db.commit()
    response = client.get(
        f"/api/incidents/{incident['incident_id']}/guest-tracking",
        headers={"X-Guest-Tracking-Token": token},
    )
    assert response.status_code == 404


def test_authenticated_reporter_tracking_stays_account_scoped(client):
    incident = create_incident(client)
    assert client.get("/api/me/incidents", headers=client.reporter_headers).status_code == 200
    response = client.get(f"/api/incidents/{incident['incident_id']}/guest-tracking")
    assert response.status_code == 404
    with client.testing_session_factory() as db:
        assert db.scalar(select(GuestTrackingCredential).where(
            GuestTrackingCredential.incident_id == incident["incident_id"]
        )) is None
    message = client.mock_email_service.sent_messages[-1]
    assert "/track/" not in message.body


def test_secure_claim_creates_account_and_exposes_only_response_progress(client):
    incident = create_guest_incident(client).json()
    token = claim_token_from_mock_email(client)
    assert client.post("/api/auth/claim", json={"claim_token": token}).status_code == 401
    assert client.post("/api/auth/claim/details", json={"claim_token": secrets.token_urlsafe(32)}).status_code == 404
    headers = {"Authorization": f"Bearer {client.make_token('claimed-reporter', 'guest@example.com')}"}
    assert client.post("/api/auth/register", headers=headers, json={"name": "Guest Witness"}).status_code == 201
    claimed = client.post("/api/auth/claim", headers=headers, json={"claim_token": token})
    assert claimed.status_code == 200
    body = claimed.json()
    assert body["email"] == "guest@example.com"
    assert body["role"] == "REPORTER"
    assert "password_hash" not in body

    items = client.get("/api/me/incidents", headers=headers)
    assert items.status_code == 200
    assert len(items.json()) == 1
    progress = items.json()[0]
    assert progress["incident_id"] == incident["incident_id"]
    assert progress["location"] == "Kakkanad Junction"
    assert "transcript" not in progress
    assert "vehicles" not in progress
    assert "injury_reported" not in progress
    assert "latitude" not in progress and "longitude" not in progress
    assert "email" not in progress and "phone" not in progress
    assert all(set(event) == {"event", "timestamp"} for event in progress["timeline"])
    assert client.get(f"/api/me/incidents/{incident['incident_id']}", headers=headers).json() == progress
    assert client.post("/api/auth/claim", headers=headers, json={"claim_token": token}).status_code == 404

    with client.testing_session_factory() as db:
        reporter = db.get(Reporter, db.get(Incident, incident["incident_id"]).reporter_id)
        claim = db.scalar(select(IncidentClaim).where(IncidentClaim.incident_id == incident["incident_id"]))
        assert reporter.user_id == body["id"]
        assert claim.user_id == body["id"]
        assert claim.claimed_at is not None


def test_email_match_does_not_grant_access_until_secure_claim(client):
    first = create_incident(client)
    guest = create_guest_incident(
        client, email="reporter-fixture@example.com", phone="+15555550777"
    ).json()
    before_claim = client.get("/api/me/incidents", headers=client.reporter_headers).json()
    assert [item["incident_id"] for item in before_claim] == [first["incident_id"]]

    token = claim_token_from_mock_email(client)
    claim = client.post("/api/auth/claim", headers=client.reporter_headers, json={"claim_token": token})
    assert claim.status_code == 200
    after_claim = client.get("/api/me/incidents", headers=client.reporter_headers).json()
    assert {item["incident_id"] for item in after_claim} == {first["incident_id"], guest["incident_id"]}


def test_expired_claim_token_is_rejected(client):
    incident = create_guest_incident(client).json()
    token = claim_token_from_mock_email(client)
    with client.testing_session_factory() as db:
        claim = db.scalar(select(IncidentClaim).where(IncidentClaim.incident_id == incident["incident_id"]))
        claim.expires_at = claim_utc_now() - timedelta(minutes=1)
        db.commit()
    headers = {"Authorization": f"Bearer {client.make_token('expired-claim-user', 'guest@example.com')}"}
    assert client.post("/api/auth/register", headers=headers, json={"name": "Guest Witness"}).status_code == 201
    response = client.post("/api/auth/claim", headers=headers, json={"claim_token": token})
    assert response.status_code == 404


def test_email_delivery_failure_does_not_rollback_guest_report(client):
    class FailingEmailService:
        def send_incident_confirmation(self, **_kwargs):
            raise RuntimeError("mail provider unavailable")

    main_module.app.dependency_overrides[get_email_service] = FailingEmailService
    response = create_guest_incident(client, email="delivery-failure@example.com")
    assert response.status_code == 201
    with client.testing_session_factory() as db:
        incident = db.get(Incident, response.json()["incident_id"])
        assert incident is not None
        assert db.scalar(select(Reporter).where(Reporter.email == "delivery-failure@example.com")) is not None
        assert db.scalar(select(IncidentClaim).where(IncidentClaim.incident_id == incident.id)) is not None


def test_reporter_owns_incident_and_cannot_manage_responses(client):
    incident = create_incident(client)
    progress = client.get(f"/api/incidents/{incident['incident_id']}", headers=client.reporter_headers)
    assert progress.status_code == 200
    assert progress.json()["incident_id"] == incident["incident_id"]
    assert "transcript" not in progress.json()
    assert client.get("/api/incidents", headers=client.reporter_headers).status_code == 403
    other_headers = {"Authorization": f"Bearer {client.make_token('other-reporter', 'other@example.com')}"}
    assert client.post("/api/auth/register", headers=other_headers, json={"name": "Other Reporter"}).status_code == 201
    assert client.get(f"/api/incidents/{incident['incident_id']}", headers=other_headers).status_code == 404
    with client.testing_session_factory() as db:
        stored = db.get(Incident, incident["incident_id"])
        reporter = db.get(Reporter, stored.reporter_id)
        assert reporter.user_id == client.reporter_id

    injected = client.post("/api/incidents", headers=client.reporter_headers, json={
        "name": "Test Reporter", "phone": "+15555550123", "email": "reporter-fixture@example.com",
        "location": "Kakkanad", "latitude": 10.01, "longitude": 76.35, "reporter_id": 999,
    })
    assert injected.status_code == 422
    blocked_actions = [
        ("POST", "police", {"status": "DISPATCHED"}),
        ("POST", "ambulance", {"status": "REQUESTED"}),
        ("POST", "hospital", {"status": "NOTIFIED"}),
        ("POST", "traffic", {"status": "BLOCKED"}),
        ("PATCH", "response", {"police_status": "DISPATCHED"}),
        ("POST", "voice-update", {"transcript": "officers dispatched"}),
        ("POST", "resolve", {}),
    ]
    for method, suffix, body in blocked_actions:
        response = client.request(
            method,
            f"/api/incidents/{incident['incident_id']}/{suffix}",
            headers=client.reporter_headers,
            json=body,
        )
        assert response.status_code == 403
    analysis = client.post(
        "/api/analyze", headers=client.reporter_headers, json={"transcript": "test transcript"}
    )
    assert analysis.status_code == 200
    assert analysis.json()["transcript"] == "test transcript"


def test_police_can_access_dashboard_and_update_responses(client):
    incident = create_incident(client)
    dashboard = police_call(client, "GET", "/api/incidents")
    assert dashboard.status_code == 200
    assert any(item["id"] == incident["incident_id"] for item in dashboard.json())
    updated = police_call(
        client, "POST", f"/api/incidents/{incident['incident_id']}/police", json={"status": "DISPATCHED"}
    )
    assert updated.status_code == 200
    assert updated.json()["police_status"] == "DISPATCHED"
    assert client.get(f"/api/incidents/{incident['incident_id']}", headers=client.police_headers).status_code == 200


def test_database_url_supports_sqlite_and_render_postgresql(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert Settings(_env_file=None).database_url == "sqlite:///./accivoice.db"

    monkeypatch.setenv("DATABASE_URL", "postgresql://render-user@localhost/accivoice")
    assert Settings(_env_file=None).database_url == "postgresql://render-user@localhost/accivoice"

    sqlite_engine = build_engine("sqlite://")
    assert sqlite_engine.dialect.name == "sqlite"
    sqlite_engine.dispose()

    url = "postgresql://render-user@localhost/accivoice"
    assert normalize_database_url(url) == "postgresql+psycopg://render-user@localhost/accivoice"
    postgres_engine = build_engine(url)
    assert postgres_engine.dialect.name == "postgresql"
    assert postgres_engine.dialect.driver == "psycopg"
    postgres_engine.dispose()


def test_database_initialization_adds_reporter_id_to_existing_sqlite_schema():
    legacy_engine = create_engine("sqlite://")
    with legacy_engine.begin() as connection:
        connection.execute(text("CREATE TABLE incidents (id VARCHAR(32) PRIMARY KEY)"))
    init_db(legacy_engine)
    columns = {column["name"] for column in inspect(legacy_engine).get_columns("incidents")}
    assert "reporter_id" in columns
    legacy_engine.dispose()


def test_database_initialization_adds_hospital_fields_to_existing_schema():
    legacy_engine = create_engine("sqlite://")
    with legacy_engine.begin() as connection:
        connection.execute(text(
            "CREATE TABLE users (id INTEGER PRIMARY KEY, name VARCHAR(128), email VARCHAR(320), "
            "password_hash VARCHAR(512), role VARCHAR(16), created_at DATETIME)"
        ))
        connection.execute(text("CREATE TABLE incidents (id VARCHAR(32) PRIMARY KEY)"))
    init_db(legacy_engine)
    user_columns = {column["name"] for column in inspect(legacy_engine).get_columns("users")}
    incident_columns = {column["name"] for column in inspect(legacy_engine).get_columns("incidents")}
    event_columns = {column["name"] for column in inspect(legacy_engine).get_columns("incident_events")}
    assert {"hospital_id", "is_active"} <= user_columns
    assert {"hospital_id", "reporter_id"} <= incident_columns
    assert {"actor_role", "actor_id"} <= event_columns
    assert "hospitals" in inspect(legacy_engine).get_table_names()
    legacy_engine.dispose()


def test_database_initialization_migrates_existing_user_owned_incidents_once():
    legacy_engine = create_engine("sqlite://")
    with legacy_engine.begin() as connection:
        connection.execute(CreateTable(User.__table__))
        old_incident_ddl = str(CreateTable(Incident.__table__).compile(legacy_engine))
        old_incident_ddl = old_incident_ddl.replace("REFERENCES reporters (id)", "REFERENCES users (id)")
        old_incident_ddl = old_incident_ddl.replace("latitude FLOAT,", "latitude FLOAT NOT NULL,")
        old_incident_ddl = old_incident_ddl.replace("longitude FLOAT,", "longitude FLOAT NOT NULL,")
        connection.exec_driver_sql(old_incident_ddl)
        connection.execute(User.__table__.insert().values(
            id=1, name="Legacy Reporter", email="legacy@example.com",
            password_hash="legacy-hash", role="REPORTER",
        ))
        connection.execute(Incident.__table__.insert().values(
            id="ACC-1001", transcript="old incident", location="Kakkanad", latitude=10.0,
            longitude=76.0, vehicles=["bike"], injury_reported=False, road_blocked=False,
            priority="LOW", status="REPORTED", police_status="PENDING",
            ambulance_status="NOT_REQUIRED", hospital_status="NOT_REQUIRED",
            traffic_status="NORMAL", reporter_id=1,
        ))
    init_db(legacy_engine)
    incident_columns = {column["name"]: column for column in inspect(legacy_engine).get_columns("incidents")}
    assert incident_columns["latitude"]["nullable"] is True
    assert incident_columns["longitude"]["nullable"] is True
    with legacy_engine.connect() as connection:
        incident_reporter_id = connection.scalar(select(Incident.__table__.c.reporter_id).where(
            Incident.__table__.c.id == "ACC-1001"
        ))
        linked_user_id = connection.scalar(select(Reporter.__table__.c.user_id).where(
            Reporter.__table__.c.id == incident_reporter_id
        ))
        claimed_user_id = connection.scalar(select(IncidentClaim.__table__.c.user_id).where(
            IncidentClaim.__table__.c.incident_id == "ACC-1001"
        ))
    assert linked_user_id == 1
    assert claimed_user_id == 1
    init_db(legacy_engine)
    with legacy_engine.connect() as connection:
        assert connection.scalar(select(Incident.__table__.c.reporter_id).where(
            Incident.__table__.c.id == "ACC-1001"
        )) == incident_reporter_id
    legacy_engine.dispose()


def test_health_and_incident_crud(client):
    assert client.get("/health").json() == {"status": "ok", "service": "accivoice-backend"}
    incident = create_incident(client)
    assert incident["incident_id"].startswith("ACC-")
    assert incident["hospital"] is None
    assert incident["hospital_status"] == "PENDING"
    assert incident["timeline"][0]["event"] == "ACCIDENT_REPORTED"
    progress = client.get(f"/api/incidents/{incident['incident_id']}", headers=client.reporter_headers).json()
    assert progress["location"] == "Kakkanad Junction"
    assert "injury_reported" not in progress
    assert len(police_call(client, "GET", "/api/incidents", params={"priority": "HIGH"}).json()) == 1
    assert police_call(client, "GET", "/api/incidents", params={"status": "RESPONDING"}).json() == []
    assert client.get("/api/incidents/ACC-9999", headers=client.reporter_headers).status_code == 404
    assert client.post("/api/incidents", headers=client.reporter_headers, json={"location": "Here", "latitude": 999, "longitude": 0}).status_code == 422


@pytest.mark.parametrize(("path", "body", "field", "value"), [
    ("police", {"status": "DISPATCHED", "message": "Two officers dispatched"}, "police_status", "DISPATCHED"),
    ("traffic", {"status": "DIVERSION_INITIATED"}, "traffic_status", "DIVERSION_INITIATED"),
])
def test_individual_response_workflows(client, path, body, field, value):
    incident = create_incident(client)
    response = police_call(client, "POST", f"/api/incidents/{incident['incident_id']}/{path}", json=body)
    assert response.status_code == 200
    assert response.json()[field] == value
    assert len(response.json()["timeline"]) >= 2
    assert police_call(client, "POST", f"/api/incidents/{incident['incident_id']}/{path}", json=body).json()["timeline"] == response.json()["timeline"]


def test_combined_voice_timeline_resolution_and_facilities(client):
    incident = create_incident(client)
    updated = police_call(client, "PATCH", f"/api/incidents/{incident['incident_id']}/response", json={
        "police_status": "DISPATCHED", "traffic_status": "DIVERSION_INITIATED",
        "message": "Response teams updated",
    }).json()
    assert updated["status"] == "RESPONDING"
    assert len(updated["timeline"]) == 4
    same = police_call(client, "PATCH", f"/api/incidents/{incident['incident_id']}/response", json={
        "police_status": "DISPATCHED", "traffic_status": "DIVERSION_INITIATED",
    }).json()
    assert len(same["timeline"]) == len(updated["timeline"])
    voiced = police_call(client, "POST", f"/api/incidents/{incident['incident_id']}/voice-update", json={
        "transcript": "Officers are on scene", "police_status": "ARRIVED",
    }).json()
    assert voiced["police_status"] == "ARRIVED"
    resolved = police_call(client, "POST", f"/api/incidents/{incident['incident_id']}/resolve").json()
    assert resolved["status"] == "RESOLVED"
    assert resolved["timeline"][-1]["event"] == "INCIDENT_RESOLVED"
    assert police_call(client, "POST", f"/api/incidents/{incident['incident_id']}/police", json={"status": "INVALID"}).status_code == 422
    facilities = client.get("/api/facilities/nearby", params={"latitude": 10.0123, "longitude": 76.3567}).json()
    assert facilities and facilities[0]["distance_km"] >= 0
