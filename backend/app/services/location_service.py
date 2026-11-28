"""Static demo facilities and Haversine distance lookup."""

import json
import math
from pathlib import Path
from typing import Any

DATA_FILE = Path(__file__).resolve().parents[2] / "data" / "emergency_facilities.json"


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_radius_km = 6371.0088
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)
    a = math.sin(delta_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2) ** 2
    return earth_radius_km * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def find_nearby_facilities(
    latitude: float, longitude: float, radius_km: float = 25, facility_type: str | None = None
) -> list[dict[str, Any]]:
    with DATA_FILE.open(encoding="utf-8") as file:
        facilities = json.load(file)
    nearby = []
    for facility in facilities:
        if facility_type and facility["type"] != facility_type:
            continue
        distance = haversine_km(latitude, longitude, facility["latitude"], facility["longitude"])
        if distance <= radius_km:
            nearby.append({**facility, "distance_km": round(distance, 2)})
    return sorted(nearby, key=lambda item: item["distance_km"])
