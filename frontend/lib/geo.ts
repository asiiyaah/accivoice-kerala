import type { Facility } from "@/types/incident";

/** Known places around Kochi (mock geocoding for the prototype). */
export const PLACES: Record<string, [number, number]> = {
  "Kakkanad Junction": [10.0159, 76.3419],
  Kalamassery: [10.0511, 76.3215],
  Edappally: [10.0261, 76.3086],
  Vyttila: [9.9682, 76.3182],
  Thevara: [9.9365, 76.2928],
  Aluva: [10.1076, 76.3516],
  Palarivattom: [10.0029, 76.3086],
  Kaloor: [9.9971, 76.2914],
  Infopark: [10.0094, 76.364],
  Thrikkakara: [10.0322, 76.3297],
  "MG Road": [9.9719, 76.284],
};

export const KOCHI_CENTER: [number, number] = [10.02, 76.32];

/** Mock emergency facilities — all simulated, no real services are contacted. */
export const FACILITIES: Facility[] = [
  { id: "H001", name: "City Hospital", type: "hospital", latitude: 10.0123, longitude: 76.3496 },
  { id: "H002", name: "General Hospital", type: "hospital", latitude: 9.9735, longitude: 76.2856 },
  { id: "H003", name: "Medical College Hospital", type: "hospital", latitude: 10.0476, longitude: 76.3112 },
  { id: "H004", name: "District Hospital", type: "hospital", latitude: 10.1049, longitude: 76.3554 },
  { id: "A001", name: "Ambulance Unit 1", type: "ambulance", latitude: 10.0201, longitude: 76.3452 },
  { id: "A002", name: "Ambulance Unit 2", type: "ambulance", latitude: 10.0285, longitude: 76.3089 },
  { id: "A003", name: "Ambulance Unit 3", type: "ambulance", latitude: 9.9702, longitude: 76.3159 },
  { id: "A004", name: "Ambulance Unit 4", type: "ambulance", latitude: 10.0995, longitude: 76.3482 },
  { id: "P001", name: "Thrikkakara Police Station", type: "police", latitude: 10.0301, longitude: 76.3332 },
  { id: "P002", name: "Kalamassery Police Station", type: "police", latitude: 10.0547, longitude: 76.3171 },
  { id: "P003", name: "Infopark Police Station", type: "police", latitude: 10.0113, longitude: 76.3598 },
  { id: "P004", name: "Palarivattom Police Station", type: "police", latitude: 10.0045, longitude: 76.3061 },
];

/**
 * Coordinates for a spoken place name. Exact match first, then a known place whose
 * main word appears in the text ("Kakkanad", "near Edappally signal" → Edappally).
 */
export function coordsFor(location: string | null | undefined): [number, number] | null {
  if (!location) return null;
  const text = location.toLowerCase();
  const malayalamAliases: Record<string, string> = {
    "കാക്കനാട്": "Kakkanad Junction", "ഇടപ്പള്ളി": "Edappally", "വൈറ്റില": "Vyttila",
    "തേവര": "Thevara", "ആലുവ": "Aluva", "കളമശ്ശേരി": "Kalamassery",
    "പാലാരിവട്ടം": "Palarivattom", "കലൂർ": "Kaloor",
  };
  const alias = Object.entries(malayalamAliases).find(([name]) => text.includes(name));
  if (alias) return PLACES[alias[1]];
  const exact = Object.keys(PLACES).find((p) => p.toLowerCase() === text);
  if (exact) return PLACES[exact];
  const partial = Object.keys(PLACES).find((p) => {
    const main = p.toLowerCase().replace(/\s+(?:junction|signal)$/, "");
    return new RegExp(`\\b${main}(?:\\s+(?:junction|signal))?(?:[- ]?(?:il|ile|inte|inu|ilaanu|anu))?\\b`).test(text);
  });
  return partial ? PLACES[partial] : null;
}

/** Great-circle distance in km. */
export function distanceKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function nearby(point: [number, number], type: Facility["type"], limit = 3) {
  return FACILITIES.filter((f) => f.type === type)
    .map((f) => ({ ...f, distance: distanceKm(point, [f.latitude, f.longitude]) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
}

/** Closest known place to a device position (used for "you're near …"). */
export function nearestPlace(point: [number, number]): { name: string; distance: number } {
  return Object.entries(PLACES)
    .map(([name, c]) => ({ name, distance: distanceKm(point, c) }))
    .sort((a, b) => a.distance - b.distance)[0];
}
