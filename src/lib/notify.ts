// In-app notifications (#193). Plain helpers the server actions call after something happens.
import { randomInt } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { after } from 'next/server';
import { flushEmails } from './email';
import { prisma } from './prisma';

type Db = PrismaClient | Prisma.TransactionClient;
export type Note = { kind: string; text: string; href: string };

/** "Kai S." style name, or the part of the email before @. */
export const personName = (user: { firstName: string; lastName: string; email: string }) => (
  user.firstName ? `${user.firstName}${user.lastName ? ` ${user.lastName.charAt(0)}.` : ''}` : user.email.split('@')[0]
);

/** Sends one notification to each user (skips nobody-to-tell). */
export async function notify(userIds: number[], note: Note, db: Db = prisma): Promise<void> {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await db.notification.createMany({ data: ids.map((userId) => ({ userId, ...note })) });
  scheduleEmails();
}

/**
 * #174: email the new notifications after the response is sent (so nobody waits on email). Inside a
 * transaction this runs after the action finishes, by which time the rows are committed; rows from a
 * rolled-back transaction simply don't exist to be emailed.
 */
export function scheduleEmails() {
  try {
    after(() => flushEmails().catch((error) => console.error('email flush failed', error)));
  } catch {
    // outside a request (scripts, tests): skip
  }
}

/**
 * Chat messages would flood the bell, so an unread chat notice for the same ride is refreshed
 * instead of adding another one.
 */
export async function notifyChat(userIds: number[], note: Note, db: Db = prisma): Promise<void> {
  await Promise.all([...new Set(userIds)].map(async (userId) => {
    const open = await db.notification.findFirst({ where: { userId, kind: note.kind, href: note.href, readAt: null }, select: { id: true } });
    if (open) await db.notification.update({ where: { id: open.id }, data: { text: note.text, createdAt: new Date() } });
    else await db.notification.create({ data: { userId, ...note } });
  }));
}

/** A fresh 4-digit pickup code the rider shows the driver (#158). */
export const newPickupCode = () => String(randomInt(0, 10_000)).padStart(4, '0');
