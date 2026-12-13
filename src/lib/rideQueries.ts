import { RequestStatus, RideStatus } from '@prisma/client';
import type { DemoRide } from '@/app/rides/demoRides';
import { getArea, miles, milesBetween } from './areas';
import { suggestedGasSplit } from './gas';
import { prisma } from './prisma';
import { getAverageRatings } from './ratings';

const HST = 'Pacific/Honolulu';
const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: HST });

/** "Today", "Tomorrow", or "Thu, Dec 3", in Hawaii time. */
export function rideDay(departure: Date): string {
  const now = new Date();
  if (dayKey(departure) === dayKey(now)) return 'Today';
  if (dayKey(departure) === dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000))) return 'Tomorrow';
  return departure.toLocaleDateString('en-US', { timeZone: HST, weekday: 'short', month: 'short', day: 'numeric' });
}

/** "7:15 AM", in Hawaii time. */
export function rideTime(departure: Date): string {
  return departure.toLocaleTimeString('en-US', { timeZone: HST, hour: 'numeric', minute: '2-digit' });
}

const areaPoint = (id: string): [number, number] | undefined => {
  const area = getArea(id);
  return area && [area.lat, area.lng];
};

export const areaLabel = (id: string) => getArea(id)?.name ?? id;

/** Rough Oʻahu drive time between two areas: straight-line miles x 1.4 for roads at ~30 mph, plus 5, rounded up to 5. */
export function tripMinutes(fromId: string, toId: string): number | undefined {
  const from = getArea(fromId);
  const to = getArea(toId);
  if (!from || !to) return undefined;
  return Math.max(10, Math.ceil((miles(from, to) * 2.8 + 5) / 5) * 5);
}

/** Open, upcoming rides with seats left, soonest first, in the shape the ride rows use (#157). */
export async function getOpenRides(): Promise<DemoRide[]> {
  const rides = await prisma.ride.findMany({
    where: { status: RideStatus.OPEN, departureTime: { gt: new Date() } },
    orderBy: { departureTime: 'asc' },
    include: {
      driver: { select: { firstName: true, lastName: true, avatar: true, activeCar: { select: { description: true } } } },
      requests: { where: { status: RequestStatus.ACCEPTED }, select: { id: true } },
    },
  });
  const driverRatings = await getAverageRatings(rides.map((ride) => ride.driverId));
  return rides
    .map((ride) => {
      const minutes = tripMinutes(ride.origin, ride.destination);
      return {
        id: ride.id,
        driverId: ride.driverId,
        minutes,
        driver: `${ride.driver.firstName} ${ride.driver.lastName.charAt(0)}.`.trim(),
        driverAvatar: ride.driver.avatar,
        driverRating: driverRatings.get(ride.driverId),
        from: areaLabel(ride.origin),
        to: areaLabel(ride.destination),
        day: rideDay(ride.departureTime),
        time: rideTime(ride.departureTime),
        seats: ride.seats - ride.requests.length,
        gasSplit: suggestedGasSplit(milesBetween(ride.origin, ride.destination), ride.seats),
        verified: true,
        pickup: areaLabel(ride.origin),
        car: ride.driver.activeCar?.description || 'Not listed',
        arrive: minutes ? rideTime(new Date(ride.departureTime.getTime() + minutes * 60_000)) : '—',
        note: ride.notes || undefined,
        fromPoint: areaPoint(ride.origin),
        departsAt: ride.departureTime.toISOString(),
        arrivesAt: new Date(ride.departureTime.getTime() + (minutes ?? 0) * 60_000).toISOString(),
        toPoint: areaPoint(ride.destination),
      };
    })
    .filter((ride) => ride.seats > 0);
}
