import { test, expect } from './auth-utils';
import { FindRidePage } from './pages';

// #188: the Find a Ride map is a real map; dropping a pickup and a drop-off pin ranks the rides by distance.
test('a rider can drop pickup and drop-off pins and see rides ranked by distance', async ({ page }) => {
  const findRidePage = new FindRidePage(page);
  await findRidePage.goto();
  await findRidePage.isDisplayed();
  await expect(findRidePage.rideListings().first()).toBeVisible();

  // taps go in empty corners (away from car markers, zoom buttons, and the attribution)
  // every open ride from the seed data has a car marker on its pickup area
  await expect(findRidePage.map().locator('.leaflet-marker-icon').first()).toBeVisible();

  await findRidePage.tapMap(0.88, 0.12);
  await expect(findRidePage.pinButton('pickup')).toContainText('Pickup near');
  await expect(findRidePage.pinButton('drop-off')).toHaveAttribute('aria-pressed', 'true');

  await findRidePage.tapMap(0.12, 0.85);
  await expect(findRidePage.pinButton('drop-off')).toContainText('Drop-off near');

  await expect(page.getByText('Closest to your pins first')).toBeVisible();
  await expect(findRidePage.matchDetails().first()).toContainText('Pickup');
  await expect(findRidePage.matchDetails().first()).toContainText('mi from you');

  await page.getByRole('button', { name: 'Clear pins' }).click();
  await expect(findRidePage.matchDetails()).toHaveCount(0);
});
