import { test, expect } from './auth-utils';
import { DrivePage } from './pages';

// #229: the Offer / Your rides switch is kept in the URL, so a notification link to
// /drive?view=rides opens Your rides even when the driver was on the Offer form.
test('the drive view follows the URL', async ({ getUserPage }) => {
  const drive = new DrivePage(await getUserPage('john@foo.com', 'changeme'));
  await drive.goto();
  await drive.showPostedRides();
  await expect(drive.page).toHaveURL(/\/drive\?view=rides$/);

  await drive.showOfferForm();
  await expect(drive.page).toHaveURL(/\/drive$/);

  // client-side navigation, the way the notification bell's links move between pages
  await drive.page.evaluate(() => (window as unknown as { next: { router: { push: (url: string) => void } } }).next.router.push('/drive?view=rides'));
  await expect(drive.page.getByRole('main').getByRole('heading', { level: 1, name: 'Your rides' })).toBeVisible();
});
