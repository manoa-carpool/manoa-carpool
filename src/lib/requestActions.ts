'use server';

import { Prisma, RequestStatus, RideStatus } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { prisma } from './prisma';

/*
 * Rider-side seat request actions (issue #112 owns this file; requestSeat and seatsLeft come from it).
 * Added here by #124 so My Rides can cancel a request; when #112 merges, keep its version of cancelRequest.
 *
 * Rules for cancelRequest:
 * - the request must exist
 * - only the rider who made the request can cancel it
 * - only a PENDING or ACCEPTED request can be cancelled; cancelling an already CANCELLED request does nothing
 */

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

/** Accept or decline a pending request belonging to the signed-in driver's ride. */
export async function respondToRequest(
  requestId: number,
  driverEmail: string,
  status: 'ACCEPTED' | 'DECLINED',
): Promise<void> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || email !== driverEmail) throw new Error('You must be signed in as the driver.');
  if (status !== 'ACCEPTED' && status !== 'DECLINED') throw new Error('Invalid response.');
  if (!Number.isInteger(requestId) || requestId < 1) throw new Error('Invalid request ID.');

  await prisma.$transaction(async (tx) => {
    const request = await tx.rideRequest.findUnique({
      where: { id: requestId },
      include: { ride: { include: { driver: { select: { email: true } } } } },
    });
    if (!request || request.ride.driver.email !== email) throw new Error('Request not found.');
    if (request.status !== RequestStatus.PENDING) throw new Error('Request is no longer pending.');
    const { ride } = request;
    if (ride.status !== RideStatus.OPEN && ride.status !== RideStatus.FULL) {
      throw new Error('This ride is no longer active.');
    }

    if (status === 'ACCEPTED') {
      const accepted = await tx.rideRequest.count({
        where: { rideId: ride.id, status: RequestStatus.ACCEPTED },
      });
      if (ride.status !== RideStatus.OPEN || accepted >= ride.seats) {
        throw new Error('No seats are available.');
      }
      await tx.ride.update({
        where: { id: ride.id },
        data: { status: accepted + 1 >= ride.seats ? RideStatus.FULL : RideStatus.OPEN },
      });
    }
    await tx.rideRequest.update({ where: { id: requestId }, data: { status } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  revalidatePath('/drive');
  revalidatePath('/my-rides');
  revalidatePath('/rides');
}
