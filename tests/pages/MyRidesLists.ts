import { expect, type Locator, type Page } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3000';

/**
 * The signed-in parts of My Rides (`/my-rides`): the profile card and the Upcoming and Past ride lists.
 * #120 adds the MyRidesPage page object (path + heading) for availability tests; this class only covers
 * the ride lists, so the two files can live side by side.
 */
export class MyRidesLists {
  readonly page: Page;

  readonly passToggle: Locator;

  readonly profile: Locator;

  readonly upcoming: Locator;

  readonly past: Locator;

  constructor(page: Page) {
    this.page = page;
    // by role, so the hidden copy Next.js streams in before swapping it into place never matches
    this.passToggle = page.getByRole('main').locator('summary').filter({ hasText: 'Rider pass' });
    this.profile = page.getByRole('article', { name: 'Rider Pass' });
    this.upcoming = page.getByRole('region', { name: 'Upcoming rides' });
    this.past = page.getByRole('region', { name: 'Past rides' });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${BASE_URL}/my-rides`);
    await expect(this.page.getByRole('heading', { name: 'Upcoming rides' })).toBeVisible({ timeout: 10000 });
  }

  /** Ride rows in a list whose text contains `text`, for example a route like "Kapolei → UH Mānoa". */
  rows(list: Locator, text: string): Locator {
    return list.getByTestId('my-ride').filter({ hasText: text });
  }

  /** The row for one ride in a list, by its "Ride #id" code. */
  rowById(list: Locator, rideId: number): Locator {
    return list.getByTestId('my-ride').filter({ hasText: new RegExp(`Ride #${rideId}(?!\\d)`) });
  }

  upcomingRide(ridePath: string): Locator {
    return this.upcoming.getByTestId('my-ride').filter({
      has: this.page.getByRole('link', { name: /^Details for / }).and(this.page.locator(`[href="${ridePath}"]`)),
    });
  }

  /** The Cancel button on a pending seat request in Upcoming rides. */
  cancelButton(route: string): Locator {
    return this.upcoming.getByRole('button', { name: new RegExp(`^Cancel request for ${route}`) });
  }
}
