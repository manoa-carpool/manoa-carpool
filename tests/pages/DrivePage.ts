import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** What a driver types into the Post a Ride form. `time` is 24-hour `HH:MM`. */
export type RideInput = {
  from: string;
  to: string;
  days: string;
  time: string;
  seats: number;
};

/** Drive (Offer a Ride) page (`/drive`). */
export class DrivePage extends BasePage {
  readonly path = '/drive';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Drive', exact: true });
  }

  /** Fill in the Post a Ride form without submitting it. */
  async fillRideForm(ride: RideInput): Promise<void> {
    await this.page.getByLabel('From').fill(ride.from);
    await this.page.getByLabel('Destination').fill(ride.to);
    await this.page.getByLabel('Days').fill(ride.days);
    await this.page.getByLabel('Leaves at').fill(ride.time);
    await this.page.getByLabel('Open Seats').selectOption(String(ride.seats));
  }

  /** Fill in the Post a Ride form and submit it. */
  async postRide(ride: RideInput): Promise<void> {
    await this.fillRideForm(ride);
    await this.page.getByRole('button', { name: 'Post Ride' }).click();
  }

  /** The message shown after a ride is posted. */
  statusMessage(): Locator {
    return this.page.getByRole('status');
  }

  /** One ride card in "Your Posted Rides" (each ride is a card inside that card). */
  postedRide(from: string, to: string): Locator {
    return this.page.locator('.card .card').filter({
      has: this.page.getByRole('heading', { name: `${from} → ${to}` }),
    });
  }
}
