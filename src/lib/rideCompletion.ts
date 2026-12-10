// Ride completion and points (#134). Plain helpers used by the server actions in feedbackActions.ts
// and by the admin ride simulator, so a simulated ride goes through exactly the same rules.
import { Prisma, RequestStatus, RideStatus } from '@prisma/client';
import { FIRST_RIDE_BONUS, MAX_COUNTED_RIDES_PER_DAY, POINTS_PER_RIDER, RIDER_POINTS } from './points';
import { notify } from './notify';
import { prisma } from './prisma';
import { retryOnConflict } from './retryOnConflict';

export type Side = 'driver' | 'rider';
/** pointsAwarded = the driver's points from this confirm; riderPoints = the rider's (#218). */
export type ConfirmResult = { bothConfirmed: boolean; pointsAwarded: number; riderPoints: number; rideCompleted: boolean };
/** #135: was this person near the drop-off when they confirmed? Only yes/no and miles are stored. */
export type LocationCheck = { verified: boolean; miles: number | null };

const hawaiiDay = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'Pacific/Honolulu' });

/**
 * Marks one side of an ACCEPTED seat request as confirmed. When both sides have confirmed, the
 * driver gets the points once (10 per rider, +5 the first time they drive that rider, at most 2
 * counted rides per Hawaii day), and the ride becomes COMPLETED once every accepted rider is done.
 * Runs in one serializable transaction so two people confirming at once can't double-award points.
 */
export async function confirmSide(requestId: number, side: Side, check: LocationCheck): Promise<ConfirmResult> {
  return retryOnConflict(() => confirmOnce(requestId, side, check));
}

async function confirmOnce(requestId: number, side: Side, check: LocationCheck): Promise<ConfirmResult> {
  return prisma.$transaction(async (tx) => {
    const request = await tx.rideRequest.update({
      where: { id: requestId },
      data: side === 'driver'
        ? { driverConfirmed: true, driverLocVerified: check.verified, driverLocMiles: check.miles }
        : { riderConfirmed: true, riderLocVerified: check.verified, riderLocMiles: check.miles },
      include: { ride: { select: { id: true, driverId: true, departureTime: true } } },
    });
    const bothConfirmed = request.driverConfirmed && request.riderConfirmed;
    // #135: points only when both confirmed near the drop-off (a later, verified confirm can still earn them)
    const bothVerified = Boolean(request.driverLocVerified && request.riderLocVerified);
    if (!bothConfirmed || !bothVerified) {
      const rideCompleted = bothConfirmed ? await completeIfDone(tx, request.ride.id) : false;
      return { bothConfirmed, pointsAwarded: 0, riderPoints: 0, rideCompleted };
    }

    // #218: the rider's points, once per seat
    let riderPoints = 0;
    if (!request.riderPointsAwarded) {
      riderPoints = RIDER_POINTS;
      await tx.rideRequest.update({ where: { id: request.id }, data: { riderPointsAwarded: true } });
      await tx.user.update({ where: { id: request.riderId }, data: { points: { increment: riderPoints } } });
      await notify([request.riderId], {
        kind: 'ride-complete',
        text: `Ride #${request.ride.id} complete! +${riderPoints} points 🎉 Rate your driver on My Rides.`,
        href: '/my-rides',
      }, tx);
    }
    if (request.pointsAwarded) {
      return { bothConfirmed, pointsAwarded: 0, riderPoints, rideCompleted: await completeIfDone(tx, request.ride.id) };
    }

    const { ride } = request;
    // earlier confirmed rides by this driver, for the first-ride bonus and the daily cap
    const earlier = await tx.rideRequest.findMany({
      where: { pointsAwarded: true, ride: { driverId: ride.driverId } },
      select: { riderId: true, rideId: true, ride: { select: { departureTime: true } } },
    });
    const firstTime = !earlier.some((other) => other.riderId === request.riderId);
    const day = hawaiiDay(ride.departureTime);
    const thisRideCounted = earlier.some((other) => other.rideId === ride.id);
    const otherRidesThatDay = new Set(
      earlier.filter((other) => other.rideId !== ride.id && hawaiiDay(other.ride.departureTime) === day).map((other) => other.rideId),
    ).size;
    const capped = !thisRideCounted && otherRidesThatDay >= MAX_COUNTED_RIDES_PER_DAY;
    const points = capped ? 0 : POINTS_PER_RIDER + (firstTime ? FIRST_RIDE_BONUS : 0);

    await tx.rideRequest.update({ where: { id: request.id }, data: { pointsAwarded: true } });
    if (points > 0) await tx.user.update({ where: { id: ride.driverId }, data: { points: { increment: points } } });

    await notify([ride.driverId], {
      kind: 'ride-complete',
      text: points > 0
        ? `Ride #${ride.id} complete! +${points} points 🎉 Rate your rider on My Rides.`
        : `Ride #${ride.id} complete! (Daily points cap reached: ${MAX_COUNTED_RIDES_PER_DAY} rides a day.) Rate your rider on My Rides.`,
      href: '/my-rides',
    }, tx);
    return { bothConfirmed: true, pointsAwarded: points, riderPoints, rideCompleted: await completeIfDone(tx, ride.id) };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

/** The ride is COMPLETED once every accepted rider and the driver confirmed it happened. */
async function completeIfDone(tx: Prisma.TransactionClient, rideId: number): Promise<boolean> {
  const unfinished = await tx.rideRequest.count({
    where: { rideId, status: RequestStatus.ACCEPTED, OR: [{ driverConfirmed: false }, { riderConfirmed: false }] },
  });
  if (unfinished === 0) await tx.ride.update({ where: { id: rideId }, data: { status: RideStatus.COMPLETED } });
  return unfinished === 0;
}

/** True when these two people shared this ride as driver and rider, and both confirmed it happened. */
export async function sharedCompletedRide(rideId: number, a: number, b: number): Promise<boolean> {
  const request = await prisma.rideRequest.findFirst({
    where: {
      rideId,
      status: RequestStatus.ACCEPTED,
      driverConfirmed: true,
      riderConfirmed: true,
      OR: [
        { riderId: a, ride: { driverId: b } },
        { riderId: b, ride: { driverId: a } },
      ],
    },
    select: { id: true },
  });
  return Boolean(request);
}

/** True when these two people were on this ride together as driver and accepted rider (any time). */
export async function sharedRide(rideId: number, a: number, b: number): Promise<boolean> {
  const request = await prisma.rideRequest.findFirst({
    where: {
      rideId,
      status: RequestStatus.ACCEPTED,
      OR: [
        { riderId: a, ride: { driverId: b } },
        { riderId: b, ride: { driverId: a } },
      ],
    },
    select: { id: true },
  });
  return Boolean(request);
}
