import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Sign In page (`/auth/signin`). */
export class SignInPage extends BasePage {
  readonly path = '/auth/signin';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Sign In', exact: true });
  }

  /** Fill in the form and submit it. Waits for the navbar to show the signed-in account. */
  async signIn(email: string, password: string): Promise<void> {
    await this.page.locator('input[name="email"]').fill(email);
    await this.page.locator('input[name="password"]').fill(password);
    await this.page.getByRole('button', { name: /sign[ -]?in/i }).click();
    await this.isSignedInAs(email);
  }
}
