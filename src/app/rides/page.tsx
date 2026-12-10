import { getOpenRides } from '@/lib/rideQueries';
import FindRideClient from './FindRideClient';

// Always read fresh rides so a ride posted on Drive shows up right away.
export const dynamic = 'force-dynamic';

type SearchParams = Promise<{ from?: string; to?: string }>;

const FindARidePage = async ({ searchParams }: { searchParams: SearchParams }) => {
  const { from = '', to = '' } = await searchParams;
  return (
    <FindRideClient
      key={JSON.stringify([from, to])}
      rides={await getOpenRides()}
      initialFrom={from}
      initialTo={to}
    />
  );
};

export default FindARidePage;
