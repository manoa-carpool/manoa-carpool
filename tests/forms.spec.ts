import { randomUUID } from 'node:crypto';
import { test, expect } from './auth-utils';
import { ChangePasswordPage, DrivePage, FindRidePage, ProfilePage, RideDetailsPage, SignInPage, SignUpPage } from './pages';
import { makeTestUser, removeTestUser } from './test-users';

// M2 (E62) availability tests for submitting forms with valid input.

test('a driver can post a ride and see it in their posted rides', async ({ getUserPage }, testInfo) => {
  // each run gets its own driver: one driver can't post two rides within an hour (#191)
  const driver = await makeTestUser('Poster', testInfo.project.name);
  const drivePage = new DrivePage(await getUserPage(driver.email, 'changeme'));
  try {
    await drivePage.goto();
    await drivePage.isDisplayed();

    // two days from now at 8:30, so the "departure must be in the future" rule always passes
    const day = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const notes = `Playwright test ride ${randomUUID()}`;
    await drivePage.postRide({ from: 'Kailua', to: 'UH Mānoa', when: `${day}T08:30`, seats: 2, notes });

    await expect(drivePage.statusMessage()).toHaveText('Ride posted!');
    await drivePage.page.locator('.swal2-confirm').click();
    const postedRide = drivePage.postedRide(notes);
    await expect(postedRide).toContainText('Kailua → UH Mānoa');
    await expect(postedRide).toContainText('Seats left: 2');
    const profile = new ProfilePage(drivePage.page);
    await profile.goto();
    await profile.addCar('Blue Honda Fit', 3);
    await profile.addCar('Silver Toyota Corolla', 4);
    await profile.useCar('Silver Toyota Corolla');

    const findRide = new FindRidePage(drivePage.page);
    await findRide.goto();
    await findRide.showAllRides();
    await expect(findRide.suggestedGasSplits().first()).toContainText(
      /^Suggested gas split: about \$\d+\.\d{2} per rider \(pay the driver directly, e\.g\. Venmo or cash\)$/,
    );
    await findRide.openRideWithNotes(notes, 'Silver Toyota Corolla');
    // the driver's own ride page leads with the trip card; the car is under Ride details (#229)
    const details = new RideDetailsPage(findRide.page);
    await details.isDisplayed();
    await expect(details.suggestedGasSplit()).toContainText(
      /^Suggested gas split: about \$\d+\.\d{2} per rider \(pay the driver directly, e\.g\. Venmo or cash\)$/,
    );
    await details.openDetails();
    await expect(details.detail('Car')).toHaveText('Silver Toyota Corolla');
  } finally {
    await removeTestUser(driver.id);
  }
});

// M3 (#166, #143): class-time presets pick the next class day, leave early enough to arrive
// before class (trips to campus) or just after class ends (trips from campus), and stay editable.
test('class-time presets select the next class day and save a ride', async ({ getUserPage }, testInfo) => {
  const driver = await makeTestUser('Preset', testInfo.project.name);
  const drivePage = new DrivePage(await getUserPage(driver.email, 'changeme'));
  try {
  await drivePage.goto();
  await drivePage.isDisplayed();
  const { page } = drivePage;
  const departure = page.getByLabel('Departure date and time');
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const checkDay = async (allowedDays: number[], time: string) => {
    const value = await departure.inputValue();
    expect(value.slice(11)).toBe(time);
    expect(allowedDays).toContain(new Date(`${value.slice(0, 10)}T00:00:00Z`).getUTCDay());
    expect(new Date(`${value}:00-10:00`).getTime()).toBeGreaterThan(Date.now());
  };

  // No campus leg yet: no presets, just the date and time box.
  await expect(page.getByRole('group', { name: 'Class-time presets' })).toHaveCount(0);

  // To campus: the ride leaves before class, never at class time.
  // The route is step 1 of Offer a Ride, the time is step 2 (#229).
  const next = page.getByRole('button', { name: 'Next', exact: true });
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await page.getByLabel('From', { exact: true }).selectOption({ label: 'Kailua' });
  await page.getByLabel('Destination', { exact: true }).selectOption({ label: 'UH Mānoa' });
  await next.click();
  await drivePage.openClassTimes();
  if ((page.viewportSize()?.width ?? 0) >= 900) await drivePage.checkRouteLocked();
  for (const pattern of ['Mon/Wed/Fri', 'Tue/Thu']) {
    await page.getByRole('button', { name: pattern, exact: true }).click();
    const allowedDays = pattern === 'Mon/Wed/Fri' ? [1, 3, 5] : [2, 4];
    for (const [label, classTime] of [['9:00 class', '09:00'], ['10:30 class', '10:30'], ['12:00 class', '12:00']]) {
      await page.getByRole('button', { name: label, exact: true }).click();
      const leaves = (await departure.inputValue()).slice(11);
      expect(minutes(leaves)).toBeLessThanOrEqual(minutes(classTime) - 25);
      await checkDay(allowedDays, leaves);
      await expect(page.getByTestId('departure-hint')).toContainText('on campus by');
    }
  }

  // From campus: the ride leaves 15 minutes after class ends.
  await back.click();
  await page.getByLabel('From', { exact: true }).selectOption({ label: 'UH Mānoa' });
  await page.getByLabel('Destination', { exact: true }).selectOption({ label: 'Kailua' });
  await next.click();
  await drivePage.openClassTimes();
  await page.getByRole('button', { name: 'After 3:00', exact: true }).click();
  await checkDay([2, 4], '15:15');

  // Back to campus for the saved ride.
  await back.click();
  await page.getByLabel('From', { exact: true }).selectOption({ label: 'Kailua' });
  await page.getByLabel('Destination', { exact: true }).selectOption({ label: 'UH Mānoa' });
  await next.click();
  await drivePage.openClassTimes();
  const selected = await departure.inputValue();
  await departure.fill(`${selected.slice(0, 10)}T23:45`);
  await expect(departure).toHaveValue(`${selected.slice(0, 10)}T23:45`);
  await page.getByRole('button', { name: '10:30 class', exact: true }).click();
  const savedTime = await departure.inputValue();
  const notes = `Preset ride ${randomUUID()}`;
  await page.getByLabel('Open Seats').fill('2');
  await next.click();
  await page.getByLabel('Notes (optional)').fill(notes);
  await page.getByRole('button', { name: 'Post Ride', exact: true }).click();
  await expect(drivePage.statusMessage()).toHaveText('Ride posted!');
  await page.locator('.swal2-confirm').click();
  const posted = drivePage.postedRide(notes);
  await expect(posted).toContainText('Kailua → UH Mānoa');
  await expect(posted).toContainText(new Date(`${savedTime}:00-10:00`).toLocaleString('en-US', {
    timeZone: 'Pacific/Honolulu', dateStyle: 'medium', timeStyle: 'short',
  }));
  } finally {
    await removeTestUser(driver.id);
  }
});

test('a rider can filter available rides by location', async ({ page }) => {
  const findRidePage = new FindRidePage(page);
  await findRidePage.goto();
  await findRidePage.isDisplayed();
  await findRidePage.showAllRides();

  // open rides from the seed data (config/settings.development.json): Kai drives Kapolei -> UH Mānoa
  const rides = findRidePage.rideListings();
  await expect(rides.filter({ hasText: 'Kai S.' })).toBeVisible();
  // filter through the URL (the same link the home map bubbles use), so the result doesn't depend on typing speed.
  // Other tests post rides too, so check that every result matches instead of an exact count.
  await findRidePage.page.goto('/rides?from=Kapolei&to=UH');
  await expect(rides.filter({ hasNotText: 'Kapolei' })).toHaveCount(0);
  await expect(rides.filter({ hasText: 'Kai S.' })).toBeVisible();
});

test('a new user can sign up, change their password, and sign in with it', async ({ page, browser }) => {
  // Each test uses its own account to keep the seeded credentials available to other tests.
  const email = `playwright-${randomUUID()}@hawaii.edu`;

  const signUpPage = new SignUpPage(page);
  await signUpPage.goto();
  await signUpPage.isDisplayed();
  await signUpPage.signUp(email, 'firstpass1');

  const changePasswordPage = new ChangePasswordPage(page);
  await changePasswordPage.goto();
  await changePasswordPage.isDisplayed();
  await changePasswordPage.changePassword('firstpass1', 'secondpass2');

  // The new password works in a separate, signed-out browser context.
  const context = await browser.newContext();
  try {
    const signInPage = new SignInPage(await context.newPage());
    await signInPage.goto();
    await signInPage.signIn(email, 'secondpass2');
  } finally {
    await context.close();
  }
});

// #190 and #195: rider details and an active car persist on the profile pass.
test('a new user can fill in their profile and see it on their pass', async ({ page }) => {
  const email = `playwright-${randomUUID()}@hawaii.edu`;
  const signUpPage = new SignUpPage(page);
  await signUpPage.goto();
  await signUpPage.signUp(email, 'profilepass1');

  const profilePage = new ProfilePage(page);
  await profilePage.goto();
  await profilePage.isDisplayed();
  await expect(profilePage.pass()).toContainText('UH verified');
  await profilePage.saveProfile({ firstName: 'Kalena', lastName: 'Test', homeArea: 'Kaimukī' });

  await profilePage.addCar('Blue Honda Fit', 3);
  await profilePage.addCar('Silver Toyota Corolla', 4);
  await expect(profilePage.pass()).toContainText('Blue Honda Fit');
  await profilePage.useCar('Silver Toyota Corolla');
  await expect(profilePage.pass()).toContainText('Silver Toyota Corolla');
  await profilePage.editCar('Silver Toyota Corolla', 2);

  await page.reload();
  await expect(profilePage.pass()).toContainText('Kalena Test');
  await expect(profilePage.pass()).toContainText('Home area: Kaimukī');
  await expect(profilePage.pass()).toContainText('Silver Toyota Corolla · 2 seats');
  await expect(profilePage.pass()).toContainText('Driver Pass');
  await profilePage.removeCar('Silver Toyota Corolla');
  await expect(profilePage.pass()).toContainText('Blue Honda Fit');
  await profilePage.removeCar('Blue Honda Fit');
  await expect(profilePage.pass()).toContainText('Rider Pass');
});
