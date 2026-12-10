import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import NameNudgeForm from './NameNudgeForm';

/** #192: older accounts were made without a name; ask them for one so drivers and riders can find each other. */
export default async function NameNudge() {
  const email = (await auth())?.user?.email;
  if (!email) return null;
  const user = await prisma.user.findUnique({ where: { email }, select: { firstName: true, lastName: true } });
  if (!user || (user.firstName.trim() && user.lastName.trim())) return null;
  return <NameNudgeForm />;
}
