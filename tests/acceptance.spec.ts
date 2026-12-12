import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { makeTestUser, removeTestUser } from './test-users';
import { DrivePage, FindRidePage, MyRidesLists, RideDetailsPage, SignInPage, SignUpPage } from './pages';

test('a new rider can request a ride and see the driver confirm their seat', async ({ page, browser, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'Run the database-writing acceptance flow once.');
  test.setTimeout(90000);

  const id = randomUUID();
  const email = `playwright-${id}@hawaii.edu`;
  const notes = `Playwright acceptance ride ${id}`;
  const from = 'Kailua';
  const to = 'UH Mānoa';
  const day = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const signUp = new SignUpPage(page);
  await signUp.goto();
  await signUp.signUp(email, 'firstpass1');

  // its own driver: one driver can't post two rides within an hour (#191), and other tests post as John
  const driver = await makeTestUser('Accept', 'acceptance');
  const driverContext = await browser.newContext({ baseURL });
  try {
    const driverPage = await driverContext.newPage();
    const signIn = new SignInPage(driverPage);
    await signIn.goto();
    await signIn.signIn(driver.email, 'changeme');

    const drive = new DrivePage(driverPage);
    await drive.goto();
    await drive.navbar().waitFor();
    await drive.postRide({ from, to, when: `${day}T08:30`, seats: 2, notes });
    await expect(drive.statusMessage()).toHaveText('Ride posted!');
    await drive.dismissStatusMessage();
    await expect(drive.postedRide(notes)).toBeVisible();

    const findRide = new FindRidePage(page);
    await findRide.goto();
    await findRide.search(from, to);
    await findRide.openRideWithNotes(notes);

    const details = new RideDetailsPage(page);
    await details.isDisplayed();
    await expect(details.notes(notes)).toBeVisible();
    const ridePath = details.currentPath();
    await details.requestSeat();
    await expect(details.requestStatus()).toBeVisible();

    await drive.goto();
    await drive.navbar().waitFor();
    await drive.showPostedRides();
    // sign-up asks for a name now (#192), so the driver sees "Test S." (SignUpPage's default name)
    await drive.accept(notes, 'Test S.');
    await expect(drive.seatRequest(notes, 'Test S.')).toContainText('Accepted');

    const myRides = new MyRidesLists(page);
    await myRides.goto();
    await expect(myRides.upcomingRide(ridePath)).toContainText('Confirmed');
  } finally {
    await driverContext.close();
    await removeTestUser(driver.id);
  }
});

// Confirming a ride (#134), rating both ways (#139, #165), and reporting (#140) are covered in ride-feedback.spec.ts.
