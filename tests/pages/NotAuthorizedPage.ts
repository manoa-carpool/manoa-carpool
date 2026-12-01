import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

export class NotAuthorizedPage extends BasePage {
  readonly path = '/not-authorized';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Not Authorized', exact: true });
  }
}
