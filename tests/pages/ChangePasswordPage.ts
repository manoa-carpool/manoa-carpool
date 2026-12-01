import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Change Password page (`/auth/change-password`). The navbar's Profile link opens it until a real profile page exists. */
export class ChangePasswordPage extends BasePage {
  readonly path = '/auth/change-password';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Change Password', exact: true });
  }
}
