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
