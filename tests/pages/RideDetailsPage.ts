import type { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** Ride Details page (`/rides/[id]`). Pass the ride id; the seed data starts at 1. */
export class RideDetailsPage extends BasePage {
  readonly path: string;

  constructor(page: Page, rideId: number | string = 1) {
    super(page);
    this.path = `/rides/${rideId}`;
  }

  /** The route title, e.g. "Kapolei to UH Mānoa" (#229). */
  heading(): Locator {
    return this.page.getByRole('main').getByRole('heading', { level: 1, name: / to / });
  }

  /** Scoped to main: React streams the page into a hidden copy first, which also matches. */
  rideCode(): Locator {
    return this.page.getByRole('main').getByTestId('ride-code');
  }

  suggestedGasSplit(): Locator {
    return this.page.getByRole('main').getByTestId('gas-split');
  }

  /** Opens the "Ride details" fold (car, seats, note, riders). */
  async openDetails(): Promise<void> {
    await this.page.getByRole('main').getByText('Ride details', { exact: true }).click();
  }

  /** One row in the "Ride details" fold, e.g. detail('Car'). */
  detail(name: string): Locator {
    return this.page.getByRole('main').locator('dl > div').filter({ has: this.page.getByText(name, { exact: true }) }).locator('dd');
  }

  /** The "Bigger map" / "Smaller map" toggle over the route map (#229). */
  mapSizeButton(): Locator {
    return this.page.getByRole('main').getByRole('button', { name: /(Bigger|Smaller) map/ });
  }

  driverProfile(): Locator {
    return this.page.getByRole('main').getByTestId('ride-driver').getByRole('button', { name: /^View .+'s profile$/ });
  }

  ratingBadges(driver: string): Locator {
    return this.page.getByTestId('ride-driver').filter({ hasText: driver }).getByTestId('rating-badge');
  }

  currentPath(): string {
    return new URL(this.page.url()).pathname;
  }

  notes(text: string): Locator {
    return this.page.getByRole('main').getByText(text, { exact: true });
  }

  async requestSeat(): Promise<void> {
    await this.navbar().waitFor();
    await this.page.getByRole('button', { name: 'Request Seat', exact: true }).click();
  }

  requestStatus(): Locator {
    return this.page.getByText('Requested. Waiting for the driver.', { exact: true });
  }
}
