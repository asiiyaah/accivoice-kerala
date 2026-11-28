"""Small nearest-active-hospital assignment abstraction."""

from math import asin, cos, radians, sin, sqrt

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.hospital import Hospital


def distance_km(latitude: float, longitude: float, hospital: Hospital) -> float:
    lat1, lat2 = radians(latitude), radians(hospital.latitude or 0)
    dlat = lat2 - lat1
    dlon = radians((hospital.longitude or 0) - longitude)
    value = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    return 6371 * 2 * asin(sqrt(value))


def select_hospital(db: Session, latitude: float, longitude: float) -> Hospital | None:
    hospitals = db.scalars(
        select(Hospital).where(
            Hospital.active.is_(True),
            Hospital.latitude.is_not(None),
            Hospital.longitude.is_not(None),
        )
    ).all()
    return min(hospitals, key=lambda item: distance_km(latitude, longitude, item), default=None)
