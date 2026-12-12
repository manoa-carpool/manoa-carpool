import { test, expect } from './auth-utils';
import { LandingPage } from './pages';

test('signed in, Home greets the user and leads with their next ride', async ({ getUserPage }) => {
  const home = new LandingPage(await getUserPage('john@foo.com', 'changeme'));
  await home.goto();
  await expect(home.page.getByRole('main').getByRole('heading', { level: 1, name: 'Aloha, John' })).toBeVisible();
  const next = home.nextRide();
  await expect(next.getByTestId('home-next-ride')).toHaveAttribute('href', /^\/rides\/\d+$/);
  await expect(next.getByRole('link', { name: 'Find a ride' })).toHaveAttribute('href', '/rides');
  await expect(next.getByRole('link', { name: 'Offer a ride' })).toHaveAttribute('href', '/drive');
  await expect(home.riderPass()).toBeVisible();
});

test('signed out, Home shows the landing story without a next ride', async ({ page }) => {
  const home = new LandingPage(page);
  await home.goto();
  await expect(home.page.getByRole('heading', { level: 1, name: 'Find a ride to UH Mānoa.' })).toBeVisible();
  await expect(home.nextRide()).toHaveCount(0);
});
