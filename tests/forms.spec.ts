import { test, expect } from './auth-utils';
import { ChangePasswordPage, DrivePage, SignInPage, SignUpPage } from './pages';

// Form tests for M2 (E62): every form on main works with at least one valid input.
// Sign In is covered by the getUserPage login helper in auth-utils.ts.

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

test('a new user can sign up, change their password, and sign in with it', async ({ page, browser }, testInfo) => {
  // A fresh account per run and browser, so the seeded users' passwords never change.
  const email = `playwright-${testInfo.project.name}-${Date.now()}@hawaii.edu`;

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
  const signInPage = new SignInPage(await context.newPage());
  await signInPage.goto();
  await signInPage.signIn(email, 'secondpass2');
  await context.close();
});
