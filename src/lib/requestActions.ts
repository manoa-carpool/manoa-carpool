'use server';

import { toResult } from '@/lib/actionResult';
import { Prisma, RequestStatus, RideStatus } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { prisma } from './prisma';
import { retryOnConflict } from './retryOnConflict';
import { newPickupCode, notify, personName } from './notify';
import { ACCEPTED_ONLY, PENDING_ONLY, drivingAround, rideCode, seatsAround } from './rideOverlap';

async function assertSignedInAs(email: string): Promise<void> {
  const session = await auth();

  if (!session?.user?.email || session.user.email !== email) {
    throw new Error('Please sign in again.');
  }
}

/*
 * Seat request actions (#112): requestSeat, cancelRequest, seatsLeft.
 * cancelRequest first came from #124.
 *
 * Rules for requestSeat:
 * - the ride must be OPEN and in the future, and must still have a seat left
 * - a driver can't request their own ride
 * - an existing PENDING or ACCEPTED request is rejected (#116)
 * - asking again after cancelling reopens the same request
 *
 * Rules for cancelRequest:
 * - the request must exist
 * - only the rider who made the request can cancel it
 * - only a PENDING or ACCEPTED request can be cancelled
 * - cancelling an already CANCELLED request does nothing
 */

/** Seats left on a ride: its seats minus ACCEPTED requests (never stored). */
export async function seatsLeft(rideId: number): Promise<number> {
  const ride = await prisma.ride.findUnique({
    where: { id: rideId },
    select: { seats: true },
  });

  if (!ride) return 0;

  const accepted = await prisma.rideRequest.count({
    where: {
      rideId,
      status: RequestStatus.ACCEPTED,
    },
  });

  return Math.max(ride.seats - accepted, 0);
}

/** Request a seat on a ride. */
async function requestSeatAction(
  rideId: number,
  riderEmail: string,
): Promise<number> {
  await assertSignedInAs(riderEmail);

  const rider = await prisma.user.findUnique({
    where: { email: riderEmail },
    select: { id: true },
  });

  if (!rider) throw new Error('Sign in to request a seat.');

  const ride = await prisma.ride.findUnique({
    where: { id: rideId },
  });

  if (!ride) throw new Error('That ride does not exist.');

  if (ride.driverId === rider.id) {
    throw new Error('You can\'t request a seat on your own ride.');
  }

  const existing = await prisma.rideRequest.findUnique({
    where: {
      rideId_riderId: {
        rideId,
        riderId: rider.id,
      },
    },
  });

  // Reject duplicate requests (#116).
  if (
    existing
    && (
      existing.status === RequestStatus.PENDING
      || existing.status === RequestStatus.ACCEPTED
    )
  ) {
    throw new Error('You already requested a seat on this ride.');
  }

  if (existing?.status === RequestStatus.DECLINED) {
    throw new Error('The driver already declined this request.');
  }

  if (
    ride.status !== RideStatus.OPEN
    || ride.departureTime <= new Date()
  ) {
    throw new Error('This ride is no longer taking requests.');
  }

  if (await seatsLeft(rideId) < 1) {
    throw new Error('This ride is full.');
  }

  // #191: backups are fine while pending, but not once you have a seat (or a drive) around then
  const seat = await prisma.rideRequest.findFirst({
    where: seatsAround(rider.id, ride.departureTime, ACCEPTED_ONLY, rideId),
    select: { rideId: true },
  });
  if (seat) throw new Error(`You already have a seat on ${rideCode(seat.rideId)} around that time.`);
  const driving = await prisma.ride.findFirst({ where: drivingAround(rider.id, ride.departureTime), select: { id: true } });
  if (driving) throw new Error(`You're driving ${rideCode(driving.id)} around that time.`);

  const request = existing
    ? await prisma.rideRequest.update({
      where: { id: existing.id },
      data: { status: RequestStatus.PENDING },
    })
    : await prisma.rideRequest.create({
      data: { rideId, riderId: rider.id },
    });

  const riderInfo = await prisma.user.findUniqueOrThrow({ where: { id: rider.id }, select: { firstName: true, lastName: true, email: true } });
  await notify([ride.driverId], {
    kind: 'seat-requested',
    text: `${personName(riderInfo)} requested a seat on ${rideCode(ride.id)}.`,
    href: '/drive?view=rides',
  });

  revalidatePath('/drive');
  revalidatePath('/my-rides');
  revalidatePath('/rides');

  return request.id;
}

/** Cancel a rider's own seat request. */
async function cancelRequestAction(
  requestId: number,
  riderEmail: string,
): Promise<void> {
  await assertSignedInAs(riderEmail);

  await retryOnConflict(() => prisma.$transaction(async (tx) => {
    const request = await tx.rideRequest.findUnique({
      where: { id: requestId },
      include: {
        rider: { select: { email: true } },
        ride: true,
      },
    });

    if (!request) {
      throw new Error('That seat request does not exist.');
    }

    if (request.rider.email !== riderEmail) {
      throw new Error('You can only cancel your own seat requests.');
    }

    if (request.status === RequestStatus.CANCELLED) return;

    if (request.status === RequestStatus.DECLINED) {
      throw new Error('The driver already declined this request.');
    }

    await tx.rideRequest.update({
      where: { id: requestId },
      data: { status: RequestStatus.CANCELLED },
    });

    const riderInfo = await tx.user.findUniqueOrThrow({ where: { id: request.riderId }, select: { firstName: true, lastName: true, email: true } });
    await notify([request.ride.driverId], {
      kind: 'rider-cancelled',
      text: `${personName(riderInfo)} cancelled their seat on ${rideCode(request.rideId)}.`,
      href: '/drive?view=rides',
    }, tx);

    // Reopen a full ride when an accepted rider cancels.
    if (
      request.status === RequestStatus.ACCEPTED
      && request.ride.status === RideStatus.FULL
      && request.ride.departureTime > new Date()
    ) {
      const accepted = await tx.rideRequest.count({
        where: {
          rideId: request.rideId,
          status: RequestStatus.ACCEPTED,
        },
      });

      if (accepted < request.ride.seats) {
        await tx.ride.update({
          where: { id: request.rideId },
          data: { status: RideStatus.OPEN },
        });
      }
    }
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  }));

  revalidatePath('/drive');
  revalidatePath('/my-rides');
  revalidatePath('/rides');
}

/** Accept or decline a pending seat request. */
async function respondToRequestAction(
  requestId: number,
  driverEmail: string,
  accept: boolean,
): Promise<void> {
  await assertSignedInAs(driverEmail);

  if (!Number.isInteger(requestId) || requestId < 1) {
    throw new Error('Invalid request ID.');
  }

  if (typeof accept !== 'boolean') {
    throw new Error('Invalid response.');
  }

  await retryOnConflict(() => prisma.$transaction(async (tx) => {
    const request = await tx.rideRequest.findUnique({
      where: { id: requestId },
      include: {
        ride: {
          include: {
            driver: { select: { email: true } },
          },
        },
      },
    });

    if (!request) {
      throw new Error('That seat request does not exist.');
    }

    if (request.ride.driver.email !== driverEmail) {
      throw new Error('Only the driver can answer this request.');
    }

    if (request.status !== RequestStatus.PENDING) {
      throw new Error('This request is no longer pending.');
    }

    const { ride } = request;

    if (
      ride.status !== RideStatus.OPEN
      && ride.status !== RideStatus.FULL
    ) {
      throw new Error('This ride is no longer active.');
    }

    if (!accept) {
      await tx.rideRequest.update({
        where: { id: requestId },
        data: { status: RequestStatus.DECLINED },
      });
      await notify([request.riderId], {
        kind: 'declined',
        text: `The driver couldn’t take you on ${rideCode(ride.id)}. Try another ride.`,
        href: '/rides',
      }, tx);

      return;
    }

    if (ride.departureTime <= new Date()) {
      throw new Error('This ride has already departed.');
    }

    const accepted = await tx.rideRequest.count({
      where: {
        rideId: ride.id,
        status: RequestStatus.ACCEPTED,
      },
    });

    if (
      ride.status !== RideStatus.OPEN
      || accepted >= ride.seats
    ) {
      throw new Error('No seats are available.');
    }

    // #191: first accept wins. A rider can't hold two seats around the same time...
    const otherSeat = await tx.rideRequest.findFirst({
      where: seatsAround(request.riderId, ride.departureTime, ACCEPTED_ONLY, ride.id),
      select: { rideId: true },
    });
    if (otherSeat) {
      throw new Error(`This rider already has a seat on ${rideCode(otherSeat.rideId)} around that time.`);
    }

    await tx.rideRequest.update({
      where: { id: requestId },
      data: { status: RequestStatus.ACCEPTED, pickupCode: newPickupCode(), pickupAttempts: 0 },
    });
    await notify([request.riderId], {
      kind: 'accepted',
      text: `You’re in! Your seat on ${rideCode(ride.id)} is confirmed. Open the ride for your pickup code and chat.`,
      href: `/rides/${ride.id}`,
    }, tx);

    // ...so their backup requests on look-alike rides around then are cancelled.
    const backups = await tx.rideRequest.findMany({
      where: seatsAround(request.riderId, ride.departureTime, PENDING_ONLY, ride.id),
      select: { id: true, rideId: true, ride: { select: { driverId: true } } },
    });
    if (backups.length) {
      await tx.rideRequest.updateMany({ where: { id: { in: backups.map((b) => b.id) } }, data: { status: RequestStatus.CANCELLED } });
      await notify(backups.map((b) => b.ride.driverId), {
        kind: 'rider-cancelled',
        text: `A rider who asked for a seat took another ride around the same time, so their request was withdrawn.`,
        href: '/drive?view=rides',
      }, tx);
    }

    await tx.ride.update({
      where: { id: ride.id },
      data: {
        status: accepted + 1 >= ride.seats
          ? RideStatus.FULL
          : RideStatus.OPEN,
      },
    });
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  }));

  revalidatePath('/drive');
  revalidatePath('/my-rides');
  revalidatePath('/rides');
}

// Exported actions return messages instead of throwing them (see actionResult.ts).
export async function requestSeat(...args: Parameters<typeof requestSeatAction>) {
  return toResult(() => requestSeatAction(...args));
}
export async function cancelRequest(...args: Parameters<typeof cancelRequestAction>) {
  return toResult(() => cancelRequestAction(...args));
}
export async function respondToRequest(...args: Parameters<typeof respondToRequestAction>) {
  return toResult(() => respondToRequestAction(...args));
}
