// Rating averages (#139; first written by Robert for #162). Averages only show after 5 ratings,
// so a single rating can't be traced back to one rider. New ratings come from rateUser in feedbackActions.ts.
import { prisma } from './prisma';

export const MIN_RATINGS_TO_SHOW = 5;

export type RatingSummary = { average: number | null; count: number };

function summarizeRating(average: number | null, count: number): RatingSummary {
  return {
    average: count >= MIN_RATINGS_TO_SHOW && average !== null ? Math.round(average * 10) / 10 : null,
    count,
  };
}

export async function getAverageRating(userId: number): Promise<RatingSummary> {
  const rating = await prisma.rating.aggregate({
    where: { rateeId: userId },
    _avg: { score: true },
    _count: { _all: true },
  });

  return summarizeRating(rating._avg.score, rating._count._all);
}

export async function getAverageRatings(userIds: number[]): Promise<Map<number, RatingSummary>> {
  const ids = [...new Set(userIds)];
  const summaries = new Map<number, RatingSummary>();
  if (ids.length === 0) return summaries;

  const ratings = await prisma.rating.groupBy({
    by: ['rateeId'],
    where: { rateeId: { in: ids } },
    _avg: { score: true },
    _count: { _all: true },
  });

  for (const id of ids) summaries.set(id, summarizeRating(null, 0));
  for (const rating of ratings) {
    summaries.set(rating.rateeId, summarizeRating(rating._avg.score, rating._count._all));
  }
  return summaries;
}
