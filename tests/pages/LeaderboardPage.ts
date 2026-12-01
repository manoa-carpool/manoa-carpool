import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Leaderboard page (`/leaderboard`). */
export class LeaderboardPage extends BasePage {
  readonly path = '/leaderboard';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Leaderboard', exact: true });
  }
}
