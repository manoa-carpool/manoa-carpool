// Pin-based ride matching for Find a Ride (#188), like a "drop a pin" rideshare:
// the rider drops a pickup pin and a drop-off pin, and each open ride is scored by how far
// the driver's pickup and drop-off areas are from those pins. Lower score = better match.
import { AREAS, type Area, miles } from './areas';

export type Point = { lat: number; lng: number };

/** A ride's pickup and drop-off points ([lat, lng]), as the ride rows carry them. */
export type RidePoints = { fromPoint?: [number, number]; toPoint?: [number, number] };

export type RideMatch = {
  pickupMiles?: number;
  dropoffMiles?: number;
  /** Sum of the distances we know; Infinity when the ride has no map points. */
  score: number;
  /** Both known distances are within MATCH_RADIUS_MILES. */
  close: boolean;
};

/** How far (straight line) a driver's stop can be from your pin and still count as a close match. */
export const MATCH_RADIUS_MILES = 3;

const toPoint = ([lat, lng]: [number, number]): Point => ({ lat, lng });

/** The area whose center is closest to a point, so a pin can be named ("near Kaimukī"). */
export function nearestArea(point: Point): Area {
  return AREAS.reduce((best, area) => (miles(point, area) < miles(point, best) ? area : best));
}

/** Scores one ride against the rider's pins. Either pin may be missing. */
export function matchRide(ride: RidePoints, pickup?: Point | null, dropoff?: Point | null): RideMatch {
  const pickupMiles = pickup && ride.fromPoint ? miles(pickup, toPoint(ride.fromPoint)) : undefined;
  const dropoffMiles = dropoff && ride.toPoint ? miles(dropoff, toPoint(ride.toPoint)) : undefined;
  const known = [pickupMiles, dropoffMiles].filter((value): value is number => value !== undefined);
  const wanted = (pickup ? 1 : 0) + (dropoff ? 1 : 0);
  const score = known.length === wanted && wanted > 0 ? known.reduce((sum, value) => sum + value, 0) : Infinity;
  return { pickupMiles, dropoffMiles, score, close: known.length > 0 && known.every((value) => value <= MATCH_RADIUS_MILES) };
}

/** Rides sorted best match first (stable for ties), each paired with its match. */
export function rankRides<T extends RidePoints>(rides: T[], pickup?: Point | null, dropoff?: Point | null) {
  return rides
    .map((ride, index) => ({ ride, index, match: matchRide(ride, pickup, dropoff) }))
    .sort((a, b) => a.match.score - b.match.score || a.index - b.index)
    .map(({ ride, match }) => ({ ride, match }));
}

// Oʻahu only (#188): the map can't pan to other islands, and pins must land on (or right next to) Oʻahu.
// A rough outline around the coast, a little offshore so beach-side pickups still count.
const OAHU_OUTLINE: [number, number][] = [
  [21.585, -158.30], [21.62, -158.14], [21.69, -158.06], [21.735, -157.98], [21.67, -157.90],
  [21.57, -157.84], [21.50, -157.80], [21.475, -157.70], [21.40, -157.69], [21.32, -157.63],
  [21.25, -157.69], [21.235, -157.80], [21.26, -157.86], [21.285, -157.92], [21.29, -158.02],
  [21.28, -158.12], [21.35, -158.15], [21.44, -158.21], [21.50, -158.25],
];

/** The map's pan limits: Oʻahu plus a little water. */
export const OAHU_BOUNDS: [[number, number], [number, number]] = [[21.18, -158.40], [21.78, -157.55]];

/** True when a point is on Oʻahu (inside the rough coast outline). */
export function isOnOahu({ lat, lng }: Point): boolean {
  let inside = false;
  for (let i = 0, j = OAHU_OUTLINE.length - 1; i < OAHU_OUTLINE.length; j = i, i += 1) {
    const [latI, lngI] = OAHU_OUTLINE[i];
    const [latJ, lngJ] = OAHU_OUTLINE[j];
    if ((lngI > lng) !== (lngJ > lng) && lat < ((latJ - latI) * (lng - lngI)) / (lngJ - lngI) + latI) inside = !inside;
  }
  return inside;
}
