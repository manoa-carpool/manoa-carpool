import type { Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** What a driver enters in the Post a Ride form. `from`/`to` are area names from src/lib/areas.ts,
 * `when` is a datetime-local value (`YYYY-MM-DDTHH:MM`). */
export type RideInput = {
  from: string;
  to: string;
  when: string;
  seats: number;
  notes?: string;
};

/** Drive (Offer a Ride) page (`/drive`). */
export class DrivePage extends BasePage {
  readonly path = '/drive';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Drive', exact: true });
  }

  /** Fill in the Post a Ride form without submitting it. */
  async fillRideForm(ride: RideInput): Promise<void> {
    await this.page.getByLabel('From').selectOption({ label: ride.from });
    await this.page.getByLabel('Destination').selectOption({ label: ride.to });
    await this.page.getByLabel('Departure date and time').fill(ride.when);
    await this.page.getByLabel('Open Seats').fill(String(ride.seats));
    if (ride.notes) await this.page.getByLabel('Notes (optional)').fill(ride.notes);
  }

  /** Fill in the Post a Ride form and submit it. */
  async postRide(ride: RideInput): Promise<void> {
    await this.fillRideForm(ride);
    await this.page.getByRole('button', { name: 'Post Ride' }).click();
  }

  /** The SweetAlert title shown after a ride is posted. */
  statusMessage(): Locator {
    return this.page.locator('.swal2-title');
  }

  /** One ride card in "Your Posted Rides", found by its (unique) notes text. */
  postedRide(notes: string): Locator {
    return this.page.locator('.card .card').filter({ hasText: notes });
  }

  requestRatingBadges(rideNotes: string, rider: string): Locator {
    return this.postedRide(rideNotes).getByTestId('seat-request').filter({ hasText: rider }).getByTestId('rating-badge');
  }
}
