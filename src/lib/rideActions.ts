'use server';

import { toResult } from '@/lib/actionResult';

import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { AREAS } from '@/lib/areas';
import { isOnOahu, nearestArea, type Point } from '@/lib/matching';
import { ACCEPTED_ONLY, OVERLAP_MINUTES, atTime, drivingAround, rideCode, seatsAround } from './rideOverlap';
import { notify } from './notify';
import { prisma } from '@/lib/prisma';
import { RideSchema } from '@/lib/validationSchemas';

type CreateRideInput = {
  origin: string;
  destination: string;
  pickup?: Point;
  dropoff?: Point;
  departureTime: Date;
  seats: number;
  notes?: string;
  driverEmail: string;
};

function validatePin(pin: Point | undefined, area: string) {
  if (pin === undefined) return;
  if (!pin || !Number.isFinite(pin.lat) || !Number.isFinite(pin.lng) || !isOnOahu(pin)) {
    throw new Error('Choose a point on Oʻahu.');
  }
  if (nearestArea(pin).id !== area) {
    throw new Error('The map pin must match the selected area.');
  }
}

async function createRideAction(ride: CreateRideInput) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || email !== ride.driverEmail) {
    throw new Error('You must be signed in as the driver to post a ride.');
  }

  // Client-side validation is not a security check. Validate again on the server.
  const validated = await RideSchema.validate(ride, { abortEarly: false, stripUnknown: true });
  const validAreaIds = new Set(AREAS.map((area) => area.id));
  if (!validAreaIds.has(validated.origin) || !validAreaIds.has(validated.destination)) {
    throw new Error('Choose a valid From and To area.');
  }
  validatePin(ride.pickup, validated.origin);
  validatePin(ride.dropoff, validated.destination);

  const driver = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!driver) throw new Error('Driver account was not found.');

  // #191: no two rides (or a ride and a seat) for the same person within an hour of each other
  const driving = await prisma.ride.findFirst({ where: drivingAround(driver.id, validated.departureTime), select: { id: true, departureTime: true } });
  if (driving) {
    throw new Error(`You already have ${rideCode(driving.id)} leaving at ${atTime(driving.departureTime)}. Rides need to be at least ${OVERLAP_MINUTES} minutes apart.`);
  }
  const riding = await prisma.rideRequest.findFirst({ where: seatsAround(driver.id, validated.departureTime, ACCEPTED_ONLY), select: { rideId: true } });
  if (riding) {
    throw new Error(`You have a seat on ${rideCode(riding.rideId)} around that time. Cancel it before offering a ride then.`);
  }

  const created = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: validated.origin,
      destination: validated.destination,
      originLat: ride.pickup?.lat,
      originLng: ride.pickup?.lng,
      destinationLat: ride.dropoff?.lat,
      destinationLng: ride.dropoff?.lng,
      departureTime: validated.departureTime,
      seats: validated.seats,
      notes: validated.notes ?? '',
      status: 'OPEN',
    },
    select: { id: true },
  });
  revalidatePath('/drive');
  revalidatePath('/my-rides');
  return created.id;
}

/** Cancel an existing ride, but only when it belongs to the signed-in driver. */
async function cancelRideAction(rideId: number, driverEmail: string) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || email !== driverEmail) {
    throw new Error('You must be signed in as the driver to cancel this ride.');
  }
  if (!Number.isInteger(rideId) || rideId < 1) throw new Error('Invalid ride ID.');

  // The owner restriction is part of the database update, not just a UI check.
  const updated = await prisma.ride.updateMany({
    where: {
      id: rideId,
      driver: { email },
      status: { in: ['OPEN', 'FULL'] },
    },
    data: { status: 'CANCELLED' },
  });
  if (updated.count !== 1) {
    throw new Error('Ride not found, already completed/cancelled, or you are not its driver.');
  }
  // tell everyone who asked for a seat (#193)
  const riders = await prisma.rideRequest.findMany({
    where: { rideId, status: { in: ['PENDING', 'ACCEPTED'] } },
    select: { riderId: true },
  });
  await notify(riders.map((r) => r.riderId), {
    kind: 'ride-cancelled',
    text: `The driver cancelled ${rideCode(rideId)}. Find another ride on Find a Ride.`,
    href: '/rides',
  });
  revalidatePath('/drive');
  revalidatePath('/my-rides');
}

/** Return only rides owned by the authenticated driver, newest posted first. */
export async function getRidesForDriver(driverEmail: string) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || email !== driverEmail) throw new Error('You can only view your own rides.');

  return prisma.ride.findMany({
    where: { driver: { email } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      requests: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          status: true,
          pickedUpAt: true,
          driverConfirmed: true,
          riderConfirmed: true,
          driverLocVerified: true,
          riderLocVerified: true,
          driverLocMiles: true,
          pointsAwarded: true,
          rider: { select: { id: true, firstName: true, lastName: true, email: true, avatar: true } },
        },
      },
    },
  });
}

// Exported actions return messages instead of throwing them (see actionResult.ts).
export async function createRide(...args: Parameters<typeof createRideAction>) {
  return toResult(() => createRideAction(...args));
}
export async function cancelRide(...args: Parameters<typeof cancelRideAction>) {
  return toResult(() => cancelRideAction(...args));
}
