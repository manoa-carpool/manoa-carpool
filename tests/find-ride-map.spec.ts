import { test, expect } from './auth-utils';
import { FindRidePage } from './pages';

// #188: the Find a Ride map is a real map; dropping a pickup and a drop-off pin ranks the rides by distance.
test('a rider can drop pickup and drop-off pins and see rides ranked by distance', async ({ page }) => {
  const findRidePage = new FindRidePage(page);
  await findRidePage.goto();
  await findRidePage.isDisplayed();
  await expect(findRidePage.rideListings().first()).toBeVisible();

  // every open ride from the seed data has a car marker on its pickup area
  await expect(findRidePage.map().locator('.leaflet-marker-icon').first()).toBeVisible();

  // the map only takes Oʻahu: a tap out in the ocean corner is refused
  await findRidePage.tapMap(0.98, 0.04);
  await expect(page.getByText('Pick a spot on Oʻahu')).toBeVisible();
  await expect(findRidePage.pinButton('pickup')).toContainText('Set pickup');

  // pins can also be set from the area lists (keyboard friendly)
  await page.getByLabel('Or choose a pickup area').selectOption({ label: 'Kapolei' });
  await expect(findRidePage.pinButton('pickup')).toContainText('Pickup near Kapolei');
  await expect(findRidePage.pinButton('drop-off')).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Or choose a drop-off area').selectOption({ label: 'UH Mānoa' });
  await expect(findRidePage.pinButton('drop-off')).toContainText('Drop-off near UH Mānoa');

  await expect(page.getByText('Closest to your pins first')).toBeVisible();
  await expect(findRidePage.matchDetails().first()).toContainText('Pickup');
  await expect(findRidePage.matchDetails().first()).toContainText('mi from you');

  await page.getByRole('button', { name: 'Clear pins' }).click();
  await expect(findRidePage.matchDetails()).toHaveCount(0);
});
