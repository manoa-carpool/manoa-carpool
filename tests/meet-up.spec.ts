import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { DrivePage } from './pages';
import { makeTestUser, removeTestUser } from './test-users';

// #193 notifications, #194 pickup spot + ride chat, #158 pickup code, end to end with a driver and a rider.

test('request, accept, meet up: bell, pickup spot, chat, and pickup code', async ({ getUserPage }, testInfo) => {
  const driver = await makeTestUser('Dina', testInfo.project.name);
  const rider = await makeTestUser('Remy', testInfo.project.name);
  const notes = `Meet-up test ${testInfo.project.name} ${Date.now()}`;
  const ride = await prisma.ride.create({
    data: { driverId: driver.id, origin: 'kaimuki', destination: 'manoa-campus', seats: 2, notes, departureTime: new Date(Date.now() + 20 * 60 * 1000) },
  });
  try {
    // the rider asks for a seat; the driver's bell lights up
    const riderPage = await getUserPage(rider.email, 'changeme');
    await riderPage.goto(`/rides/${ride.id}`);
    await riderPage.getByRole('button', { name: 'Request Seat', exact: true }).click();
    const driverPage = await getUserPage(driver.email, 'changeme');
    // the same page the seat-request notification links to (#229)
    await driverPage.goto('/drive?view=rides');
    await expect(driverPage.getByTestId('bell-count')).toHaveText('1', { timeout: 20_000 });
    await driverPage.getByRole('button', { name: /Notifications, 1 unread/ }).click();
    await expect(driverPage.getByRole('region', { name: 'Notifications' })).toContainText(`Remy T. requested a seat on Ride #${ride.id}.`);
    await driverPage.keyboard.press('Escape');

    // the driver accepts; the rider hears about it
    await new DrivePage(driverPage).accept(notes, 'Remy T.');
    await riderPage.reload();
    await expect(riderPage.getByTestId('bell-count')).toHaveText('1', { timeout: 20_000 });

    // the driver sets the exact pickup spot; the rider sees it and their code
    await driverPage.goto(`/rides/${ride.id}`);
    const driverBox = driverPage.getByTestId('ride-coordination');
    await driverBox.getByRole('button', { name: 'Set pickup spot' }).click();
    await driverBox.getByLabel('Pickup spot').fill('Kaimukī Safeway lot, by the ATM');
    await driverBox.getByRole('button', { name: 'Save spot' }).click();

    await riderPage.goto(`/rides/${ride.id}`);
    const riderBox = riderPage.getByTestId('ride-coordination');
    await expect(riderBox.getByTestId('pickup-spot')).toContainText('Kaimukī Safeway lot, by the ATM', { timeout: 15_000 });
    await expect(riderPage.getByTestId('trip-code')).toHaveText(/^\d{4}$/);

    // chat both ways
    await riderBox.getByLabel('Message').fill('I’m here, blue backpack');
    await riderBox.getByRole('button', { name: 'Send' }).click();
    await expect(driverBox.getByTestId('ride-chat')).toContainText('I’m here, blue backpack', { timeout: 15_000 });

    // #135: the rider shares live location from across town, so the check-in is refused
    await riderPage.context().grantPermissions(['geolocation']);
    await riderPage.context().setGeolocation({ latitude: 21.3355, longitude: -158.0790 });
    await riderPage.getByRole('region', { name: 'Live ride' }).getByRole('button', { name: 'Share my location' }).click();
    await expect(riderPage.getByRole('region', { name: 'Live ride' }).getByRole('button', { name: 'Stop sharing' })).toBeVisible();
    await driverPage.context().grantPermissions(['geolocation']);
    await driverPage.context().setGeolocation({ latitude: 21.2795, longitude: -157.8025 });
    const { pickupCode } = await prisma.rideRequest.findFirstOrThrow({ where: { rideId: ride.id } });
    const row = driverBox.getByTestId('pickup-rider').filter({ hasText: 'Remy T.' });
    await row.getByLabel('Pickup code for Remy T.').fill(pickupCode!);
    await row.getByRole('button', { name: 'Check in' }).click();
    await expect(driverBox).toContainText(/Remy T\.’s phone is \d+\.\d mi away/);

    // the rider walks up to the car: now a wrong code is refused and the right one checks them in
    await riderPage.context().setGeolocation({ latitude: 21.2796, longitude: -157.8026 });
    await expect.poll(async () => (await prisma.liveLocation.findFirst({ where: { rideId: ride.id, userId: rider.id } }))?.lng, { timeout: 20_000 })
      .toBeCloseTo(-157.8026, 3);
    await row.getByLabel('Pickup code for Remy T.').fill(pickupCode === '0000' ? '1111' : '0000');
    await row.getByRole('button', { name: 'Check in' }).click();
    await expect(row).toContainText('Wrong code. 4 tries left.');
    await row.getByLabel('Pickup code for Remy T.').fill(pickupCode!);
    await row.getByRole('button', { name: 'Check in' }).click();
    await expect(row).toContainText('Picked up');
    await expect(riderBox).toContainText('You’re checked in', { timeout: 15_000 });
    const checkedIn = await prisma.rideRequest.findFirstOrThrow({ where: { rideId: ride.id } });
    expect(checkedIn.pickedUpAt).not.toBeNull();
    expect(checkedIn.pickupMiles).toBeLessThan(0.3);
    // the ride isn't "done" at pickup: both confirm at the drop-off (#135)
    expect(checkedIn.driverConfirmed).toBe(false);
  } finally {
    await removeTestUser(driver.id);
    await removeTestUser(rider.id);
  }
});

test('the safety page explains how to ride safely and what we store', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Safety and privacy' }).click();
  await expect(page.getByRole('heading', { name: 'Safety and privacy', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What we store' })).toBeVisible();
  await expect(page.getByText(/Payments happen outside the app/)).toBeVisible();
  // the emergency numbers sit at the top, as phone links
  const emergency = page.getByRole('note', { name: 'Emergency numbers' });
  await expect(emergency.getByRole('link', { name: '911', exact: true })).toHaveAttribute('href', 'tel:911');
  await expect(emergency.getByRole('link', { name: '(808) 956-6911' })).toHaveAttribute('href', 'tel:+18089566911');
});
