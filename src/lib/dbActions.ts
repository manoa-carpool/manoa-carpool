'use server';

import { hash } from 'bcrypt';
import { getArea } from './areas';
import { auth } from './auth';
import { prisma } from './prisma';
import { ProfileSchema, type ProfileFormValues } from './validationSchemas';

/**
 * Creates a new user in the database.
 * @param credentials, an object with the following properties: email, password.
 */
export async function createUser(credentials: { email: string; password: string }) {
  // console.log(`createUser data: ${JSON.stringify(credentials, null, 2)}`);
  // UH students only (#111): real sign-ups must use a @hawaii.edu email
  if (!/^[^@\s]+@hawaii\.edu$/i.test(credentials.email.trim())) {
    throw new Error('Please sign up with your @hawaii.edu email.');
  }
  const password = await hash(credentials.password, 10);
  await prisma.user.create({
    data: {
      email: credentials.email,
      password,
    },
  });
}

/**
 * Changes the password of an existing user in the database.
 * @param credentials, an object with the following properties: email, password.
 */
export async function changePassword(credentials: { email: string; password: string }) {
  // console.log(`changePassword data: ${JSON.stringify(credentials, null, 2)}`);
  const password = await hash(credentials.password, 10);
  await prisma.user.update({
    where: { email: credentials.email },
    data: {
      password,
    },
  });
}



/**
 * Saves the signed-in user's own profile (#190): name, home area, car, and seats.
 * The email comes from the session, so nobody can edit someone else's profile.
 */
export async function updateProfile(values: ProfileFormValues) {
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
      carDescription: data.carDescription || null,
      seatsAvailable: data.seatsAvailable,
    },
  });
}
