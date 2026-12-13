import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getOpenRides } from '@/lib/rideQueries';
import { getAreaLeaderboard } from '@/lib/points';
import { formatRideDate } from './my-rides/formatRideDate';
import { loadMyRides } from './my-rides/loadMyRides';
import HomeClient, { type Hub } from './HomeClient';

// always read fresh rides, so the map and Rides Leaving Soon show what is open right now
export const dynamic = 'force-dynamic';

/** Signed in, Home leads with the user's pass and next ride (prototype "hub"); signed out it stays the welcome page. */
const loadHub = async (email: string | null | undefined): Promise<Hub | null> => {
  if (!email) return null;
  const data = await loadMyRides(email);
  if (!data) return null;
  const next = data.upcoming.find((ride) => ride.status !== 'Cancelled' && ride.status !== 'Declined');
  return {
    profile: data.profile,
    recent: data.past.slice(0, 3).map(({ rideId, route, start }) => ({
      rideId, route, when: formatRideDate(start),
    })),
    people: [...new Map(data.past.flatMap((ride) => ride.people.map((person) => [person.id, person] as const)))
      .values()].slice(0, 6),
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

const Home = async ({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) => {
  const session = await auth();
  if (!session && !(await cookies()).has('introSeen') && (await searchParams).welcome !== '1') {
    redirect('/intro');
  }

  const [rides, areas, hub] = await Promise.all([getOpenRides(), getAreaLeaderboard(), loadHub(session?.user?.email)]);
  return <HomeClient rides={rides} topAreas={areas.slice(0, 3)} hub={hub} />;
};

export default Home;
