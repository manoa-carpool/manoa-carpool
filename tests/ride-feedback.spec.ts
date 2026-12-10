import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { prisma } from '../src/lib/prisma';
import type { Page } from '@playwright/test';
import { test, expect } from './auth-utils';
import { MyRidesLists } from './pages/MyRidesLists';

// #134 confirm a ride + points, #139 ratings, #140 reports, and the admin ride simulator.
// Each test makes its own driver and rider so the shared sample users' points (leaderboard tests) never change.
// (Test setup only writes the starting ride; everything under test goes through the app.)

const PASSWORD = 'changeme';
// #135: confirms are checked against the drop-off area (UH Mānoa campus here)
const CAMPUS = { latitude: 21.2995, longitude: -157.8170 };
const KAPOLEI = { latitude: 21.3355, longitude: -158.0790 };

async function phoneAt(page: Page, spot: { latitude: number; longitude: number }) {
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation(spot);
}

async function makeUser(first: string, project: string) {
  return prisma.user.create({
    data: {
      email: `pw-${first.toLowerCase()}-${project}-${randomUUID().slice(0, 8)}@hawaii.edu`,
      password: await hash(PASSWORD, 10),
      firstName: first,
      lastName: 'Test',
      homeArea: 'kaimuki',
    },
  });
}

test.describe.configure({ mode: 'serial' });

test('both people confirm a past ride, the driver gets points, and they rate and report each other', async ({ getUserPage }, testInfo) => {
  const driver = await makeUser('Dana', testInfo.project.name);
  const rider = await makeUser('Riley', testInfo.project.name);
  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'kaimuki',
      destination: 'manoa-campus',
      departureTime: new Date(Date.now() - 3 * 60 * 60 * 1000),
      seats: 2,
      status: 'OPEN',
      requests: { create: { riderId: rider.id, status: 'ACCEPTED', pickedUpAt: new Date() } },
    },
  });

  try {
    // the rider confirms first, then waits for the driver
    const riderRides = new MyRidesLists(await getUserPage(rider.email, PASSWORD));
    await phoneAt(riderRides.page, CAMPUS);
    await riderRides.goto();
    const riderRow = riderRides.rows(riderRides.past, 'Kaimukī → UH Mānoa');
    await riderRow.getByRole('button', { name: 'Confirm ride happened' }).click();
    await expect(riderRow).toContainText('Location verified');
    await expect(riderRow).toContainText('Waiting for Dana T. to confirm');

    // the driver confirms: the ride completes and the driver earns 10 + 5 first-ride bonus
    const driverRides = new MyRidesLists(await getUserPage(driver.email, PASSWORD));
    await phoneAt(driverRides.page, CAMPUS);
    await driverRides.goto();
    const driverRow = driverRides.rows(driverRides.past, 'Kaimukī → UH Mānoa');
    await driverRow.getByRole('button', { name: 'Confirm ride happened' }).click();
    await driverRow.getByRole('button', { name: 'Rate rider' }).click();
    await driverRow.getByRole('button', { name: '5 stars' }).click();
    await driverRow.getByRole('button', { name: 'Send rating' }).click();
    await expect(driverRow).toContainText('Rated');

    await expect.poll(async () => (await prisma.user.findUniqueOrThrow({ where: { id: driver.id } })).points).toBe(15);
    expect((await prisma.ride.findUniqueOrThrow({ where: { id: ride.id } })).status).toBe('COMPLETED');

    // the rider rates the driver and reports a late arrival
    await riderRides.goto();
    await riderRow.getByRole('button', { name: 'Rate driver' }).click();
    await riderRow.getByRole('button', { name: '4 stars' }).click();
    await riderRow.getByRole('button', { name: 'Send rating' }).click();
    await expect(riderRow).toContainText('Rated');

    await riderRow.getByRole('button', { name: 'Report', exact: true }).click();
    await riderRow.getByLabel('What happened?').selectOption('Late arrival');
    await riderRow.getByRole('button', { name: 'Send report' }).click();
    await expect(riderRow).toContainText('Report sent');

    const ratings = await prisma.rating.findMany({ where: { rideId: ride.id }, orderBy: { score: 'asc' } });
    expect(ratings.map((rating) => [rating.raterId, rating.rateeId, rating.score])).toEqual([
      [rider.id, driver.id, 4],
      [driver.id, rider.id, 5],
    ]);
    const report = await prisma.report.findFirstOrThrow({ where: { rideId: ride.id } });
    expect([report.reporterId, report.reportedUserId, report.reason]).toEqual([rider.id, driver.id, 'Late arrival']);
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [driver.id, rider.id] } } });
  }
});

test('an admin can simulate a completed ride', async ({ getUserPage }, testInfo) => {
  const driver = await makeUser('Sim', testInfo.project.name);
  const rider = await makeUser('Rider', testInfo.project.name);
  try {
    const page = await getUserPage('admin@foo.com', 'changeme');
    await page.goto('/admin');
    const panel = page.getByRole('region', { name: 'Simulate a completed ride' });
    await panel.getByLabel('Driver').selectOption(driver.email);
    await panel.getByLabel('Rider').selectOption(rider.email);
    await panel.getByRole('button', { name: 'Simulate ride' }).click();
    await expect(panel.getByRole('status')).toContainText('earned 15 points');

    const saved = await prisma.ride.findFirstOrThrow({ where: { driverId: driver.id }, include: { requests: true } });
    expect(saved.status).toBe('COMPLETED');
    expect(saved.requests[0]).toMatchObject({ riderId: rider.id, driverConfirmed: true, riderConfirmed: true, pointsAwarded: true });
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [driver.id, rider.id] } } });
  }
});

test('a confirm away from the drop-off is refused; at the drop-off it counts (#135, #211)', async ({ getUserPage }, testInfo) => {
  const driver = await makeUser('Far', testInfo.project.name);
  const rider = await makeUser('Near', testInfo.project.name);
  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'kaimuki',
      destination: 'manoa-campus',
      departureTime: new Date(Date.now() - 60 * 60 * 1000),
      seats: 1,
      requests: { create: { riderId: rider.id, status: 'ACCEPTED', pickedUpAt: new Date() } },
    },
  });
  try {
    const riderRides = new MyRidesLists(await getUserPage(rider.email, PASSWORD));
    await phoneAt(riderRides.page, CAMPUS);
    await riderRides.goto();
    await riderRides.rows(riderRides.past, 'Kaimukī → UH Mānoa').getByRole('button', { name: 'Confirm ride happened' }).click();
    await expect(riderRides.rows(riderRides.past, 'Kaimukī → UH Mānoa')).toContainText('Location verified');

    // the driver tries to confirm from Kapolei, 15+ miles away: refused, nothing saved (#211)
    const driverRides = new MyRidesLists(await getUserPage(driver.email, PASSWORD));
    await phoneAt(driverRides.page, KAPOLEI);
    await driverRides.goto();
    const row = driverRides.rows(driverRides.past, 'Kaimukī → UH Mānoa');
    await row.getByRole('button', { name: 'Confirm ride happened' }).click();
    await expect(row).toContainText(/You're \d+\.\d mi from UH Mānoa\. You can finish once you're within 3 miles/);
    const saved = await prisma.rideRequest.findFirstOrThrow({ where: { rideId: ride.id } });
    expect(saved).toMatchObject({ driverConfirmed: false, driverLocVerified: null, pointsAwarded: false });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: driver.id } })).points).toBe(0);

    // at the drop-off the same button works, and the points arrive
    await phoneAt(driverRides.page, CAMPUS);
    await row.getByRole('button', { name: 'Confirm ride happened' }).click();
    await expect(row).toContainText('Location verified');
    await expect.poll(async () => (await prisma.user.findUniqueOrThrow({ where: { id: driver.id } })).points).toBe(15);
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [driver.id, rider.id] } } });
  }
});

test('rides between exact campus spots verify only right at the drop-off spot (#200)', async ({ getUserPage }, testInfo) => {
  const driver = await makeUser('Spot', testInfo.project.name);
  const rider = await makeUser('Dot', testInfo.project.name);
  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'uh-hamilton',
      destination: 'uh-hale-aloha',
      departureTime: new Date(Date.now() - 15 * 60 * 1000),
      seats: 1,
      requests: { create: { riderId: rider.id, status: 'ACCEPTED', pickedUpAt: new Date() } },
    },
  });
  try {
    const riderRides = new MyRidesLists(await getUserPage(rider.email, PASSWORD));
    const row = riderRides.rows(riderRides.past, 'UH · Hamilton Library → UH · Hale Aloha dorms');
    // Hamilton Library is under a mile away, but not within 0.3 mi of the dorms
    await phoneAt(riderRides.page, { latitude: 21.3005, longitude: -157.8162 });
    await riderRides.goto();
    await row.getByRole('button', { name: 'Confirm ride happened' }).click();
    await expect(row).toContainText(/You're 0\.\d\d mi from UH · Hale Aloha dorms\. You can finish once you're within 0\.3 miles/);

    await phoneAt(riderRides.page, { latitude: 21.2959, longitude: -157.8133 });
    await row.getByRole('button', { name: 'Confirm ride happened' }).click();
    await expect(row).toContainText('Location verified');
    expect((await prisma.rideRequest.findFirstOrThrow({ where: { rideId: ride.id } })).riderLocVerified).toBe(true);
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [driver.id, rider.id] } } });
  }
});
