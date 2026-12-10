import type { Page } from '@playwright/test';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { makeTestUser, removeTestUser } from './test-users';

// #210-#215: fixes from the first real car test.
const at = async (page: Page, latitude: number, longitude: number) => {
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude, longitude });
};

test('the driver changes the drop-off mid-ride and finishes the ride there for everyone', async ({ getUserPage }, testInfo) => {
  const driver = await makeTestUser('Fin', testInfo.project.name);
  const rider = await makeTestUser('Rider', testInfo.project.name);
  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'uh-hamilton',
      destination: 'manoa-marketplace',
      seats: 2,
      departureTime: new Date(Date.now() - 5 * 60 * 1000),
      requests: { create: { riderId: rider.id, status: 'ACCEPTED' } },
    },
  });
  try {
    const driverPage = await getUserPage(driver.email, 'changeme');
    await driverPage.goto(`/rides/${ride.id}`);
    const box = driverPage.getByTestId('ride-coordination');

    // #213: the live map shows where the ride ends
    await expect(driverPage.getByRole('region', { name: 'Live ride' })).toContainText('Drop-off: Mānoa Marketplace');

    // #212: plans change: drop everyone at Puck's Alley instead; the rider is told
    await box.getByLabel('New drop-off').selectOption({ label: 'Puck’s Alley (Mōʻiliʻili)' });
    await box.getByRole('button', { name: 'Change', exact: true }).click();
    await expect(box.getByTestId('finish-ride')).toContainText('Arrived at Puck’s Alley (Mōʻiliʻili)?');
    await expect.poll(async () => (await prisma.notification.findFirst({ where: { userId: rider.id, kind: 'dropoff-changed' } }))?.text)
      .toBe(`The drop-off for Ride #${ride.id} is now Puck’s Alley (Mōʻiliʻili).`);

    // #211: finishing from Hamilton Library is refused
    await at(driverPage, 21.3005, -157.8162);
    await box.getByRole('button', { name: 'Finish ride' }).click();
    await expect(box).toContainText(/You're \d\.\d\d mi from Puck’s Alley/);
    expect((await prisma.rideRequest.findFirstOrThrow({ where: { rideId: ride.id } })).driverConfirmed).toBe(false);

    // #210: at Puck's Alley one tap finishes the ride for the driver's rider
    await at(driverPage, 21.2935, -157.8227);
    await box.getByRole('button', { name: 'Finish ride' }).click();
    await expect(box).toContainText('Finished at Puck’s Alley (Mōʻiliʻili). Location verified ✓');
    expect(await prisma.rideRequest.findFirstOrThrow({ where: { rideId: ride.id } })).toMatchObject({ driverConfirmed: true, driverLocVerified: true });

    // the rider finishes their side the same way, and the ride is complete
    const riderPage = await getUserPage(rider.email, 'changeme');
    await at(riderPage, 21.2934, -157.8226);
    await riderPage.goto(`/rides/${ride.id}`);
    await riderPage.getByTestId('finish-ride').getByRole('button', { name: 'Finish ride' }).click();
    await expect(riderPage.getByTestId('finish-ride')).toContainText('Location verified');
    await expect.poll(async () => (await prisma.ride.findUniqueOrThrow({ where: { id: ride.id } })).status).toBe('COMPLETED');
  } finally {
    await removeTestUser(driver.id);
    await removeTestUser(rider.id);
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
    await page.getByTestId('live-ride').getByRole('button', { name: 'Share my location' }).click();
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
