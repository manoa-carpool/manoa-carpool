'use server';

import { RequestStatus } from '@prisma/client';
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
