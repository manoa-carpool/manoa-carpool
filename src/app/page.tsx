import { RequestStatus, RideStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getOpenRides } from '@/lib/rideQueries';
import { currentLeaderboardSemester, getAreaLeaderboard } from '@/lib/points';
import HomeClient from './HomeClient';

// always read fresh rides, so the map and Rides Leaving Soon show what is open right now
export const dynamic = 'force-dynamic';

const Home = async () => {
  const semester = currentLeaderboardSemester();
  const [session, rides, areas, ridesSharedThisSemester] = await Promise.all([
    auth(),
    getOpenRides(),
    getAreaLeaderboard(),
    prisma.ride.count({
      where: {
        status: { not: RideStatus.CANCELLED },
        departureTime: {
          gte: semester.start,
          lt: semester.end,
        },
        requests: { some: { status: RequestStatus.ACCEPTED } },
      },
    }),
  ]);
  const introStats = {
    openRidesToday: rides.filter((ride) => ride.day === 'Today').length,
    openRidesCount: rides.length,
    ridesSharedThisSemester,
    semesterLabel: semester.label,
  };
  return (
    <HomeClient
      rides={rides}
      topAreas={areas.slice(0, 3)}
      isSignedIn={Boolean(session)}
      introStats={introStats}
    />
  );
};

export default Home;
