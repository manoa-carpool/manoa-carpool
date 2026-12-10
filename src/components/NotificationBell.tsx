'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, BellFill } from 'react-bootstrap-icons';
import { getMyNotifications, markNotificationsRead, type BellItem } from '@/lib/notificationActions';

const POLL_MS = 15_000;

const ago = (iso: string) => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
};

/** The navbar bell (#193): unread count, checked every 15 seconds; opening it marks everything read. */
export default function NotificationBell() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<BellItem[]>([]);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const result = await getMyNotifications().catch(() => null);
    if (result?.ok) {
      setUnread(result.value.unread);
      setItems(result.value.items);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { clearTimeout(first); clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [load, pathname]);

  // close when tapping outside
  useEffect(() => {
    if (!open) return undefined;
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      setUnread(0);
      await markNotificationsRead().catch(() => null);
    }
  };

  return (
    <div ref={box} className="site-bell" style={{ position: 'relative' }}>
      <button
        type="button"
        className="btn btn-light position-relative rounded-pill"
        style={{ minWidth: 44, minHeight: 44 }}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        onClick={toggle}
      >
        {unread ? <BellFill aria-hidden="true" /> : <Bell aria-hidden="true" />}
        {unread > 0 && (
          <span
            className="position-absolute top-0 start-100 translate-middle badge rounded-pill"
            style={{ background: '#d66a4c' }}
            data-testid="bell-count"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          role="region"
          aria-label="Notifications"
          className="shadow site-bell-panel"
          style={{
            position: 'absolute', right: 0, top: 'calc(100% + 8px)', zIndex: 1050, width: 'min(340px, calc(100vw - 32px))',
            maxHeight: 420, overflowY: 'auto', background: '#fffdf9', border: '1px solid #e6e1d6', borderRadius: 14,
          }}
        >
          <div className="px-3 py-2 fw-bold border-bottom" style={{ color: '#103c30' }}>Notifications</div>
          {items.length === 0 && <p className="px-3 py-3 mb-0 small text-muted">Nothing yet. We’ll let you know about seat requests, answers, and messages.</p>}
          <ul className="list-unstyled mb-0">
            {items.map((item) => (
              <li key={item.id} className="border-bottom">
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="d-block px-3 py-2 text-decoration-none"
                  style={{ color: '#1d2420', background: item.read ? 'transparent' : '#eef7f0' }}
                >
                  <span className="d-block small">{item.text}</span>
                  <span className="d-block text-muted" style={{ fontSize: '0.72rem' }}>{ago(item.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
