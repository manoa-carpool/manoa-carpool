import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Landing page (`/`). */
export class LandingPage extends BasePage {
  readonly path = '/';

  /** Signed out the welcome hero describes the service; signed in, Home greets the user ("Aloha, John"). */
  heading(): Locator {
    return this.page.getByRole('heading', { level: 1, name: /^(Find or share a ride to UH Mānoa|Aloha(, .+)?)$/ });
  }

  watchIntro(): Locator {
    return this.page.getByRole('link', { name: 'Watch intro' });
  }

  steps(): Locator {
    return this.page.getByRole('region', { name: 'How it works' });
  }

  recentRides(): Locator {
    return this.page.getByRole('region', { name: 'Recent rides' });
  }

  people(): Locator {
    return this.page.getByRole('region', { name: /People you.ve ridden with/ });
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
