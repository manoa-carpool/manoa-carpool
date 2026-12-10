import 'server-only';

import { placementBadge, withCompetitionRanks, type Badge } from './badgeLabels';
import { getLeaderboard, leaderboardPeriods } from './points';
import { prisma } from './prisma';

export async function getEarnedBadges(userId: number): Promise<Badge[]> {
  const [allTime, current] = leaderboardPeriods();
  const periods = [allTime, current];
  const [confirmed, entries] = await Promise.all([
    prisma.rideRequest.groupBy({
      where: {
        driverConfirmed: true,
        riderConfirmed: true,
        OR: [{ riderId: userId }, { ride: { driverId: userId } }],
      },
      by: ['rideId'],
      orderBy: { rideId: 'asc' },
      take: 5,
    }),
    getLeaderboard(periods),
  ]);
  const badges: Badge[] = [];
  if (confirmed.length >= 1) badges.push({ id: 'first-ride', label: 'First Ride', mark: '★', tone: 'first' });
  if (confirmed.length >= 5) badges.push({ id: 'five-rides', label: 'Five Rides', mark: '5', tone: 'milestone' });
  periods.forEach((period) => {
    const points = (entry: (typeof entries)[number]) => entry.stats[period.id].points;
    const sorted = entries.filter((entry) => points(entry) > 0).sort((a, b) => points(b) - points(a));
    const placement = withCompetitionRanks(sorted, points).find(({ id }) => id === userId);
    const badge = placement && placementBadge(period, placement.rank);
    if (badge) badges.push(badge);
  });
  return badges;
}

export function visibleBadgePins(saved: string[], earned: Badge[]): Badge[] {
  const byId = new Map(earned.map((badge) => [badge.id, badge]));
  return saved.flatMap((id) => byId.get(id) ?? []);
}
