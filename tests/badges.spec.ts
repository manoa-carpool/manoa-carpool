import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { LeaderboardPage, ProfilePage } from './pages';

test('confirmed rides earn pins and shared ranks expire when the driver drops', async ({ getUserPage }) => {
  const email = `badge-${randomUUID()}@hawaii.edu`;
  const password = 'Badge-pin test password';
  const driver = await prisma.user.create({
    data: { email, password: await bcrypt.hash(password, 4), firstName: 'Badge Tester', points: 55 },
  });

  try {
    const riders = await prisma.user.findMany({
      where: { email: { in: ['mia@foo.com', 'noah@foo.com'] } },
      select: { id: true },
    });
    const rides = await Promise.all(Array.from({ length: 5 }, (_, index) => prisma.ride.create({
      data: {
        driverId: driver.id,
        origin: 'pearl-city',
        destination: 'manoa-campus',
        departureTime: new Date(Date.UTC(2025, 9, 1 + index)),
        seats: 2,
        status: 'COMPLETED',
        requests: {
          create: riders.map(({ id }) => ({
            riderId: id, status: 'ACCEPTED', driverConfirmed: true, riderConfirmed: false,
          })),
        },
      },
    })));

    const page = await getUserPage(email, password);
    await page.setViewportSize({ width: 390, height: 844 });
    const profile = new ProfilePage(page);
    await profile.goto();
    await expect(profile.badgePin('First Ride')).toHaveCount(0);
    await profile.hasNoSideScroll();

    await prisma.rideRequest.updateMany({
      where: { rideId: { in: rides.slice(0, 4).map(({ id }) => id) } },
      data: { riderConfirmed: true },
    });
    await page.reload();
    await expect(profile.badgePin('First Ride')).toBeVisible();
    await expect(profile.badgePin('Five Rides')).toHaveCount(0);

    await prisma.rideRequest.updateMany({ where: { rideId: rides[4].id }, data: { riderConfirmed: true } });
    await page.reload();
    await expect(profile.badgePin('Five Rides')).toBeVisible();
    await profile.badgePin('Five Rides').check();

    // Lose eligibility after rendering the picker. The server must reject the stale submission.
    await prisma.rideRequest.updateMany({ where: { rideId: rides[4].id }, data: { riderConfirmed: false } });
    await profile.savePins();
    await expect(page.getByRole('status').filter({ hasText: 'You can only pin badges' })).toBeVisible();
    await page.reload();

    const rank = '2nd · All time';
    await profile.badgePin('First Ride').check();
    await profile.badgePin(rank).check();
    await profile.savePins();
    await expect(page.getByRole('status').filter({ hasText: 'Badge pins saved.' })).toBeVisible();
    await page.reload();
    await expect(profile.badgePin('First Ride')).toBeChecked();
    await expect(profile.badgePin(rank)).toBeChecked();

    const viewer = await getUserPage('john@foo.com', 'changeme');
    await viewer.setViewportSize({ width: 390, height: 844 });
    const leaderboard = new LeaderboardPage(viewer);
    await leaderboard.goto();
    await expect(leaderboard.driver('Badge Tester')).toContainText('Tied');
    await expect(leaderboard.driver('Badge Tester')).toContainText(rank);
    await leaderboard.driver('Badge Tester').click();
    const pins = leaderboard.driverCard().getByRole('list', { name: 'Pinned badges' });
    await expect(pins).toContainText('First Ride');
    await expect(pins).toContainText(rank);
    await leaderboard.hasNoSideScroll();

    await prisma.user.update({ where: { id: driver.id }, data: { points: 1 } });
    await viewer.reload();
    await leaderboard.driver('Badge Tester').click();
    await expect(pins).toContainText('First Ride');
    await expect(pins).not.toContainText(rank);
  } finally {
    await prisma.user.delete({ where: { id: driver.id } });
  }
});
