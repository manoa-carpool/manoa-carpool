import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Sign Up page (`/auth/signup`). */
export class SignUpPage extends BasePage {
  readonly path = '/auth/signup';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Make an account', exact: true });
  }

  /** Fill in the form without submitting it. */
  async fillForm(email: string, password: string, name = { first: 'Test', last: 'Student' }): Promise<void> {
    await this.page.locator('input[name="firstName"]').fill(name.first);
    await this.page.locator('input[name="lastName"]').fill(name.last);
    await this.page.locator('input[name="email"]').fill(email);
    await this.page.locator('input[name="password"]').fill(password);
    await this.page.locator('input[name="confirmPassword"]').fill(password);
  }

  /** Register a new account. The app signs the new user in, so this waits for the navbar to show them. */
  async signUp(email: string, password: string): Promise<void> {
    await this.fillForm(email, password);
    await this.page.getByRole('button', { name: 'Register' }).click();
    await this.isSignedInAs(email);
  }
}
