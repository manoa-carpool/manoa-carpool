import { getOpenRides } from '@/lib/rideQueries';
import HomeClient from './HomeClient';

// always read fresh rides, so the map and Rides Leaving Soon show what is open right now
export const dynamic = 'force-dynamic';

const Home = async () => <HomeClient rides={await getOpenRides()} />;

export default Home;
