import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

export class IntroPage extends BasePage {
  readonly path = '/intro';

  heading(): Locator {
    return this.page.getByRole('heading', { level: 1, name: 'Find a ride to UH Mānoa.' });
  }

  skip(): Locator {
    return this.page.getByRole('button', { name: 'Skip intro' });
  }

  lookAround(): Locator {
    return this.page.getByRole('region', { name: 'Intro' }).getByRole('button', { name: 'Look around' });
  }

  /** Signed-out story: the first sign-up button, in the hero. */
  heroSignUp(): Locator {
    return this.page.getByRole('region', { name: 'Intro' }).getByRole('link', { name: 'Sign up' });
  }

  heroSignIn(): Locator {
    return this.page.getByRole('region', { name: 'Intro' }).getByRole('link', { name: 'Sign in' });
  }

  simpleMode(): Locator {
    return this.page.getByRole('button', { name: 'Simple mode' });
  }

  /** Signed-out story: the last sign-up button, after the reviews. */
  closingSignUp(): Locator {
    return this.page.getByRole('link', { name: 'Sign up with your @hawaii.edu email' });
  }

  /** Signed-out story: scroll to the very end, where the closing sign-up sits. Sections play as they come into view. */
  async scrollToEnd(): Promise<void> {
    // Scroll only once the page's scripts have loaded: a scroll made before hydration is lost.
    await this.page.waitForLoadState('networkidle');
    await this.page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  }
}
