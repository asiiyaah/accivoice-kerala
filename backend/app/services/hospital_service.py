"""Find active hospitals near an incident's coordinates using straight-line distance."""

from dataclasses import dataclass
from math import asin, cos, radians, sin, sqrt

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.hospital import Hospital

EARTH_RADIUS_KM = 6371.0088


@dataclass(frozen=True)
class NearbyHospital:
    hospital: Hospital
    distance_km: float


def distance_km(latitude: float, longitude: float, other_latitude: float, other_longitude: float) -> float:
    """Return approximate Haversine distance in kilometers, not driving distance."""
    lat1, lat2 = radians(latitude), radians(other_latitude)
    latitude_delta = lat2 - lat1
    longitude_delta = radians(other_longitude - longitude)
    haversine = (
        sin(latitude_delta / 2) ** 2
        + cos(lat1) * cos(lat2) * sin(longitude_delta / 2) ** 2
    )
    return EARTH_RADIUS_KM * 2 * asin(sqrt(min(1.0, max(0.0, haversine))))


def find_nearby_hospitals(
    db: Session,
    latitude: float | None,
    longitude: float | None,
    limit: int = 3,
) -> list[NearbyHospital]:
    """Return the nearest active, located hospitals for the supplied incident point."""
    if latitude is None or longitude is None or limit <= 0:
        return []
    hospitals = db.scalars(
        select(Hospital).where(
            Hospital.active.is_(True),
            Hospital.latitude.is_not(None),
            Hospital.longitude.is_not(None),
            Hospital.latitude.between(-90, 90),
            Hospital.longitude.between(-180, 180),
        )
    ).all()
    located = [
        NearbyHospital(
            hospital=hospital,
            distance_km=distance_km(latitude, longitude, hospital.latitude, hospital.longitude),
        )
        for hospital in hospitals
    ]
    return sorted(located, key=lambda item: (item.distance_km, item.hospital.id))[:limit]


def find_nearest_hospital(
    db: Session,
    latitude: float | None,
    longitude: float | None,
) -> NearbyHospital | None:
    nearby = find_nearby_hospitals(db, latitude, longitude, limit=1)
    return nearby[0] if nearby else None
