'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, BellFill } from 'react-bootstrap-icons';
import { getMyNotifications, markNotificationsRead, type BellItem } from '@/lib/notificationActions';
import { buzz, chime, chimeFor, isSoundOn, setSound, unlockSound } from '@/lib/alerts';
import CelebrationHost, { celebrate } from './CelebrationHost';

const POLL_MS = 15_000;
// #219: check faster on a ride page, where things happen minute to minute
const TRIP_POLL_MS = 5_000;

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
  const [readError, setReadError] = useState('');
  const markingRead = useRef(false);
  const [items, setItems] = useState<BellItem[]>([]);
  const box = useRef<HTMLDivElement>(null);
  // #219: alert for notifications that arrive while the app is open (not ones already there on load)
  const newest = useRef<number | null>(null);
  const [toast, setToast] = useState<BellItem | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    const id = setTimeout(() => setSoundOn(isSoundOn()), 0);
    const unlock = () => unlockSound();
    window.addEventListener('pointerdown', unlock);
    return () => { clearTimeout(id); window.removeEventListener('pointerdown', unlock); };
  }, []);

  const load = useCallback(async () => {
    const result = await getMyNotifications().catch(() => null);
    if (result?.ok && !markingRead.current) {
      setUnread(result.value.unread);
      setItems(result.value.items);
      const latest = result.value.items[0]?.id ?? 0;
      if (newest.current !== null) {
        const fresh = result.value.items.filter((item) => item.id > newest.current! && !item.read);
        fresh.slice(0, 1).forEach((item) => {
          if (item.kind === 'ride-complete') {
            const rideId = Number(/Ride #(\d+)/.exec(item.text)?.[1] ?? 0);
            const points = Number(/\+(\d+) points/.exec(item.text)?.[1] ?? 0);
            celebrate({ rideId, points, detail: item.text.replace(/\s*\+\d+ points 🎉/, '') });
          } else {
            chime(chimeFor(item.kind));
            buzz(item.kind === 'chat' ? 60 : [120, 60, 120]);
            setToast(item);
          }
        });
      }
      newest.current = Math.max(newest.current ?? 0, latest);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, pathname?.startsWith('/rides/') ? TRIP_POLL_MS : POLL_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { clearTimeout(first); clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [load, pathname]);

  // close when tapping outside
  useEffect(() => {
    if (!open) return undefined;
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        box.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const markRead = async () => {
    if (markingRead.current) return;
    markingRead.current = true;
    setReadError('');
    try {
      const result = await markNotificationsRead();
      if (!result.ok) throw new Error(result.error);
      setUnread(0);
      setItems((previous) => previous.map((item) => ({ ...item, read: true })));
    } catch {
      setReadError('Could not mark notifications as read. Try again.');
    } finally {
      markingRead.current = false;
      await load();
    }
  };

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) await markRead();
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
          <div className="px-3 py-2 fw-bold border-bottom d-flex justify-content-between align-items-center" style={{ color: '#103c30' }}>
            Notifications
            <button
              type="button"
              className="btn btn-sm btn-light"
              aria-pressed={soundOn}
              onClick={() => { setSound(!soundOn); setSoundOn(!soundOn); if (!soundOn) { unlockSound(); chime('soft'); } }}
            >
              {soundOn ? '🔔 Sound on' : '🔕 Sound off'}
            </button>
          </div>
          {readError && (
            <div className="px-3 py-2 small" role="alert">
              {readError}{' '}
              <button type="button" className="btn btn-sm btn-light" onClick={markRead}>Retry</button>
            </div>
          )}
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
      <CelebrationHost />
      {toast && (
        <div className="site-alert-toast" role="status" data-testid="alert-toast">
          <span>{toast.text}</span>
          <span className="d-flex gap-2">
            <Link href={toast.href} className="btn btn-sm btn-success" onClick={() => setToast(null)}>View</Link>
            <button type="button" className="btn btn-sm btn-light" aria-label="Dismiss" onClick={() => setToast(null)}>✕</button>
          </span>
        </div>
      )}
    </div>
  );
}
