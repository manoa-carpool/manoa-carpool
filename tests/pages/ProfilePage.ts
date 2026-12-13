import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

export type ProfileValues = { firstName: string; lastName: string; homeArea: string };
type PublicField = 'avatar' | 'homeArea' | 'pronouns' | 'gender' | 'hobbies' | 'bio';

/** Profile page (`/profile`, #190): the user's pass, name, area and car forms, and settings. */
export class ProfilePage extends BasePage {
  readonly path = '/profile';

  heading(): Locator {
    return this.page.getByRole('heading', { name: 'Profile', exact: true });
  }

  pass(): Locator {
    return this.page.getByTestId('profile-pass');
  }

  async openAvatars(): Promise<void> {
    await this.page.getByRole('main').locator('summary').filter({ hasText: 'Change avatar' }).click();
  }

  avatarChoice(name: string): Locator {
    return this.page.getByRole('main').locator('details').getByRole('button', { name, exact: true });
  }

  /** Fill the rider details and save, then wait for the saved message. */
  async saveProfile(values: ProfileValues): Promise<void> {
    await this.page.getByLabel('First name').fill(values.firstName);
    await this.page.getByLabel('Last name').fill(values.lastName);
    await this.page.getByLabel('Home area', { exact: true }).selectOption({ label: values.homeArea });
    await this.page.getByRole('button', { name: 'Save profile' }).click();
    await expect(this.page.getByRole('status').filter({ hasText: 'Profile saved.' })).toBeVisible();
  }

  async saveDetails(values: {
    homeArea?: string;
    pronouns: string;
    gender: string;
    hobbies: string;
    bio: string;
    publicFields: PublicField[];
  }): Promise<void> {
    if (values.homeArea) await this.page.getByLabel('Home area', { exact: true }).selectOption({ label: values.homeArea });
    await this.page.getByRole('textbox', { name: 'Pronouns', exact: true }).fill(values.pronouns);
    await this.page.getByLabel('Gender').fill(values.gender);
    await this.page.getByLabel('Hobbies').fill(values.hobbies);
    await this.page.getByLabel('Short bio').fill(values.bio);

    const toggles = [
      ['avatar', 'Show profile photo publicly'],
      ['homeArea', 'Show home area publicly'],
      ['pronouns', 'Show pronouns publicly'],
      ['gender', 'Show gender publicly'],
      ['hobbies', 'Show hobbies publicly'],
      ['bio', 'Show bio publicly'],
    ] as const;
    for (const [field, label] of toggles) {
      const checkbox = this.page.getByRole('checkbox', { name: label });
      if (values.publicFields.includes(field)) await checkbox.check();
      else await checkbox.uncheck();
    }

    await this.page.getByRole('button', { name: 'Save profile' }).click();
    await expect(this.page.getByRole('status').filter({ hasText: 'Profile saved.' })).toBeVisible();
  }

  savedCar(description: string): Locator {
    return this.page.getByRole('list', { name: 'Saved cars' }).getByRole('listitem').filter({ hasText: description });
  }

  async addCar(description: string, seats: number): Promise<void> {
    await this.page.getByRole('button', { name: 'Add car', exact: true }).click();
    await this.page.getByLabel('Car description').fill(description);
    await this.page.getByLabel('Seats to offer').fill(String(seats));
    await this.page.getByRole('button', { name: 'Save car' }).click();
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
