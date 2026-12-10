'use server';

import { revalidatePath } from 'next/cache';
import type { ReportStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.email || session.user.role !== 'ADMIN') {
    throw new Error('Administrator access is required.');
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { role: true },
  });
  if (user?.role !== 'ADMIN') throw new Error('Administrator access is required.');
}

export async function deleteSemesterPrize(id: number) {
  await requireAdmin();
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid prize.');
  await prisma.semesterPrize.deleteMany({ where: { id } });
  revalidatePath('/admin');
  revalidatePath('/leaderboard');
}

export async function changeReportStatus(
  id: number,
  from: ReportStatus,
  to: ReportStatus,
) {
  await requireAdmin();
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid report.');

  const closing = from === 'OPEN' && (to === 'RESOLVED' || to === 'DISMISSED');
  const reopening = to === 'OPEN' && (from === 'RESOLVED' || from === 'DISMISSED');
  if (!closing && !reopening) throw new Error('Invalid report status change.');

  const { count } = await prisma.report.updateMany({
    where: { id, status: from },
    data: { status: to },
  });
  revalidatePath('/admin');
  return count === 1;
}
