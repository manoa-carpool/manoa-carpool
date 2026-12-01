import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** My Rides page (`/my-rides`). It has no h1 yet, so the Upcoming rides heading identifies it. */
export class MyRidesPage extends BasePage {
  readonly path = '/my-rides';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Upcoming rides', exact: true });
  }
}
