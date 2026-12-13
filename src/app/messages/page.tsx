import { auth } from '@/lib/auth';
import { loggedInProtectedPage } from '@/lib/page-protection';
import MessagesClient from './MessagesClient';

export const dynamic = 'force-dynamic';

export default async function MessagesPage() {
  const session = await auth();
  loggedInProtectedPage(session as { user: { email: string; id: string; name: string } } | null);
  return <MessagesClient />;
}
