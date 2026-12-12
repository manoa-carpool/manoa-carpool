import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Landing page (`/`). */
export class LandingPage extends BasePage {
  readonly path = '/';

  /** Signed out the welcome hero says "Manoa Carpool"; signed in, Home greets the user ("Aloha, John"). */
  heading(): Locator {
    return this.page.getByRole('heading', { level: 1, name: /^(Manoa Carpool|Aloha(, .+)?)$/ });
  }

  nextRide(): Locator {
    return this.page.getByRole('main').getByRole('region', { name: 'Next ride' });
  }

  riderPass(): Locator {
    return this.page.getByRole('main').getByTestId('my-profile');
  }

  topAreasCard(): Locator {
    return this.page.getByRole('region', { name: 'Top Areas This Semester' });
  }
}
