'use client';

import { unwrap } from '@/lib/actionResult';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { LatLngTuple } from 'leaflet';
import { Broadcast, GeoAltFill } from 'react-bootstrap-icons';
import { miles } from '@/lib/areas';
import { rememberSpot } from '@/lib/currentSpot';
import { getLiveLocations, shareLocation, stopSharing, type LiveState } from '@/lib/liveActions';

import type { RideStops } from './LiveRideMap';

const LiveRideMap = dynamic(() => import('./LiveRideMap'), {
  ssr: false,
  loading: () => <div style={{ height: 320 }} className="d-grid place-items-center text-muted">Loading map…</div>,
});

const SEND_EVERY_MS = 5000;
const REFRESH_EVERY_MS = 5000;

const ago = (iso: string, now: number) => {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  return seconds < 60 ? `${seconds}s ago` : `${Math.round(seconds / 60)} min ago`;
};

type Spot = { lat: number; lng: number; accuracy: number };
type WakeLock = { release: () => Promise<void> };

/**
 * Live ride (#189): the driver and accepted riders can share their location and watch each other
 * on one map. Phones send their spot every 5 seconds; the map refreshes every 5 seconds.
 */
type Props = {
  rideId: number;
  center: LatLngTuple;
  stops?: RideStops;
  /** #216: the Trip card bumps this to start sharing (Start trip / I'm ready). */
  shareRequest?: number;
  /** #216: stop sharing once this person's side of the ride is finished. */
  stopNow?: boolean;
  /** #216: every new GPS reading, so the Trip card can tell when you've arrived. */
  onPosition?: (spot: { lat: number; lng: number; accuracy: number }) => void;
};

export default function LiveRidePanel({ rideId, center, stops, shareRequest = 0, stopNow = false, onPosition }: Props) {
  const [state, setState] = useState<LiveState | null>(null);
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [fitKey, setFitKey] = useState(0);
  const watchId = useRef<number | null>(null);
  const latest = useRef<Spot | null>(null);
  const wakeLock = useRef<WakeLock | null>(null);
  // #214: this phone's own status, so people can see sharing is really working
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gpsFix, setGpsFix] = useState<number | null>(null);
  const onPositionRef = useRef(onPosition);
  useEffect(() => { onPositionRef.current = onPosition; }, [onPosition]);

  const refresh = useCallback(async () => {
    try {
      setState(unwrap(await getLiveLocations(rideId)));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load live locations.');
    }
  }, [rideId]);

  // everyone's spots, every 5 seconds (and the "updated Xs ago" clock every second)
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const poll = setInterval(refresh, REFRESH_EVERY_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearTimeout(first); clearInterval(poll); clearInterval(tick); };
  }, [refresh]);

  // while sharing: send the newest spot every 5 seconds
  useEffect(() => {
    if (!sharing) return undefined;
    const send = async () => {
      if (!latest.current) return;
      try {
        unwrap(await shareLocation(rideId, latest.current));
        setLastSent(Date.now());
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not share your location.');
      }
    };
    send();
    const timer = setInterval(send, SEND_EVERY_MS);
    return () => clearInterval(timer);
  }, [sharing, rideId]);

  const stop = useCallback(async (silent = false) => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    latest.current = null;
    wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
    setSharing(false);
    try {
      unwrap(await stopSharing(rideId));
      if (!silent) setMessage('You stopped sharing your location.');
      refresh();
    } catch {
      // leaving the page: nothing to show
    }
  }, [rideId, refresh]);

  // stop sharing when the rider leaves the page
  useEffect(() => () => {
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current);
      stopSharing(rideId).catch(() => {});
    }
  }, [rideId]);

  const start = () => {
    if (!('geolocation' in navigator)) {
      setMessage('This browser can’t share its location.');
      return;
    }
    setMessage('Finding you…');
    watchId.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const first = !latest.current;
        latest.current = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
        setAccuracy(coords.accuracy);
        setGpsFix(Date.now());
        rememberSpot({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
        onPositionRef.current?.({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
        if (!first) setMessage((text) => (text.startsWith('Weak') ? 'Sharing your location with this ride. Keep this page open.' : text));
        if (first) {
          setSharing(true);
          setMessage('Sharing your location with this ride. Keep this page open.');
          shareLocation(rideId, latest.current).then(unwrap).then(() => { setLastSent(Date.now()); return refresh(); }).catch((error: unknown) => {
            setMessage(error instanceof Error ? error.message : 'Could not share your location.');
          });
        }
      },
      (error) => {
        // only a blocked permission ends sharing; a weak signal keeps trying and keeps the last spot
        if (error.code === error.PERMISSION_DENIED) {
          setMessage('Location is blocked. Allow location for this site in your browser settings, then try again.');
          stop(true);
        } else if (!latest.current) {
          setMessage('Still looking for your location… Try near a window or with Wi-Fi on.');
        } else {
          setMessage('Weak location signal. Still sharing your last spot.');
        }
      },
      // no timeout: a phone sitting still may not report a new spot for a while, and that's fine
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
    // keep the screen on so the phone keeps sending (where supported)
    const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLock> } };
    nav.wakeLock?.request('screen').then((lock) => { wakeLock.current = lock; }).catch(() => {});
  };

  // #216: Start trip / I'm ready turn sharing on; finishing turns it off
  const startRef = useRef(start);
  const stopRef = useRef(stop);
  useEffect(() => {
    startRef.current = start;
    stopRef.current = stop;
  });
  useEffect(() => {
    if (shareRequest > 0 && watchId.current === null) startRef.current();
  }, [shareRequest]);
  useEffect(() => {
    if (stopNow && watchId.current !== null) {
      stopRef.current(true);
    }
  }, [stopNow]);

  const people = state?.people ?? [];
  const driver = people.find((person) => person.role === 'Driver');
  const me = people.find((person) => person.isMe);

  return (
    <section className="card border-0 shadow-sm overflow-hidden mb-4" aria-labelledby="live-ride-heading" data-testid="live-ride">
      <div className="card-body p-4 pb-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <h2 id="live-ride-heading" className="h4 fw-bold mb-0" style={{ color: '#103c30' }}>
            <Broadcast aria-hidden="true" className="me-2" />
            Live ride
          </h2>
          {state?.open && (
            sharing ? (
              <button type="button" className="btn btn-outline-danger" onClick={() => stop()}>Stop sharing</button>
            ) : (
              <button type="button" className="btn btn-success" onClick={start}>
                <GeoAltFill aria-hidden="true" className="me-1" />
                Share my location
              </button>
            )
          )}
        </div>
        {state && !state.open && (
          <p className="text-muted small mt-2 mb-0">
            Live location opens 1 hour before the ride
            ({new Date(state.opensAt).toLocaleString('en-US', { timeZone: 'Pacific/Honolulu', weekday: 'short', hour: 'numeric', minute: '2-digit' })} HST)
            and closes 4 hours after.
          </p>
        )}
        {state?.open && (
          <p className="text-muted small mt-2 mb-0">
            Only the driver and accepted riders on this ride can see these spots. They disappear when someone stops sharing.
          </p>
        )}
        <p role="status" className="small mt-2 mb-0" style={{ color: '#197653' }}>{message}</p>
        {sharing && (
          <p className="small mb-0 mt-1" data-testid="my-sharing-status">
            <strong>Your phone:</strong>{' '}
            {lastSent ? `sent ${ago(new Date(lastSent).toISOString(), now)}` : 'waiting for GPS…'}
            {accuracy !== null && ` · ±${Math.round(accuracy)} m`}
            {gpsFix !== null && now - gpsFix > 60_000 && ' · no new GPS reading for over a minute (screen locked or weak signal?)'}
          </p>
        )}
        {state?.open && (
          <details className="small mt-2" open={message.startsWith('Location is blocked')}>
            <summary className="fw-semibold" style={{ color: '#103c30' }}>Location not working on your phone?</summary>
            <ul className="mt-2 mb-0 ps-3">
              <li>
                <strong>iPhone (Safari):</strong> Settings → Privacy &amp; Security → Location Services → turn it on → Safari Websites →
                {' '}<em>While Using the App</em>. Then in Safari tap <strong>aA</strong> → Website Settings → Location → <em>Allow</em>, and reload.
              </li>
              <li>
                <strong>iPhone (Chrome):</strong> Settings → Chrome → Location → <em>While Using the App</em>, then reload.
              </li>
              <li>
                <strong>Android (Chrome):</strong> turn on Location in quick settings, then tap the icon left of the address →
                {' '}Permissions → Location → <em>Allow</em>, and reload.
              </li>
              <li>Keep this page open with the screen on. Phones stop sending your spot when the screen locks or you switch apps.</li>
            </ul>
          </details>
        )}
      </div>

      {state?.open && (
        <>
          <LiveRideMap people={people} center={center} fitKey={fitKey} stops={stops} />
          <div className="card-body p-3">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <strong>{people.length} sharing now</strong>
              {people.length > 0 && (
                <button type="button" className="btn btn-sm btn-light" onClick={() => setFitKey((key) => key + 1)}>
                  Show everyone
                </button>
              )}
            </div>
            {people.length === 0 && <p className="text-muted small mb-0">Nobody is sharing yet.</p>}
            <ul className="list-unstyled mb-0">
              {people.map((person) => (
                <li key={person.userId} className="d-flex justify-content-between gap-2 py-1 border-top" data-testid="live-person">
                  <span>
                    <strong>{person.isMe ? `You (${person.name})` : person.name}</strong>
                    <span className="text-muted small"> · {person.role}</span>
                  </span>
                  <span className="text-muted small text-end">
                    {driver && person.role === 'Rider' && `${miles(driver, person).toFixed(1)} mi from driver · `}
                    {ago(person.updatedAt, now)}
                  </span>
                </li>
              ))}
            </ul>
            {me && driver && !me.role.startsWith('D') && (
              <p className="small mt-2 mb-0">The driver is about <strong>{miles(driver, me).toFixed(1)} mi</strong> from you.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
