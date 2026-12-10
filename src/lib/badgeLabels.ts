export type Badge = { id: string; label: string; mark: string; tone: string };

export const MAX_BADGE_PINS = 3;

export function withCompetitionRanks<T>(sorted: T[], score: (entry: T) => number) {
  let rank = 1;
  return sorted.map((entry, index) => {
    const previous = sorted[index - 1];
    const next = sorted[index + 1];
    const tiedWithPrevious = previous !== undefined && score(previous) === score(entry);
    if (!tiedWithPrevious) rank = index + 1;
    return { ...entry, rank, tied: tiedWithPrevious || (next !== undefined && score(next) === score(entry)) };
  });
}

const places = ['1st', '2nd', '3rd'];

export function placementBadge(period: { id: string; label: string }, rank: number): Badge | undefined {
  const place = places[rank - 1];
  if (!place) return undefined;
  return { id: `${period.id}:${rank}`, label: `${place} · ${period.label}`, mark: place, tone: `place-${rank}` };
}
