import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

type AdminSection = 'Overview' | 'Users' | 'Rides' | 'Reports' | 'Ratings' | 'Semester prizes';

/** Admin console (`/admin`), admins only. */
export class AdminPage extends BasePage {
  readonly path = '/admin';

  heading(): Locator {
    return this.page.getByRole('heading', { level: 1, name: 'Overview', exact: true });
  }

  navigationLink(): Locator {
    return this.navbar().getByRole('link', { name: 'Admin', exact: true });
  }

  section(name: AdminSection): Locator {
    return this.page.getByRole('navigation', { name: 'Admin sections' }).getByRole('button', { name, exact: true });
  }

  /** Opens a section and waits for its heading. */
  async open(name: AdminSection): Promise<void> {
    await this.section(name).click();
    await this.page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
  }

  table(name: 'Users' | 'Rides' | 'Reports' | 'Ratings'): Locator {
    return this.page.getByRole('table', { name, exact: true });
  }

  /** Narrows the open section with its search box (searches the inspector details too). */
  async search(text: string): Promise<void> {
    await this.page.getByRole('searchbox').fill(text);
  }

  /** Searches for text and opens the one matching row in the inspector. */
  async inspect(text: string): Promise<void> {
    await this.search(text);
    await this.page.getByRole('main').getByRole('table').getByRole('row').nth(1).getByRole('button').click();
  }

  inspector(): Locator {
    return this.page.locator('#admin-inspector');
  }

  inspectorButton(action: 'Resolve' | 'Dismiss'): Locator {
    return this.inspector().getByRole('button', { name: action, exact: true });
  }

  documentWidth(): Promise<number> {
    return this.page.evaluate(() => document.documentElement.scrollWidth);
  }
}
