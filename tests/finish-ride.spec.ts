import type { Page } from '@playwright/test';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { makeTestUser, removeTestUser } from './test-users';

// #210-#220: fixes from the first real car test and Trip mode.
const at = async (page: Page, latitude: number, longitude: number) => {
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude, longitude });
};

test('trip mode: start, check in, change the drop-off, arrive, finish, and both get points (#210-#218)', async ({ getUserPage }, testInfo) => {
  const driver = await makeTestUser('Fin', testInfo.project.name);
  const rider = await makeTestUser('Rider', testInfo.project.name);
  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'uh-hamilton',
      destination: 'manoa-marketplace',
      seats: 2,
      // leaves in 20 minutes: trips can start and finish early once riders are checked in (#217)
      departureTime: new Date(Date.now() + 20 * 60 * 1000),
      requests: { create: { riderId: rider.id, status: 'ACCEPTED' } },
    },
  });
  try {
    const riderPage = await getUserPage(rider.email, 'changeme');
    await at(riderPage, 21.3006, -157.8163);
    await riderPage.goto(`/rides/${ride.id}`);
    const riderTrip = riderPage.getByTestId('trip-card');
    await expect(riderTrip.getByTestId('trip-now')).toContainText('Meet Fin T.');

    const driverPage = await getUserPage(driver.email, 'changeme');
    await at(driverPage, 21.3005, -157.8162);
    await driverPage.goto(`/rides/${ride.id}`);
    const trip = driverPage.getByTestId('trip-card');
    await expect(trip.getByTestId('trip-now')).toContainText('Pick up your riders at UH · Hamilton Library');
    await expect(driverPage.getByRole('region', { name: 'Live ride' })).toContainText('Drop-off: Mānoa Marketplace');

    // Start trip: the rider gets a pop-up alert (#219)
    await trip.getByRole('button', { name: 'Start trip' }).click();
    await expect(riderPage.getByTestId('alert-toast')).toContainText(`Fin T. started Ride #${ride.id}`, { timeout: 20_000 });

    // nobody checked in yet: finishing is refused (#217)
    await expect(trip.getByTestId('trip-now')).toContainText('Heading to Mānoa Marketplace');
    await trip.getByTestId('trip-now').getByRole('button', { name: 'Finish trip' }).click();
    await expect(trip).toContainText('Check in your riders with their pickup code first.');

    // check the rider in with their code (rider isn't sharing yet, so no distance check)
    const code = await riderTrip.getByTestId('trip-code').innerText();
    const row = trip.getByTestId('pickup-rider').filter({ hasText: 'Rider T.' });
    await row.getByLabel('Pickup code for Rider T.').fill(code);
    await row.getByRole('button', { name: 'Check in' }).click();
    await expect(row).toContainText('Picked up');

    // plans change: drop off at Puck's Alley; the rider is told (#212)
    await trip.getByLabel('New drop-off').selectOption({ label: 'Puck’s Alley (Mōʻiliʻili)' });
    await trip.getByRole('button', { name: 'Change', exact: true }).click();
    await expect(trip.getByTestId('trip-now')).toContainText('Heading to Puck’s Alley (Mōʻiliʻili)');

    // the driver finishes at Puck's Alley; points wait for the rider
    await at(driverPage, 21.2935, -157.8227);
    // (the arrival pop-up may also be showing its own Finish button; use the Trip card's)
    await trip.getByTestId('trip-now').getByRole('button', { name: 'Finish trip' }).click();
    await expect(trip).toContainText('Location verified ✓');
    // the rider's phone isn't sharing, so the one-tap finish can't vouch for them (#226)
    await expect(trip).toContainText('Rider T. isn’t sharing location at the drop-off, so points arrive when they tap Finish too.');

    // the rider shares, arrives, gets the pop-up, finishes, and celebrates +5 (#216, #218)
    await riderPage.reload();
    await expect(riderTrip.getByTestId('trip-now')).toContainText('Heading to Puck’s Alley');
    await riderTrip.getByRole('button', { name: 'Share my location' }).click();
    await at(riderPage, 21.2934, -157.8226);
    await expect(riderPage.getByTestId('arrived-popup')).toContainText('You’ve arrived at Puck’s Alley', { timeout: 20_000 });
    await riderPage.getByTestId('arrived-popup').getByRole('button', { name: 'Finish trip' }).click();
    await expect(riderPage.getByTestId('ride-complete')).toContainText('+5 points');

    // the driver's app celebrates too, from the notification (+10 +5 first ride together)
    await expect(driverPage.getByTestId('ride-complete')).toContainText('+15 points', { timeout: 20_000 });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: driver.id } })).points).toBe(15);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: rider.id } })).points).toBe(5);
    expect((await prisma.ride.findUniqueOrThrow({ where: { id: ride.id } })).status).toBe('COMPLETED');
  } finally {
    await removeTestUser(driver.id);
    await removeTestUser(rider.id);
  }
});

test('one tap finishes for both when the other phone is at the drop-off, but not right after pickup (#226)', async ({ getUserPage }, testInfo) => {
  const driver = await makeTestUser('One', testInfo.project.name);
  const rider = await makeTestUser('Tap', testInfo.project.name);
  const late = await makeTestUser('Soon', testInfo.project.name);
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60 * 1000);
  // Hamilton Library to Mānoa Marketplace: the pickup was about a mile from the drop-off
  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'uh-hamilton',
      destination: 'manoa-marketplace',
      seats: 2,
      departureTime: minutesAgo(10),
      startedAt: minutesAgo(10),
      requests: {
        create: [
          { riderId: rider.id, status: 'ACCEPTED', pickedUpAt: minutesAgo(8), pickupDropoffMiles: 1.2 },
          // checked in seconds ago: too soon for anyone else to finish their seat
          { riderId: late.id, status: 'ACCEPTED', pickedUpAt: new Date(), pickupDropoffMiles: 1.2 },
        ],
      },
    },
  });
  try {
    // both riders' phones are sharing from the Marketplace
    await prisma.liveLocation.createMany({
      data: [rider.id, late.id].map((userId) => ({ rideId: ride.id, userId, lat: 21.3105, lng: -157.8094, accuracy: 20 })),
    });
    const driverPage = await getUserPage(driver.email, 'changeme');
    await at(driverPage, 21.3106, -157.8095);
    await driverPage.goto(`/rides/${ride.id}`);
    const trip = driverPage.getByTestId('trip-card');
    await trip.getByTestId('trip-now').getByRole('button', { name: 'Finish trip' }).click();
    await expect(trip).toContainText('Also finished for Tap T.');
    await expect(trip).toContainText('Soon T. isn’t sharing location at the drop-off');
    await expect(driverPage.getByTestId('ride-complete')).toContainText('+15 points');

    const seats = await prisma.rideRequest.findMany({ where: { rideId: ride.id }, orderBy: { id: 'asc' } });
    expect(seats.map((seat) => [seat.driverConfirmed, seat.riderConfirmed, seat.riderLocVerified])).toEqual([[true, true, true], [true, false, null]]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: rider.id } })).points).toBe(5);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: late.id } })).points).toBe(0);
  } finally {
    await removeTestUser(driver.id);
    await removeTestUser(rider.id);
    await removeTestUser(late.id);
  }
});

test('the Live ride box shows this phone is sending, and the bell list fits a phone screen', async ({ getUserPage }, testInfo) => {
  const driver = await makeTestUser('Phone', testInfo.project.name);
  const rider = await makeTestUser('Bell', testInfo.project.name);
  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'uh-campus-center',
      destination: 'pucks-alley',
      seats: 1,
      departureTime: new Date(Date.now() + 10 * 60 * 1000),
      requests: { create: { riderId: rider.id, status: 'ACCEPTED' } },
    },
  });
  await prisma.notification.create({ data: { userId: driver.id, kind: 'test', text: 'Bell R. requested a seat on a ride with a fairly long name.', href: '/drive' } });
  try {
    const page = await getUserPage(driver.email, 'changeme');
    await page.setViewportSize({ width: 390, height: 844 });
    await at(page, 21.2984, -157.8191);
    await page.goto(`/rides/${ride.id}`);
    await page.getByRole('region', { name: 'Live ride' }).getByRole('button', { name: 'Share my location' }).click();
    await expect(page.getByTestId('my-sharing-status')).toContainText(/Your phone: sent \d+s ago · ±\d+ m/, { timeout: 15_000 });

    await page.getByRole('button', { name: /^Notifications/ }).click();
    const list = page.getByRole('region', { name: 'Notifications' });
    await expect(list).toContainText('Bell R. requested a seat');
    const box = await list.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  } finally {
    await removeTestUser(driver.id);
    await removeTestUser(rider.id);
  }
});

test('a driver cannot start a trip with no accepted riders', async ({ getUserPage }, testInfo) => {
  const driver = await makeTestUser('Solo', testInfo.project.name);
  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'uh-hamilton',
      destination: 'manoa-marketplace',
      seats: 2,
      departureTime: new Date(Date.now() + 20 * 60 * 1000),
    },
  });
  try {
    const page = await getUserPage(driver.email, 'changeme');
    await page.goto(`/rides/${ride.id}`);
    const trip = page.getByRole('main').getByTestId('trip-card');
    await expect(trip.getByTestId('trip-now')).toContainText('No accepted riders yet.');
    await expect(trip.getByRole('button', { name: 'Start trip' })).toHaveCount(0);
    expect((await prisma.ride.findUniqueOrThrow({ where: { id: ride.id } })).startedAt).toBeNull();
  } finally {
    await removeTestUser(driver.id);
  }
});
