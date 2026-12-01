'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { cancelRequest } from '@/lib/requestActions';

/** Cancel button on My Rides: cancels the signed-in user's own request (the email comes from the session, not the browser). */
export async function cancelMyRequest(requestId: number): Promise<void> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) throw new Error('Please sign in to cancel a request.');
  await cancelRequest(requestId, email);
  revalidatePath('/my-rides');
}
