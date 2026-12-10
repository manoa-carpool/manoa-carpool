import type { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** Ride Details page (`/rides/[id]`). Pass the ride id; the seed data starts at 1. */
export class RideDetailsPage extends BasePage {
  readonly path: string;

  constructor(page: Page, rideId: number | string = 1) {
    super(page);
    this.path = `/rides/${rideId}`;
  }

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Ride Details', exact: true });
  }

  ratingBadges(driver: string): Locator {
    return this.page.getByRole('heading', { level: 3 }).filter({ hasText: driver }).getByTestId('rating-badge');
  }

  currentPath(): string {
    return new URL(this.page.url()).pathname;
  }

  notes(text: string): Locator {
    return this.page.getByText(text, { exact: true });
  }

  async requestSeat(): Promise<void> {
    await this.navbar().waitFor();
    await this.page.getByRole('button', { name: 'Request Seat', exact: true }).click();
  }

  requestStatus(): Locator {
    return this.page.getByText('Requested. Waiting for the driver.', { exact: true });
  }
}
