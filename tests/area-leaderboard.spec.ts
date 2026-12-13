import { test, expect } from './auth-utils';
import { LandingPage, LeaderboardPage } from './pages';

test('phone driver rankings show the selected metric', async ({ getUserPage }) => {
  const page = await getUserPage('john@foo.com', 'changeme');
  await page.setViewportSize({ width: 390, height: 800 });
  const leaderboard = new LeaderboardPage(page);
  await leaderboard.goto();
  await leaderboard.period().selectOption('all-time');
  for (const metric of ['Points', 'Students driven', 'Miles', 'Rating']) {
    await leaderboard.sortDrivers(metric);
    await expect(leaderboard.rankings().getByRole('columnheader')).toHaveText(['Rank', 'Driver', metric]);
    await expect(leaderboard.rankings().getByRole('row').nth(1).getByRole('cell')).toHaveCount(2);
  }
});

test('the Areas tab ranks seeded database areas by total points', async ({ getUserPage }) => {
  const page = await getUserPage('john@foo.com', 'changeme');
  const leaderboard = new LeaderboardPage(page);
  await leaderboard.goto();
  await leaderboard.areasTab().click();
  await expect(leaderboard.areasTab()).toHaveAttribute('aria-selected', 'true');
  await expect(leaderboard.period()).not.toHaveValue('all-time');
  await leaderboard.period().selectOption('all-time');

  const rows = leaderboard.areaRows();
  // Stored points in the development seed, ordered highest to lowest.
  await expect(rows.getByRole('rowheader')).toHaveText(['Kapolei', 'Pearl City', 'Kaneohe', 'Mililani', 'Waipahu']);
  await expect(rows.locator('td:last-child')).toHaveText(['65', '55', '25', '10', '5']);
});

test('the home card links to the semester rankings and shows up to three areas', async ({ page }) => {
  const home = new LandingPage(page);
  await home.goto();
  const card = home.topAreasCard();
  await expect(card).toBeVisible();
  await expect(card.getByRole('listitem').nth(3)).toHaveCount(0);

  await card.getByRole('link', { name: 'See area rankings' }).click();
  await expect(page).toHaveURL(/\/leaderboard\?tab=areas$/);
  const leaderboard = new LeaderboardPage(page);
  await expect(leaderboard.areasTab()).toHaveAttribute('aria-selected', 'true');
  await expect(leaderboard.period()).not.toHaveValue('all-time');
});
