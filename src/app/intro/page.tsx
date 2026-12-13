import { RequestStatus, RideStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getOpenRides } from '@/lib/rideQueries';
import { currentLeaderboardSemester } from '@/lib/points';
import SignedOutLanding from '@/components/landing/SignedOutLanding';

export const dynamic = 'force-dynamic';

export default async function IntroPage() {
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
