import { test, expect } from './auth-utils';
import { DrivePage, FindRidePage, RideDetailsPage } from './pages';

const driver = 'Kai S.';
const ratingText = /New|★?\s*\d\.\d/;

test('Find a Ride shows the driver rating badge', async ({ page }) => {
  const findRidePage = new FindRidePage(page);
  await findRidePage.goto();
  await findRidePage.showAllRides();

  const badge = findRidePage.ratingBadges(driver);
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText(ratingText);
});

test('Ride Details shows the driver rating badge', async ({ page }) => {
  const findRidePage = new FindRidePage(page);
  await findRidePage.goto();
  await findRidePage.showAllRides();
  await findRidePage.requestRideLink(driver).click();

  const rideDetailsPage = new RideDetailsPage(page);
  await rideDetailsPage.isDisplayed();
  const badge = rideDetailsPage.ratingBadges(driver);
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText(ratingText);
});

test('Drive shows the rider rating badge on a seat request', async ({ getUserPage }) => {
  const drivePage = new DrivePage(await getUserPage('kai@foo.com', 'changeme'));
  await drivePage.goto();
  await drivePage.showPostedRides();

  const badge = drivePage.requestRatingBadges('Early start to beat H-1 traffic.', 'Noah S.');
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText(ratingText);
});
