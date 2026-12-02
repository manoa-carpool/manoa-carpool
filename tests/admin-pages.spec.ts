import { test, expect } from './auth-utils';

test.slow();
test('an admin can open the admin page', async ({ getUserPage }) => {
  // Call the getUserPage fixture with admin signin info to get authenticated session for admin
  const adminPage = await getUserPage('admin@foo.com', 'changeme');

  // Navigate to the home page and wait for post-login indicator
  await adminPage.goto('/');
  await expect(
    adminPage.getByRole('button', { name: 'admin@foo.com' })
  ).toBeVisible({ timeout: 10000 });

  // The admin link shows only for admins and opens the user list
  await adminPage.getByRole('link', { name: 'Admin' }).click();
  await expect(
    adminPage.getByRole('heading', { name: 'Users' })
  ).toBeVisible({ timeout: 5000 });

  await adminPage.setViewportSize({ width: 375, height: 812 });
  const tabs = adminPage.getByRole('tablist');
  await expect(tabs.getByRole('tab', { name: 'Users' })).toHaveAttribute('aria-selected', 'true');

  await tabs.getByRole('tab', { name: 'Reports' }).click();
  const reports = adminPage.getByRole('tabpanel', { name: 'Reports' });
  await expect(reports.getByRole('columnheader', { name: 'Reporter', exact: true })
    .or(reports.getByText('No reports yet.', { exact: true }))).toBeVisible();
  expect(await adminPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await tabs.getByRole('tab', { name: 'Ratings' }).click();
  const ratings = adminPage.getByRole('tabpanel', { name: 'Ratings' });
  await expect(ratings.getByRole('columnheader', { name: 'Rated user' })
    .or(ratings.getByText('No ratings yet.', { exact: true }))).toBeVisible();
  expect(await adminPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
