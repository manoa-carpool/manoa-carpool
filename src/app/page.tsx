import { RequestStatus, RideStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getOpenRides } from '@/lib/rideQueries';
import { currentLeaderboardSemester, getAreaLeaderboard } from '@/lib/points';
import SignedOutLanding from '@/components/landing/SignedOutLanding';
import { formatRideDate } from './my-rides/formatRideDate';
import { loadMyRides } from './my-rides/loadMyRides';
import HomeClient, { type Hub } from './HomeClient';

// always read fresh rides, so the map and Rides Leaving Soon show what is open right now
export const dynamic = 'force-dynamic';

const loadHub = async (email: string | null | undefined): Promise<Hub | null> => {
  if (!email) return null;
  const data = await loadMyRides(email);
  if (!data) return null;
  const next = data.upcoming.find((ride) => ride.status !== 'Cancelled' && ride.status !== 'Declined');
  return {
    profile: data.profile,
    next: next ? {
      rideId: next.rideId,
      role: next.role,
      route: next.route,
      when: formatRideDate(next.start),
      detail: next.detail,
      status: next.status,
    } : null,
  };
};

const Home = async () => {
  const session = await auth();

  if (!session) {
    const semester = currentLeaderboardSemester();
    const [rides, ridesSharedThisSemester] = await Promise.all([
      getOpenRides(),
      prisma.ride.count({
        where: {
          status: { not: RideStatus.CANCELLED },
          departureTime: { gte: semester.start, lt: semester.end },
          requests: { some: { status: RequestStatus.ACCEPTED } },
        },
      }),
    ]);
    return (
      <SignedOutLanding
        rides={rides}
        ridesSharedThisSemester={ridesSharedThisSemester}
        semesterLabel={semester.label}
      />
    );
  }

  const [rides, areas, hub] = await Promise.all([getOpenRides(), getAreaLeaderboard(), loadHub(session?.user?.email)]);
  return <HomeClient rides={rides} topAreas={areas.slice(0, 3)} hub={hub} />;
};

export default Home;
