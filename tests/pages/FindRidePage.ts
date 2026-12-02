import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Find a Ride page (`/rides`). */
export class FindRidePage extends BasePage {
  readonly path = '/rides';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Find a Ride', exact: true });
  }

  availableRides(): Locator {
    return this.page.getByRole('heading', { name: 'Available Rides', exact: true });
  }

  rideListings(): Locator {
    return this.page.locator('#available-rides').getByRole('article');
  }

  ratingBadges(driver: string): Locator {
    return this.rideListings().filter({ hasText: driver }).getByTestId('rating-badge');
  }

  requestRideLink(driver: string): Locator {
    return this.rideListings().filter({ hasText: driver }).getByRole('link', { name: 'Request Ride', exact: true });
  }

  async search(from: string, to: string): Promise<void> {
    // The navbar appears after client hydration and the session check.
    await this.navbar().waitFor({ state: 'visible' });
    await this.page.getByLabel('Starting location').fill(from);
    await this.page.getByLabel('Destination').fill(to);
    await this.page.getByRole('button', { name: 'Search Rides' }).click();
  }
}
