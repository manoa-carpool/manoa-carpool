import { expect, type Locator, type Page } from '@playwright/test';
import { findOverlaps } from '../layout-checks';

/**
 * Shared Page Object Model base class (E62).
 * Each page object names its URL and one heading that proves the page rendered.
 * Paths are relative, so they use `baseURL` from playwright.config.ts.
 */
export abstract class BasePage {
  readonly page: Page;

  /** Path of the page, for example `/drive`. */
  abstract readonly path: string;

  constructor(page: Page) {
    this.page = page;
  }

  /** The heading that only this page shows. */
  abstract heading(): Locator;

  /** The site navbar, shared by every page. */
  navbar(): Locator {
    return this.page.getByRole('navigation', { name: 'Main navigation' });
  }

  /** Open this page directly by URL. */
  async goto(): Promise<void> {
    await this.page.goto(this.path);
  }

  /** Check that this page is the one on screen. */
  async isDisplayed(): Promise<void> {
    await expect(this.heading()).toBeVisible({ timeout: 10000 });
  }

  /** Check that the document fits within the viewport. */
  async hasNoSideScroll(): Promise<void> {
    await this.page.evaluate(() => document.fonts.ready.then(() => undefined));
    await expect.poll(
      () => this.page.evaluate(() => {
        const { clientWidth, scrollWidth } = document.documentElement;
        // Mobile Chromium can expand innerWidth when the document overflows.
        return scrollWidth - Math.min(clientWidth, window.innerWidth);
      }),
      { message: `Horizontal overflow (pixels) on ${this.page.url()}` },
    ).toBeLessThanOrEqual(0);
  }

  /** Check that no two visible buttons or links are drawn on top of each other (#229). */
  async hasNoOverlaps(): Promise<void> {
    await expect.poll(
      async () => (await findOverlaps(this.page)).map((o) => `${o.first} overlaps ${o.second} (${o.pixels} px²)`),
      { message: `Overlapping controls on ${this.page.url()}` },
    ).toEqual([]);
  }

  /** Both layout checks: nothing overlaps, and phones don't scroll sideways. */
  async hasCleanLayout(isMobile: boolean): Promise<void> {
    await this.hasNoOverlaps();
    if (isMobile) await this.hasNoSideScroll();
  }

  /** Check that the navbar shows this account as signed in. */
  /**
   * The navbar at the current window width: one row, no sideways scroll, and a way to reach every
   * page (the link row, or the menu button that opens it). Catches the 931-1000px overflow (#229).
   */
  async hasFittingNavbar(): Promise<void> {
    // the banner, not the link list: on phones the links sit behind the menu button
    await this.page.getByRole('banner').getByRole('link', { name: 'Manoa Carpool home' }).waitFor();
    const problems = await this.page.evaluate(() => {
      const found: string[] = [];
      const width = window.innerWidth;
      if (document.documentElement.scrollWidth > width) found.push(`page scrolls sideways (${document.documentElement.scrollWidth}px wide)`);
      const shown = (selector: string) => {
        const el = document.querySelector(selector);
        return el && getComputedStyle(el).display !== 'none' ? el.getBoundingClientRect() : null;
      };
      const brand = shown('.site-brand');
      const toggle = shown('.site-menu-toggle');
      const links = shown('.site-nav-links');
      const account = shown('.site-account');
      // phones (#229) use the bottom tab bar for the main links instead of a menu button
      const tabs = shown('.bottom-nav');
      if (!toggle && !links && !tabs) found.push('no links, no menu button and no tab bar');
      for (const [name, box] of [['menu button', toggle], ['account', account], ['links', toggle ? null : links]] as const) {
        if (box && brand && Math.abs(box.top + box.height / 2 - (brand.top + brand.height / 2)) > 12) found.push(`${name} wrapped to another row`);
        if (box && box.right > width) found.push(`${name} cut off at the right`);
      }
      return found;
    });
    expect(problems, `Navbar at ${this.page.viewportSize()?.width}px`).toEqual([]);
  }

  /** Open the account menu (the person icon in the header). */
  async openAccountMenu(): Promise<Locator> {
    await this.page.locator('#login-dropdown').click();
    return this.page.getByRole('banner').locator('.dropdown-menu');
  }

  async isSignedInAs(email: string): Promise<void> {
    await expect(this.page.getByRole('button', { name: email })).toBeVisible({ timeout: 10000 });
  }
}
