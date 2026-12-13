'use server';

import type { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { compare, hash } from 'bcrypt';
import { toResult } from '@/lib/actionResult';
import { getArea } from './areas';
import { findPresetAvatar } from './avatars';
import { auth } from './auth';
import { prisma } from './prisma';
import { CarSchema, ProfileSchema, type CarFormValues, type ProfileFormValues } from './validationSchemas';

const cleanName = (value: unknown, label: string) => {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!name) throw new Error(`Enter your ${label}.`);
  if (name.length > 40) throw new Error(`Keep your ${label} under 40 characters.`);
  return name;
};

/**
 * Creates a new user in the database.
 * @param credentials, an object with the following properties: email, password.
 */
async function createUserAction(credentials: { email: string; password: string; firstName?: string; lastName?: string }) {
  // console.log(`createUser data: ${JSON.stringify(credentials, null, 2)}`);
  const email = credentials.email.trim();
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new Error('That email already has an account. Sign in instead.');
  }
  // UH students only (#111): real sign-ups must use a @hawaii.edu email
  if (!/^[^@\s]+@hawaii\.edu$/i.test(credentials.email.trim())) {
    throw new Error('Please sign up with your @hawaii.edu email.');
  }
  // #192: names are required, so drivers and riders can recognize each other
  const firstName = cleanName(credentials.firstName, 'first name');
  const lastName = cleanName(credentials.lastName, 'last name');
  const password = await hash(credentials.password, 10);
  await prisma.user.create({
    data: {
      email: credentials.email.trim(),
      password,
      firstName,
      lastName,
    },
  });
}

/** #192: lets a signed-in user without a name (older accounts) add one. */
async function saveMyNameAction(input: { firstName: string; lastName: string }): Promise<void> {
  const email = (await auth())?.user?.email;
  if (!email) throw new Error('Please sign in again.');
  await prisma.user.update({
    where: { email },
    data: { firstName: cleanName(input.firstName, 'first name'), lastName: cleanName(input.lastName, 'last name') },
  });
}

export async function saveMyName(...args: Parameters<typeof saveMyNameAction>) {
  return toResult(() => saveMyNameAction(...args));
}

/**
 * Changes the password of an existing user in the database.
 * @param credentials, an object with the following properties: email, password.
 */
/**
 * Changes the signed-in user's password. Only for your own account, and only with the right
 * current password (both were missing before: anyone could change anyone's password).
 */
async function changePasswordAction(credentials: { email: string; oldpassword: string; password: string }): Promise<void> {
  const email = (await auth())?.user?.email;
  if (!email || email !== credentials.email) throw new Error('Please sign in again.');
  const user = await prisma.user.findUnique({ where: { email }, select: { password: true } });
  if (!user || !(await compare(String(credentials.oldpassword ?? ''), user.password))) {
    throw new Error('Your current password is not right.');
  }
  if (String(credentials.password ?? '').length < 6) throw new Error('Use at least 6 characters.');
  await prisma.user.update({ where: { email }, data: { password: await hash(credentials.password, 10) } });
}

export async function changePassword(...args: Parameters<typeof changePasswordAction>) {
  return toResult(() => changePasswordAction(...args));
}



export async function createUser(...args: Parameters<typeof createUserAction>) {
  return toResult(() => createUserAction(...args));
}

/**
 * Saves the signed-in user's own profile (#190): name and home area.
 * The email comes from the session, so nobody can edit someone else's profile.
 */
async function updateProfileAction(values: ProfileFormValues): Promise<void> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) throw new Error('Please sign in again.');
  const data = await ProfileSchema.validate(values, { stripUnknown: true });
  if (data.homeArea && !getArea(data.homeArea)) throw new Error('Choose a home area from the list.');
  await prisma.user.update({
    where: { email },
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      homeArea: data.homeArea || null,
      pronouns: data.pronouns || null,
      gender: data.gender || null,
      hobbies: data.hobbies || null,
      bio: data.bio || null,
      avatarPublic: data.avatarPublic,
      homeAreaPublic: data.homeAreaPublic,
      pronounsPublic: data.pronounsPublic,
      genderPublic: data.genderPublic,
      hobbiesPublic: data.hobbiesPublic,
      bioPublic: data.bioPublic,
    },
  });
}

export async function updateProfile(...args: Parameters<typeof updateProfileAction>) {
  return toResult(() => updateProfileAction(...args));
}

export async function setAvatar(key: string) {
  return toResult(async () => {
    const email = (await auth())?.user?.email;
    if (!email) throw new Error('Please sign in again.');
    const preset = findPresetAvatar(key);
    if (!preset) throw new Error('Choose an avatar from the list.');
    await prisma.user.update({ where: { email }, data: { avatar: preset.key } });
  });
}

// Serialize changes for the same owner so setting or replacing the active car cannot race a delete.
async function changeCars(change: (
  tx: Prisma.TransactionClient,
  owner: { id: number; activeCarId: number | null },
) => Promise<void>) {
  return toResult(async () => {
    const email = (await auth())?.user?.email;
    if (!email) throw new Error('Please sign in again.');
    await prisma.$transaction(async (tx) => {
      const [owner] = await tx.$queryRaw<{ id: number; activeCarId: number | null }[]>
        `SELECT "id", "activeCarId" FROM "User" WHERE "email" = ${email} FOR UPDATE`;
      if (!owner) throw new Error('Please sign in again.');
      await change(tx, owner);
    });
    revalidatePath('/profile');
  });
}

export async function addCar(values: CarFormValues) {
  return changeCars(async (tx, owner) => {
    const data = await CarSchema.validate(values, { stripUnknown: true });
    const car = await tx.car.create({ data: { ...data, ownerId: owner.id } });
    if (owner.activeCarId === null) {
      await tx.user.update({ where: { id: owner.id }, data: { activeCarId: car.id } });
    }
  });
}

export async function updateCar(id: number, values: CarFormValues) {
  return changeCars(async (tx, owner) => {
    if (!Number.isInteger(id)) throw new Error('Car not found.');
    const data = await CarSchema.validate(values, { stripUnknown: true });
    const result = await tx.car.updateMany({ where: { id, ownerId: owner.id }, data });
    if (!result.count) throw new Error('Car not found.');
  });
}

export async function removeCar(id: number) {
  return changeCars(async (tx, owner) => {
    if (!Number.isInteger(id)) throw new Error('Car not found.');
    const result = await tx.car.deleteMany({ where: { id, ownerId: owner.id } });
    if (!result.count) throw new Error('Car not found.');
    if (owner.activeCarId === id) {
      const next = await tx.car.findFirst({ where: { ownerId: owner.id }, orderBy: { id: 'asc' } });
      await tx.user.update({ where: { id: owner.id }, data: { activeCarId: next?.id ?? null } });
    }
  });
}

export async function setActiveCar(id: number) {
  return changeCars(async (tx, owner) => {
    const car = await tx.car.findUnique({ where: { id, ownerId: owner.id }, select: { id: true } });
    if (!car) throw new Error('Car not found.');
    await tx.user.update({ where: { id: owner.id }, data: { activeCarId: car.id } });
  });
}
