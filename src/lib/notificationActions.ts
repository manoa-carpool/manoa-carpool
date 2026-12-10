'use server';

import { toResult } from '@/lib/actionResult';
import { auth } from './auth';
import { prisma } from './prisma';

// The navbar bell (#193): the latest notifications and how many are unread.

export type BellItem = { id: number; kind: string; text: string; href: string; read: boolean; createdAt: string };

async function me() {
  const email = (await auth())?.user?.email;
  if (!email) return null;
  return prisma.user.findUnique({ where: { email }, select: { id: true } });
}

async function getMyNotificationsAction(): Promise<{ unread: number; items: BellItem[] }> {
  const user = await me();
  if (!user) return { unread: 0, items: [] };
  const [unread, rows] = await Promise.all([
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 15 }),
  ]);
  return {
    unread,
    items: rows.map((row) => ({ id: row.id, kind: row.kind, text: row.text, href: row.href, read: Boolean(row.readAt), createdAt: row.createdAt.toISOString() })),
  };
}

async function markNotificationsReadAction(): Promise<void> {
  const user = await me();
  if (!user) return;
  await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
}

export async function getMyNotifications(...args: Parameters<typeof getMyNotificationsAction>) {
  return toResult(() => getMyNotificationsAction(...args));
}
export async function markNotificationsRead(...args: Parameters<typeof markNotificationsReadAction>) {
  return toResult(() => markNotificationsReadAction(...args));
}
