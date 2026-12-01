import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Find a Ride page (`/rides`). */
export class FindRidePage extends BasePage {
  readonly path = '/rides';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Find a Ride', exact: true });
  }

  /** The list of open rides. */
  availableRides(): Locator {
    return this.page.getByRole('heading', { name: 'Available Rides', exact: true });
  }
}
