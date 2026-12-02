// TEMPORARY: replace with resolveReport from src/lib/feedbackActions.ts once #140 is merged; then delete this file.
'use server';

import { Role } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function resolveReport(reportId: number, status: 'RESOLVED' | 'DISMISSED') {
  const session = await auth();
  if (session?.user.role !== Role.ADMIN) {
    throw new Error('Only admins can review reports.');
  }

  if (status !== 'RESOLVED' && status !== 'DISMISSED') {
    throw new Error('Invalid report status.');
  }

  if (!Number.isInteger(reportId) || reportId < 1 || reportId > 2_147_483_647) {
    throw new Error('Invalid report ID.');
  }

  const { count } = await prisma.report.updateMany({
    where: { id: reportId, status: 'OPEN' },
    data: { status },
  });
  if (count === 0) {
    throw new Error('This report is no longer open.');
  }

  revalidatePath('/admin');
}
