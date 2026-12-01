import { randomUUID } from 'node:crypto';
import { test, expect } from './auth-utils';
import { ChangePasswordPage, DrivePage, FindRidePage, SignInPage, SignUpPage } from './pages';

// M2 (E62) availability tests for submitting forms with valid input.

test('a driver can post a ride and see it in their posted rides', async ({ getUserPage }) => {
  const drivePage = new DrivePage(await getUserPage('john@foo.com', 'changeme'));
  await drivePage.goto();
  await drivePage.isDisplayed();

  await drivePage.postRide({
    from: 'Kailua Town',
    to: 'UH Manoa Campus',
    days: 'Tue, Thu',
    time: '08:30',
    seats: 2,
  });

  await expect(drivePage.statusMessage()).toHaveText('Your ride has been posted!');
  const postedRide = drivePage.postedRide('Kailua Town', 'UH Manoa Campus');
  await expect(postedRide).toContainText('Tue, Thu | 8:30 AM');
  await expect(postedRide).toContainText('2 open seats');
  await expect(postedRide).toContainText('No seat requests yet.');
});

test('a rider can filter available rides by location', async ({ page }) => {
  const findRidePage = new FindRidePage(page);
  await findRidePage.goto();
  await findRidePage.isDisplayed();

  const rides = findRidePage.rideListings();
  await expect(rides.filter({ hasText: 'EwaEmma' })).toBeVisible();
  await findRidePage.search('UH Mānoa', 'Ala Moana');
  await expect(rides).toHaveCount(1);
  await expect(rides).toContainText('Ala Moana Center');
});

test('a new user can sign up, change their password, and sign in with it', async ({ page, browser }) => {
  // Each test uses its own account to keep the seeded credentials available to other tests.
  const email = `playwright-${randomUUID()}@hawaii.edu`;

  const signUpPage = new SignUpPage(page);
  await signUpPage.goto();
  await signUpPage.isDisplayed();
  await signUpPage.signUp(email, 'firstpass1');

  const changePasswordPage = new ChangePasswordPage(page);
  await changePasswordPage.goto();
  await changePasswordPage.isDisplayed();
  await changePasswordPage.changePassword('firstpass1', 'secondpass2');

  // The new password works in a separate, signed-out browser context.
  const context = await browser.newContext();
  try {
    const signInPage = new SignInPage(await context.newPage());
    await signInPage.goto();
    await signInPage.signIn(email, 'secondpass2');
  } finally {
    await context.close();
  }
});
