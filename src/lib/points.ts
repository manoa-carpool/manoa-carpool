import { prisma } from './prisma';
import { getArea } from './areas';

/*
 * Points rules (project plan, "Backend decisions (agreed Nov 12)"):
 * - Points go to the driver, and only for riders whose request was confirmed by both
 *   the driver and the rider (RideRequest.pointsAwarded).
 * - 10 points per confirmed rider.
 * - +5 more the first time this driver drives that rider.
 * - At most 2 counted rides per driver per day (Hawaii time); a third ride that day earns 0.
 */
export const POINTS_PER_RIDER = 10;
export const FIRST_RIDE_BONUS = 5;
export const MAX_COUNTED_RIDES_PER_DAY = 2;
/** #218: riders earn points too, once per verified seat. */
export const RIDER_POINTS = 5;

export type RideForPoints = {
  /** One entry per confirmed rider; true when the driver has never driven this rider before. */
  firstTimeWithDriver: boolean[];
  /** How many of this driver's rides already counted for points on the same Hawaii day. */
  countedRidesThatDay: number;
};

/** Points the driver earns for one ride (0 when the daily cap is used up or nobody confirmed). */
export function pointsForRide({ firstTimeWithDriver, countedRidesThatDay }: RideForPoints): number {
  if (countedRidesThatDay >= MAX_COUNTED_RIDES_PER_DAY) return 0;
  return firstTimeWithDriver.reduce(
    (total, firstTime) => total + POINTS_PER_RIDER + (firstTime ? FIRST_RIDE_BONUS : 0),
    0,
  );
}

// TEMPORARY until #110 adds src/lib/areas.ts: approximate straight-line miles from each sample
// area to Manoa campus. When #110 is merged, replace rideMiles with milesBetween from areas.ts.
const MILES_TO_CAMPUS: Record<string, number> = {
  'manoa-campus': 0,
  'mccully-moiliili': 1,
  makiki: 1.5,
  kaimuki: 2,
  waikiki: 2,
  kalihi: 4,
  aiea: 7,
  'hawaii-kai': 8,
  kaneohe: 8,
  'pearl-city': 9,
  kailua: 9,
  waipahu: 12,
  mililani: 15,
  'ewa-beach': 16,
  wahiawa: 18,
  kapolei: 19,
};

function rideMiles(origin: string, destination: string): number {
  const a = MILES_TO_CAMPUS[origin] ?? 0;
  const b = MILES_TO_CAMPUS[destination] ?? 0;
  return Math.abs(a - b);
}

const hawaiiDay = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'Pacific/Honolulu' });

export type PeriodId = string;
export type Period = { id: PeriodId; label: string; start?: Date; end?: Date };

// Spring = January through July, Fall = August through December (Hawaii time).
function semester(year: number, term: 'spring' | 'fall'): Period {
  const start = term === 'spring' ? `${year}-01-01` : `${year}-08-01`;
  const end = term === 'spring' ? `${year}-08-01` : `${year + 1}-01-01`;
  return {
    id: `${term}-${year}`,
    label: `${term === 'spring' ? 'Spring' : 'Fall'} ${year}`,
    start: new Date(`${start}T00:00:00-10:00`),
    end: new Date(`${end}T00:00:00-10:00`),
  };
}

export function currentLeaderboardSemester(now = new Date()): Period {
  const [year, month] = hawaiiDay(now).split('-').map(Number);
  return semester(year, month >= 8 ? 'fall' : 'spring');
}

/** All time, the current semester, and the one before it. */
export function leaderboardPeriods(now = new Date()): Period[] {
  const [year, month] = hawaiiDay(now).split('-').map(Number);
  const previous = month >= 8 ? semester(year, 'spring') : semester(year - 1, 'fall');
  return [{ id: 'all-time', label: 'All time' }, currentLeaderboardSemester(now), previous];
}

export type LeaderboardStats = {
  points: number;
  studentsDriven: number;
  miles: number;
  /** Average score received, or null when nobody has rated this user yet. */
  rating: number | null;
};

export type LeaderboardEntry = {
  id: number;
  name: string;
  avatar: string | null;
  homeArea: string | null;
  stats: Record<PeriodId, LeaderboardStats>;
};

export async function getLeaderboardViewerId(email: string): Promise<number | undefined> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  return user?.id;
}

const inPeriod = (date: Date, period: Period) => (!period.start || date >= period.start)
  && (!period.end || date < period.end);

/**
 * Leaderboard for every period, ordered by all-time points (highest first).
 * All-time points are the stored User.points (what was actually awarded); semester points are
 * recomputed from that semester's confirmed rides with pointsForRide. Admins are not listed.
 */
export async function getLeaderboard(periods: Period[] = leaderboardPeriods()): Promise<LeaderboardEntry[]> {
  const users = await prisma.user.findMany({
    where: { role: 'USER' },
    orderBy: [{ points: 'desc' }, { firstName: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      avatar: true,
      avatarPublic: true,
      email: true,
      points: true,
      homeArea: true,
      homeAreaPublic: true,
      ridesDriven: {
        orderBy: { departureTime: 'asc' },
        select: {
          origin: true,
          destination: true,
          departureTime: true,
          requests: { where: { pointsAwarded: true }, select: { riderId: true } },
        },
      },
      ratingsReceived: { select: { score: true, createdAt: true } },
    },
  });

  return users.map((user) => {
    // walk the confirmed rides in time order to know first rides together and the daily cap
    const seenRiders = new Set<number>();
    const countedPerDay = new Map<string, number>();
    const rides = user.ridesDriven
      .filter((ride) => ride.requests.length > 0)
      .map((ride) => {
        const day = hawaiiDay(ride.departureTime);
        const countedRidesThatDay = countedPerDay.get(day) ?? 0;
        const riderIds = ride.requests.map((request) => request.riderId);
        const points = pointsForRide({
          firstTimeWithDriver: riderIds.map((riderId) => !seenRiders.has(riderId)),
          countedRidesThatDay,
        });
        riderIds.forEach((riderId) => seenRiders.add(riderId));
        if (points > 0) countedPerDay.set(day, countedRidesThatDay + 1);
        return { ...ride, riderIds, points, miles: rideMiles(ride.origin, ride.destination) };
      });

    const stats: Record<PeriodId, LeaderboardStats> = {};
    periods.forEach((period) => {
      const periodRides = rides.filter((ride) => inPeriod(ride.departureTime, period));
      const scores = user.ratingsReceived
        .filter((rating) => inPeriod(rating.createdAt, period))
        .map((rating) => rating.score);
      stats[period.id] = {
        points: period.start
          ? periodRides.reduce((total, ride) => total + ride.points, 0)
          : user.points,
        studentsDriven: new Set(periodRides.flatMap((ride) => ride.riderIds)).size,
        miles: Math.round(periodRides.reduce((total, ride) => total + ride.miles, 0) * 10) / 10,
        rating: scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
      };
    });

    // first name and last initial only ("Kai S."), like the mockup; fall back to the email name
    const name = user.firstName
      ? `${user.firstName}${user.lastName ? ` ${user.lastName[0]}.` : ''}`
      : user.email.split('@')[0];
    return {
      id: user.id,
      name,
      avatar: user.avatarPublic ? user.avatar : null,
      homeArea: user.homeAreaPublic ? user.homeArea : null,
      stats,
    };
  });
}

export type AreaLeaderboardEntry = {
  areaId: string;
  name: string;
  drivers: number;
  points: number;
};

/** Rank areas by points from drivers who scored in the selected period. */
export function rankAreas(rows: LeaderboardEntry[], periodId: PeriodId): AreaLeaderboardEntry[] {
  const totals = new Map<string, AreaLeaderboardEntry>();
  rows.forEach(({ homeArea, stats }) => {
    const points = stats[periodId]?.points ?? 0;
    const area = homeArea ? getArea(homeArea) : undefined;
    if (!area || points <= 0) return;
    const total = totals.get(area.id) ?? { areaId: area.id, name: area.name, drivers: 0, points: 0 };
    total.drivers += 1;
    total.points += points;
    totals.set(area.id, total);
  });
  return [...totals.values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

export async function getAreaLeaderboard(period = currentLeaderboardSemester()): Promise<AreaLeaderboardEntry[]> {
  return rankAreas(await getLeaderboard([period]), period.id);
}
