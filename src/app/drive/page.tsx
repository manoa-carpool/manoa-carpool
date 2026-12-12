import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getArea } from '@/lib/areas';
import { prisma } from '@/lib/prisma';
import { getAverageRatings } from '@/lib/ratings';
import { getRidesForDriver } from '@/lib/rideActions';
import type { FeedbackEntry } from '@/app/my-rides/RideFeedback';
import DriveClient from './DriveClient';

/** Server-rendered driver page: Offer a Ride in three steps, plus the driver's posted rides (#229). */
const DrivePage = async ({ searchParams }: { searchParams: Promise<{ view?: string }> }) => {
  const { view } = await searchParams;
  const session = await auth();
  const email = session?.user?.email;

  if (!email) redirect('/auth/signin');

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      firstName: true,
      lastName: true,
      homeArea: true,
      activeCar: { select: { description: true, seats: true } },
      points: true,
      ratingsGiven: { select: { rideId: true, rateeId: true } },
    },
  });

  if (!user) redirect('/auth/signin');

  const rides = await getRidesForDriver(email);
  const riderIds = rides.flatMap((ride) => ride.requests.map((request) => request.rider.id));
  const ratings = await getAverageRatings(riderIds);
  const rated = new Set(user.ratingsGiven.map((rating) => `${rating.rideId}:${rating.rateeId}`));

  return (
    <DriveClient
      initialView={view === 'rides' ? 'rides' : 'offer'}
      driverEmail={email}
      profile={{
        name: [user.firstName, user.lastName]
          .filter(Boolean).join(' ') || email,
        homeArea: getArea(user.homeArea ?? '')?.name ?? 'Not set',
        car: user.activeCar?.description || 'Not set',
        seats: user.activeCar?.seats ?? 0,
        points: user.points,
      }}
      rides={rides.map((ride) => {
        const requests = ride.requests.filter(
          (request) => request.status !== 'CANCELLED',
        );

        const feedback: FeedbackEntry[] = requests
          .filter((request) => ride.status !== 'CANCELLED'
            && request.status === 'ACCEPTED'
            && request.pickedUpAt !== null
            && request.driverConfirmed && request.riderConfirmed)
          .map((request) => ({
            requestId: request.id,
            rideId: ride.id,
            otherId: request.rider.id,
            otherName: request.rider.firstName
              ? [request.rider.firstName, request.rider.lastName ? `${request.rider.lastName.charAt(0)}.` : ''].filter(Boolean).join(' ')
              : request.rider.email,
            myRole: 'Driver',
            myConfirmed: request.driverConfirmed,
            otherConfirmed: request.riderConfirmed,
            myVerified: request.driverLocVerified ?? false,
            otherVerified: request.riderLocVerified ?? false,
            myMiles: request.driverLocMiles,
            pointsAwarded: request.pointsAwarded,
            rated: rated.has(`${ride.id}:${request.rider.id}`),
          }));

        return {
          id: ride.id,
          feedback,
          from: getArea(ride.origin)?.name ?? ride.origin,
          to: getArea(ride.destination)?.name ?? ride.destination,
          departureTime: ride.departureTime.toISOString(),
          seats: ride.seats,
          notes: ride.notes,
          status: ride.status,
          requestCount: requests.length,
          acceptedCount: requests.filter(
            (request) => request.status === 'ACCEPTED',
          ).length,
          requests: requests.map((request) => ({
            id: request.id,
            riderId: request.rider.id,
            status: request.status,
            riderName: request.rider.firstName
              ? [
                request.rider.firstName,
                request.rider.lastName
                  ? `${request.rider.lastName.charAt(0)}.`
                  : '',
              ].filter(Boolean).join(' ')
              : request.rider.email,
            riderAvatar: request.rider.avatar,
            riderRating: ratings.get(request.rider.id),
          })),
        };
      })}
    />
  );
};

export default DrivePage;