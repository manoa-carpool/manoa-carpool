import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Drive (Offer a Ride) page (`/drive`). */
export class DrivePage extends BasePage {
  readonly path = '/drive';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Drive', exact: true });
  }
}
