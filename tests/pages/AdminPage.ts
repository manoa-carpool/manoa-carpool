import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

type AdminTab = 'Users' | 'Reports' | 'Ratings';

/** Admin page (`/admin`), admins only. */
export class AdminPage extends BasePage {
  readonly path = '/admin';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Users', exact: true });
  }

  navigationLink(): Locator {
    return this.navbar().getByRole('link', { name: 'Admin', exact: true });
  }

  tablist(): Locator {
    return this.page.getByRole('tablist');
  }

  tab(name: AdminTab): Locator {
    return this.tablist().getByRole('tab', { name, exact: true });
  }

  panel(name: AdminTab): Locator {
    return this.page.getByRole('tabpanel', { name, exact: true });
  }

  reportsContent(): Locator {
    const panel = this.panel('Reports');
    return panel.getByRole('columnheader', { name: 'Reporter', exact: true })
      .or(panel.getByText('No reports yet.', { exact: true }));
  }

  ratingsContent(): Locator {
    const panel = this.panel('Ratings');
    return panel.getByRole('columnheader', { name: 'Rated user', exact: true })
      .or(panel.getByText('No ratings yet.', { exact: true }));
  }

  reportRow(details: string): Locator {
    const panel = this.panel('Reports');
    return panel.getByRole('row').filter({ has: this.page.getByRole('cell', { name: details, exact: true }) });
  }

  reportButton(details: string, action: 'Resolve' | 'Dismiss'): Locator {
    return this.reportRow(details).getByRole('button', { name: action, exact: true });
  }

  reportStatus(details: string): Locator {
    return this.reportRow(details).locator('.badge');
  }

  ratingRow(comment: string): Locator {
    const panel = this.panel('Ratings');
    return panel.getByRole('row').filter({ has: this.page.getByRole('cell', { name: comment, exact: true }) });
  }

  documentWidth(): Promise<number> {
    return this.page.evaluate(() => document.documentElement.scrollWidth);
  }
}
