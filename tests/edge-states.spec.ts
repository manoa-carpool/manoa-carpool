import type { Prisma } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { DrivePage, FindRidePage, LandingPage, MyRidesLists, MyRidesPage, RideDetailsPage } from './pages';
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

test('a pending request on a ride the driver cancelled shows Cancelled, with nothing left to cancel', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Quit', 'Hopeful'], testInfo.project.name, async ([driver, rider]) => {
    const ride = await makeRide(driver.id, 2, [{ riderId: rider.id, status: 'PENDING' }], { status: 'CANCELLED' });
    const page = await getUserPage(rider.email, 'changeme');
    const lists = new MyRidesLists(page);
    await lists.goto();
    const row = lists.rowById(lists.upcoming, ride.id);
    await expect(row).toContainText('Cancelled');
    await expect(row.getByRole('button', { name: /^Cancel request/ })).toHaveCount(0);
    await new MyRidesPage(page).hasCleanLayout(isMobile);
  });
});

test('a finished ride confirmed away from the drop-off still offers verify, rating and report', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Done', 'Unverified'], testInfo.project.name, async ([driver, rider]) => {
    const ride = await makeRide(driver.id, -2, [{
      riderId: rider.id, status: 'ACCEPTED', pickupCode: '1234', pickedUpAt: hoursFromNow(-2), driverConfirmed: true, riderConfirmed: true,
    }], { status: 'COMPLETED' });
    const page = await getUserPage(rider.email, 'changeme');
    const lists = new MyRidesLists(page);
    await lists.goto();
    const row = lists.rowById(lists.past, ride.id);
    await expect(row.getByRole('button', { name: 'Rate driver' })).toBeVisible();
    await expect(row.getByRole('button', { name: 'Report', exact: true })).toBeVisible();
    await expect(row.getByRole('button', { name: 'Confirm ride happened' })).toHaveCount(0);
    await new MyRidesPage(page).hasCleanLayout(isMobile);
  });
});

test('a driver who rated one of two riders sees Rated for one and Rate for the other', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Judge', 'Rone', 'Rtwo'], testInfo.project.name, async ([driver, first, second]) => {
    const done = { status: 'ACCEPTED' as const, pickedUpAt: hoursFromNow(-2), driverConfirmed: true, riderConfirmed: true };
    const ride = await makeRide(driver.id, -2, [
      { riderId: first.id, pickupCode: '1234', ...done },
      { riderId: second.id, pickupCode: '5678', ...done },
    ], { status: 'COMPLETED' });
    await prisma.rating.create({ data: { rideId: ride.id, raterId: driver.id, rateeId: first.id, score: 5 } });
    const drive = new DrivePage(await getUserPage(driver.email, 'changeme'));
    await drive.page.goto('/drive?view=rides');
    const rate = drive.postedRideById(ride.id).getByRole('region', { name: 'Rate your riders' });
    await expect(rate.getByRole('button', { name: 'Rate Rtwo T.' })).toBeVisible();
    await expect(rate.getByRole('button', { name: 'Rate Rone T.' })).toHaveCount(0);
    await expect(rate).toContainText('Rated');
    await drive.hasCleanLayout(isMobile);
  });
});

test('a rider locked out of code tries cannot be checked in; the other rider can', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Locker', 'Okay', 'Locked'], testInfo.project.name, async ([driver, okay, locked]) => {
    const ride = await makeRide(driver.id, -0.5, [
      { riderId: okay.id, status: 'ACCEPTED', pickupCode: '1234', pickedUpAt: hoursFromNow(-0.5) },
      { riderId: locked.id, status: 'ACCEPTED', pickupCode: '5678', pickupAttempts: 5 },
    ], { status: 'FULL', startedAt: hoursFromNow(-0.5) });
    const details = new RideDetailsPage(await getUserPage(driver.email, 'changeme'), ride.id);
    await details.goto();
    const main = details.page.getByRole('main');
    await expect(main.getByTestId('trip-now')).toContainText('1 of 2 riders checked in');
    await expect(main.getByTestId('pickup-rider').filter({ hasText: 'Okay T.' })).toContainText('Picked up');
    await expect(main.getByTestId('pickup-rider').filter({ hasText: 'Locked T.' }).getByRole('button', { name: 'Check in' })).toBeDisabled();
    await details.hasCleanLayout(isMobile);
  });
});

test('a cancelled ride tells its accepted rider, and a finished ride tells everyone else', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Ends', 'Seated', 'Visitor'], testInfo.project.name, async ([driver, seated, visitor]) => {
    const cancelled = await makeRide(driver.id, 3, [{ riderId: seated.id, status: 'ACCEPTED', pickupCode: '1234' }], { status: 'CANCELLED' });
    const finished = await makeRide(driver.id, -3, [], { status: 'COMPLETED' });
    const mine = new RideDetailsPage(await getUserPage(seated.email, 'changeme'), cancelled.id);
    await mine.goto();
    await expect(mine.page.getByRole('main')).toContainText('This ride was cancelled.');
    await expect(mine.page.getByRole('main').getByTestId('trip-card')).toHaveCount(0);
    await mine.hasCleanLayout(isMobile);

    const theirs = new RideDetailsPage(await getUserPage(visitor.email, 'changeme'), finished.id);
    await theirs.goto();
    await expect(theirs.page.getByRole('main')).toContainText('This ride is finished.');
    await expect(theirs.page.getByRole('main').getByRole('button', { name: 'Request Seat' })).toHaveCount(0);
    await theirs.hasCleanLayout(isMobile);
  });
});

test('signed out, an open ride asks you to sign in to request, and an empty search says so', async ({ page, isMobile }, testInfo) => {
  await withUsers(['Open'], testInfo.project.name, async ([driver]) => {
    const ride = await makeRide(driver.id, 3);
    const details = new RideDetailsPage(page, ride.id);
    await details.goto();
    await expect(page.getByRole('main').getByRole('link', { name: /Request Seat|Sign in/ })).toHaveAttribute('href', /\/auth\/signin\?callbackUrl=/);
    // the estimated arrival sits with the open seats, and the whole route name shows
    await expect(page.getByRole('main')).toContainText(/Arrives about \d{1,2}:\d{2} [AP]M · 2 seats open/);
    const title = page.getByRole('heading', { level: 1 });
    expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await details.hasCleanLayout(isMobile);
    // Bigger map fills the window; Escape puts it back
    await details.mapSizeButton().click();
    await expect(details.mapSizeButton()).toHaveText('Smaller map');
    const map = page.getByRole('main').locator('.leaflet-container');
    const viewport = page.viewportSize()!;
    await expect.poll(async () => (await map.boundingBox())?.height ?? 0).toBeGreaterThan(viewport.height * 0.8);
    await page.keyboard.press('Escape');
    await expect(details.mapSizeButton()).toHaveText('Bigger map');

    const find = new FindRidePage(page);
    await page.goto('/rides?from=Nowhere%20Town&to=Nowhere%20Else');
    await expect(page.getByRole('main')).toContainText('No rides match your search');
    await expect(find.rideListings()).toHaveCount(0);
    await find.hasCleanLayout(isMobile);
  });
});

test('past rides with two riders list each rider on one line with Rate and Report', async ({ getUserPage, isMobile }, testInfo) => {
  await withUsers(['Twoseat', 'Lineone', 'Linetwo'], testInfo.project.name, async ([driver, first, second]) => {
    // both confirmed at the drop-off, so only rating and reporting are left (the screenshot in #229)
    const done = {
      status: 'ACCEPTED' as const, pickedUpAt: hoursFromNow(-26), driverConfirmed: true, riderConfirmed: true,
      driverLocVerified: true, riderLocVerified: true, pointsAwarded: true,
    };
    const ride = await makeRide(driver.id, -26, [
      { riderId: first.id, pickupCode: '1234', ...done },
      { riderId: second.id, pickupCode: '5678', ...done },
    ], { status: 'COMPLETED' });
    const page = await getUserPage(driver.email, 'changeme');
    const lists = new MyRidesLists(page);
    await lists.goto();
    const row = lists.rowById(lists.past, ride.id);
    for (const name of ['Lineone T.', 'Linetwo T.']) {
      const line = row.getByTestId('ride-feedback').filter({ hasText: name });
      const rate = line.getByRole('button', { name: `Rate ${name}` });
      await expect(rate).toBeVisible();
      await expect(line.getByRole('button', { name: `Report ${name}` })).toBeVisible();
      // Measure both centers in the same frame as the page settles.
      const pair = line.getByText(name, { exact: true }).or(rate);
      await expect(pair).toHaveCount(2);
      const [nameY, rateY] = await pair.evaluateAll(elements => elements.map((element) => {
        const box = element.getBoundingClientRect();
        return box.y + box.height / 2;
      }));
      expect(Math.abs(nameY - rateY)).toBeLessThan(12);
    }
    await new MyRidesPage(page).hasCleanLayout(isMobile);
  });
});
