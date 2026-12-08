'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

const SEMESTER = /^(spring|fall)-(20\d{2})$/;

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.email || session.user.role !== 'ADMIN') {
    throw new Error('Only administrators can manage semester awards.');
  }
  // Also check the current database role, not just the session claim.
  const user = await prisma.user.findUnique({ where: { email: session.user.email }, select: { role: true } });
  if (user?.role !== 'ADMIN') throw new Error('Only administrators can manage semester awards.');
}

function parseAward(form: FormData) {
  const semester = String(form.get('semester') ?? '').trim().toLowerCase();
  const place = Number(form.get('place'));
  if (!SEMESTER.test(semester)) throw new Error('Choose a semester such as fall-2026.');
  if (!Number.isInteger(place) || place < 1 || place > 100) throw new Error('Place must be from 1 to 100.');
  return { semester, place };
}

export async function saveSemesterPrize(form: FormData): Promise<void> {
  await requireAdmin();
  const { semester, place } = parseAward(form);
  const description = String(form.get('description') ?? '').trim();
  if (!description || description.length > 500) throw new Error('Prize description must be 1 to 500 characters.');
  await prisma.semesterPrize.upsert({
    where: { semester_place: { semester, place } },
    update: { description },
    create: { semester, place, description },
  });
  revalidatePath('/admin');
  revalidatePath('/leaderboard');
}

export async function saveSemesterWinner(form: FormData): Promise<void> {
  await requireAdmin();
  const { semester, place } = parseAward(form);
  const name = String(form.get('name') ?? '').trim();
  if (!name || name.length > 100) throw new Error('Winner name must be 1 to 100 characters.');
  await prisma.semesterWinner.upsert({
    where: { semester_place: { semester, place } },
    update: { name },
    create: { semester, place, name },
  });
  revalidatePath('/admin');
  revalidatePath('/leaderboard');
}
