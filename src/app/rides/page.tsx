import { getOpenRides } from '@/lib/rideQueries';
import FindRideClient from './FindRideClient';

// always read fresh rides, so a ride posted on Drive shows up right away
export const dynamic = 'force-dynamic';

type SearchParams = Promise<{ from?: string; to?: string }>;

/* Find a Ride: real open rides from the database (#157), searched and shown by Samuel's page */
const FindARidePage = async ({ searchParams }: { searchParams: SearchParams }) => {
  const { from = '', to = '' } = await searchParams;
  return <FindRideClient rides={await getOpenRides()} initialFrom={from} initialTo={to} />;
};

export default FindARidePage;
