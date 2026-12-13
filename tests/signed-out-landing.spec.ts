import { expect, test } from '@playwright/test';
import { IntroPage } from './pages/IntroPage';
import { LandingPage } from './pages';

test('first visit, dismissal, reload and explicit replay', async ({ page }) => {
  await page.context().clearCookies({ name: 'introSeen' });
  const home = new LandingPage(page);
  const intro = new IntroPage(page);
  await home.goto();
  await intro.isDisplayed();
  await expect(intro.skip()).toBeFocused();
  await intro.lookAround().click();
  await home.isDisplayed();
  await page.reload();
  await home.isDisplayed();
  await expect(intro.heading()).toHaveCount(0);

  await home.watchIntro().click();
  await intro.isDisplayed();
  await expect(intro.skip()).toBeFocused();
  await page.keyboard.press('Escape');
  await home.isDisplayed();
  await home.watchIntro().click();
  await intro.skip().click();
  await home.isDisplayed();
});

test('a visitor can leave the intro with cookies blocked', async ({ page }) => {
  await page.context().clearCookies({ name: 'introSeen' });
  await page.addInitScript(() => {
    Object.defineProperty(document, 'cookie', { get: () => '', set: () => {} });
  });
  const intro = new IntroPage(page);
  const home = new LandingPage(page);
  await home.goto();
  await intro.skip().click();
  await home.isDisplayed();
  await expect(page).toHaveURL(/welcome=1/);
});

test.describe('signed-out landing story', () => {
  test('scrolling reaches the hero and the closing sign-up', async ({ page }) => {
    const landing = new IntroPage(page);
    await landing.goto();
    await landing.isDisplayed();
    await expect(page.getByRole('list', { name: 'Text conversation', exact: true })).toBeVisible();

    await expect(landing.heroSignUp()).toHaveAttribute('href', '/auth/signup');
    await expect(landing.heroSignUp()).toBeVisible();

    await landing.scrollToEnd();
    await expect(landing.closingSignUp()).toBeVisible();
    await expect(page.getByText('Sample review').first()).toBeAttached();
    await expect(page.getByText('These are examples. No prizes are confirmed here.')).toBeAttached();

    await landing.closingSignUp().click();
    await expect(page).toHaveURL(/\/auth\/signup$/);
  });

  test('under reduced motion every scene is shown finished, with no pinned scrolling', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const landing = new IntroPage(page);
    await landing.goto();
    await landing.isDisplayed();

    await expect(page.locator('section[data-static]').first()).toBeAttached();
    await expect(page.locator('section[aria-label]:not([data-static])')).toHaveCount(0);
    await expect(landing.heroSignUp().locator('..')).toHaveCSS('opacity', '1');
    await expect(page.getByText('you@hawaii.edu')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Only @hawaii.edu emails can sign up.' })).toHaveCSS('opacity', '1');
  });

  test('simple mode turns the story animations off and remembers the choice', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 390, height: 844 });
    const landing = new IntroPage(page);
    await landing.goto();

    const toggle = landing.simpleMode();
    const tabs = page.getByRole('navigation', { name: 'Tab bar' });
    await expect(tabs).toBeVisible();
    await expect(toggle).toBeInViewport();
    expect((await toggle.boundingBox())!.y + (await toggle.boundingBox())!.height).toBeLessThan((await tabs.boundingBox())!.y);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await landing.scrollToEnd();
    await expect(toggle).toBeInViewport();
    await toggle.focus();
    await toggle.press('Space');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('section[aria-label]:not([data-static]), [data-scroll], main animateMotion')).toHaveCount(0);
    await expect(page.getByText('you@hawaii.edu', { exact: true })).toBeVisible();
    await expect(page.getByText('Picked up', { exact: true })).toBeVisible();
    await expect(page.getByText('Kai is 2 min away')).toBeHidden();
    await expect(landing.closingSignUp()).toBeAttached();
    await expect(landing.closingSignUp()).toBeInViewport();
    await expect(page.locator('main[data-reduced]')).toHaveCSS('background-color', 'rgb(16, 60, 48)');
    const demoHeadings = page.getByRole('heading', { name: /Only @hawaii.edu|Post where|Driving to campus|See your driver|Rate your driver|Top drivers/ });
    await expect(demoHeadings).toHaveCount(6);
    for (const heading of await demoHeadings.all()) {
      await expect(heading).toHaveCSS('opacity', '1');
    }
    for (const text of ['Example standings', 'These are examples. No prizes are confirmed here.', 'Sample reviews until real ones come in.']) {
      const label = page.getByText(text, { exact: true });
      await expect(label).toHaveCSS('opacity', '1');
      await expect(label).toHaveCSS('color', 'rgb(255, 254, 250)');
    }
    await expect.poll(() => page.locator('main[data-reduced]').evaluate((main) =>
      main.getAnimations({ subtree: true }).length)).toBe(0);

    await page.reload();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const secondPage = await page.context().newPage();
    try {
      const secondLanding = new IntroPage(secondPage);
      await secondLanding.goto();
      await expect(secondLanding.simpleMode()).toHaveAttribute('aria-pressed', 'true');
      await secondLanding.simpleMode().click();
      await expect(secondLanding.simpleMode()).toHaveAttribute('aria-pressed', 'false');
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    } finally {
      await secondPage.close();
    }
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('main [data-scroll]').first()).toBeAttached();
    await page.reload();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  test('the scroll hint stays through the gap and fades when the map appears', async ({ page }) => {
    const landing = new IntroPage(page);
    await landing.goto();
    await landing.isDisplayed();
    await page.waitForLoadState('networkidle');

    const map = page.getByRole('region', { name: 'Ride map' });
    const hint = page.getByText('Keep scrolling', { exact: true });
    const hintOpacity = () => hint.evaluate((element) => Number(getComputedStyle(element).opacity));
    const chat = map.getByRole('list', { name: 'Text conversation' });
    await map.evaluate((element) => window.scrollBy({ top: element.getBoundingClientRect().top - innerHeight * 0.2, behavior: 'instant' }));
    const firstMessage = chat.getByText('hey are you coming to class?', { exact: true });
    await expect.poll(() => firstMessage.evaluate((element) => Number(getComputedStyle(element).opacity)), { timeout: 10_000 })
      .toBeGreaterThan(0.5);
    await expect.poll(hintOpacity).toBeLessThan(0.05);
    await map.evaluate((element) => window.scrollBy({ top: element.getBoundingClientRect().top + 700, behavior: 'instant' }));
    await expect(chat).toHaveAttribute('data-story-finished', '', { timeout: 15_000 });
    await expect.poll(hintOpacity).toBeGreaterThan(0.95);

    await page.evaluate(() => window.scrollBy({ top: 22, behavior: 'instant' }));
    // Give the hint's fade time to run if it was triggered too early.
    await page.waitForTimeout(500);
    await expect.poll(hintOpacity).toBeGreaterThan(0.95);

    const next = page.getByRole('button', { name: 'Keep scrolling' });
    const bounds = await next.boundingBox();
    expect(bounds).not.toBeNull();
    expect(Math.abs(bounds!.x + bounds!.width / 2 - (await page.evaluate(() => innerWidth)) / 2)).toBeLessThan(2);
    await next.click();
    await expect.poll(hintOpacity).toBeLessThan(0.05);
  });

  test('the email scene autoplays after one short scroll, then waits with the cue visible', async ({ page }) => {
    const landing = new IntroPage(page);
    await landing.goto();
    await page.waitForLoadState('networkidle');

    const chat = page.getByRole('region', { name: 'UH only', exact: true }).getByRole('list');
    await chat.evaluate((list) => {
      const top = list.closest('section')!.getBoundingClientRect().top;
      window.scrollBy({ top: top + 500, behavior: 'instant' });
    });
    await expect(chat).toHaveAttribute('data-story-finished', '', { timeout: 12_000 });
    await page.evaluate(() => window.scrollBy({ top: 145, behavior: 'instant' }));
    const email = page.getByRole('region', { name: 'UH students only', exact: true });
    const offer = page.getByRole('region', { name: 'Offer a ride', exact: true });
    await expect(email.getByText('you@hawaii.edu', { exact: true })).toBeVisible({ timeout: 9_000 });
    await expect(offer.locator(':scope > div')).toHaveAttribute('data-story-finished', '', { timeout: 14_000 });
    const next = page.getByRole('button', { name: 'Keep scrolling' });
    await expect(next).toBeInViewport();
    await expect(next).toBeVisible();
    expect(await email.evaluate((element) => element.getBoundingClientRect().bottom)).toBeGreaterThan(100);
  });

  test('on phones the points chat exits before the podium and stays gone on scroll back', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 734 });
    const landing = new IntroPage(page);
    await landing.goto();
    await page.waitForLoadState('networkidle');
    const chat = page.getByRole('region', { name: 'Points', exact: true });
    const podium = page.getByRole('region', { name: 'Leaderboard', exact: true });
    // Let the skipped feature rows release their scroll space before playing Points.
    await chat.evaluate((section) => window.scrollBy({ top: section.getBoundingClientRect().top - 350, behavior: 'instant' }));
    await expect(page.locator('[data-story-section="find-offer"]')).not.toHaveAttribute('data-scroll');
    await chat.evaluate((section) => window.scrollBy({ top: section.getBoundingClientRect().top + 250, behavior: 'instant' }));
    await expect(chat.getByRole('list')).toHaveAttribute('data-story-finished', '', { timeout: 12_000 });
    await expect(podium).toBeHidden();
    await page.evaluate(() => window.scrollBy({ top: 150, behavior: 'instant' }));
    await expect(chat).toHaveCount(0);
    await expect(podium).toBeInViewport();
    await page.evaluate(() => window.scrollBy({ top: 320, behavior: 'instant' }));
    await page.evaluate(() => window.scrollBy({ top: -460, behavior: 'instant' }));
    await expect(chat).toHaveCount(0);
    await expect(podium).toBeInViewport();
  });

  test('the pickup demo retires the ETA when the driver arrives', async ({ page }) => {
    const landing = new IntroPage(page);
    await landing.goto();
    await page.waitForLoadState('networkidle');
    const pickup = page.getByRole('region', { name: 'Pickup', exact: true });
    await page.locator('[data-story-section="pickup-ratings"]').evaluate((row) => {
      row.scrollIntoView({ behavior: 'instant' });
    });
    const eta = pickup.getByText('Kai is 2 min away');
    await expect(eta).toBeVisible();
    await expect(pickup.getByText('Picked up')).toHaveCSS('opacity', '1', { timeout: 15_000 });
    await expect(eta).toBeHidden();
  });

  test('fits a phone screen without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const landing = new IntroPage(page);
    await landing.goto();
    await landing.isDisplayed();
    await landing.hasNoSideScroll();

    await expect(landing.heroSignIn()).toBeInViewport();
    await expect(landing.heroSignUp()).toBeInViewport();
    await expect(page.getByRole('region', { name: 'Intro' })).toHaveCSS('color', 'rgb(255, 254, 250)');
    await page.setViewportSize({ width: 320, height: 568 });
    await landing.hasNoSideScroll();
    await expect(landing.heroSignIn()).toBeInViewport({ ratio: 1 });
    await expect(landing.heroSignUp()).toBeInViewport({ ratio: 1 });
    await landing.heroSignIn().click();
    await expect(page).toHaveURL(/\/auth\/signin$/);
  });
});
