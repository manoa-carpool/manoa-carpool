import { getOpenRides } from '@/lib/rideQueries';
import { getAreaLeaderboard } from '@/lib/points';
import HomeClient from './HomeClient';

// always read fresh rides, so the map and Rides Leaving Soon show what is open right now
export const dynamic = 'force-dynamic';

const Home = async () => {
  const [rides, areas] = await Promise.all([getOpenRides(), getAreaLeaderboard()]);
  return <HomeClient rides={rides} topAreas={areas.slice(0, 3)} />;
};

export default Home;
