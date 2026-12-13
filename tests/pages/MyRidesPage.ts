import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** My Rides page (`/my-rides`). */
export class MyRidesPage extends BasePage {
  readonly path = '/my-rides';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'My rides', level: 1 });
  }
}
