import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { prisma } from '../src/lib/prisma';

/**
 * A throwaway account for one test (password "changeme"). Ride rules like "no two rides within an
 * hour" (#191) apply per person, so tests that post rides each use their own driver instead of
 * sharing john@foo.com across browsers. Delete it in a finally block with removeTestUser.
 */
export async function makeTestUser(first: string, tag: string) {
  return prisma.user.create({
    data: {
      email: `pw-${first.toLowerCase()}-${tag}-${randomUUID().slice(0, 8)}@hawaii.edu`,
      password: await hash('changeme', 10),
      firstName: first,
      lastName: 'Test',
    },
  });
}

export async function removeTestUser(id: number) {
  await prisma.user.delete({ where: { id } }).catch(() => {});
}
