'use server';

import { toResult, unwrap } from '@/lib/actionResult';

import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { cancelRequest } from '@/lib/requestActions';

/** Cancel button on My Rides: cancels the signed-in user's own request (the email comes from the session, not the browser). */
async function cancelMyRequestAction(requestId: number): Promise<void> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) throw new Error('Please sign in to cancel a request.');
  unwrap(await cancelRequest(requestId, email));
  revalidatePath('/my-rides');
}

// Exported actions return messages instead of throwing them (see actionResult.ts).
export async function cancelMyRequest(...args: Parameters<typeof cancelMyRequestAction>) {
  return toResult(() => cancelMyRequestAction(...args));
}
