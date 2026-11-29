/**
 * Kerala districts — mirrors backend/app/services/districts.py (also served at
 * GET /api/districts). District scopes administration and viewing only; it never
 * affects which hospital an emergency is routed to.
 */
import { distanceKm } from "./geo";

export interface District {
  code: string;
  name: string;
  headquarters: string;
  latitude: number;
  longitude: number;
}

export const DISTRICTS: District[] = [
  { code: "TVM", name: "Thiruvananthapuram", headquarters: "Thiruvananthapuram", latitude: 8.5241, longitude: 76.9366 },
  { code: "KLM", name: "Kollam", headquarters: "Kollam", latitude: 8.8932, longitude: 76.6141 },
  { code: "PTA", name: "Pathanamthitta", headquarters: "Pathanamthitta", latitude: 9.2648, longitude: 76.787 },
  { code: "ALP", name: "Alappuzha", headquarters: "Alappuzha", latitude: 9.4981, longitude: 76.3388 },
  { code: "KTM", name: "Kottayam", headquarters: "Kottayam", latitude: 9.5916, longitude: 76.5222 },
  { code: "IDK", name: "Idukki", headquarters: "Painavu", latitude: 9.853, longitude: 76.944 },
  { code: "EKM", name: "Ernakulam", headquarters: "Kakkanad", latitude: 10.0159, longitude: 76.3419 },
  { code: "TSR", name: "Thrissur", headquarters: "Thrissur", latitude: 10.5276, longitude: 76.2144 },
  { code: "PKD", name: "Palakkad", headquarters: "Palakkad", latitude: 10.7867, longitude: 76.6548 },
  { code: "MPM", name: "Malappuram", headquarters: "Malappuram", latitude: 11.051, longitude: 76.0711 },
  { code: "KKD", name: "Kozhikode", headquarters: "Kozhikode", latitude: 11.2588, longitude: 75.7804 },
  { code: "WYD", name: "Wayanad", headquarters: "Kalpetta", latitude: 11.6085, longitude: 76.083 },
  { code: "KNR", name: "Kannur", headquarters: "Kannur", latitude: 11.8745, longitude: 75.3704 },
  { code: "KSD", name: "Kasaragod", headquarters: "Kasaragod", latitude: 12.4996, longitude: 74.9869 },
];

const BY_CODE = new Map(DISTRICTS.map((d) => [d.code, d]));
const MAX_DISTANCE_KM = 120;

export const districtName = (code?: string | null) => (code ? (BY_CODE.get(code)?.name ?? code) : "—");

/** Nearest district headquarters (approximate near borders); null if unknown/outside Kerala. */
export function districtFor(lat?: number | null, lon?: number | null): string | null {
  if (lat == null || lon == null) return null;
  const [best] = DISTRICTS.map((d) => ({ code: d.code, km: distanceKm([lat, lon], [d.latitude, d.longitude]) })).sort(
    (a, b) => a.km - b.km,
  );
  return best && best.km <= MAX_DISTANCE_KM ? best.code : null;
}
