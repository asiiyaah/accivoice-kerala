import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.main as main_module
from app.database import Base, get_db


@pytest.fixture
def client(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(engine)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(main_module, "init_db", lambda: Base.metadata.create_all(engine))
    main_module.app.dependency_overrides[get_db] = override_get_db
    with TestClient(main_module.app) as test_client:
        yield test_client
    main_module.app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()


def create_incident(client):
    response = client.post("/api/incidents", json={
        "transcript": "Bike and car collision near Kakkanad",
        "location": "Kakkanad Junction", "latitude": 10.0123, "longitude": 76.3567,
        "vehicles": ["bike", "car"], "injury_reported": True,
        "road_blocked": True, "priority": "HIGH",
    })
    assert response.status_code == 201
    return response.json()


def test_health_and_incident_crud(client):
    assert client.get("/health").json() == {"status": "ok", "service": "accivoice-backend"}
    incident = create_incident(client)
    assert incident["id"].startswith("ACC-")
    assert incident["timeline"][0]["event"] == "ACCIDENT_REPORTED"
    assert client.get(f"/api/incidents/{incident['id']}").json()["transcript"].startswith("Bike")
    assert len(client.get("/api/incidents", params={"priority": "HIGH"}).json()) == 1
    assert client.get("/api/incidents", params={"status": "RESPONDING"}).json() == []
    assert client.get("/api/incidents/ACC-9999").status_code == 404
    assert client.post("/api/incidents", json={"location": "Here", "latitude": 999, "longitude": 0}).status_code == 422


@pytest.mark.parametrize(("path", "body", "field", "value"), [
    ("police", {"status": "DISPATCHED", "message": "Two officers dispatched"}, "police_status", "DISPATCHED"),
    ("ambulance", {"status": "REQUESTED"}, "ambulance_status", "REQUESTED"),
    ("hospital", {"status": "NOTIFIED", "hospital_name": "Demo Hospital"}, "hospital_status", "NOTIFIED"),
    ("traffic", {"status": "DIVERSION_INITIATED"}, "traffic_status", "DIVERSION_INITIATED"),
])
def test_individual_response_workflows(client, path, body, field, value):
    incident = create_incident(client)
    response = client.post(f"/api/incidents/{incident['id']}/{path}", json=body)
    assert response.status_code == 200
    assert response.json()[field] == value
    assert len(response.json()["timeline"]) >= 2
    assert client.post(f"/api/incidents/{incident['id']}/{path}", json=body).json()["timeline"] == response.json()["timeline"]


def test_combined_voice_timeline_resolution_and_facilities(client):
    incident = create_incident(client)
    updated = client.patch(f"/api/incidents/{incident['id']}/response", json={
        "police_status": "DISPATCHED", "ambulance_status": "EN_ROUTE",
        "hospital_status": "NOTIFIED", "traffic_status": "DIVERSION_INITIATED",
        "message": "Response teams updated",
    }).json()
    assert updated["status"] == "RESPONDING"
    assert len(updated["timeline"]) == 6
    same = client.patch(f"/api/incidents/{incident['id']}/response", json={
        "police_status": "DISPATCHED", "ambulance_status": "EN_ROUTE",
        "hospital_status": "NOTIFIED", "traffic_status": "DIVERSION_INITIATED",
    }).json()
    assert len(same["timeline"]) == len(updated["timeline"])
    voiced = client.post(f"/api/incidents/{incident['id']}/voice-update", json={
        "transcript": "Officers are on scene", "police_status": "ARRIVED",
    }).json()
    assert voiced["police_status"] == "ARRIVED"
    resolved = client.post(f"/api/incidents/{incident['id']}/resolve").json()
    assert resolved["status"] == "RESOLVED"
    assert resolved["timeline"][-1]["event"] == "INCIDENT_RESOLVED"
    assert client.post(f"/api/incidents/{incident['id']}/police", json={"status": "INVALID"}).status_code == 422
    facilities = client.get("/api/facilities/nearby", params={"latitude": 10.0123, "longitude": 76.3567}).json()
    assert facilities and facilities[0]["distance_km"] >= 0
