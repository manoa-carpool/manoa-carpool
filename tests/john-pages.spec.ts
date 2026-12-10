
import { test, expect } from './auth-utils';

const BASE_URL = process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3000';

test.slow();

test('a regular user can sign in', async ({ getUserPage }) => {
  const customUserPage = await getUserPage('john@foo.com', 'changeme');
  await customUserPage.goto('/');

  const navigation = customUserPage.getByRole('navigation', {
    name: 'Main navigation',
  });

  await expect(
    customUserPage.getByRole('button', { name: 'john@foo.com' })
  ).toBeVisible({ timeout: 10000 });

  await expect(
    customUserPage.getByRole('link', { name: 'Manoa Carpool home' })
  ).toBeVisible({ timeout: 5000 });

  await expect(
    navigation.getByRole('link', { name: 'Offer a Ride' })
  ).toBeVisible({ timeout: 5000 });

  await expect(
    navigation.getByRole('link', { name: 'Find a Ride' })
  ).toBeVisible({ timeout: 5000 });

  await navigation.getByRole('link', { name: 'Offer a Ride' }).click();

  await expect(
    customUserPage.getByRole('heading', {
      name: 'Drive',
      exact: true,
    })
  ).toBeVisible({ timeout: 5000 });

  await navigation.getByRole('link', { name: 'Find a Ride' }).click();

  await expect(
    customUserPage.getByRole('heading', {
      name: 'Available Rides',
      exact: true,
    })
  ).toBeVisible({ timeout: 5000 });
});

test('the leaderboard page shows database users ordered by points and highlights the signed-in user', async ({ getUserPage }) => {
  const customUserPage = await getUserPage('john@foo.com', 'changeme');
  await customUserPage.goto('/leaderboard');

  await expect(
    customUserPage.getByRole('heading', { name: 'Leaderboard', exact: true })
  ).toBeVisible({ timeout: 10000 });

  await customUserPage.getByRole('button', { name: 'Skip animation' }).click();

  await expect(
    customUserPage.getByRole('button', { name: 'Skip animation' })
  ).toBeHidden();

  // seeded sample points (all time): Kai 65, John 55, Leilani 25, Mia 10
  const podium = customUserPage.getByTestId('podium');
  await expect(podium.getByRole('listitem').filter({ hasText: 'Rank 1' })).toContainText('Kai S.');
  await expect(podium.getByRole('listitem').filter({ hasText: 'Rank 1' })).toContainText('65 pts');
  await expect(podium.getByRole('listitem').filter({ hasText: 'Rank 2' })).toContainText('John F.');
  await expect(podium.getByRole('listitem').filter({ hasText: 'Rank 2' })).toContainText('You');
  for (const [rank, badge] of [[1, '1st'], [2, '2nd'], [3, '3rd']] as const) {
    await expect(podium.getByRole('listitem').filter({ hasText: `Rank ${rank}` })).toContainText(`${badge} · All time`);
  }
  await expect(customUserPage.getByRole('row').filter({ hasText: 'Mia S.' })).toContainText('10');

  // this semester's points are recomputed from the seeded rides, so John (55) passes Kai (30)
  await customUserPage.getByLabel('Period').selectOption({ index: 1 });
  await expect(podium.getByRole('listitem').filter({ hasText: 'Rank 1' })).toContainText('John F.');
  await expect(podium.getByRole('listitem').filter({ hasText: 'Rank 1' })).toContainText('55 pts');

  await customUserPage.getByRole('button', { name: 'Miles' }).click();
  await expect(
    customUserPage.getByRole('heading', { name: 'Top by miles' })
  ).toBeVisible();
  await expect(
    customUserPage.getByRole('button', { name: 'Miles' })
  ).toHaveAttribute('aria-pressed', 'true');
});

test('the leaderboard highlights the signed-in user in the rankings table', async ({ getUserPage }) => {
  const customUserPage = await getUserPage('mia@foo.com', 'changeme');
  await customUserPage.goto(`${BASE_URL}/leaderboard`);

  // Mia is 4th on points, so her row is in the table below the podium
  await expect(
    customUserPage.getByTestId('leaderboard-you').filter({ visible: true })
  ).toContainText('Mia S.', { timeout: 10000 });
});
