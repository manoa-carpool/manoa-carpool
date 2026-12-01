import { getOpenRides } from '@/lib/rideQueries';
import FindRideClient from './FindRideClient';

// always read fresh rides, so a ride posted on Drive shows up right away
export const dynamic = 'force-dynamic';

/* Find a Ride: real open rides from the database (#157), searched and shown by Samuel's page */
const FindARidePage = async () => <FindRideClient rides={await getOpenRides()} />;

export default FindARidePage;
