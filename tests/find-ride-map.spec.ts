import { test, expect } from './auth-utils';
import { FindRidePage } from './pages';

// #188, #229: the first Find a Ride step is a real map; dropping a drop-off and a pickup pin
// ranks the rides by distance on the next step.
test('a rider can drop pickup and drop-off pins and see rides ranked by distance', async ({ page }) => {
  const findRidePage = new FindRidePage(page);
  await findRidePage.goto();
  await findRidePage.isDisplayed();

  // every open ride from the seed data has a car marker on its pickup area
  await expect(findRidePage.map().locator('.leaflet-marker-icon').first()).toBeVisible();

  // pins only go on Oʻahu: a phone that says it's on Maui doesn't set a pickup
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 20.8893, longitude: -156.4729 });
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page.getByText('You’re not on Oʻahu right now')).toBeVisible();
  await expect(findRidePage.pinTag('Pickup')).toHaveCount(0);

  // a typed starting place is replaced by the pickup pin, so it must not keep filtering the rides
  await page.getByRole('main').getByLabel('Starting location').fill('Mililani');

  // the first tap sets where you're going, then Pin switches the next tap to the pickup
  await expect(findRidePage.pinButton('drop-off')).toHaveAttribute('aria-pressed', 'true');
  await findRidePage.tapMap(0.55, 0.5);
  await expect(findRidePage.pinTag('Drop-off')).toBeVisible();
  await findRidePage.pinButton('pickup').click();
  await findRidePage.tapMap(0.35, 0.35);
  await expect(findRidePage.pinTag('Pickup')).toBeVisible();

  await page.getByRole('button', { name: 'Show rides' }).click();
  await expect(findRidePage.availableRides()).toBeVisible();
  await expect(page.getByText('Closest to your pins first')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: /^Change search: Pin near / })).toBeVisible();
  await expect(findRidePage.matchDetails().first()).toContainText('Pickup');
  await expect(findRidePage.matchDetails().first()).toContainText('mi from you');

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(findRidePage.matchDetails()).toHaveCount(0);
});

// #229: the question step comes first, Back returns to it with the answers kept.
test('a rider answers where to and when, then sees only matching rides', async ({ page }) => {
  const findRidePage = new FindRidePage(page);
  await findRidePage.goto();
  await findRidePage.isDisplayed();
  await expect(findRidePage.availableRides()).toHaveCount(0);

  await page.getByRole('group', { name: 'Popular places' }).getByRole('button', { name: 'UH Mānoa' }).click();
  await page.getByRole('main').getByLabel('Starting location').fill('Kapolei');
  await page.getByRole('button', { name: 'Show rides' }).click();

  const rides = findRidePage.rideListings();
  await expect(rides.filter({ hasText: 'Kai S.' })).toBeVisible();
  await expect(rides.filter({ hasNotText: 'Kapolei' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Back to search' }).click();
  await expect(page.getByRole('main').getByLabel('Starting location')).toHaveValue('Kapolei');
});
