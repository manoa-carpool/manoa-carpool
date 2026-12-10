// Look-alike and overlapping rides (#191). Every ride has its own id ("Ride #42"); these helpers
// stop one person from being double-booked within an hour of the same departure.
import { RequestStatus, RideStatus, type Prisma } from '@prisma/client';

// How far apart one person's rides must be. 60 minutes by default; the live site can lower it with
// RIDE_OVERLAP_MINUTES (e.g. 10 for back-to-back short test rides around campus).
const configured = Number(process.env.RIDE_OVERLAP_MINUTES);
export const OVERLAP_MINUTES = Number.isFinite(configured) && configured >= 0 ? configured : 60;

export const rideCode = (id: number) => `Ride #${id}`;

/** Departure times within an hour either side of this one. */
export function aroundDeparture(departure: Date): Prisma.DateTimeFilter {
  const ms = OVERLAP_MINUTES * 60 * 1000;
  return { gt: new Date(departure.getTime() - ms), lt: new Date(departure.getTime() + ms) };
}

const activeRide = [RideStatus.OPEN, RideStatus.FULL];

/** Rides this person is driving that leave around that time (not cancelled or completed). */
export const drivingAround = (userId: number, departure: Date, exceptRideId?: number): Prisma.RideWhereInput => ({
  driverId: userId,
  status: { in: activeRide },
  departureTime: aroundDeparture(departure),
  ...(exceptRideId ? { id: { not: exceptRideId } } : {}),
});

/** This person's seat requests (with a given status) on other rides that leave around that time. */
export const seatsAround = (
  userId: number,
  departure: Date,
  statuses: RequestStatus[],
  exceptRideId?: number,
): Prisma.RideRequestWhereInput => ({
  riderId: userId,
  status: { in: statuses },
  ride: { status: { in: activeRide }, departureTime: aroundDeparture(departure) },
  ...(exceptRideId ? { rideId: { not: exceptRideId } } : {}),
});

export const ACCEPTED_ONLY = [RequestStatus.ACCEPTED];
export const PENDING_ONLY = [RequestStatus.PENDING];

const hst = (date: Date) => date.toLocaleTimeString('en-US', { timeZone: 'Pacific/Honolulu', hour: 'numeric', minute: '2-digit' });
export const atTime = (date: Date) => `${hst(date)} HST`;
