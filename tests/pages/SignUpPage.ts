import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Sign Up page (`/auth/signup`). */
export class SignUpPage extends BasePage {
  readonly path = '/auth/signup';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Sign Up', exact: true });
  }
}
