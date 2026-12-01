import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Admin page (`/admin`), admins only. */
export class AdminPage extends BasePage {
  readonly path = '/admin';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Users', exact: true });
  }
}
