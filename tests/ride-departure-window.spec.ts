import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { DrivePage } from './pages';

// #222: a ride can be posted at most 90 days ahead; the date picker and the form both enforce it.

const PASSWORD = 'changeme';
const hstInput = (date: Date) => new Date(date.getTime() - 10 * 60 * 60 * 1000).toISOString().slice(0, 16);

test('a ride 100 years ahead is rejected and nothing is saved', async ({ getUserPage }, testInfo) => {
  const driver = await prisma.user.create({
    data: {
      email: `pw-window-${testInfo.project.name}-${randomUUID().slice(0, 6)}@hawaii.edu`,
      password: await hash(PASSWORD, 10),
      firstName: 'Wen',
      lastName: 'Window',
    },
  });
  try {
    const drive = new DrivePage(await getUserPage(driver.email, PASSWORD));
    await drive.goto();
    const notes = `window ${randomUUID()}`;
    const farFuture = new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000);
    await drive.postRide({ from: 'Kailua', to: 'UH Mānoa', when: hstInput(farFuture), seats: 2, notes });
    await expect(drive.page.getByText('Departure must be within the next 90 days.')).toBeVisible();
    expect(await prisma.ride.count({ where: { driverId: driver.id } })).toBe(0);
  } finally {
    await prisma.user.delete({ where: { id: driver.id } });
  }
});

test('the departure picker stops at 90 days ahead', async ({ getUserPage }) => {
  const driver = await prisma.user.create({
    data: {
      email: `pw-max-${randomUUID().slice(0, 8)}@hawaii.edu`,
      password: await hash(PASSWORD, 10),
      firstName: 'Max',
      lastName: 'Window',
    },
  });
  try {
    const drive = new DrivePage(await getUserPage(driver.email, PASSWORD));
    await drive.goto();
    const max = await drive.page.getByLabel('Departure date and time').getAttribute('max');
    expect(max).toBe(hstInput(new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)));
  } finally {
    await prisma.user.delete({ where: { id: driver.id } });
  }
});
