import { expect, test } from '@playwright/test';
import { LandingPage } from './pages';

test.describe('first-visit intro', () => {
  test('shows on a first signed-out visit, closes, and stays hidden after reload', async ({ page }) => {
    const landing = new LandingPage(page);
    await landing.goto();

    const dialog = page.getByRole('dialog', {
      name: 'Catch a ride to UH Mānoa from your Oʻahu neighborhood.',
    });
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByRole('link', { name: /Sign up with @hawaii\.edu/i })).toHaveAttribute('href', '/auth/signup');

    await dialog.getByRole('button', { name: 'Look around open UH rides' }).click();
    await expect(dialog).toBeHidden();
    await landing.isDisplayed();

    await page.reload();
    await landing.isDisplayed();
    await expect(dialog).toBeHidden();

    await page.getByRole('link', { name: 'Watch UH intro' }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('disables animation under prefers-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const dialog = page.getByRole('dialog', {
      name: 'Catch a ride to UH Mānoa from your Oʻahu neighborhood.',
    });
    await expect(dialog).toBeVisible({ timeout: 10000 });

    const animationName = await dialog.evaluate((el) => window.getComputedStyle(el).animationName);
    expect(animationName).toBe('none');
  });

  test('fits on a phone screen without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const dialog = page.getByRole('dialog', {
      name: 'Catch a ride to UH Mānoa from your Oʻahu neighborhood.',
    });
    await expect(dialog).toBeVisible({ timeout: 10000 });

    const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
