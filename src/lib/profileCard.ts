'use server';

// The small public profile card shown when you tap a rider or driver (#190).
// Only fields that are already public in the app leave the server: short name, home area,
// car and seats, rating (after 5 ratings), points, and ride counts. Never the email or full last name.
// #177 can extend this with the optional bio/photo fields once they exist.
import { RequestStatus, RideStatus } from '@prisma/client';
import { getArea } from './areas';
import type { Badge } from './badgeLabels';
import { getEarnedBadges, visibleBadgePins } from './badges';
import { auth } from './auth';
import { prisma } from './prisma';
import { getAverageRating, type RatingSummary } from './ratings';

export type ProfileCard = {
  id: number;
  name: string;
  initials: string;
  avatar: string | null;
  homeArea: string | null;
  car: string | null;
  seats: number;
  isDriver: boolean;
  verified: boolean;
  points: number;
  badgePins: Badge[];
  ridesGiven: number;
  ridesTaken: number;
  rating: RatingSummary;
  memberSince: string;
};

export async function getProfileCard(userId: number): Promise<ProfileCard | null> {
  const session = await auth();
  if (!session?.user?.email || !Number.isInteger(userId)) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatar: true,
      homeArea: true,
      activeCar: { select: { description: true, seats: true } },
      points: true,
      badgePins: true,
      createdAt: true,
      ridesDriven: { select: { status: true, requests: { select: { status: true } } } },
      rideRequests: { select: { status: true, ride: { select: { status: true } } } },
    },
  });
  if (!user) return null;
  const first = user.firstName || user.email.split('@')[0];
  const name = user.lastName ? `${first} ${user.lastName.charAt(0)}.` : first;
  return {
    id: user.id,
    name,
    initials: `${first[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase(),
    avatar: user.avatar,
    homeArea: user.homeArea ? getArea(user.homeArea)?.name ?? null : null,
    car: user.activeCar?.description ?? null,
    seats: user.activeCar?.seats ?? 0,
    isDriver: Boolean(user.activeCar?.description) && (user.activeCar?.seats ?? 0) > 0,
    verified: /@hawaii\.edu$/i.test(user.email),
    points: user.points,
    badgePins: user.badgePins.length ? visibleBadgePins(user.badgePins, await getEarnedBadges(user.id)) : [],
    ridesGiven: user.ridesDriven.filter((ride) => (
      ride.status === RideStatus.COMPLETED && ride.requests.some((request) => request.status === RequestStatus.ACCEPTED)
    )).length,
    ridesTaken: user.rideRequests.filter((request) => (
      request.status === RequestStatus.ACCEPTED && request.ride.status === RideStatus.COMPLETED
    )).length,
    rating: await getAverageRating(user.id),
    memberSince: user.createdAt.toLocaleDateString('en-US', { timeZone: 'Pacific/Honolulu', month: 'short', year: 'numeric' }),
  };
}
