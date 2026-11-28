"""Small nearest-active-hospital assignment abstraction."""

from sqlalchemy.orm import Session

from app.models.hospital import Hospital
from app.services.hospital_service import distance_km as calculate_distance_km, find_nearest_hospital


def distance_km(latitude: float, longitude: float, hospital: Hospital) -> float:
    if hospital.latitude is None or hospital.longitude is None:
        raise ValueError("Hospital coordinates are required to calculate distance")
    return calculate_distance_km(latitude, longitude, hospital.latitude, hospital.longitude)


def select_hospital(db: Session, latitude: float, longitude: float) -> Hospital | None:
    nearby = find_nearest_hospital(db, latitude, longitude)
    return nearby.hospital if nearby else None
