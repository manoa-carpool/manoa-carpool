import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

export class NotFoundPage extends BasePage {
  readonly path = '/this-page-does-not-exist';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Page not found', exact: true });
  }
}
