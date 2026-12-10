'use server';

import { revalidatePath } from 'next/cache';
import { toResult } from './actionResult';
import { auth } from './auth';
import { MAX_BADGE_PINS } from './badgeLabels';
import { getEarnedBadges } from './badges';
import { prisma } from './prisma';

export async function saveBadgePins(pins: unknown) {
  return toResult(async () => {
    const email = (await auth())?.user?.email;
    if (!email) throw new Error('Sign in to save your badge pins.');
    if (!Array.isArray(pins) || pins.length > MAX_BADGE_PINS
      || pins.some((pin) => typeof pin !== 'string') || new Set(pins).size !== pins.length) {
      throw new Error('Choose up to three different badges.');
    }
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    const earned = new Set((await getEarnedBadges(user.id)).map(({ id }) => id));
    if (pins.some((pin) => !earned.has(pin))) {
      throw new Error('You can only pin badges you’ve earned.');
    }
    await prisma.user.update({ where: { id: user.id }, data: { badgePins: pins } });
    revalidatePath('/profile');
  });
}
