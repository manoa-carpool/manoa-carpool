'use server';

// Coordinating a ride (#194, #158): the exact pickup spot, the ride chat, and the pickup code.
// Only the driver and accepted riders can see or use any of it.
import { RequestStatus } from '@prisma/client';
import { toResult } from '@/lib/actionResult';
import { auth } from './auth';
import { getArea, miles } from './areas';
import { newPickupCode, notify, notifyChat, personName } from './notify';
import { prisma } from './prisma';
import { rideCode } from './rideOverlap';
import { truncateText } from './textChecks';
import { ChatMessageSchema } from './validationSchemas';

const MAX_SPOT = 200;
const MAX_CODE_TRIES = 5;

export type ChatMessage = { id: number; from: string; mine: boolean; driver: boolean; body: string; at: string };
/** A trip can start up to 1 hour before its departure time. */
const START_WINDOW_MS = 60 * 60 * 1000;

export type Coordination = {
  role: 'Driver' | 'Rider';
  /** #210: finishing and changing the drop-off */
  departed: boolean;
  over: boolean;
  destinationId: string;
  destinationName: string;
  origin: string;
  finished: boolean;
  /** #216 trip mode */
  tripStarted: boolean;
  /** false until 1 hour before departure, the earliest startTripAction allows */
  canStart: boolean;
  rideCode: string;
  driverName: string;
  driverCar: string;
  dropoff: { lat: number; lng: number; radiusMiles: number } | null;
  pickupSpot: string;
  /** The rider's own pickup code, to show the driver. */
  myCode: string | null;
  pickedUp: boolean;
  /** Driver only: the accepted riders and whether each was picked up. */
  riders: { requestId: number; name: string; pickedUp: boolean; finished: boolean; triesLeft: number; pickupMiles: number | null }[];
  messages: ChatMessage[];
};

async function member(rideId: number) {
  if (!Number.isSafeInteger(rideId) || rideId < 1) throw new Error('Invalid ride.');
  const email = (await auth())?.user?.email;
  if (!email) throw new Error('Please sign in again.');
  const ride = await prisma.ride.findUnique({
    where: { id: rideId },
    select: {
      id: true,
      pickupSpot: true,
      departureTime: true,
      startedAt: true,
      status: true,
      origin: true,
      destination: true,
      driver: { select: { id: true, email: true, firstName: true, lastName: true, carDescription: true, activeCar: { select: { description: true } } } },
      requests: {
        where: { status: RequestStatus.ACCEPTED },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          pickupCode: true,
          pickupAttempts: true,
          pickedUpAt: true,
          pickupMiles: true,
          driverConfirmed: true,
          driverLocVerified: true,
          riderConfirmed: true,
          riderLocVerified: true,
          rider: { select: { id: true, email: true, firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!ride) throw new Error('That ride no longer exists.');
  const isDriver = ride.driver.email === email;
  const myRequest = ride.requests.find((request) => request.rider.email === email);
  if (!isDriver && !myRequest) throw new Error('Only the driver and accepted riders can see this.');
  const me = isDriver ? ride.driver : myRequest!.rider;
  const others = [ride.driver.id, ...ride.requests.map((request) => request.rider.id)].filter((id) => id !== me.id);
  return { ride, isDriver, myRequest, me, others };
}

async function getCoordinationAction(rideId: number): Promise<Coordination> {
  const { ride, isDriver, myRequest, me } = await member(rideId);
  // riders accepted before pickup codes existed get one the first time they look
  if (myRequest && !myRequest.pickupCode) {
    myRequest.pickupCode = newPickupCode();
    await prisma.rideRequest.update({ where: { id: myRequest.id }, data: { pickupCode: myRequest.pickupCode } });
  }
  const messages = await prisma.rideMessage.findMany({
    where: { rideId },
    orderBy: { createdAt: 'asc' },
    take: 200,
    select: { id: true, body: true, createdAt: true, user: { select: { id: true, email: true, firstName: true, lastName: true } } },
  });
  const finished = isDriver
    ? ride.requests.length > 0 && ride.requests.every((request) => request.driverConfirmed && request.driverLocVerified)
    : Boolean(myRequest?.riderConfirmed && myRequest.riderLocVerified);
  return {
    role: isDriver ? 'Driver' : 'Rider',
    departed: ride.departureTime <= new Date(),
    over: ride.status === 'CANCELLED' || ride.status === 'COMPLETED',
    destinationId: ride.destination,
    destinationName: getArea(ride.destination)?.name ?? ride.destination,
    tripStarted: Boolean(ride.startedAt) || ride.requests.some((request) => request.pickedUpAt),
    canStart: ride.departureTime.getTime() - Date.now() <= START_WINDOW_MS,
    rideCode: rideCode(ride.id),
    driverName: personName(ride.driver),
    driverCar: ride.driver.activeCar?.description || ride.driver.carDescription || '',
    dropoff: (() => {
      const area = getArea(ride.destination);
      return area ? { lat: area.lat, lng: area.lng, radiusMiles: area.radiusMiles ?? 3 } : null;
    })(),
    origin: ride.origin,
    finished,
    pickupSpot: ride.pickupSpot,
    myCode: myRequest?.pickupCode ?? null,
    pickedUp: Boolean(myRequest?.pickedUpAt),
    riders: isDriver ? ride.requests.map((request) => ({
      requestId: request.id,
      name: personName(request.rider),
      pickedUp: Boolean(request.pickedUpAt),
      finished: Boolean(request.driverConfirmed && request.driverLocVerified),
      triesLeft: Math.max(0, MAX_CODE_TRIES - request.pickupAttempts),
      pickupMiles: request.pickupMiles,
    })) : [],
    messages: messages.map((message) => ({
      id: message.id,
      from: personName(message.user),
      mine: message.user.id === me.id,
      driver: message.user.id === ride.driver.id,
      body: message.body,
      at: message.createdAt.toISOString(),
    })),
  };
}

async function sendRideMessageAction(rideId: number, text: string): Promise<void> {
  const { ride, me, others } = await member(rideId);
  // the same length, line-break, link and repetition checks as the chat box (#206)
  const { body } = await ChatMessageSchema.validate({ body: String(text ?? '') }, { stripUnknown: true });
  await prisma.rideMessage.create({ data: { rideId, userId: me.id, body } });
  await notifyChat(others, {
    kind: 'chat',
    text: `${personName(me)} on ${rideCode(ride.id)}: ${truncateText(body, 78)}`,
    href: `/rides/${ride.id}`,
  });
}

async function setPickupSpotAction(rideId: number, spot: string): Promise<void> {
  const { ride, isDriver, others } = await member(rideId);
  if (!isDriver) throw new Error('Only the driver can set the pickup spot.');
  const pickupSpot = String(spot ?? '').trim();
  if (pickupSpot.length > MAX_SPOT) throw new Error(`Keep the pickup spot under ${MAX_SPOT} characters.`);
  await prisma.ride.update({ where: { id: rideId }, data: { pickupSpot } });
  if (pickupSpot) {
    await notify(others, { kind: 'pickup-spot', text: `Pickup spot for ${rideCode(ride.id)}: ${pickupSpot}`, href: `/rides/${ride.id}` });
  }
}

const TOGETHER_MILES = 0.3;
const FRESH_MS = 2 * 60 * 1000;

/**
 * #158 + #135: the driver types the rider's 4-digit code at pickup. The driver's phone sends where it
 * is; if the rider is sharing live location (#189), the two must be within 0.3 miles, so a code read
 * over text from across town doesn't count. Only the distance is stored, never coordinates.
 */
async function confirmPickupAction(
  rideId: number,
  requestId: number,
  code: string,
  driverSpot?: { lat: number; lng: number } | null,
): Promise<{ ok: boolean; triesLeft: number; miles: number | null }> {
  const { ride, isDriver } = await member(rideId);
  if (!isDriver) throw new Error('Only the driver can check pickup codes.');
  const request = ride.requests.find((item) => item.id === requestId);
  if (!request) throw new Error('That rider is not on this ride.');
  if (request.pickedUpAt) return { ok: true, triesLeft: MAX_CODE_TRIES - request.pickupAttempts, miles: null };
  if (request.pickupAttempts >= MAX_CODE_TRIES) throw new Error('Too many wrong codes. Ask the rider to show their code on the app.');

  // are the driver and rider actually together?
  const riderSpot = await prisma.liveLocation.findFirst({
    where: { rideId, userId: request.rider.id, updatedAt: { gte: new Date(Date.now() - FRESH_MS) } },
    select: { lat: true, lng: true },
  });
  const validDriver = driverSpot && Number.isFinite(driverSpot.lat) && Number.isFinite(driverSpot.lng);
  const apart = validDriver && riderSpot ? miles(driverSpot, riderSpot) : null;
  if (apart !== null && apart > TOGETHER_MILES) {
    throw new Error(`${personName(request.rider)}’s phone is ${apart.toFixed(1)} mi away. Check them in when you’re together.`);
  }

  const right = Boolean(request.pickupCode) && String(code ?? '').trim() === request.pickupCode;
  // #226: how far the pickup is from the drop-off, so a one-tap finish can tell the car really moved
  const dropoff = getArea(ride.destination);
  const pickupDropoffMiles = validDriver && dropoff ? miles(driverSpot, dropoff) : null;
  const saved = await prisma.rideRequest.update({
    where: { id: requestId },
    data: right ? { pickedUpAt: new Date(), pickupMiles: apart, pickupDropoffMiles } : { pickupAttempts: { increment: 1 } },
    select: { pickupAttempts: true },
  });
  if (right) {
    await notify([request.rider.id], { kind: 'picked-up', text: `You're checked in on ${rideCode(ride.id)}. Have a good ride!`, href: `/rides/${ride.id}` });
  }
  return { ok: right, triesLeft: Math.max(0, MAX_CODE_TRIES - saved.pickupAttempts), miles: apart };
}

export async function getCoordination(...args: Parameters<typeof getCoordinationAction>) {
  return toResult(() => getCoordinationAction(...args));
}
export async function sendRideMessage(...args: Parameters<typeof sendRideMessageAction>) {
  return toResult(() => sendRideMessageAction(...args));
}
export async function setPickupSpot(...args: Parameters<typeof setPickupSpotAction>) {
  return toResult(() => setPickupSpotAction(...args));
}
export async function confirmPickup(...args: Parameters<typeof confirmPickupAction>) {
  return toResult(() => confirmPickupAction(...args));
}

/** #216: the driver taps Start trip: riders are told, and the trip card switches to "On the way". */
async function startTripAction(rideId: number): Promise<void> {
  const { ride, isDriver, others } = await member(rideId);
  if (!isDriver) throw new Error('Only the driver can start the trip.');
  if (ride.status === 'CANCELLED' || ride.status === 'COMPLETED') throw new Error('This ride is already over.');
  if (ride.departureTime.getTime() - Date.now() > START_WINDOW_MS) throw new Error('You can start the trip up to 1 hour before it leaves.');
  // a trip needs someone to pick up: points and check-ins all hang off accepted riders
  if (ride.requests.length === 0) throw new Error('Accept at least one rider before you start the trip.');
  const updated = await prisma.ride.updateMany({ where: { id: rideId, startedAt: null }, data: { startedAt: new Date() } });
  if (updated.count) {
    await notify(others, { kind: 'trip-started', text: `${personName(ride.driver)} started ${rideCode(ride.id)}. Open the ride and tap “I’m ready” to share your location.`, href: `/rides/${ride.id}` });
  }
}

export async function startTrip(...args: Parameters<typeof startTripAction>) {
  return toResult(() => startTripAction(...args));
}
