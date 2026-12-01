'use server';

import { RequestStatus, RideStatus } from '@prisma/client';
import { prisma } from './prisma';

/*
 * Seat request actions (#112): requestSeat, cancelRequest, seatsLeft. cancelRequest first came from #124.
 *
 * Rules for requestSeat:
 * - the ride must be OPEN and in the future, and must still have a seat left
 * - a driver can't request their own ride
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
    return existing.id;
  }
  if (existing?.status === RequestStatus.DECLINED) throw new Error('The driver already declined this request.');
  const request = existing
    ? await prisma.rideRequest.update({ where: { id: existing.id }, data: { status: RequestStatus.PENDING } })
    : await prisma.rideRequest.create({ data: { rideId, riderId: rider.id } });
  return request.id;
}

/** Cancels the rider's own seat request by setting its status to CANCELLED. */
export async function cancelRequest(requestId: number, riderEmail: string): Promise<void> {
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
