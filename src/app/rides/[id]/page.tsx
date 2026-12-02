import { notFound } from 'next/navigation';
import { RequestStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { getArea } from '@/lib/areas';
import { prisma } from '@/lib/prisma';
import { getAverageRating } from '@/lib/ratings';
import { areaLabel, rideDay, rideTime } from '@/lib/rideQueries';
import RideDetailClient from './RideDetailClient';

export const dynamic = 'force-dynamic';

const point = (id: string): [number, number] => {
  const area = getArea(id);
  return area ? [area.lat, area.lng] : [21.2969, -157.8171];
};

/* Ride Details from the database, with the viewer's request status (#157) */
const RideDetailPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const ride = await prisma.ride.findUnique({
    where: { id },
    include: {
      driver: { select: { email: true, firstName: true, lastName: true, carDescription: true } },
      requests: { select: { status: true, rider: { select: { email: true } } } },
    },
  });
  if (!ride) notFound();

  const [session, driverRating] = await Promise.all([auth(), getAverageRating(ride.driverId)]);
  const email = session?.user?.email ?? null;
  const accepted = ride.requests.filter((request) => request.status === RequestStatus.ACCEPTED).length;
  const mine = ride.requests.find((request) => request.rider.email === email);

  return (
    <RideDetailClient
      ride={{
        id: ride.id,
        driver: `${ride.driver.firstName} ${ride.driver.lastName.charAt(0)}.`.trim(),
        driverRating,
        car: ride.driver.carDescription || 'Not listed',
        from: areaLabel(ride.origin),
        to: areaLabel(ride.destination),
        pickup: point(ride.origin),
        destination: point(ride.destination),
        departure: rideTime(ride.departureTime),
        day: rideDay(ride.departureTime),
        seats: Math.max(ride.seats - accepted, 0),
        notes: ride.notes,
      }}
      viewer={{ email, isDriver: ride.driver.email === email, requestStatus: mine?.status ?? null }}
    />
  );
};

export default RideDetailPage;
