import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { DrivePage } from './pages';

// #191: look-alike rides have their own codes, and nobody gets double-booked within an hour.
// Test setup writes the starting rides; the rules under test run through the app.

const PASSWORD = 'changeme';
const inHours = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);
// "YYYY-MM-DDTHH:MM" in Hawaii time, for the datetime-local box on Offer a Ride
const hstInput = (date: Date) => new Date(date.getTime() - 10 * 60 * 60 * 1000).toISOString().slice(0, 16);

async function makeUser(first: string, project: string) {
  return prisma.user.create({
    data: {
      email: `pw-ov-${first.toLowerCase()}-${project}-${randomUUID().slice(0, 6)}@hawaii.edu`,
      password: await hash(PASSWORD, 10),
      firstName: first,
      lastName: 'Overlap',
    },
  });
}

test('a driver cannot post two rides within an hour of each other', async ({ getUserPage }, testInfo) => {
  const driver = await makeUser('Dora', testInfo.project.name);
  const first = await prisma.ride.create({
    data: { driverId: driver.id, origin: 'kailua', destination: 'manoa-campus', seats: 3, departureTime: inHours(48) },
  });
  try {
    const drive = new DrivePage(await getUserPage(driver.email, PASSWORD));
    await drive.goto();
    await drive.postRide({ from: 'Kailua', to: 'UH Mānoa', when: hstInput(inHours(48.5)), seats: 3, notes: `overlap ${randomUUID()}` });
    // the real message reaches the user (not a hidden production error)
    await expect(drive.page.getByText(`You already have Ride #${first.id}`)).toBeVisible();
    expect(await prisma.ride.count({ where: { driverId: driver.id } })).toBe(1);
  } finally {
    await prisma.user.delete({ where: { id: driver.id } });
  }
});

test('the first driver to accept wins, and the rider’s backup request is cancelled', async ({ getUserPage }, testInfo) => {
  const [driverA, driverB, driverC, rider] = await Promise.all(
    ['Ana', 'Bo', 'Cal', 'Rue'].map((name) => makeUser(name, testInfo.project.name)),
  );
  // three look-alike rides: same areas, same time, same seats; only the driver differs
  const same = { origin: 'kaimuki', destination: 'manoa-campus', seats: 2, departureTime: inHours(30) };
  const rideA = await prisma.ride.create({ data: { ...same, driverId: driverA.id, notes: `A ${randomUUID()}`, requests: { create: { riderId: rider.id } } } });
  const rideB = await prisma.ride.create({ data: { ...same, driverId: driverB.id, requests: { create: { riderId: rider.id } } } });
  const rideC = await prisma.ride.create({ data: { ...same, driverId: driverC.id } });
  try {
    const drive = new DrivePage(await getUserPage(driverA.email, PASSWORD));
    await drive.goto();
    await drive.showPostedRides();
    await expect(drive.postedRide(rideA.notes)).toContainText(`Ride #${rideA.id}`);
    await drive.accept(rideA.notes, 'Rue O.');
    await expect.poll(async () => (await prisma.rideRequest.findFirstOrThrow({ where: { rideId: rideA.id } })).status).toBe('ACCEPTED');
    expect((await prisma.rideRequest.findFirstOrThrow({ where: { rideId: rideB.id } })).status).toBe('CANCELLED');

    // with a seat already, the rider can't grab a third look-alike ride
    const riderPage = await getUserPage(rider.email, PASSWORD);
    await riderPage.goto(`/rides/${rideC.id}`);
    await expect(riderPage.getByRole('main').getByTestId('ride-code')).toHaveText(`Ride #${rideC.id}`);
    await riderPage.getByRole('button', { name: 'Request Seat', exact: true }).click();
    await expect(riderPage.getByText(`You already have a seat on Ride #${rideA.id} around that time.`)).toBeVisible();
    expect(await prisma.rideRequest.count({ where: { rideId: rideC.id } })).toBe(0);
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [driverA.id, driverB.id, driverC.id, rider.id] } } });
  }
});
