import { expect, type Locator, type Page } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3000';

/** Page object for /my-rides: the profile card and the upcoming and past ride lists. */
export class MyRidesPage {
  readonly page: Page;

  readonly profile: Locator;

  readonly upcoming: Locator;

  readonly past: Locator;

  constructor(page: Page) {
    this.page = page;
    this.profile = page.getByTestId('my-profile');
    this.upcoming = page.getByRole('region', { name: 'Upcoming rides' });
    this.past = page.getByRole('region', { name: 'Past rides' });
  }

  async goto() {
    await this.page.goto(`${BASE_URL}/my-rides`);
    await expect(this.page.getByRole('heading', { name: 'Upcoming rides' })).toBeVisible({ timeout: 10000 });
  }

  /** Ride rows in a section whose text contains `text`. */
  rows(section: Locator, text: string) {
    return section.getByTestId('my-ride').filter({ hasText: text });
  }
}
