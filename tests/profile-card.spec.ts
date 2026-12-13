import { test, expect } from './auth-utils';
import { DrivePage, LandingPage, ProfilePage, RideDetailsPage } from './pages';
import { prisma } from '../src/lib/prisma';
import { makeTestUser, removeTestUser } from './test-users';

test('the ride page opens a public driver card only for signed-in riders', async ({ page, getUserPage }) => {
  const guest = new RideDetailsPage(page, 1);
  await guest.goto();
  await guest.isDisplayed();
  await expect(guest.driverProfile()).toHaveCount(0);
  const rider = new RideDetailsPage(await getUserPage('sam@foo.com', 'changeme'), 1);
  await rider.goto();
  await rider.driverProfile().click();
  await expect(rider.page.getByRole('dialog').getByTestId('profile-card')).toContainText('John');
});

test('a saved preset avatar appears on the profile pass after reload', async ({ getUserPage }) => {
  const user = await makeTestUser('Aloha', 'avatar');
  try {
    const profile = new ProfilePage(await getUserPage(user.email, 'changeme'));
    await profile.goto();
    await expect(profile.pass()).toContainText('AT');
    await profile.openAvatars();
    await profile.avatarChoice('Honu').click();
    const icon = profile.pass().locator('img');
    await expect(icon).toHaveAttribute('src', '/avatars/honu.svg');
    await expect.poll(() => icon.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await profile.page.reload();
    await expect(icon).toHaveAttribute('src', '/avatars/honu.svg');
    await profile.openAvatars();
    await expect(profile.avatarChoice('Honu')).toHaveAttribute('aria-pressed', 'true');
  } finally {
    await removeTestUser(user.id);
  }
});

test('only public profile details appear on another user’s card', async ({ getUserPage }) => {
  const driver = await makeTestUser('Kalea', 'privacy-driver');
  const rider = await makeTestUser('Nohea', 'privacy-rider');
  let rideId: number | undefined;
  try {
    const profile = new ProfilePage(await getUserPage(driver.email, 'changeme'));
    await profile.goto();
    await profile.openAvatars();
    await profile.avatarChoice('Honu').click();
    await profile.saveDetails({
      homeArea: 'Kailua',
      pronouns: 'they/them',
      gender: 'private gender',
      hobbies: 'Hiking and canoeing',
      bio: 'private biography',
      publicFields: ['pronouns', 'hobbies'],
    });

    const ride = await prisma.ride.create({
      data: {
        driverId: driver.id,
        origin: 'kailua',
        destination: 'manoa-campus',
        departureTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
        seats: 1,
      },
    });
    rideId = ride.id;

    const ridePage = new RideDetailsPage(await getUserPage(rider.email, 'changeme'), ride.id);
    await ridePage.goto();
    await ridePage.driverProfile().click();
    const card = ridePage.page.getByRole('dialog').getByTestId('profile-card');
    await expect(card).toContainText('they/them');
    await expect(card).toContainText('Hiking and canoeing');
    await expect(card).toContainText('Home area not shared');
    await expect(card).not.toContainText('Kailua');
    await expect(card).not.toContainText('private gender');
    await expect(card).not.toContainText('private biography');
    await expect(card.locator('img')).toHaveCount(0);
  } finally {
    if (rideId !== undefined) await prisma.ride.delete({ where: { id: rideId } });
    await removeTestUser(driver.id);
    await removeTestUser(rider.id);
  }
});

// #190: tapping a rider opens their public profile card; signing out asks in a popup;
// signed out, account-only nav links go straight to Sign In.

test('a driver can open a rider’s profile card from a seat request', async ({ getUserPage }) => {
  const drivePage = new DrivePage(await getUserPage('john@foo.com', 'changeme'));
  await drivePage.goto();
  await drivePage.isDisplayed();
  await drivePage.showPostedRides();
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
