import { test, expect } from './auth-utils';
import { prisma } from '../src/lib/prisma';
import { DrivePage } from './pages';
import { makeTestUser, removeTestUser } from './test-users';

// #229: the Offer / Your rides switch is kept in the URL, so a notification link to
// /drive?view=rides opens Your rides even when the driver was on the Offer form.
test('the drive view follows the URL', async ({ getUserPage }) => {
  const drive = new DrivePage(await getUserPage('john@foo.com', 'changeme'));
  await drive.goto();
  await drive.showPostedRides();
  await expect(drive.page).toHaveURL(/\/drive\?view=rides$/);

  await drive.showOfferForm();
  await expect(drive.page).toHaveURL(/\/drive$/);

  // client-side navigation, the way the notification bell's links move between pages
  await drive.page.evaluate(() => (window as unknown as { next: { router: { push: (url: string) => void } } }).next.router.push('/drive?view=rides'));
  await expect(drive.page.getByRole('main').getByRole('heading', { level: 1, name: 'Your rides' })).toBeVisible();
});

// A ride that already left still shows under Your rides while its riders need rating. It must show
// the rating rows on their own, without a Cancel Ride button on top of them; upcoming rides keep Cancel.
test('a departed ride offers rating, not Cancel Ride', async ({ getUserPage, isMobile }, testInfo) => {
  const driver = await makeTestUser('Rater', testInfo.project.name);
  const rider = await makeTestUser('Rated', testInfo.project.name);
  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);
  const departed = await prisma.ride.create({
    data: {
      driverId: driver.id,
      origin: 'uh-hamilton',
      destination: 'manoa-marketplace',
      seats: 2,
      departureTime: hoursFromNow(-3),
      requests: {
        create: {
          riderId: rider.id, status: 'ACCEPTED', pickedUpAt: hoursFromNow(-3), driverConfirmed: true, riderConfirmed: true,
        },
      },
    },
  });
  const upcoming = await prisma.ride.create({
    data: { driverId: driver.id, origin: 'uh-hamilton', destination: 'manoa-marketplace', seats: 2, departureTime: hoursFromNow(30) },
  });
  try {
    const drive = new DrivePage(await getUserPage(driver.email, 'changeme'));
    await drive.page.goto('/drive?view=rides');
    const past = drive.postedRideById(departed.id);
    await expect(past.getByRole('region', { name: 'Rate your riders' })).toBeVisible();
    await expect(past.getByRole('button', { name: 'Rate Rated T.' })).toBeVisible();
    await expect(past.getByRole('button', { name: 'Cancel Ride' })).toHaveCount(0);
    await expect(drive.postedRideById(upcoming.id).getByRole('button', { name: 'Cancel Ride' })).toBeVisible();
    // the original bug: the Rate button was drawn under Cancel Ride
    await drive.hasCleanLayout(isMobile);
  } finally {
    await removeTestUser(driver.id);
    await removeTestUser(rider.id);
  }
});
