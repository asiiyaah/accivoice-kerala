import os

os.environ.setdefault("JWT_SECRET_KEY", "test-only-jwt-secret-do-not-deploy-123456789")

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.database import Base
from app.models.hospital import Hospital
from app.services.hospital_service import distance_km, find_nearest_hospital, find_nearby_hospitals


@pytest.fixture
def hospital_db():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        yield db
    engine.dispose()


def add_hospital(db, name, latitude, longitude, active=True):
    hospital = Hospital(
        name=name,
        address=name,
        latitude=latitude,
        longitude=longitude,
        active=active,
    )
    db.add(hospital)
    db.flush()
    return hospital


def test_haversine_distance_is_approximate_straight_line_kilometers():
    # About 2.2 km between these nearby Kakkanad coordinates.
    distance = distance_km(10.0261, 76.3125, 10.0450, 76.3200)
    assert 2.0 < distance < 2.4
    assert distance_km(10.0, 76.0, 10.0, 76.0) == 0


def test_locator_sorts_active_hospitals_by_distance_and_applies_limit(hospital_db):
    nearest = add_hospital(hospital_db, "Nearest", 10.0261, 76.3126)
    add_hospital(hospital_db, "Middle", 10.0261, 76.36)
    add_hospital(hospital_db, "Farthest", 10.1, 76.4)
    add_hospital(hospital_db, "Inactive nearby", 10.0261, 76.3125, active=False)
    hospital_db.commit()

    nearby = find_nearby_hospitals(hospital_db, 10.0261, 76.3125, limit=2)
    assert [item.hospital.name for item in nearby] == ["Nearest", "Middle"]
    assert nearby[0].hospital.id == nearest.id
    assert nearby[0].distance_km < nearby[1].distance_km
    assert find_nearest_hospital(hospital_db, 10.0261, 76.3125).hospital.id == nearest.id


def test_locator_skips_unlocated_inactive_and_invalid_hospitals(hospital_db):
    add_hospital(hospital_db, "No location", None, None)
    add_hospital(hospital_db, "Invalid location", 100, 200)
    add_hospital(hospital_db, "Inactive", 10.0, 76.0, active=False)
    hospital_db.commit()

    assert find_nearby_hospitals(hospital_db, 10.0, 76.0) == []
    assert find_nearby_hospitals(hospital_db, None, 76.0) == []
    assert find_nearby_hospitals(hospital_db, 10.0, 76.0, limit=0) == []
    assert find_nearest_hospital(hospital_db, 10.0, None) is None
