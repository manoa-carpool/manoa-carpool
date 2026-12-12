import type { Prisma } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { DrivePage, LandingPage, RideDetailsPage } from './pages';
import { makeTestUser, removeTestUser } from './test-users';

// #229: rides in the in-between states seed data never has (left with a pending seat, full with
// a waitlist, too early to start). Each test builds its own ride, checks the buttons offered are
// the ones the server accepts, and that no two controls are drawn on top of each other.

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);

type Seat = Omit<Prisma.RideRequestCreateWithoutRideInput, 'rider'> & { riderId: number };

async function makeRide(driverId: number, hours: number, requests: Seat[] = [], extra: Partial<Prisma.RideUncheckedCreateInput> = {}) {
  return prisma.ride.create({
    data: {
      driverId,
      origin: 'uh-hamilton',
      destination: 'manoa-marketplace',
      seats: 2,
      departureTime: hoursFromNow(hours),
      ...extra,
      requests: { create: requests },
    },
  });
}

/** Fresh accounts for one test, removed afterwards (rides and requests cascade). */
async function withUsers(names: string[], tag: string, body: (users: Awaited<ReturnType<typeof makeTestUser>>[]) => Promise<void>) {
  const users = await Promise.all(names.map((name) => makeTestUser(name, tag)));
  try {
    await body(users);
  } finally {
    await Promise.all(users.map((user) => removeTestUser(user.id)));
  }
}

test('a ride that left with a seat still pending can be declined, not accepted', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Late', 'Riddy', 'Waity'], testInfo.project.name, async ([driver, rider, waiting]) => {
    const ride = await makeRide(driver.id, -0.75, [
      { riderId: rider.id, status: 'ACCEPTED', pickupCode: '1234', pickedUpAt: hoursFromNow(-0.75), driverConfirmed: true, riderConfirmed: true },
      { riderId: waiting.id, status: 'PENDING' },
    ], { seats: 3, startedAt: hoursFromNow(-0.75) });
    const drive = new DrivePage(await getUserPage(driver.email, 'changeme'));
    await drive.page.goto('/drive?view=rides');
    const posted = drive.postedRideById(ride.id);
    await expect(posted.getByRole('region', { name: 'Rate your riders' })).toBeVisible();
    await expect(posted.getByRole('button', { name: 'Accept' })).toBeDisabled();
    await expect(posted.getByRole('button', { name: 'Decline' })).toBeEnabled();
    await expect(posted.getByRole('button', { name: 'Cancel Ride' })).toHaveCount(0);
    await drive.hasCleanLayout(isMobile);
  });
});

test('a full upcoming ride keeps its waitlist: decline only, and the driver can still cancel', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Fuller', 'Aone', 'Atwo', 'Pend'], testInfo.project.name, async ([driver, a, b, pending]) => {
    const ride = await makeRide(driver.id, 2, [
      { riderId: a.id, status: 'ACCEPTED', pickupCode: '1234' },
      { riderId: b.id, status: 'ACCEPTED', pickupCode: '5678' },
      { riderId: pending.id, status: 'PENDING' },
    ], { status: 'FULL' });
    const drive = new DrivePage(await getUserPage(driver.email, 'changeme'));
    await drive.page.goto('/drive?view=rides');
    const posted = drive.postedRideById(ride.id);
    await expect(posted.getByRole('button', { name: 'Accept' })).toBeDisabled();
    await expect(posted.getByRole('button', { name: 'Decline' })).toBeEnabled();
    await expect(posted.getByRole('button', { name: 'Cancel Ride' })).toBeVisible();
    await expect(posted.getByRole('region', { name: 'Rate your riders' })).toHaveCount(0);
    await drive.hasCleanLayout(isMobile);
  });
});

test('a trip more than an hour away cannot be started yet', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Early', 'Bird'], testInfo.project.name, async ([driver, rider]) => {
    const ride = await makeRide(driver.id, 2, [{ riderId: rider.id, status: 'ACCEPTED', pickupCode: '1234' }]);
    const details = new RideDetailsPage(await getUserPage(driver.email, 'changeme'), ride.id);
    await details.goto();
    const now = details.page.getByRole('main').getByTestId('trip-now');
    await expect(now).toContainText('You can start the trip from 1 hour before it leaves.');
    await expect(now.getByRole('button', { name: 'Start trip' })).toHaveCount(0);
    await details.hasCleanLayout(isMobile);
  });
});

test('a ride that already left takes no new requests', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Gone', 'Looker'], testInfo.project.name, async ([driver, looker]) => {
    const ride = await makeRide(driver.id, -0.5);
    const details = new RideDetailsPage(await getUserPage(looker.email, 'changeme'), ride.id);
    await details.goto();
    await expect(details.page.getByRole('main').getByRole('button', { name: 'This ride already left' })).toBeDisabled();
    await expect(details.page.getByRole('main').getByRole('button', { name: 'Request Seat' })).toHaveCount(0);
    await details.hasCleanLayout(isMobile);
  });
});

test('a declined rider is pointed elsewhere; a rider who withdrew can ask again', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Picky', 'Nope', 'Back'], testInfo.project.name, async ([driver, declined, withdrew]) => {
    const ride = await makeRide(driver.id, 2, [
      { riderId: declined.id, status: 'DECLINED' },
      { riderId: withdrew.id, status: 'CANCELLED' },
    ]);
    const no = new RideDetailsPage(await getUserPage(declined.email, 'changeme'), ride.id);
    await no.goto();
    await expect(no.page.getByRole('main')).toContainText('The driver declined this request.');
    await expect(no.page.getByRole('main').getByRole('button', { name: 'Request Seat' })).toHaveCount(0);
    await no.hasCleanLayout(isMobile);

    const again = new RideDetailsPage(await getUserPage(withdrew.email, 'changeme'), ride.id);
    await again.goto();
    await expect(again.page.getByRole('main').getByRole('button', { name: 'Request Seat' })).toBeEnabled();
    await again.hasCleanLayout(isMobile);
  });
});

test('home shows no next ride when your only requests were declined or withdrawn', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Drv', 'Unlucky'], testInfo.project.name, async ([driver, rider]) => {
    await makeRide(driver.id, 2, [{ riderId: rider.id, status: 'DECLINED' }]);
    await makeRide(driver.id, 4, [{ riderId: rider.id, status: 'CANCELLED' }]);
    const home = new LandingPage(await getUserPage(rider.email, 'changeme'));
    await home.goto();
    await expect(home.page.getByRole('main')).toContainText('No rides booked.');
    await expect(home.page.getByRole('main').getByRole('link', { name: 'Open ride' })).toHaveCount(0);
    await home.hasCleanLayout(isMobile);
  });
});
