import { expect, type Locator } from '@playwright/test';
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

/** Drive (Offer a Ride) page (`/drive`): three steps (route, time and seats, notes and review) and a
 * "Your rides" view with the driver's posted rides (#229). */
export class DrivePage extends BasePage {
  readonly path = '/drive';

  heading(): Locator {
    return this.page.getByRole('main').getByRole('heading', {
      level: 1,
      name: /^(Where are you driving\?|When, and how many seats\?|Confirm your ride|Your rides)$/,
    });
  }

  /** Switch to the list of rides this driver posted. */
  async showPostedRides(): Promise<void> {
    await this.page.getByRole('button', { name: /^Your rides/ }).click();
    await this.page.getByRole('main').getByRole('heading', { level: 1, name: 'Your rides' }).waitFor();
  }

  /** One posted ride under Your rides, found by its "Ride #N" link. */
  postedRideById(rideId: number): Locator {
    return this.page.getByRole('main').getByTestId('posted-ride')
      .filter({ has: this.page.getByRole('link', { name: `Ride #${rideId}`, exact: true }) });
  }

  /** Back to the Offer a Ride steps. */
  async openClassTimes(): Promise<void> {
    const summary = this.page.locator('summary').filter({ hasText: 'Use a class time' });
    await expect(summary).toBeVisible();
    if (!await this.page.getByRole('group', { name: 'Class days' }).isVisible()) await summary.click();
  }

  async showOfferForm(): Promise<void> {
    await this.page.getByRole('group', { name: 'Drive' }).getByRole('button', { name: 'Offer a ride' }).click();
    await this.page.getByRole('main').getByRole('heading', { level: 1, name: 'Where are you driving?' }).waitFor();
  }

  private next(): Locator {
    return this.page.getByRole('button', { name: 'Next', exact: true });
  }

  map(): Locator {
    return this.page.getByRole('region', { name: 'Ride pin map' }).locator('.leaflet-container');
  }

  async checkRouteLocked(): Promise<void> {
    const map = this.map();
    await expect(map).toBeVisible();
    const pins = map.locator('[title="Your pickup"], [title="Your drop-off"]');
    await expect(pins).toHaveCount(2);
    await expect(map.locator('.leaflet-marker-draggable')).toHaveCount(0);
    await map.click({ position: { x: 100, y: 120 } });
  }

  async tapMapFromCenter(x: number, y: number): Promise<void> {
    const map = this.map();
    const size = await map.boundingBox();
    if (!size) throw new Error('Ride pin map is missing.');
    await map.tap({ position: { x: size.width / 2 + x, y: size.height / 2 + y } });
  }

  /** Fill in all three Offer a Ride steps without posting. */
  async fillRideForm(ride: RideInput): Promise<void> {
    await this.page.getByLabel('From', { exact: true }).selectOption({ label: ride.from });
    await this.page.getByLabel('Destination', { exact: true }).selectOption({ label: ride.to });
    await this.fillRideDetails(ride);
  }

  /** From the route step (route already chosen): fill the time and seats step, then the notes step.
   * If the time or seats break a rule, the form stays on that step with the error showing. */
  async fillRideDetails(ride: Omit<RideInput, 'from' | 'to'>): Promise<void> {
    const departure = this.page.getByLabel('Departure date and time');
    await this.next().click();
    await departure.fill(ride.when);
    await this.page.getByLabel('Open Seats').fill(String(ride.seats));
    await this.next().click();
    const notes = this.page.getByLabel('Notes (optional)');
    const stepError = this.page.getByRole('main').locator('.invalid-feedback:visible');
    await expect(notes.or(stepError).first()).toBeVisible();
    if (ride.notes && await notes.isVisible()) await notes.fill(ride.notes);
  }

  /** Fill in the Post a Ride form and submit it. */
  async postRide(ride: RideInput): Promise<void> {
    await this.fillRideForm(ride);
    await this.submitRide();
  }

  /** Posts the ride from the last step. Does nothing if an earlier step stopped with an error. */
  async submitRide(): Promise<void> {
    const post = this.page.getByRole('button', { name: 'Post Ride' });
    if (await post.isVisible()) await post.click();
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
