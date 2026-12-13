import { RequestStatus } from '@prisma/client';
import { test, expect } from './auth-utils';
import { MyRidesLists } from './pages/MyRidesLists';
import { prisma } from '../src/lib/prisma';

// Sample data from config/settings.development.json (npm run seed):
// noah@foo.com: PENDING request on Kai's upcoming Kapolei → UH Mānoa ride, ACCEPTED seat on Kai's past ride.
// sam@foo.com:  PENDING request on John's upcoming Pearl City → UH Mānoa ride.
// john@foo.com: drives two upcoming rides (Pearl City → UH Mānoa and back).

test('My Rides shows only the signed-in user\'s rides, split into upcoming and past', async ({ getUserPage }) => {
  const page = await getUserPage('noah@foo.com', 'changeme');
  const myRides = new MyRidesLists(page);
  await myRides.goto();

  await expect(myRides.profile).toBeHidden();
  await myRides.passToggle.click();
  await expect(myRides.profile).toBeVisible();
  await expect(myRides.profile).toContainText('Noah Sample');
  await expect(myRides.profile).toContainText('Home area: Kapolei');

  const request = myRides.rows(myRides.upcoming, 'Kapolei → UH Mānoa');
  await expect(request).toHaveCount(1);
  await expect(request).toContainText('With Kai S.');
  await expect(request).toContainText('Requested');
  await expect(myRides.cancelButton('Kapolei → UH Mānoa')).toBeVisible();

  const pastRide = myRides.rows(myRides.past, 'Kapolei → UH Mānoa');
  await expect(pastRide).toHaveCount(1);
  await expect(pastRide.getByRole('button', { name: 'Rate driver' })).toBeVisible();

  // John's upcoming drives and Sam's request belong to other users, so Noah never sees them.
  // (Noah does ride one past Pearl City trip with John: leaderboard sample data from #123.)
  await expect(myRides.rows(myRides.upcoming, 'Pearl City')).toHaveCount(0);
  // Kai's upcoming request, Kai's past ride, and the past Pearl City ride with John
  await expect(page.getByTestId('my-ride')).toHaveCount(3);
});

// Sam also has a past, accepted request on John's earlier ride; only touch the upcoming one.
const upcomingSamRequest = {
  rider: { email: 'sam@foo.com' },
  ride: { driver: { email: 'john@foo.com' }, departureTime: { gt: new Date() } },
};

test.describe('cancelling a seat request', () => {
  // Cancelling changes the shared test database, so run it in one browser only, and put Sam's request
  // back to PENDING first so the test can run again. (Test setup only; the app writes through src/lib.)
  test.beforeEach(async ({ browserName }) => {
    test.skip(browserName !== 'chromium', 'Changes the database; one browser is enough.');
    await prisma.rideRequest.updateMany({
      where: upcomingSamRequest,
      data: { status: RequestStatus.PENDING },
    });
  });

  test('Cancel changes a pending request to Cancelled', async ({ getUserPage }) => {
    const page = await getUserPage('sam@foo.com', 'changeme');
    const myRides = new MyRidesLists(page);
    await myRides.goto();

    const request = myRides.rows(myRides.upcoming, 'Pearl City → UH Mānoa');
    await expect(request).toContainText('Requested');
    await myRides.cancelButton('Pearl City → UH Mānoa').click();

    await expect(request).toContainText('Cancelled', { timeout: 15000 });
    await expect(myRides.cancelButton('Pearl City → UH Mānoa')).toHaveCount(0);

    const saved = await prisma.rideRequest.findFirst({
      where: upcomingSamRequest,
    });
    expect(saved?.status).toBe(RequestStatus.CANCELLED);
  });
});
