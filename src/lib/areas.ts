// The fixed list of Oahu areas a ride can start or end in (see docs/project-plan.md, Backend decisions).
// Rides and profiles store the area id (like "pearl-city"), never a home address.
// Coordinates are approximate area centers, used for the map and for distances.

export type Area = { id: string; name: string; lat: number; lng: number; milesToCampus: number };

const CAMPUS = { lat: 21.2969, lng: -157.8171 };

// straight-line miles between two points (haversine), rounded to 0.1
export const miles = (a: { lat: number; lng: number }, b: { lat: number; lng: number }): number => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(3958.8 * 2 * Math.asin(Math.sqrt(h)) * 10) / 10;
};

const area = (id: string, name: string, lat: number, lng: number): Area => (
  { id, name, lat, lng, milesToCampus: miles({ lat, lng }, CAMPUS) }
);

export const AREAS: Area[] = [
  area('manoa-campus', 'UH Mānoa', CAMPUS.lat, CAMPUS.lng),
  area('kapolei', 'Kapolei', 21.3355, -158.0790),
  area('ewa-beach', 'Ewa Beach', 21.3156, -158.0072),
  area('waipahu', 'Waipahu', 21.3867, -158.0092),
  area('pearl-city', 'Pearl City', 21.3972, -157.9752),
  area('aiea', 'Aiea', 21.3866, -157.9282),
  area('mililani', 'Mililani', 21.4513, -158.0153),
  area('wahiawa', 'Wahiawa', 21.5028, -158.0236),
  area('kaneohe', 'Kaneohe', 21.4180, -157.8036),
  area('kailua', 'Kailua', 21.4022, -157.7394),
  area('hawaii-kai', 'Hawaii Kai', 21.2906, -157.7037),
  area('kaimuki', 'Kaimukī', 21.2790, -157.8028),
  area('waikiki', 'Waikīkī', 21.2793, -157.8292),
  area('ala-moana', 'Ala Moana', 21.2911, -157.8437),
  area('kalihi', 'Kalihi', 21.3317, -157.8770),
  area('makiki', 'Makiki', 21.3069, -157.8318),
  area('mccully-moiliili', 'McCully-Mōʻiliʻili', 21.2925, -157.8265),
];

export function getArea(id: string): Area | undefined {
  return AREAS.find((a) => a.id === id);
}

/** Straight-line miles between two area ids (0 if either id is unknown). */
export function milesBetween(a: string, b: string): number {
  const from = getArea(a);
  const to = getArea(b);
  return from && to ? miles(from, to) : 0;
}
