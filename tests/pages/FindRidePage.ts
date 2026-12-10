import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Find a Ride page (`/rides`). */
export class FindRidePage extends BasePage {
  readonly path = '/rides';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Find a Ride', exact: true });
  }

  availableRides(): Locator {
    return this.page.getByRole('heading', { name: 'Available Rides', exact: true });
  }

  rideListings(): Locator {
    return this.page.locator('#available-rides').getByRole('article');
  }

  ratingBadges(driver: string): Locator {
    return this.rideListings().filter({ hasText: driver }).getByTestId('rating-badge');
  }

  requestRideLink(driver: string): Locator {
    return this.rideListings().filter({ hasText: driver }).getByRole('link', { name: 'Request Ride', exact: true });
  }

  async openRideWithNotes(notes: string, car?: string): Promise<void> {
    const listings = this.rideListings();
    await listings.first().waitFor();
    const count = await listings.count();
    for (let index = 0; index < count; index += 1) {
      const listing = listings.nth(index);
      const details = listing.getByRole('button', { name: 'Details', exact: true });
      await details.click();
      await listing.getByRole('link', { name: 'Full ride page' }).waitFor();
      if (await listing.getByText(notes, { exact: true }).isVisible()) {
        if (car) {
          await expect(listing.getByText(car, { exact: true })).toBeVisible();
          await listing.getByRole('button', { name: /^View .+'s profile$/ }).last().click();
          const dialog = this.page.getByRole('dialog');
          await expect(dialog.getByTestId('profile-card')).toContainText(car);
          await dialog.getByRole('button', { name: 'Close profile' }).click();
        }
        await listing.getByRole('link', { name: 'Full ride page' }).click();
        return;
      }
      await details.click();
    }
    throw new Error(`No visible ride listing has notes "${notes}"`);
  }

  async search(from: string, to: string): Promise<void> {
    // The navbar appears after client hydration and the session check.
    await this.navbar().waitFor({ state: 'visible' });
    await this.page.getByLabel('Starting location').fill(from);
    await this.page.getByLabel('Destination').fill(to);
    await this.page.getByRole('button', { name: 'Search Rides' }).click();
  }

  map(): Locator {
    return this.page.getByTestId('find-ride-map');
  }

  /** Taps the map at a spot given as fractions of its width and height (#188). */
  async tapMap(x: number, y: number): Promise<void> {
    await this.map().locator('.leaflet-container').waitFor();
    await this.map().scrollIntoViewIfNeeded();
    const box = await this.map().boundingBox();
    const viewport = this.page.viewportSize();
    if (!box || !viewport) throw new Error('The Find a Ride map is not visible');
    // the map can be taller than the window, so only tap the part on screen
    const top = Math.max(box.y, 0);
    const bottom = Math.min(box.y + box.height, viewport.height);
    await this.page.mouse.click(box.x + box.width * x, top + (bottom - top) * y);
  }

  pinButton(kind: 'pickup' | 'drop-off'): Locator {
    return this.page.getByRole('group', { name: 'Drop pins on the map' }).getByRole('button', { name: new RegExp(kind, 'i') });
  }

  matchDetails(): Locator {
    return this.page.getByTestId('ride-match');
  }
}
