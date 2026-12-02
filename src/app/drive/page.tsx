import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getArea } from '@/lib/areas';
import { prisma } from '@/lib/prisma';
import { getAverageRatings } from '@/lib/ratings';
import DriveClient from './DriveClient';

/** Server-rendered driver dashboard. The form itself lives in the client component. */
const DrivePage = async () => {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) redirect('/auth/signin');

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      firstName: true,
      lastName: true,
      homeArea: true,
      carDescription: true,
      seatsAvailable: true,
      points: true,
      ridesDriven: {
        orderBy: { departureTime: 'desc' },
        select: {
          id: true,
          origin: true,
          destination: true,
          departureTime: true,
          seats: true,
          notes: true,
          status: true,
          requests: {
            orderBy: { createdAt: 'asc' },
            select: { id: true, status: true, rider: { select: { id: true, firstName: true, lastName: true, email: true } } },
          },
        },
      },
    },
  });
  if (!user) redirect('/auth/signin');

  const riderIds = user.ridesDriven.flatMap((ride) => ride.requests.map((request) => request.rider.id));
  const ratings = await getAverageRatings(riderIds);

  return (
    <DriveClient
      driverEmail={email}
      profile={{
        name: [user.firstName, user.lastName].filter(Boolean).join(' ') || email,
        homeArea: getArea(user.homeArea ?? '')?.name ?? 'Not set',
        car: user.carDescription || 'Not set',
        seats: user.seatsAvailable,
        points: user.points,
      }}
      rides={user.ridesDriven.map((ride) => ({
        id: ride.id,
        from: getArea(ride.origin)?.name ?? ride.origin,
        to: getArea(ride.destination)?.name ?? ride.destination,
        departureTime: ride.departureTime.toISOString(),
        seats: ride.seats,
        notes: ride.notes,
        status: ride.status,
        requestCount: ride.requests.length,
        acceptedCount: ride.requests.filter((request) => request.status === 'ACCEPTED').length,
        requests: ride.requests
          .filter((request) => request.status !== 'CANCELLED')
          .map((request) => ({
            id: request.id,
            status: request.status,
            rider: request.rider.firstName
              ? `${request.rider.firstName} ${request.rider.lastName.charAt(0)}.`
              : request.rider.email,
            riderRating: ratings.get(request.rider.id),
          })),
      }))}
    />
  );
};

export default DrivePage;
