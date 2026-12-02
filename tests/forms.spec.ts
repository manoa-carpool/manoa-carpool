import { randomUUID } from 'node:crypto';
import { test, expect } from './auth-utils';
import { ChangePasswordPage, DrivePage, FindRidePage, SignInPage, SignUpPage } from './pages';

// M2 (E62) availability tests for submitting forms with valid input.

test('a driver can post a ride and see it in their posted rides', async ({ getUserPage }) => {
  const drivePage = new DrivePage(await getUserPage('john@foo.com', 'changeme'));
  await drivePage.goto();
  await drivePage.isDisplayed();

  // two days from now at 8:30, so the "departure must be in the future" rule always passes
  const day = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const notes = `Playwright test ride ${randomUUID()}`;
  await drivePage.postRide({ from: 'Kailua', to: 'UH Mānoa', when: `${day}T08:30`, seats: 2, notes });

  await expect(drivePage.statusMessage()).toHaveText('Ride posted!');
  await drivePage.page.locator('.swal2-confirm').click();
  const postedRide = drivePage.postedRide(notes);
  await expect(postedRide).toContainText('Kailua → UH Mānoa');
  await expect(postedRide).toContainText('2 open seats');
});

test('a rider can filter available rides by location', async ({ page }) => {
  const findRidePage = new FindRidePage(page);
  await findRidePage.goto();
  await findRidePage.isDisplayed();

  // open rides from the seed data (config/settings.development.json): Kai drives Kapolei -> UH Mānoa
  const rides = findRidePage.rideListings();
  await expect(rides.filter({ hasText: 'Kai S.' })).toBeVisible();
  // Firefox and WebKit can hydrate after the first fill and clear the box, so retry the search until it applies.
  // Other tests post rides too, so check that every result matches instead of an exact count.
  await expect(async () => {
    await findRidePage.search('Kapolei', 'UH');
    await expect(rides.filter({ hasNotText: 'Kapolei' })).toHaveCount(0, { timeout: 2000 });
  }).toPass({ timeout: 20000 });
  await expect(rides.filter({ hasText: 'Kai S.' })).toBeVisible();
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
