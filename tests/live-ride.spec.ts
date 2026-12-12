import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import type { Page } from '@playwright/test';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';

// #189: the driver and an accepted rider share live locations on one ride; someone else can't see them.
// Test setup writes the starting ride; sharing goes through the app with the browser's geolocation.

const PASSWORD = 'changeme';

async function makeUser(first: string, project: string) {
  return prisma.user.create({
    data: {
      email: `pw-live-${first.toLowerCase()}-${project}-${randomUUID().slice(0, 8)}@hawaii.edu`,
      password: await hash(PASSWORD, 10),
      firstName: first,
      lastName: 'Live',
    },
  });
}

async function at(page: Page, latitude: number, longitude: number) {
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude, longitude, accuracy: 20 });
}

test('the driver and a rider see each other live on the ride map', async ({ getUserPage }, testInfo) => {
  const driver = await makeUser('Drew', testInfo.project.name);
  const rider = await makeUser('Rae', testInfo.project.name);
  const outsider = await makeUser('Otto', testInfo.project.name);
  const ride = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'kaimuki',
      destination: 'manoa-campus',
      departureTime: new Date(Date.now() + 10 * 60 * 1000),
      seats: 5,
      requests: { create: { riderId: rider.id, status: 'ACCEPTED' } },
    },
  });

  try {
    const driverPage = await getUserPage(driver.email, PASSWORD);
    await at(driverPage, 21.2795, -157.8025);
    await driverPage.goto(`/rides/${ride.id}`);
    const driverLive = driverPage.getByTestId('live-ride');
    await driverLive.getByRole('button', { name: 'Share my location' }).click();
    await expect(driverLive.getByRole('button', { name: 'Stop sharing' })).toBeVisible();

    const riderPage = await getUserPage(rider.email, PASSWORD);
    await at(riderPage, 21.2969, -157.8171);
    await riderPage.goto(`/rides/${ride.id}`);
    const riderLive = riderPage.getByTestId('live-ride');
    await riderLive.getByRole('button', { name: 'Share my location' }).click();

    // both show up for both people within a refresh or two
    await expect(riderLive.getByText('2 sharing now')).toBeVisible({ timeout: 15_000 });
    await expect(riderLive.getByTestId('live-person').filter({ hasText: 'Drew L.' })).toContainText('Driver');
    await expect(riderLive.getByTestId('live-person').filter({ hasText: 'You (Rae L.)' })).toContainText('mi from driver');
    await expect(driverLive.getByText('2 sharing now')).toBeVisible({ timeout: 15_000 });

    // the rider stops: the driver sees only themselves again
    await riderLive.getByRole('button', { name: 'Stop sharing' }).click();
    await expect(driverLive.getByText('1 sharing now')).toBeVisible({ timeout: 15_000 });

    // someone who isn't on the ride never gets the live panel
    const outsiderPage = await getUserPage(outsider.email, PASSWORD);
    await outsiderPage.goto(`/rides/${ride.id}`);
    await expect(outsiderPage.getByRole('main').getByTestId('ride-code')).toHaveText(`Ride #${ride.id}`);
    await expect(outsiderPage.getByTestId('live-ride')).toHaveCount(0);
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [driver.id, rider.id, outsider.id] } } });
  }
});
