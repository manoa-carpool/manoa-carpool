'use server';

// Coordinating a ride (#194, #158): the exact pickup spot, the ride chat, and the pickup code.
// Only the driver and accepted riders can see or use any of it.
import { RequestStatus } from '@prisma/client';
import { toResult } from '@/lib/actionResult';
import { auth } from './auth';
import { newPickupCode, notify, notifyChat, personName } from './notify';
import { prisma } from './prisma';
import { confirmSide } from './rideCompletion';
import { rideCode } from './rideOverlap';

const MAX_MESSAGE = 500;
const MAX_SPOT = 200;
const MAX_CODE_TRIES = 5;

export type ChatMessage = { id: number; from: string; mine: boolean; driver: boolean; body: string; at: string };
export type Coordination = {
  role: 'Driver' | 'Rider';
  pickupSpot: string;
  /** The rider's own pickup code, to show the driver. */
  myCode: string | null;
  pickedUp: boolean;
  /** Driver only: the accepted riders and whether each was picked up. */
  riders: { requestId: number; name: string; pickedUp: boolean; triesLeft: number }[];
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
      driver: { select: { id: true, email: true, firstName: true, lastName: true } },
      requests: {
        where: { status: RequestStatus.ACCEPTED },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          pickupCode: true,
          pickupAttempts: true,
          pickedUpAt: true,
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
  return {
    role: isDriver ? 'Driver' : 'Rider',
    pickupSpot: ride.pickupSpot,
    myCode: myRequest?.pickupCode ?? null,
    pickedUp: Boolean(myRequest?.pickedUpAt),
    riders: isDriver ? ride.requests.map((request) => ({
      requestId: request.id,
      name: personName(request.rider),
      pickedUp: Boolean(request.pickedUpAt),
      triesLeft: Math.max(0, MAX_CODE_TRIES - request.pickupAttempts),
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
  const body = String(text ?? '').trim();
  if (!body) throw new Error('Type a message first.');
  if (body.length > MAX_MESSAGE) throw new Error(`Keep messages under ${MAX_MESSAGE} characters.`);
  await prisma.rideMessage.create({ data: { rideId, userId: me.id, body } });
  await notifyChat(others, {
    kind: 'chat',
    text: `${personName(me)} on ${rideCode(ride.id)}: ${body.length > 80 ? `${body.slice(0, 77)}…` : body}`,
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

/** #158: the driver types the rider's 4-digit code at pickup. A right code marks the rider picked up. */
async function confirmPickupAction(rideId: number, requestId: number, code: string): Promise<{ ok: boolean; triesLeft: number }> {
  const { ride, isDriver } = await member(rideId);
  if (!isDriver) throw new Error('Only the driver can check pickup codes.');
  const request = ride.requests.find((item) => item.id === requestId);
  if (!request) throw new Error('That rider is not on this ride.');
  if (request.pickedUpAt) return { ok: true, triesLeft: MAX_CODE_TRIES - request.pickupAttempts };
  if (request.pickupAttempts >= MAX_CODE_TRIES) throw new Error('Too many wrong codes. Ask the rider to show their code on the app.');
  const right = Boolean(request.pickupCode) && String(code ?? '').trim() === request.pickupCode;
  const saved = await prisma.rideRequest.update({
    where: { id: requestId },
    data: right ? { pickedUpAt: new Date() } : { pickupAttempts: { increment: 1 } },
    select: { pickupAttempts: true },
  });
  if (right) {
    // a matching code is the driver saying the ride happened (#134)
    await confirmSide(requestId, 'driver');
    await notify([request.rider.id], { kind: 'picked-up', text: `You're checked in on ${rideCode(ride.id)}. Have a good ride!`, href: `/rides/${ride.id}` });
  }
  return { ok: right, triesLeft: Math.max(0, MAX_CODE_TRIES - saved.pickupAttempts) };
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
