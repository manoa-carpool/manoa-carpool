import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Sign Out confirmation page (`/auth/signout`). */
export class SignOutPage extends BasePage {
  readonly path = '/auth/signout';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Do you want to sign out?' });
  }
}
