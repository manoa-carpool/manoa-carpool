import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { withCompetitionRanks } from '../src/lib/badgeLabels';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { LeaderboardPage, ProfilePage } from './pages';

test('tied points share a rank and skip the occupied places', () => {
  const ranked = withCompetitionRanks([65, 65, 55, 25].map((points) => ({ points })), ({ points }) => points);
  expect(ranked.map(({ rank, tied }) => [rank, tied])).toEqual([
    [1, true], [1, true], [3, false], [4, false],
  ]);
});

test('confirmed rides earn pins and public cards hide expired rank pins', async ({ getUserPage }, testInfo) => {
  const email = `badge-${randomUUID()}@hawaii.edu`;
  const password = 'Badge-pin test password';
  const name = `Badge Tester ${testInfo.project.name}`;
  const [driver, riders] = await prisma.$transaction([
    prisma.user.create({ data: { email, password: await bcrypt.hash(password, 4), firstName: name } }),
    prisma.user.createManyAndReturn({
      data: [1, 2].map((number) => ({ email: `${number}-${email}`, password: 'unused-fixture' })),
      select: { id: true },
    }),
  ]);

  try {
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

    await profile.badgePin('First Ride').check();
    await profile.savePins();
    await expect(page.getByRole('status').filter({ hasText: 'Badge pins saved.' })).toBeVisible();
    await expect(profile.pass().getByRole('list', { name: 'Pinned badges' })).toContainText('First Ride');
    await page.reload();
    await expect(profile.badgePin('First Ride')).toBeChecked();

    // An old placement can still be in storage after the user loses their rank.
    await prisma.user.update({
      where: { id: driver.id },
      data: { badgePins: ['first-ride', 'all-time:2'] },
    });
    const viewer = await getUserPage('john@foo.com', 'changeme');
    await viewer.setViewportSize({ width: 390, height: 844 });
    const leaderboard = new LeaderboardPage(viewer);
    await leaderboard.goto();
    await leaderboard.driver(name).click();
    const pins = leaderboard.driverCard().getByRole('list', { name: 'Pinned badges' });
    await expect(pins.getByRole('listitem')).toHaveCount(1);
    await expect(pins).toContainText('First Ride');
    await leaderboard.hasNoSideScroll();
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [driver.id, ...riders.map(({ id }) => id)] } } });
  }
});
