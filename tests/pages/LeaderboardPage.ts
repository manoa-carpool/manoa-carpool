import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Leaderboard page (`/leaderboard`). */
export class LeaderboardPage extends BasePage {
  readonly path = '/leaderboard';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Leaderboard', exact: true });
  }

  rankings(): Locator {
    return this.page.getByRole('table', { name: 'Driver rankings' });
  }

  async sortDrivers(name: string): Promise<void> {
    await this.page.getByRole('group', { name: 'Sort drivers by' }).getByRole('button', { name, exact: true }).click();
  }

  areasTab(): Locator {
    return this.page.getByRole('tab', { name: 'Areas', exact: true });
  }

  period(): Locator {
    return this.page.getByLabel('Period', { exact: true });
  }

  areaRows(): Locator {
    return this.page.getByRole('table', { name: 'Area rankings' }).locator('tbody tr');
  }
}
