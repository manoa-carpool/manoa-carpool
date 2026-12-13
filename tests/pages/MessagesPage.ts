import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export class MessagesPage extends BasePage {
  readonly path = '/messages';

  constructor(page: Page) {
    super(page);
  }

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Messages', exact: true });
  }

  async hasMessageNavigation(): Promise<void> {
    if ((this.page.viewportSize()?.width ?? 1024) <= 767) {
      await this.page.locator('#login-dropdown').click();
      await expect(this.page.locator('#login-dropdown-messages')).toBeVisible();
    } else {
      await expect(this.page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /Messages/ }))
        .toBeVisible();
    }
  }
}
