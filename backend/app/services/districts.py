"""Kerala districts and an approximate point-to-district lookup.

District is an *administrative* attribute: it scopes what a district admin can
manage and view. It is never used to route an emergency — hospital assignment
always uses the nearest eligible hospital regardless of district.

Lookup uses the nearest district headquarters, which is approximate near
district borders. Swap in boundary polygons if precise attribution is needed.
"""

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class District:
    code: str
    name: str
    headquarters: str
    latitude: float
    longitude: float


KERALA_DISTRICTS: tuple[District, ...] = (
    District("TVM", "Thiruvananthapuram", "Thiruvananthapuram", 8.5241, 76.9366),
    District("KLM", "Kollam", "Kollam", 8.8932, 76.6141),
    District("PTA", "Pathanamthitta", "Pathanamthitta", 9.2648, 76.7870),
    District("ALP", "Alappuzha", "Alappuzha", 9.4981, 76.3388),
    District("KTM", "Kottayam", "Kottayam", 9.5916, 76.5222),
    District("IDK", "Idukki", "Painavu", 9.8530, 76.9440),
    District("EKM", "Ernakulam", "Kakkanad", 10.0159, 76.3419),
    District("TSR", "Thrissur", "Thrissur", 10.5276, 76.2144),
    District("PKD", "Palakkad", "Palakkad", 10.7867, 76.6548),
    District("MPM", "Malappuram", "Malappuram", 11.0510, 76.0711),
    District("KKD", "Kozhikode", "Kozhikode", 11.2588, 75.7804),
    District("WYD", "Wayanad", "Kalpetta", 11.6085, 76.0830),
    District("KNR", "Kannur", "Kannur", 11.8745, 75.3704),
    District("KSD", "Kasaragod", "Kasaragod", 12.4996, 74.9869),
)

DISTRICTS_BY_CODE: dict[str, District] = {d.code: d for d in KERALA_DISTRICTS}
DISTRICT_CODES: tuple[str, ...] = tuple(DISTRICTS_BY_CODE)

# Beyond this distance from every headquarters the point is treated as outside
# Kerala (no district) rather than forced into the nearest one.
MAX_DISTANCE_KM = 120.0


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius_km = 6371.0088
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return radius_km * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def district_for(latitude: float | None, longitude: float | None) -> str | None:
    """District code for a point (nearest headquarters), or None if unknown/outside Kerala."""
    if latitude is None or longitude is None:
        return None
    distance, code = min(
        (_haversine_km(latitude, longitude, d.latitude, d.longitude), d.code) for d in KERALA_DISTRICTS
    )
    return code if distance <= MAX_DISTANCE_KM else None


def is_district(code: str | None) -> bool:
    return code is not None and code in DISTRICTS_BY_CODE
