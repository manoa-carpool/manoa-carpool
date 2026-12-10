import { Prisma } from '@prisma/client';

/**
 * Runs a serializable transaction again when Postgres refuses it because someone else changed the
 * same rows at the same moment (Prisma P2034 / "TransactionWriteConflict"). That's normal under
 * load, e.g. 5 riders confirming or a driver accepting several riders at once; a short wait and a
 * retry is the standard fix. Other errors are thrown as usual.
 */
export async function retryOnConflict<T>(run: () => Promise<T>, attempts = 5): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      const text = error instanceof Error ? `${error.name} ${error.message}` : '';
      const conflict = (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')
        || /TransactionWriteConflict|write conflict|deadlock|could not serialize/i.test(text);
      if (!conflict || attempt >= attempts) throw error;
      await new Promise((resolve) => { setTimeout(resolve, 50 * attempt + Math.random() * 100); });
    }
  }
}
