'use server';

import { toResult } from '@/lib/actionResult';

// Server actions for finishing a ride (#134), rating each other (#139), reporting a problem (#140),
// and the admin-only ride simulator used for demos and tests.
// Every action reads who you are from the session, never from the caller.
import { Prisma, RequestStatus, RideStatus, Role } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { getArea, miles as milesBetweenPoints } from './areas';
import { auth } from './auth';
import { notify, personName } from './notify';
import { prisma } from './prisma';
import { rideCode } from './rideOverlap';
import { REPORT_REASONS } from './reportReasons';
import { confirmSide, sharedCompletedRide, sharedRide, type ConfirmResult } from './rideCompletion';

const MAX_COMMENT = 500;
const milesFrom = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => milesBetweenPoints(a, b);

async function currentUser() {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) throw new Error('Please sign in again.');
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
  if (!user) throw new Error('Please sign in again.');
  return user;
}

const positiveId = (value: number, what: string) => {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Invalid ${what}.`);
  return value;
};

const refresh = () => {
  ['/my-rides', '/drive', '/leaderboard', '/admin', '/rides'].forEach((path) => revalidatePath(path));
};

/**
 * #134: the driver or the rider says the ride happened. Only for ACCEPTED requests whose ride has
 * already left. Points go to the driver once both have confirmed (see rideCompletion.ts).
 */
/** #135: drop-off radius (area centers are approximate) and how long after departure a confirm can be verified. */
const DROPOFF_RADIUS_MILES = 3;
const VERIFY_WINDOW_HOURS = 6;

export type ConfirmOutcome = ConfirmResult & { verified: boolean; miles: number | null; reason: string };

/** #135: is this spot at the drop-off, soon enough after departure? Returns only yes/no, miles, and why not. */
type Spot = { lat: number; lng: number; accuracy?: number | null };
const MAX_ACCURACY_GRACE_MILES = 0.15;
/** #226: a one-tap finish needs this long between check-in and the drop-off, and a fresh live spot from the other phone. */
const MIN_TRIP_MS = 2 * 60 * 1000;
const FRESH_LIVE_MS = 2 * 60 * 1000;

/** #226: is this spot inside the drop-off zone (with the GPS accuracy grace)? */
function atDropoff(destinationId: string, spot: Spot) {
  const destination = getArea(destinationId);
  if (!destination) return { inside: false, miles: null as number | null, radius: DROPOFF_RADIUS_MILES };
  const radius = destination.radiusMiles ?? DROPOFF_RADIUS_MILES;
  const miles = milesFrom(spot, destination);
  const grace = Number.isFinite(spot.accuracy) ? Math.min(Number(spot.accuracy) / 1609.344, MAX_ACCURACY_GRACE_MILES) : 0;
  return { inside: miles - grace <= radius, miles, radius };
}

function checkDropoff(departure: Date, destinationId: string, spot?: Spot | null) {
  const destination = getArea(destinationId);
  const valid = spot && Number.isFinite(spot.lat) && Number.isFinite(spot.lng) && Math.abs(spot.lat) <= 90 && Math.abs(spot.lng) <= 180;
  const miles = valid && destination ? milesFrom(spot, destination) : null;
  const hoursSince = (Date.now() - departure.getTime()) / 3_600_000;
  // exact campus spots use a tight radius (#200); neighborhoods use the 3-mile one
  const radius = destination?.radiusMiles ?? DROPOFF_RADIUS_MILES;
  // #217: allow for the phone's own GPS uncertainty (capped), e.g. ±80 m inside a building
  const grace = spot && Number.isFinite(spot.accuracy) ? Math.min(Number(spot.accuracy) / 1609.344, MAX_ACCURACY_GRACE_MILES) : 0;
  let reason = '';
  if (miles === null) reason = 'We couldn’t get your location. Turn location on for this site and try again at the drop-off.';
  else if (hoursSince > VERIFY_WINDOW_HOURS) reason = `It's been more than ${VERIFY_WINDOW_HOURS} hours since the ride left, so it can't be finished anymore.`;
  else if (miles - grace > radius) reason = `You're ${miles.toFixed(radius < 1 ? 2 : 1)} mi from ${destination?.name}. You can finish once you're within ${radius} miles.`;
  return { verified: !reason, miles, reason };
}

/**
 * #134 + #135: the driver or a rider says the ride happened. The phone sends where it is right now;
 * the confirm is "verified" when that's within 3 miles of the drop-off area and within 6 hours after
 * departure. Unverified confirms still count as the ride happening but earn no points, and the person
 * can confirm again from the drop-off. Only yes/no and the distance are stored, never coordinates.
 */
async function confirmRideAction(requestId: number, spot?: Spot | null): Promise<ConfirmOutcome> {
  const me = await currentUser();
  const request = await prisma.rideRequest.findUnique({
    where: { id: positiveId(requestId, 'request') },
    select: {
      status: true,
      riderId: true,
      pointsAwarded: true,
      pickedUpAt: true,
      ride: { select: { driverId: true, departureTime: true, status: true, destination: true } },
    },
  });
  if (!request) throw new Error('That seat request no longer exists.');
  const side = request.ride.driverId === me.id ? 'driver' : request.riderId === me.id ? 'rider' : null;
  if (!side) throw new Error('You can only confirm rides you were on.');
  if (request.status !== RequestStatus.ACCEPTED) throw new Error('Only accepted seats can be confirmed.');
  if (request.ride.status === RideStatus.CANCELLED) throw new Error('This ride was cancelled.');
  // #217: the rider has to have been checked in at pickup; once they are, the trip can end early
  if (!request.pickedUpAt) throw new Error('This seat was never checked in at pickup, so it can’t be finished.');

  const { verified, miles, reason } = checkDropoff(request.ride.departureTime, request.ride.destination, spot);
  // #211: a confirm only counts at the drop-off; anywhere else it's refused and nothing is saved
  if (!verified) throw new Error(reason);
  const result = await confirmSide(requestId, side, { verified, miles });
  refresh();
  return { ...result, verified, miles, reason };
}

/**
 * #139: rate the other person on a ride you both confirmed. Driver rates rider, rider rates driver.
 * One rating per person per ride; raters stay anonymous (only averages are shown, after 5 ratings).
 */
async function rateUserAction(input: { rideId: number; rateeId: number; score: number; comment?: string }): Promise<void> {
  const me = await currentUser();
  const rideId = positiveId(input.rideId, 'ride');
  const rateeId = positiveId(input.rateeId, 'person');
  if (!Number.isInteger(input.score) || input.score < 1 || input.score > 5) throw new Error('Pick 1 to 5 stars.');
  const comment = (input.comment ?? '').trim();
  if (comment.length > MAX_COMMENT) throw new Error(`Keep comments under ${MAX_COMMENT} characters.`);
  if (rateeId === me.id) throw new Error('You can’t rate yourself.');
  if (!(await sharedCompletedRide(rideId, me.id, rateeId))) {
    throw new Error('You can rate someone after you both confirm the ride happened.');
  }

  try {
    await prisma.rating.create({ data: { rideId, raterId: me.id, rateeId, score: input.score, comment } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new Error('You already rated this person for this ride.');
    }
    throw error;
  }
  refresh();
}

/**
 * #140: report a problem with someone you shared a ride with. Admins review reports on /admin
 * (Robert's console resolves or dismisses them). One open report per person, ride, and reporter.
 */
async function reportUserAction(input: {
  reportedUserId: number;
  rideId: number;
  reason: string;
  details?: string;
}): Promise<void> {
  const me = await currentUser();
  const reportedUserId = positiveId(input.reportedUserId, 'person');
  const rideId = positiveId(input.rideId, 'ride');
  if (!(REPORT_REASONS as readonly string[]).includes(input.reason)) throw new Error('Pick a reason from the list.');
  const details = (input.details ?? '').trim();
  if (details.length > MAX_COMMENT) throw new Error(`Keep details under ${MAX_COMMENT} characters.`);
  if (input.reason === 'Other' && !details) throw new Error('Tell us what happened.');
  if (reportedUserId === me.id) throw new Error('You can’t report yourself.');
  if (!(await sharedRide(rideId, me.id, reportedUserId))) throw new Error('You can only report people from your rides.');

  const existing = await prisma.report.findFirst({
    where: { reporterId: me.id, reportedUserId, rideId, status: 'OPEN' },
    select: { id: true },
  });
  if (existing) throw new Error('You already reported this. An admin will review it.');
  await prisma.report.create({ data: { reporterId: me.id, reportedUserId, rideId, reason: input.reason, details } });
  refresh();
}

/**
 * Admin-only simulator: creates a ride that left two hours ago with the rider accepted, then
 * confirms it for both sides through the same confirmSide code a real ride uses. This lets us demo
 * and test points, ratings, and reports without driving anywhere.
 */
async function simulateCompletedRideAction(input: {
  driverEmail: string;
  riderEmail: string;
  origin: string;
  destination: string;
}): Promise<{ rideId: number } & ConfirmResult> {
  const me = await currentUser();
  if (me.role !== Role.ADMIN) throw new Error('Only admins can simulate rides.');
  if (!getArea(input.origin) || !getArea(input.destination) || input.origin === input.destination) {
    throw new Error('Pick two different areas.');
  }
  if (input.driverEmail === input.riderEmail) throw new Error('Pick two different people.');
  const [driver, rider] = await Promise.all([
    prisma.user.findUnique({ where: { email: input.driverEmail }, select: { id: true } }),
    prisma.user.findUnique({ where: { email: input.riderEmail }, select: { id: true } }),
  ]);
  if (!driver || !rider) throw new Error('Both people need accounts.');

  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: input.origin,
      destination: input.destination,
      departureTime: new Date(Date.now() - 2 * 60 * 60 * 1000),
      seats: 1,
      status: RideStatus.FULL,
      notes: 'Simulated ride (admin test)',
      requests: { create: { riderId: rider.id, status: RequestStatus.ACCEPTED, pickedUpAt: new Date(Date.now() - 2 * 60 * 60 * 1000) } },
    },
    select: { id: true, requests: { select: { id: true } } },
  });
  const requestId = ride.requests[0].id;
  // simulated rides count as confirmed at the drop-off (#135), so demos still earn points
  await confirmSide(requestId, 'driver', { verified: true, miles: 0 });
  const result = await confirmSide(requestId, 'rider', { verified: true, miles: 0 });
  refresh();
  return { rideId: ride.id, ...result };
}

// Exported actions return messages instead of throwing them (see actionResult.ts).
export async function confirmRide(...args: Parameters<typeof confirmRideAction>) {
  return toResult(() => confirmRideAction(...args));
}
export async function rateUser(...args: Parameters<typeof rateUserAction>) {
  return toResult(() => rateUserAction(...args));
}
export async function reportUser(...args: Parameters<typeof reportUserAction>) {
  return toResult(() => reportUserAction(...args));
}
export async function simulateCompletedRide(...args: Parameters<typeof simulateCompletedRideAction>) {
  return toResult(() => simulateCompletedRideAction(...args));
}

/**
 * #160: removes the sample rides (drivers with @foo.com test accounts) from this database, so
 * real students only see real rides. The sample accounts stay for demos. Admin only.
 */
async function clearSampleRidesAction(): Promise<{ removed: number }> {
  const me = await currentUser();
  if (me.role !== Role.ADMIN) throw new Error('Only admins can clear sample rides.');
  const { count } = await prisma.ride.deleteMany({ where: { driver: { email: { endsWith: '@foo.com' } } } });
  refresh();
  return { removed: count };
}

export async function clearSampleRides(...args: Parameters<typeof clearSampleRidesAction>) {
  return toResult(() => clearSampleRidesAction(...args));
}

/**
 * #210: the big "Finish ride" button on the ride page. The driver's finishes the ride for every
 * accepted rider at once; a rider's finishes their own seat. Each is checked by location (#135).
 */
async function finishRideAction(rideId: number, spot?: Spot | null): Promise<{
  verified: boolean; reason: string; finished: number; rideCompleted: boolean; pointsAwarded: number; riderPoints: number; skipped: string[];
  alsoFinished: string[]; waitingOn: string[];
}> {
  const me = await currentUser();
  const ride = await prisma.ride.findUnique({
    where: { id: positiveId(rideId, 'ride') },
    select: {
      id: true,
      driverId: true,
      departureTime: true,
      status: true,
      destination: true,
      driver: { select: { firstName: true, lastName: true, email: true } },
      requests: {
        where: { status: RequestStatus.ACCEPTED },
        select: {
          id: true,
          riderId: true,
          pickedUpAt: true,
          pickupDropoffMiles: true,
          driverConfirmed: true,
          driverLocVerified: true,
          riderConfirmed: true,
          riderLocVerified: true,
          rider: { select: { firstName: true, lastName: true, email: true } },
        },
      },
    },
  });
  if (!ride) throw new Error('That ride no longer exists.');
  if (ride.status === RideStatus.CANCELLED) throw new Error('This ride was cancelled.');
  const isDriver = ride.driverId === me.id;
  const mySeat = ride.requests.find((request) => request.riderId === me.id);
  if (!isDriver && !mySeat) throw new Error('Only the driver and accepted riders can finish this ride.');
  if (isDriver && ride.requests.length === 0) throw new Error('Nobody was on this ride.');
  // #217: only seats checked in at pickup can be finished; that also lets a trip that left early finish
  const checkedIn = ride.requests.filter((request) => request.pickedUpAt);
  if (isDriver && checkedIn.length === 0) throw new Error('Check in your riders with their pickup code first.');
  if (!isDriver && !mySeat?.pickedUpAt) throw new Error('The driver hasn’t checked you in yet. Show them your pickup code.');
  const skipped = isDriver ? ride.requests.filter((request) => !request.pickedUpAt).map((request) => personName(request.rider)) : [];
  const mine = isDriver
    ? checkedIn.filter((request) => !(request.driverConfirmed && request.driverLocVerified))
    : [mySeat!].filter((request) => !(request.riderConfirmed && request.riderLocVerified));

  const check = checkDropoff(ride.departureTime, ride.destination, spot);
  // #211: finishing only works at the drop-off
  if (!check.verified) throw new Error(check.reason);
  let rideCompleted = false;
  let pointsAwarded = 0;
  let riderPoints = 0;
  const add = (result: ConfirmResult) => {
    rideCompleted = rideCompleted || result.rideCompleted;
    pointsAwarded += result.pointsAwarded;
    riderPoints += result.riderPoints;
  };
  for (const request of mine) {
    add(await confirmSide(request.id, isDriver ? 'driver' : 'rider', { verified: check.verified, miles: check.miles }));
  }

  // #226: one tap finishes for both when the app can see the other person traveled too:
  // checked in together, at least 2 minutes ago, starting outside the drop-off zone, and the
  // other phone is sharing live location from inside the drop-off zone right now.
  const seats = isDriver ? checkedIn : [mySeat!];
  const otherDone = (request: (typeof seats)[number]) => (isDriver
    ? request.riderConfirmed && request.riderLocVerified
    : request.driverConfirmed && request.driverLocVerified);
  const alsoFinished: string[] = [];
  const waitingOn: string[] = [];
  const radius = getArea(ride.destination)?.radiusMiles ?? DROPOFF_RADIUS_MILES;
  for (const request of seats.filter((seat) => !otherDone(seat))) {
    const otherId = isDriver ? request.riderId : ride.driverId;
    const otherName = isDriver ? personName(request.rider) : personName(ride.driver);
    const tripLongEnough = Date.now() - request.pickedUpAt!.getTime() >= MIN_TRIP_MS;
    const moved = request.pickupDropoffMiles === null || request.pickupDropoffMiles > radius;
    const live = tripLongEnough && moved ? await prisma.liveLocation.findFirst({
      where: { rideId: ride.id, userId: otherId, updatedAt: { gte: new Date(Date.now() - FRESH_LIVE_MS) } },
      select: { lat: true, lng: true, accuracy: true },
    }) : null;
    const there = live ? atDropoff(ride.destination, live) : null;
    if (there?.inside) {
      add(await confirmSide(request.id, isDriver ? 'rider' : 'driver', { verified: true, miles: there.miles }));
      alsoFinished.push(otherName);
    } else {
      waitingOn.push(otherName);
    }
  }
  refresh();
  revalidatePath(`/rides/${ride.id}`);
  return {
    verified: check.verified, reason: check.reason, finished: mine.length, rideCompleted, pointsAwarded, riderPoints, skipped, alsoFinished, waitingOn,
  };
}

/** #210: the driver changes where the ride ends, even mid-ride. Riders on the ride are told. */
async function changeDropoffAction(rideId: number, destination: string): Promise<void> {
  const me = await currentUser();
  const ride = await prisma.ride.findUnique({
    where: { id: positiveId(rideId, 'ride') },
    select: { id: true, driverId: true, origin: true, status: true, requests: { where: { status: { in: [RequestStatus.ACCEPTED, RequestStatus.PENDING] } }, select: { riderId: true } } },
  });
  if (!ride || ride.driverId !== me.id) throw new Error('Only the driver can change the drop-off.');
  if (ride.status === RideStatus.CANCELLED || ride.status === RideStatus.COMPLETED) throw new Error('This ride is already over.');
  const area = getArea(destination);
  if (!area) throw new Error('Pick a drop-off from the list.');
  if (destination === ride.origin) throw new Error('The drop-off has to be different from the pickup.');
  await prisma.$transaction([
    prisma.ride.update({ where: { id: ride.id }, data: { destination } }),
    // #226: the stored pickup distance was to the old drop-off
    prisma.rideRequest.updateMany({ where: { rideId: ride.id }, data: { pickupDropoffMiles: null } }),
  ]);
  await notify(ride.requests.map((request) => request.riderId), {
    kind: 'dropoff-changed',
    text: `The drop-off for ${rideCode(ride.id)} is now ${area.name}.`,
    href: `/rides/${ride.id}`,
  });
  refresh();
  revalidatePath(`/rides/${ride.id}`);
}

export async function finishRide(...args: Parameters<typeof finishRideAction>) {
  return toResult(() => finishRideAction(...args));
}
export async function changeDropoff(...args: Parameters<typeof changeDropoffAction>) {
  return toResult(() => changeDropoffAction(...args));
}
