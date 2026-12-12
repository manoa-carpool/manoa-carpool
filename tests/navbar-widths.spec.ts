import { test } from './auth-utils';
import { LandingPage } from './pages';

// #229: the navbar ran wider than the window at about 931-1000px, so the page scrolled sideways
// and cut off the logo and account menu. Check it at phone, tablet and laptop widths.
const WIDTHS = [320, 375, 430, 768, 820, 931, 960, 1000, 1080, 1280];

test('signed out, the navbar fits at every width', async ({ page }) => {
  const home = new LandingPage(page);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    await home.goto();
    await home.hasFittingNavbar();
  }
});

test('signed in, the navbar fits at every width', async ({ getUserPage }) => {
  const home = new LandingPage(await getUserPage('john@foo.com', 'changeme'));
  for (const width of WIDTHS) {
    await home.page.setViewportSize({ width, height: 800 });
    await home.goto();
    await home.hasFittingNavbar();
  }
});
