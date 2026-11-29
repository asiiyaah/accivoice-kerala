import type { Facility } from "@/types/incident";

/** Known places across Kerala (mock geocoding for the prototype). */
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
  Kochi: [9.9312, 76.2673],
  Ernakulam: [9.9816, 76.2999],
  Thrissur: [10.5276, 76.2144],
  Kozhikode: [11.2588, 75.7804],
  Thiruvananthapuram: [8.5241, 76.9366],
  Kollam: [8.8932, 76.6141],
};

export const MALAYALAM_PLACES: [string, string][] = [
  ["കാക്കനാട്", "Kakkanad Junction"],
  ["ഇടപ്പള്ളി", "Edappally"],
  ["വൈറ്റില", "Vyttila"],
  ["തേവര", "Thevara"],
  ["ആലുവ", "Aluva"],
  ["കളമശ്ശേരി", "Kalamassery"],
  ["പാലാരിവട്ടം", "Palarivattom"],
  ["കലൂർ", "Kaloor"],
  ["കൊച്ചി", "Kochi"],
  ["എറണാകുളം", "Ernakulam"],
  ["തൃശ്ശൂർ", "Thrissur"],
  ["കോഴിക്കോട്", "Kozhikode"],
  ["തിരുവനന്തപുരം", "Thiruvananthapuram"],
  ["കൊല്ലം", "Kollam"],
];

export const KOCHI_CENTER: [number, number] = [10.02, 76.32];

/** Mock emergency facilities — all simulated, no real services are contacted. */
export const FACILITIES: Facility[] = [
  { id: "H001", name: "City Hospital", type: "hospital", latitude: 10.0123, longitude: 76.3496 },
  { id: "H002", name: "General Hospital", type: "hospital", latitude: 9.9735, longitude: 76.2856 },
  { id: "H003", name: "Medical College Hospital", type: "hospital", latitude: 10.0476, longitude: 76.3112 },
  { id: "H004", name: "District Hospital", type: "hospital", latitude: 10.1049, longitude: 76.3554 },
  { id: "H005", name: "Thrissur Medical College Hospital", type: "hospital", latitude: 10.6126, longitude: 76.2016 },
  { id: "H006", name: "Kozhikode Medical College Hospital", type: "hospital", latitude: 11.2725, longitude: 75.8371 },
  { id: "H007", name: "Thiruvananthapuram Medical College", type: "hospital", latitude: 8.5246, longitude: 76.9283 },
  { id: "H008", name: "Kollam District Hospital", type: "hospital", latitude: 8.8861, longitude: 76.5924 },
  { id: "H009", name: "Kottayam Medical College Hospital", type: "hospital", latitude: 9.6181, longitude: 76.5194 },
  { id: "H010", name: "Alappuzha Medical College Hospital", type: "hospital", latitude: 9.4167, longitude: 76.3396 },
  { id: "H011", name: "Palakkad District Hospital", type: "hospital", latitude: 10.7745, longitude: 76.6512 },
  { id: "A001", name: "Ambulance Unit 1", type: "ambulance", latitude: 10.0201, longitude: 76.3452 },
  { id: "A002", name: "Ambulance Unit 2", type: "ambulance", latitude: 10.0285, longitude: 76.3089 },
  { id: "A003", name: "Ambulance Unit 3", type: "ambulance", latitude: 9.9702, longitude: 76.3159 },
  { id: "A004", name: "Ambulance Unit 4", type: "ambulance", latitude: 10.0995, longitude: 76.3482 },
  { id: "A005", name: "Ambulance Unit 5 (Thrissur)", type: "ambulance", latitude: 10.525, longitude: 76.218 },
  { id: "A006", name: "Ambulance Unit 6 (Kozhikode)", type: "ambulance", latitude: 11.261, longitude: 75.785 },
  { id: "A007", name: "Ambulance Unit 7 (TVM)", type: "ambulance", latitude: 8.522, longitude: 76.935 },
  { id: "A008", name: "Ambulance Unit 8 (Kollam)", type: "ambulance", latitude: 8.891, longitude: 76.605 },
  { id: "P001", name: "Thrikkakara Police Station", type: "police", latitude: 10.0301, longitude: 76.3332 },
  { id: "P002", name: "Kalamassery Police Station", type: "police", latitude: 10.0547, longitude: 76.3171 },
  { id: "P003", name: "Infopark Police Station", type: "police", latitude: 10.0113, longitude: 76.3598 },
  { id: "P004", name: "Palarivattom Police Station", type: "police", latitude: 10.0045, longitude: 76.3061 },
  { id: "P005", name: "Thrissur Town East Police Station", type: "police", latitude: 10.5258, longitude: 76.2175 },
  { id: "P006", name: "Kozhikode Town Police Station", type: "police", latitude: 11.2546, longitude: 75.7812 },
  { id: "P007", name: "Museum Police Station, TVM", type: "police", latitude: 8.5105, longitude: 76.9551 },
  { id: "P008", name: "Kollam East Police Station", type: "police", latitude: 8.8855, longitude: 76.5974 },
];

/** Simulated contact/address metadata for seeded mock hospitals (used by lib/admin and lib/mock). */
export const HOSPITAL_DETAILS: Record<string, { address: string; phone: string | null; email: string | null }> = {
  "City Hospital": {
    address: "Seaport Airport Rd, Kakkanad, Kochi",
    phone: "+91 484 242 1100",
    email: "desk@cityhospital.demo.in",
  },
  "General Hospital": {
    address: "Hospital Rd, Ernakulam South, Kochi",
    phone: "+91 484 236 1251",
    email: "er@generalhospital.demo.in",
  },
  "Medical College Hospital": {
    address: "HMT Rd, Kalamassery, Kochi",
    phone: "+91 484 275 4000",
    email: "trauma@kalamasserymch.demo.in",
  },
  "District Hospital": {
    address: "Bypass Junction, Aluva, Ernakulam",
    phone: "+91 484 262 4040",
    email: "casualty@aluvadh.demo.in",
  },
  "Thrissur Medical College Hospital": {
    address: "M.G. Kavu, Medical College PO, Thrissur",
    phone: "+91 487 220 0310",
    email: "trauma@thrissurmch.demo.in",
  },
  "Kozhikode Medical College Hospital": {
    address: "Medical College Campus, Kozhikode",
    phone: "+91 495 235 0216",
    email: "er@kozhikodemch.demo.in",
  },
  "Thiruvananthapuram Medical College": {
    address: "Ulloor Rd, Medical College PO, Thiruvananthapuram",
    phone: "+91 471 252 8300",
    email: "casualty@tvmmch.demo.in",
  },
  "Kollam District Hospital": {
    address: "Chinnakada, Kollam",
    phone: "+91 474 274 2022",
    email: "er@kollamdh.demo.in",
  },
  "Kottayam Medical College Hospital": {
    address: "Gandhinagar PO, Arpookara, Kottayam",
    phone: "+91 481 259 7311",
    email: "trauma@kottayammch.demo.in",
  },
  "Alappuzha Medical College Hospital": {
    address: "Vandanam, NH-66, Alappuzha",
    phone: "+91 477 228 2015",
    email: "er@alappuzhamch.demo.in",
  },
  "Palakkad District Hospital": {
    address: "Court Rd, Sultanpet, Palakkad",
    phone: "+91 491 253 3327",
    email: null,
  },
};

/**
 * Coordinates for a spoken place name. Exact match first, then a known place whose
 * main word appears in the text ("Kakkanad", "near Edappally signal" → Edappally).
 */
export function coordsFor(location: string | null | undefined): [number, number] | null {
  if (!location) return null;
  const text = location.toLowerCase();
  const alias = MALAYALAM_PLACES.find(([name]) => text.includes(name));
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
