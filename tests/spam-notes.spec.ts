import { test, expect } from './auth-utils';
import { DrivePage } from './pages';
import { makeTestUser, removeTestUser } from './test-users';
import { prisma } from '../src/lib/prisma';

// #206: a ride note that is one phrase pasted over and over is rejected with a clear message,
// and no ride is saved.
test('a spammy ride note is rejected', async ({ getUserPage }, testInfo) => {
  const driver = await makeTestUser('Spam', testInfo.project.name);
  const drivePage = new DrivePage(await getUserPage(driver.email, 'changeme'));
  try {
    await drivePage.goto();
    await drivePage.isDisplayed();
    const day = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await drivePage.postRide({ from: 'Kailua', to: 'UH Mānoa', when: `${day}T08:30`, seats: 2, notes: 'free ride '.repeat(12) });

    await expect(drivePage.notesError()).toHaveText('This looks like repeated text. Please write a short note.');
    await expect(drivePage.statusMessage()).toHaveCount(0);
    expect(await prisma.ride.count({ where: { driverId: driver.id } })).toBe(0);
  } finally {
    await removeTestUser(driver.id);
  }
});
