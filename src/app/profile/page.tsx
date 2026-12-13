import { RequestStatus, RideStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { getArea } from '@/lib/areas';
import { loggedInProtectedPage } from '@/lib/page-protection';
import { prisma } from '@/lib/prisma';
import { getAverageRating } from '@/lib/ratings';
import ProfileClient from './ProfileClient';

export const dynamic = 'force-dynamic';

/** The signed-in user's profile: their pass, an edit form for rider and driver details, and settings (#190). */
const ProfilePage = async () => {
  const session = await auth();
  loggedInProtectedPage(session as { user: { email: string; id: string; name: string } } | null);
  const email = session!.user!.email!;
  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    include: {
      cars: { select: { id: true, description: true, seats: true }, orderBy: { id: 'asc' } },
      ridesDriven: { select: { status: true, requests: { select: { status: true } } } },
      rideRequests: { select: { status: true, ride: { select: { status: true } } } },
    },
  });
  const rating = await getAverageRating(user.id);

  return (
    <ProfileClient
      avatar={user.avatar}
      email={user.email}
      memberSince={user.createdAt.toLocaleDateString('en-US', { timeZone: 'Pacific/Honolulu', month: 'short', year: 'numeric' })}
      points={user.points}
      rating={rating}
      ridesGiven={user.ridesDriven.filter((ride) => (
        ride.status === RideStatus.COMPLETED && ride.requests.some((request) => request.status === RequestStatus.ACCEPTED)
      )).length}
      ridesTaken={user.rideRequests.filter((request) => (
        request.status === RequestStatus.ACCEPTED && request.ride.status === RideStatus.COMPLETED
      )).length}
      cars={user.cars}
      activeCarId={user.activeCarId}
      initial={{
        firstName: user.firstName,
        lastName: user.lastName,
        homeArea: user.homeArea && getArea(user.homeArea) ? user.homeArea : '',
        pronouns: user.pronouns ?? '',
        gender: user.gender ?? '',
        hobbies: user.hobbies ?? '',
        bio: user.bio ?? '',
        avatarPublic: user.avatarPublic,
        homeAreaPublic: user.homeAreaPublic,
        pronounsPublic: user.pronounsPublic,
        genderPublic: user.genderPublic,
        hobbiesPublic: user.hobbiesPublic,
        bioPublic: user.bioPublic,
      }}
    />
  );
};

export default ProfilePage;
