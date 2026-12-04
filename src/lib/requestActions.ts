'use server';

import { RequestStatus, RideStatus } from '@prisma/client';
import { auth } from './auth';
import { prisma } from './prisma';

// Server actions can be called from any browser, so check the signed-in user here instead of trusting the email argument.
async function assertSignedInAs(email: string): Promise<void> {
  const session = await auth();
  if (!session?.user?.email || session.user.email !== email) throw new Error('Please sign in again.');
}

/*
 * Seat request actions (#112): requestSeat, cancelRequest, seatsLeft. cancelRequest first came from #124.
 *
 * Rules for requestSeat:
 * - the ride must be OPEN and in the future, and must still have a seat left
 * - a driver can't request their own ride
 * - an existing PENDING or ACCEPTED request is rejected
 * - asking again after cancelling reopens the same request (one row per rider per ride)
 *
 * Rules for cancelRequest:
 * - the request must exist
 * - only the rider who made the request can cancel it
 * - only a PENDING or ACCEPTED request can be cancelled; cancelling an already CANCELLED request does nothing
 */

/** Seats left on a ride: its seats minus ACCEPTED requests (never stored). */
export async function seatsLeft(rideId: number): Promise<number> {
  const ride = await prisma.ride.findUnique({ where: { id: rideId }, select: { seats: true } });
  if (!ride) return 0;
  const accepted = await prisma.rideRequest.count({ where: { rideId, status: RequestStatus.ACCEPTED } });
  return Math.max(ride.seats - accepted, 0);
}

/** Asks the driver for a seat on a ride. Returns the request id. */
export async function requestSeat(rideId: number, riderEmail: string): Promise<number> {
  await assertSignedInAs(riderEmail);
  const rider = await prisma.user.findUnique({ where: { email: riderEmail }, select: { id: true } });
  if (!rider) throw new Error('Sign in to request a seat.');
  const ride = await prisma.ride.findUnique({ where: { id: rideId } });
  if (!ride) throw new Error('That ride does not exist.');
  if (ride.driverId === rider.id) throw new Error('You can\'t request a seat on your own ride.');
  if (ride.status !== RideStatus.OPEN || ride.departureTime <= new Date()) {
    throw new Error('This ride is no longer taking requests.');
  }
  if (await seatsLeft(rideId) < 1) throw new Error('This ride is full.');

  const existing = await prisma.rideRequest.findUnique({ where: { rideId_riderId: { rideId, riderId: rider.id } } });
  if (existing && (existing.status === RequestStatus.PENDING || existing.status === RequestStatus.ACCEPTED)) {
    throw new Error('You already requested a seat on this ride.');
  }
  if (existing?.status === RequestStatus.DECLINED) throw new Error('The driver already declined this request.');
  const request = existing
    ? await prisma.rideRequest.update({ where: { id: existing.id }, data: { status: RequestStatus.PENDING } })
    : await prisma.rideRequest.create({ data: { rideId, riderId: rider.id } });
  return request.id;
}

/** Cancels the rider's own seat request by setting its status to CANCELLED. */
export async function cancelRequest(requestId: number, riderEmail: string): Promise<void> {
  await assertSignedInAs(riderEmail);
  const request = await prisma.rideRequest.findUnique({
    where: { id: requestId },
    include: { rider: { select: { email: true } } },
  });
  if (!request) throw new Error('That seat request does not exist.');
  if (request.rider.email !== riderEmail) throw new Error('You can only cancel your own seat requests.');
  if (request.status === RequestStatus.CANCELLED) return;
  if (request.status === RequestStatus.DECLINED) throw new Error('The driver already declined this request.');
  await prisma.rideRequest.update({
    where: { id: requestId },
    data: { status: RequestStatus.CANCELLED },
  });
}

/**
 * The driver accepts or declines a PENDING request (#113). Accepting re-counts the accepted seats inside
 * one transaction, so two accepts at once can never overbook the car; a ride with no seats left becomes FULL.
 */
export async function respondToRequest(requestId: number, driverEmail: string, accept: boolean): Promise<void> {
  await assertSignedInAs(driverEmail);
  await prisma.$transaction(async (tx) => {
    const request = await tx.rideRequest.findUnique({
      where: { id: requestId },
      include: { ride: { include: { driver: { select: { email: true } } } } },
    });
    if (!request) throw new Error('That seat request does not exist.');
    if (request.ride.driver.email !== driverEmail) throw new Error('Only the driver can answer this request.');
    if (request.status !== RequestStatus.PENDING) throw new Error('This request was already answered or cancelled.');

    if (!accept) {
      await tx.rideRequest.update({ where: { id: requestId }, data: { status: RequestStatus.DECLINED } });
      return;
    }
    const accepted = await tx.rideRequest.count({
      where: { rideId: request.rideId, status: RequestStatus.ACCEPTED },
    });
    if (accepted >= request.ride.seats) throw new Error('This ride is already full.');
    await tx.rideRequest.update({ where: { id: requestId }, data: { status: RequestStatus.ACCEPTED } });
    if (accepted + 1 >= request.ride.seats) {
      await tx.ride.update({ where: { id: request.rideId }, data: { status: RideStatus.FULL } });
    }
  }, { isolationLevel: 'Serializable' });
}
