import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

export type ProfileValues = { firstName: string; lastName: string; homeArea: string };

/** Profile page (`/profile`, #190): the user's pass, a Rider/Driver edit form, and settings. */
export class ProfilePage extends BasePage {
  readonly path = '/profile';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Profile', exact: true });
  }

  pass(): Locator {
    return this.page.getByTestId('profile-pass');
  }

  avatarChoice(name: string): Locator {
    return this.page.getByRole('region', { name: 'Profile avatar' }).getByRole('button', { name, exact: true });
  }

  tab(name: 'Rider profile' | 'Driver profile'): Locator {
    return this.page.getByRole('tab', { name, exact: true });
  }

  /** Fill the rider details and save, then wait for the saved message. */
  async saveProfile(values: ProfileValues): Promise<void> {
    await this.tab('Rider profile').click();
    await this.page.getByLabel('First name').fill(values.firstName);
    await this.page.getByLabel('Last name').fill(values.lastName);
    await this.page.getByLabel('Home area').selectOption({ label: values.homeArea });
    await this.page.getByRole('button', { name: 'Save profile' }).click();
    await expect(this.page.getByRole('status').filter({ hasText: 'Profile saved.' })).toBeVisible();
  }

  badgePin(label: string): Locator {
    return this.page.getByRole('form', { name: 'Edit badge pins' }).getByRole('checkbox', { name: label });
  }

  async savePins(): Promise<void> {
    await this.page.getByRole('button', { name: 'Save pins', exact: true }).click();
  }

  savedCar(description: string): Locator {
    return this.page.getByRole('list', { name: 'Saved cars' }).getByRole('listitem').filter({ hasText: description });
  }

  async addCar(description: string, seats: number): Promise<void> {
    await this.tab('Driver profile').click();
    await this.page.getByLabel('Car description').fill(description);
    await this.page.getByLabel('Seats to offer').fill(String(seats));
    await this.page.getByRole('button', { name: 'Add car', exact: true }).click();
    await expect(this.savedCar(description)).toBeVisible();
  }

  async useCar(description: string): Promise<void> {
    await this.savedCar(description).getByRole('button', { name: 'Use this car' }).click();
    await expect(this.savedCar(description)).toContainText('Active car');
  }

  async editCar(description: string, seats: number): Promise<void> {
    await this.savedCar(description).getByRole('button', { name: 'Edit' }).click();
    await this.page.getByLabel('Seats to offer').fill(String(seats));
    await this.page.getByRole('button', { name: 'Save car' }).click();
    await expect(this.savedCar(description)).toContainText(`${seats} seats`);
  }

  async removeCar(description: string): Promise<void> {
    await this.savedCar(description).getByRole('button', { name: 'Remove' }).click();
    await expect(this.savedCar(description)).toHaveCount(0);
  }
}
