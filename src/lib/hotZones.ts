// Rider hot zones for the Offer a Ride map (#203): Oʻahu areas where riders asked for more seats
// than drivers offered recently. Only area totals leave this file, never who asked, and an area
// with fewer than HOT_ZONE_MIN_REQUESTS requests is left out entirely so nobody can be singled out.
// The bonus rules (how much, cash once, far zones) are still being agreed in #203; the numbers
// below are the proposal's and live here as named constants so they're easy to change.
import { prisma } from './prisma';
import { type Area, getArea } from './areas';

/** An area needs at least this many rider requests before it can show up at all. */
export const HOT_ZONE_MIN_REQUESTS = 3;
/** How far back requests count, and how far ahead open seats count. */
export const HOT_ZONE_WINDOW_DAYS = 7;
/** Proposed extra points for a ride that starts or ends in a hot zone (+10%). Not used for awards yet. */
export const HOT_ZONE_BONUS_RATE = 0.1;

const DAY_MS = 24 * 60 * 60 * 1000;

export type HotZone = {
  areaId: string;
  name: string;
  lat: number;
  lng: number;
  /** Rider requests in the last HOT_ZONE_WINDOW_DAYS on rides to or from this area. */
  requests: number;
  /** Seats still free on open rides to or from this area in the next HOT_ZONE_WINDOW_DAYS. */
  openSeats: number;
  /** More requests than open seats. */
  hot: boolean;
};

type RideEnds = { origin: string; destination: string };
export type DemandRequest = { ride: RideEnds };
export type SupplyRide = RideEnds & { seats: number; acceptedRiders: number };

/**
 * The off-campus areas a ride touches. Campus and the exact campus spots (#200) never count,
 * since every ride goes to or from campus; a ride between two off-campus areas counts for both.
 */
function offCampusAreas({ origin, destination }: RideEnds) {
  return [...new Set([origin, destination])]
    .map((id) => getArea(id))
    .filter((area): area is Area => !!area && area.id !== 'manoa-campus' && !area.spot);
}

/**
 * Per-area demand and supply, hottest first. Areas with fewer than HOT_ZONE_MIN_REQUESTS
 * requests are dropped (not just marked not-hot), so their small counts are never shown.
 */
export function tallyHotZones(requests: DemandRequest[], rides: SupplyRide[]): HotZone[] {
  const zones = new Map<string, HotZone>();
  const zoneFor = (area: Area) => {
    let zone = zones.get(area.id);
    if (!zone) {
      zone = { areaId: area.id, name: area.name, lat: area.lat, lng: area.lng, requests: 0, openSeats: 0, hot: false };
      zones.set(area.id, zone);
    }
    return zone;
  };

  requests.forEach(({ ride }) => {
    offCampusAreas(ride).forEach((area) => { zoneFor(area).requests += 1; });
  });
  rides.forEach((ride) => {
    const free = Math.max(0, ride.seats - ride.acceptedRiders);
    offCampusAreas(ride).forEach((area) => { zoneFor(area).openSeats += free; });
  });

  return [...zones.values()]
    .filter((zone) => zone.requests >= HOT_ZONE_MIN_REQUESTS)
    .map((zone) => ({ ...zone, hot: zone.requests > zone.openSeats }))
    .sort((a, b) => Number(b.hot) - Number(a.hot)
      || (b.requests - b.openSeats) - (a.requests - a.openSeats)
      || a.name.localeCompare(b.name));
}

/** Hot zone totals from the database. Only area ids, ride ends and counts are read, never riders. */
export async function getHotZones(now = new Date()): Promise<HotZone[]> {
  const since = new Date(now.getTime() - HOT_ZONE_WINDOW_DAYS * DAY_MS);
  const until = new Date(now.getTime() + HOT_ZONE_WINDOW_DAYS * DAY_MS);
  const [requests, rides] = await Promise.all([
    prisma.rideRequest.findMany({
      // a declined request still shows a rider wanted a seat; a rider-cancelled one doesn't
      where: { createdAt: { gte: since }, status: { not: 'CANCELLED' } },
      select: { ride: { select: { origin: true, destination: true } } },
    }),
    prisma.ride.findMany({
      where: { status: 'OPEN', departureTime: { gte: now, lte: until } },
      select: {
        origin: true,
        destination: true,
        seats: true,
        _count: { select: { requests: { where: { status: 'ACCEPTED' } } } },
      },
    }),
  ]);
  return tallyHotZones(
    requests,
    rides.map(({ _count, ...ride }) => ({ ...ride, acceptedRiders: _count.requests })),
  );
}
