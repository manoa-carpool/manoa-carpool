import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Change Password page (`/auth/change-password`). The navbar's Profile link opens it until a real profile page exists. */
export class ChangePasswordPage extends BasePage {
  readonly path = '/auth/change-password';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Change Password', exact: true });
  }

  /** Fill in the form without submitting it. */
  async fillForm(oldPassword: string, newPassword: string): Promise<void> {
    await this.page.locator('input[name="oldpassword"]').fill(oldPassword);
    await this.page.locator('input[name="password"]').fill(newPassword);
    await this.page.locator('input[name="confirmPassword"]').fill(newPassword);
  }

  /** Change the signed-in user's password and wait for the confirmation dialog. */
  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await this.fillForm(oldPassword, newPassword);
    await this.page.getByRole('button', { name: 'Change', exact: true }).click();
    await expect(this.page.getByRole('dialog')).toContainText('Your password has been changed');
  }
}
