import { notFound } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getArea, milesBetween } from '@/lib/areas';
import { suggestedGasSplit } from '@/lib/gas';
import { prisma } from '@/lib/prisma';
import { getAverageRating } from '@/lib/ratings';
import { areaLabel, rideDay, rideTime, tripMinutes } from '@/lib/rideQueries';
import { seatsLeft } from '@/lib/requestActions';
import RideDetailClient from './RideDetailClient';


export const dynamic = 'force-dynamic';

const point = (id: string, lat: number | null, lng: number | null): [number, number] => {
  if (lat !== null && lng !== null) return [lat, lng];
  const area = getArea(id);
  return area ? [area.lat, area.lng] : [21.2969, -157.8171];
};

/* Ride Details from the database, with the viewer's request status (#157) */
const RideDetailPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const email = (await auth())?.user?.email ?? null;
  const ride = await prisma.ride.findUnique({
    where: { id },
    include: {
      driver: { select: { email: true, firstName: true, lastName: true, avatar: true, homeArea: true, activeCar: { select: { description: true, seats: true } } } },
      requests: { select: { status: true, rider: { select: { email: true } } } },
    },
  });
  if (!ride) notFound();

  const driverRating = await getAverageRating(ride.driverId);
  const minutes = tripMinutes(ride.origin, ride.destination);
  const mine = ride.requests.find((request) => request.rider.email === email);

  const acceptedRiders = email ? await prisma.rideRequest.findMany({
    where: { rideId: ride.id, status: 'ACCEPTED' },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      rider: { select: { firstName: true, lastName: true, homeArea: true, avatar: true } },
    },
  }) : [];

  return (
    <RideDetailClient
      ride={{
        id: ride.id,
        driver: `${ride.driver.firstName} ${ride.driver.lastName.charAt(0)}.`.trim(),
        driverId: ride.driverId,
        driverAvatar: ride.driver.avatar,
        driverRating,
        car: ride.driver.activeCar?.description || 'Not listed',
        carSeats: ride.driver.activeCar?.seats ?? null,
        driverHomeArea: getArea(ride.driver.homeArea ?? '')?.name ?? 'Not listed',
        from: areaLabel(ride.origin),
        to: areaLabel(ride.destination),
        pickup: point(ride.origin, ride.originLat, ride.originLng),
        destination: point(ride.destination, ride.destinationLat, ride.destinationLng),
        status: ride.status,
        departure: rideTime(ride.departureTime),
        day: rideDay(ride.departureTime),
        gasSplit: suggestedGasSplit(milesBetween(ride.origin, ride.destination), ride.seats),
        arrives: minutes ? rideTime(new Date(ride.departureTime.getTime() + minutes * 60_000)) : null,
        departed: ride.departureTime <= new Date(),
        seats: await seatsLeft(ride.id),
        notes: ride.notes,
        acceptedRiders: acceptedRiders.map(({ id: requestId, rider }) => ({
          id: requestId,
          name: [rider.firstName.trim(), rider.lastName.trim() ? `${rider.lastName.trim().charAt(0)}.` : '']
            .filter(Boolean).join(' ') || 'Name not listed',
          avatar: rider.avatar,
          homeArea: rider.homeArea && getArea(rider.homeArea) ? areaLabel(rider.homeArea) : 'Not listed',
        })),
      }}
      viewer={{ email, isDriver: ride.driver.email === email, requestStatus: mine?.status ?? null }}
    />
  );
};

export default RideDetailPage;
