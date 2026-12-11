import { RequestStatus, RideStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getOpenRides } from '@/lib/rideQueries';
import { currentLeaderboardSemester, getAreaLeaderboard } from '@/lib/points';
import SignedOutLanding from '@/components/landing/SignedOutLanding';
import HomeClient from './HomeClient';

// always read fresh rides, so the map and Rides Leaving Soon show what is open right now
export const dynamic = 'force-dynamic';

/* #204: signed-out visitors get the scroll story; signed-in users keep the ride home page */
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

  const [rides, areas] = await Promise.all([getOpenRides(), getAreaLeaderboard()]);
  return <HomeClient rides={rides} topAreas={areas.slice(0, 3)} />;
};

export default Home;
