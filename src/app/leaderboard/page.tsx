import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getLeaderboard, leaderboardPeriods } from '@/lib/points';
import LeaderboardClient, { type LeaderboardRow } from './LeaderboardClient';

// read from the database on every request, never at build time
export const dynamic = 'force-dynamic';

const LeaderboardPage = async () => {
  const session = await auth();
  const email = session?.user?.email;
  const [entries, you] = await Promise.all([
    getLeaderboard(),
    email ? prisma.user.findUnique({ where: { email }, select: { id: true } }) : null,
  ]);

  // only names and stats go to the browser; the signed-in user's row is marked here
  const rows: LeaderboardRow[] = entries.map((entry) => ({ ...entry, isYou: entry.id === you?.id }));
  const periods = leaderboardPeriods().map((period) => ({ value: period.id, label: period.label }));

  return <LeaderboardClient rows={rows} periods={periods} />;
};

export default LeaderboardPage;
