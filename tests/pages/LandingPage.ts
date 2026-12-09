import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Landing page (`/`). */
export class LandingPage extends BasePage {
  readonly path = '/';

  heading(): Locator {
    return this.page.getByRole('heading', { level: 1, name: 'Manoa Carpool' });
  }

  topAreasCard(): Locator {
    return this.page.getByRole('region', { name: 'Top Areas This Semester' });
  }
}
