// Server action results (#191). In production builds Next.js hides the message of any error a
// server action throws, so users would only see "An error occurred". Actions return their message
// instead, and the page calls unwrap() to turn it back into a normal error it can show.

export type ActionResult<T> = { ok: true; value: T } | { ok: false; error: string };

const GENERIC = 'Something went wrong. Please try again.';

/** Runs an action and returns its value, or the message of the error it threw. */
export async function toResult<T>(run: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    // Next.js redirects and notFound() are thrown on purpose: let them through.
    if (error && typeof error === 'object' && 'digest' in error && String(error.digest).startsWith('NEXT_')) throw error;
    // Database errors can mention tables and columns, so users get a generic message instead.
    const ours = error instanceof Error && !error.name.startsWith('Prisma') && !/prisma|database|connect/i.test(error.message);
    if (!ours) console.error(error);
    return { ok: false, error: ours ? (error as Error).message : GENERIC };
  }
}

/** On the page: the action's value, or throws an Error with the action's message. */
export function unwrap<T>(result: ActionResult<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
