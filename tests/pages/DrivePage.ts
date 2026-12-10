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

  map(): Locator {
    return this.page.getByRole('region', { name: 'Ride pin map' }).locator('.leaflet-container');
  }

  async tapMapFromCenter(x: number, y: number): Promise<void> {
    const map = this.map();
    const size = await map.boundingBox();
    if (!size) throw new Error('Ride pin map is missing.');
    await map.tap({ position: { x: size.width / 2 + x, y: size.height / 2 + y } });
  }

  /** Fill in the Post a Ride form without submitting it. */
  async fillRideForm(ride: RideInput): Promise<void> {
    await this.page.getByLabel('From').selectOption({ label: ride.from });
    await this.page.getByLabel('Destination').selectOption({ label: ride.to });
    await this.fillRideDetails(ride);
  }

  async fillRideDetails(ride: Omit<RideInput, 'from' | 'to'>): Promise<void> {
    await this.page.getByLabel('Departure date and time').fill(ride.when);
    await this.page.getByLabel('Open Seats').fill(String(ride.seats));
    if (ride.notes) await this.page.getByLabel('Notes (optional)').fill(ride.notes);
  }

  /** Fill in the Post a Ride form and submit it. */
  async postRide(ride: RideInput): Promise<void> {
    await this.fillRideForm(ride);
    await this.submitRide();
  }

  async submitRide(): Promise<void> {
    await this.page.getByRole('button', { name: 'Post Ride' }).click();
  }

  /** The error shown under the Notes box when the note breaks a rule (#206). */
  notesError(): Locator {
    return this.page.locator('#rideNotes ~ .invalid-feedback');
  }

  /** The SweetAlert title shown after a ride is posted. */
  statusMessage(): Locator {
    return this.page.locator('.swal2-title');
  }

  async dismissStatusMessage(): Promise<void> {
    await this.page.getByRole('button', { name: 'OK', exact: true }).click();
  }

  /** One ride card in "Your Posted Rides", found by its (unique) notes text. */
  postedRide(notes: string): Locator {
    return this.page.getByTestId('posted-ride').filter({ hasText: notes });
  }

  requestRatingBadges(rideNotes: string, rider: string): Locator {
    return this.postedRide(rideNotes).getByTestId('seat-request').filter({ hasText: rider }).getByTestId('rating-badge');
  }

  seatRequest(notes: string, rider: string): Locator {
    return this.postedRide(notes).getByTestId('seat-request').filter({
      has: this.page.getByText(rider, { exact: true }),
    });
  }

  pendingRequest(notes: string, rider: string): Locator {
    return this.seatRequest(notes, rider).getByRole('button', { name: 'Accept', exact: true });
  }

  async accept(notes: string, rider: string): Promise<void> {
    await this.pendingRequest(notes, rider).click();
  }
}
