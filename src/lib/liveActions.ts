'use server';

import { toResult } from '@/lib/actionResult';

// Live location sharing during a ride (#189). Phones call shareLocation every few seconds while the
// rider or driver has sharing on, and everyone on the ride polls getLiveLocations to draw the map.
// Only the driver and ACCEPTED riders can share or read, and only around the departure time.
import { RequestStatus, RideStatus } from '@prisma/client';
import { auth } from './auth';
import { prisma } from './prisma';

const BEFORE_MS = 60 * 60 * 1000; // sharing opens 1 hour before departure
const AFTER_MS = 4 * 60 * 60 * 1000; // and closes 4 hours after
const STALE_MS = 2 * 60 * 1000; // a spot older than 2 minutes isn't shown

export type LivePerson = {
  userId: number;
  name: string;
  role: 'Driver' | 'Rider';
  isMe: boolean;
  lat: number;
  lng: number;
  accuracy: number | null;
  updatedAt: string;
};

export type LiveState = { open: boolean; opensAt: string; closesAt: string; people: LivePerson[] };

const shortName = (user: { firstName: string; lastName: string; email: string }) => (
  user.firstName ? `${user.firstName}${user.lastName ? ` ${user.lastName.charAt(0)}.` : ''}` : user.email.split('@')[0]
);

/** The signed-in user, if they are the driver or an accepted rider on this ride. */
async function rideMember(rideId: number) {
  if (!Number.isSafeInteger(rideId) || rideId < 1) throw new Error('Invalid ride.');
  const email = (await auth())?.user?.email;
  if (!email) throw new Error('Please sign in again.');
  const ride = await prisma.ride.findUnique({
    where: { id: rideId },
    select: {
      departureTime: true,
      status: true,
      driver: { select: { id: true, email: true } },
      requests: { where: { status: RequestStatus.ACCEPTED }, select: { rider: { select: { id: true, email: true } } } },
    },
  });
  if (!ride) throw new Error('That ride no longer exists.');
  const me = ride.driver.email === email ? ride.driver : ride.requests.find((r) => r.rider.email === email)?.rider;
  if (!me) throw new Error('Only the driver and accepted riders can see live locations.');
  const opensAt = new Date(ride.departureTime.getTime() - BEFORE_MS);
  const closesAt = new Date(ride.departureTime.getTime() + AFTER_MS);
  const now = Date.now();
  const open = ride.status !== RideStatus.CANCELLED && now >= opensAt.getTime() && now <= closesAt.getTime();
  return { me, open, opensAt, closesAt, status: ride.status };
}

/** Saves the caller's current spot for this ride (overwrites their last one). */
async function shareLocationAction(rideId: number, spot: { lat: number; lng: number; accuracy?: number | null }): Promise<void> {
  const { me, open, status } = await rideMember(rideId);
  if (status === RideStatus.COMPLETED || status === RideStatus.CANCELLED) {
    throw new Error('This ride is over, so live location is no longer shared.');
  }
  if (!open) throw new Error('Live location opens 1 hour before the ride and closes 4 hours after.');
  const { lat, lng } = spot;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Error('Invalid location.');
  }
  const accuracy = Number.isFinite(spot.accuracy) ? Math.min(Math.max(Number(spot.accuracy), 0), 100_000) : null;
  await prisma.liveLocation.upsert({
    where: { rideId_userId: { rideId, userId: me.id } },
    create: { rideId, userId: me.id, lat, lng, accuracy },
    update: { lat, lng, accuracy },
  });
}

/** Removes the caller's spot, so nobody sees them anymore. */
async function stopSharingAction(rideId: number): Promise<void> {
  const { me } = await rideMember(rideId);
  await prisma.liveLocation.deleteMany({ where: { rideId, userId: me.id } });
}

/** Everyone on this ride who shared in the last 2 minutes (driver first). */
async function getLiveLocationsAction(rideId: number): Promise<LiveState> {
  const { me, open, opensAt, closesAt } = await rideMember(rideId);
  const rows = open ? await prisma.liveLocation.findMany({
    where: { rideId, updatedAt: { gte: new Date(Date.now() - STALE_MS) } },
    select: {
      userId: true,
      lat: true,
      lng: true,
      accuracy: true,
      updatedAt: true,
      user: { select: { firstName: true, lastName: true, email: true } },
      ride: { select: { driverId: true } },
    },
  }) : [];
  const people = rows
    .map((row): LivePerson => ({
      userId: row.userId,
      name: shortName(row.user),
      role: row.userId === row.ride.driverId ? 'Driver' : 'Rider',
      isMe: row.userId === me.id,
      lat: row.lat,
      lng: row.lng,
      accuracy: row.accuracy,
      updatedAt: row.updatedAt.toISOString(),
    }))
    .sort((a, b) => Number(b.role === 'Driver') - Number(a.role === 'Driver') || a.name.localeCompare(b.name));
  return { open, opensAt: opensAt.toISOString(), closesAt: closesAt.toISOString(), people };
}

// Exported actions return messages instead of throwing them (see actionResult.ts).
export async function shareLocation(...args: Parameters<typeof shareLocationAction>) {
  return toResult(() => shareLocationAction(...args));
}
export async function stopSharing(...args: Parameters<typeof stopSharingAction>) {
  return toResult(() => stopSharingAction(...args));
}
export async function getLiveLocations(...args: Parameters<typeof getLiveLocationsAction>) {
  return toResult(() => getLiveLocationsAction(...args));
}
