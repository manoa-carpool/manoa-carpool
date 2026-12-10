import { test, expect } from './auth-utils';
import { DrivePage, LandingPage } from './pages';

// #190: tapping a rider opens their public profile card; signing out asks in a popup;
// signed out, account-only nav links go straight to Sign In.

test('a driver can open a rider’s profile card from a seat request', async ({ getUserPage }) => {
  const drivePage = new DrivePage(await getUserPage('john@foo.com', 'changeme'));
  await drivePage.goto();
  await drivePage.isDisplayed();
  const { page } = drivePage;
  await page.getByRole('button', { name: /^View .+'s profile$/ }).first().click();
  const card = page.getByRole('dialog').getByTestId('profile-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Member since');
  await expect(card).not.toContainText('@');
  await page.getByRole('button', { name: 'Close profile' }).click();
  await expect(card).toBeHidden();
});

test('signing out asks first in a popup', async ({ getUserPage }) => {
  const landing = new LandingPage(await getUserPage('john@foo.com', 'changeme'));
  await landing.goto();
  const { page } = landing;
  await page.locator('#login-dropdown').click();
  await page.locator('#login-dropdown-sign-out').click();
  const dialog = page.getByRole('dialog', { name: 'Sign out of Mānoa Carpool?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(dialog).toBeHidden();
  await landing.isSignedInAs('john@foo.com');
});

test('signed out, Offer a Ride goes straight to Sign In', async ({ page }) => {
  const landing = new LandingPage(page);
  await landing.goto();
  const offer = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Offer a Ride' });
  await expect(offer).toHaveAttribute('href', '/auth/signin?callbackUrl=%2Fdrive');
});
