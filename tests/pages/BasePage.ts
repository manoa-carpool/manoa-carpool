import { expect, type Locator, type Page } from '@playwright/test';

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

  /** Check that the navbar shows this account as signed in. */
  async isSignedInAs(email: string): Promise<void> {
    await expect(this.page.getByRole('button', { name: email })).toBeVisible({ timeout: 10000 });
  }
}
