import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Leaderboard page (`/leaderboard`). */
export class LeaderboardPage extends BasePage {
  readonly path = '/leaderboard';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Leaderboard', exact: true });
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
