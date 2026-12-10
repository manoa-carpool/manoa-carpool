import { auth } from '@/lib/auth';
import { getLeaderboard, getLeaderboardViewerId, leaderboardPeriods, rankAreas } from '@/lib/points';
import LeaderboardClient, { type LeaderboardRow } from './LeaderboardClient';
import SemesterAwards from './SemesterAwards';

// read from the database on every request, never at build time
export const dynamic = 'force-dynamic';

const LeaderboardPage = async ({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) => {
  const [session, params] = await Promise.all([auth(), searchParams]);
  const email = session?.user?.email;
  const [allTime, current, previous] = leaderboardPeriods();
  const periods = [allTime, current, previous];
  const [entries, viewerId] = await Promise.all([
    getLeaderboard(periods),
    email ? getLeaderboardViewerId(email) : undefined,
  ]);

  // only public profile fields and stats go to the browser; the signed-in user's row is marked here
  const rows: LeaderboardRow[] = entries.map(({ id, name, avatar, stats }) => ({ id, name, avatar, stats, isYou: id === viewerId }));
  const areaRows = Object.fromEntries(periods.map(({ id }) => [id, rankAreas(entries, id)]));
  const options = periods.map(({ id, label }) => ({ value: id, label }));
  const initialTab = params.tab === 'areas' ? 'areas' : 'drivers';

  return (
    <LeaderboardClient
      key={initialTab}
      rows={rows}
      areaRows={areaRows}
      periods={options}
      currentSemester={current.id}
      initialTab={initialTab}
      awards={<SemesterAwards />}
    />
  );
};

export default LeaderboardPage;
