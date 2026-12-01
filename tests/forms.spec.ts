import { test, expect } from './auth-utils';

// Form tests for M2 (E62): every form works with at least one valid input.
const BASE_URL = process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3000';

test('a driver can post a ride and see it in their posted rides', async ({ getUserPage }) => {
  const page = await getUserPage('john@foo.com', 'changeme');
  await page.goto(`${BASE_URL}/drive`);

  await expect(page.getByRole('heading', { name: 'Post a Ride' })).toBeVisible();

  await page.getByLabel('From').fill('Kailua Town');
  await page.getByLabel('Destination').fill('UH Manoa Campus');
  await page.getByLabel('Days').fill('Tue, Thu');
  await page.getByLabel('Leaves at').fill('08:30');
  await page.getByLabel('Open Seats').selectOption('2');
  await page.getByRole('button', { name: 'Post Ride' }).click();

  await expect(page.getByRole('status')).toHaveText('Your ride has been posted!');

  // Each posted ride is its own card inside the "Your Posted Rides" card.
  const postedRide = page.locator('.card .card').filter({
    has: page.getByRole('heading', { name: 'Kailua Town → UH Manoa Campus' }),
  });
  await expect(postedRide).toContainText('Tue, Thu | 8:30 AM');
  await expect(postedRide).toContainText('2 open seats');
  await expect(postedRide).toContainText('No seat requests yet.');
});
