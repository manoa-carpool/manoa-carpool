import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { prisma } from '../src/lib/prisma';
import { test, expect } from './auth-utils';
import { ChangePasswordPage } from './pages';
import { makeTestUser, removeTestUser } from './test-users';

// #192: accounts without a name are asked for one; and the password can only change with the right current password.
test('an account without a name is asked to add one', async ({ getUserPage }, testInfo) => {
  const user = await prisma.user.create({
    data: { email: `pw-noname-${testInfo.project.name}-${randomUUID().slice(0, 8)}@hawaii.edu`, password: await hash('changeme', 10) },
  });
  try {
    const page = await getUserPage(user.email, 'changeme');
    await page.goto('/rides');
    const bar = page.getByRole('region', { name: 'Add your name' });
    await bar.getByLabel('First name').fill('Kalani');
    await bar.getByLabel('Last name').fill('Akana');
    await bar.getByRole('button', { name: 'Save name' }).click();
    await expect(bar).toHaveCount(0);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ firstName: 'Kalani', lastName: 'Akana' });
  } finally {
    await removeTestUser(user.id);
  }
});

test('the password only changes with the right current password', async ({ getUserPage }, testInfo) => {
  const user = await makeTestUser('Pass', testInfo.project.name);
  try {
    const page = await getUserPage(user.email, 'changeme');
    const changePage = new ChangePasswordPage(page);
    await changePage.goto();
    await page.locator('input[name="oldpassword"]').fill('wrong-password');
    await page.locator('input[name="password"]').fill('newpass123');
    await page.locator('input[name="confirmPassword"]').fill('newpass123');
    await page.getByRole('button', { name: 'Change' }).click();
    await expect(page.getByText('Your current password is not right.')).toBeVisible();
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(saved.password).toBe(user.password);
  } finally {
    await removeTestUser(user.id);
  }
});
