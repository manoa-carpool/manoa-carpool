import { randomUUID } from 'node:crypto';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { AdminPage, LandingPage } from './pages';

const adminEmail = 'admin@foo.com';
const raterEmail = 'mia@foo.com';
const rateeEmail = 'leilani@foo.com';

test.slow();
test('an admin can open the admin page', async ({ getUserPage }) => {
  const page = await getUserPage(adminEmail, 'changeme');
  const landing = new LandingPage(page);
  const admin = new AdminPage(page);

  await landing.goto();
  await landing.isSignedInAs(adminEmail);
  await admin.navigationLink().click();
  await admin.isDisplayed();

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(admin.tab('Users')).toHaveAttribute('aria-selected', 'true');
  await expect(admin.panel('Users')).toBeVisible();

  await admin.tab('Reports').click();
  await expect(admin.reportsContent()).toBeVisible();
  expect(await admin.documentWidth()).toBeLessThanOrEqual(375);

  await admin.tab('Ratings').click();
  await expect(admin.ratingsContent()).toBeVisible();
  expect(await admin.documentWidth()).toBeLessThanOrEqual(375);
});

for (const { action, status, badge } of [
  { action: 'Resolve', status: 'RESOLVED', badge: 'Resolved' },
  { action: 'Dismiss', status: 'DISMISSED', badge: 'Dismissed' },
] as const) {
  test(`an admin can ${action.toLowerCase()} an open report`, async ({ getUserPage }, testInfo) => {
    const details = `${action} report ${testInfo.project.name} ${Date.now()} ${randomUUID()}`;
    const report = await prisma.report.create({
      data: {
        reporter: { connect: { email: raterEmail } },
        reportedUser: { connect: { email: rateeEmail } },
        reason: 'No-show',
        details,
        status: 'OPEN',
      },
    });

    try {
      const admin = new AdminPage(await getUserPage(adminEmail, 'changeme'));
      await admin.goto();
      await admin.tab('Reports').click();
      await expect(admin.reportStatus(details)).toHaveText('Open');
      await admin.reportButton(details, action).click();
      await expect(admin.reportStatus(details)).toHaveText(badge);
      await expect(admin.reportButton(details, 'Resolve')).toHaveCount(0);
      await expect(admin.reportButton(details, 'Dismiss')).toHaveCount(0);

      const saved = await prisma.report.findUniqueOrThrow({ where: { id: report.id } });
      expect(saved.status).toBe(status);
    } finally {
      await prisma.report.delete({ where: { id: report.id } });
    }
  });
}

test('the Ratings panel shows the rated user and keeps the rater anonymous', async ({ getUserPage }, testInfo) => {
  const comment = `Admin rating ${testInfo.project.name} ${Date.now()} ${randomUUID()}`;
  // Each run owns its ride and rating, so the unique rating key is safe across workers.
  const ride = await prisma.ride.create({
    data: {
      driver: { connect: { email: rateeEmail } },
      origin: 'kaneohe',
      destination: 'manoa-campus',
      departureTime: new Date(Date.now() - 86_400_000),
      seats: 1,
      status: 'COMPLETED',
      requests: {
        create: {
          rider: { connect: { email: raterEmail } },
          status: 'ACCEPTED',
          driverConfirmed: true,
          riderConfirmed: true,
        },
      },
      ratings: {
        create: {
          rater: { connect: { email: raterEmail } },
          ratee: { connect: { email: rateeEmail } },
          score: 5,
          comment,
        },
      },
    },
  });

  try {
    const admin = new AdminPage(await getUserPage(adminEmail, 'changeme'));
    await admin.goto();
    await admin.tab('Ratings').click();
    await expect(admin.ratingRow(comment)).toContainText(rateeEmail);
    await expect(admin.panel('Ratings')).not.toContainText(raterEmail);
  } finally {
    // Deleting this fixture ride also removes its request and rating.
    await prisma.ride.delete({ where: { id: ride.id } });
  }
});
