'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getUnreadDirectMessageCount } from '@/lib/directMessageActions';

type Props = { active: boolean; onClick: () => void };

export default function MessagesNavLink({ active, onClick }: Props) {
  const [unread, setUnread] = useState(0);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let activeRequest = true;
    const load = async () => {
      const result = await getUnreadDirectMessageCount();
      if (!activeRequest) return;
      if (!result.ok) {
        setUnavailable(true);
        return;
      }
      setUnread(result.value);
      setUnavailable(false);
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, 15_000);
    return () => {
      activeRequest = false;
      window.clearInterval(timer);
    };
  }, []);

  const label = unavailable
    ? 'Messages, unread count unavailable'
    : unread
      ? `Messages, ${unread} unread`
      : 'Messages';

  return (
    <Link
      className={`message-nav-link${active ? ' active' : ''}`}
      href="/messages"
      aria-current={active ? 'page' : undefined}
      aria-label={label}
      onClick={onClick}
    >
      Messages
      {(unread > 0 || unavailable) && (
        <span className="message-nav-count" aria-hidden="true">
          {unavailable ? '!' : unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  );
}
