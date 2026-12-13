'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { LatLngTuple } from 'leaflet';
import { CarFrontFill, CheckCircleFill, FlagFill, GeoAltFill, PlayFill } from 'react-bootstrap-icons';
import { unwrap } from '@/lib/actionResult';
import { buzz, chime, unlockSound } from '@/lib/alerts';
import { miles } from '@/lib/areas';
import { currentSpot } from '@/lib/currentSpot';
import { finishRide } from '@/lib/feedbackActions';
import { getCoordination, startTrip, type Coordination } from '@/lib/rideChatActions';
import LiveRidePanel from './LiveRidePanel';
import type { RideStops } from './LiveRideMap';
import RideCoordination from './RideCoordination';
import { celebrate } from './CelebrationHost';
import styles from './TripCard.module.css';

const POLL_MS = 4000;
const STEPS = ['Meet up', 'On the way', 'Arrived', 'Done'] as const;

type Stage = 0 | 1 | 2 | 3;

/**
 * Trip mode (#216): one card that tells the driver and each rider the next thing to do.
 * Meet up → On the way → Arrived (pop-up at the drop-off) → Done (celebration with points).
 */
export default function TripCard({ rideId, center, stops, rideOver = false }: { rideId: number; center: LatLngTuple; stops: RideStops; rideOver?: boolean }) {
  const router = useRouter();
  const [data, setData] = useState<Coordination | null>(null);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState('');
  const [shareRequest, setShareRequest] = useState(0);
  const [toGo, setToGo] = useState<number | null>(null);
  const [arrived, setArrived] = useState(false);
  const [arrivalDismissed, setArrivalDismissed] = useState(false);
  const arrivalAnnounced = useRef(false);

  const load = useCallback(async () => {
    const result = await getCoordination(rideId).catch(() => null);
    if (result?.ok) setData(result.value);
  }, [rideId]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, POLL_MS);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [load]);

  const isDriver = data?.role === 'Driver';
  const finished = Boolean(data?.finished);
  const onTheWay = Boolean(data && (isDriver ? data.tripStarted : data.pickedUp));
  const stage: Stage = finished ? 3 : arrived && onTheWay ? 2 : onTheWay ? 1 : 0;

  // every GPS reading: how far to the drop-off, and pop up once you're there
  const onPosition = useCallback((spot: { lat: number; lng: number; accuracy: number }) => {
    if (!data?.dropoff) return;
    const left = miles(spot, data.dropoff);
    setToGo(left);
    const grace = Math.min(spot.accuracy / 1609.344, 0.15);
    const there = left - grace <= data.dropoff.radiusMiles;
    setArrived(there);
    if (there && !arrivalAnnounced.current && !data.finished && (isDriver ? data.tripStarted : data.pickedUp)) {
      arrivalAnnounced.current = true;
      chime('arrive');
      buzz([300, 100, 300]);
    }
  }, [data, isDriver]);

  // plain async (not a transition) so "Checking your location…" shows right away
  const act = async (run: () => Promise<void>) => {
    unlockSound();
    setNote('');
    setPending(true);
    try {
      await run();
      await load();
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Something went wrong. Try again.');
    } finally {
      setPending(false);
    }
  };

  const finish = () => act(async () => {
    setNote('Checking your location…');
    const result = unwrap(await finishRide(rideId, await currentSpot()));
    const points = isDriver ? result.pointsAwarded : result.riderPoints;
    const skipped = result.skipped.length ? ` ${result.skipped.join(', ')} wasn’t checked in, so that seat isn’t finished.` : '';
    // #226: one tap can finish for the other person too, if their phone shows they're here
    const also = result.alsoFinished.length ? ` Also finished for ${result.alsoFinished.join(', ')}.` : '';
    const waiting = result.waitingOn.length
      ? ` ${result.waitingOn.join(', ')} ${result.waitingOn.length > 1 ? 'aren’t' : 'isn’t'} sharing location at the drop-off, so points arrive when they tap Finish too.`
      : '';
    setNote(`Finished at ${data?.destinationName}. Location verified ✓${skipped}${also}${waiting}`);
    if (points > 0) {
      celebrate({ rideId, points, detail: `You finished ${data?.rideCode} at ${data?.destinationName}.` });
    }
    router.refresh();
  });

  if (!data) return null;

  const checkedIn = data.riders.filter((rider) => rider.pickedUp).length;
  const pickupPlace = data.pickupSpot || stops.from;

  return (
    <section className={styles.card} aria-labelledby="trip-heading" data-testid="trip-card">
      <header className={styles.header}>
        <h2 id="trip-heading">Your trip <span>{data.rideCode}</span></h2>
        <ol className={styles.steps} aria-label="Trip progress">
          {STEPS.map((step, index) => (
            <li key={step} data-state={index < stage ? 'done' : index === stage ? 'now' : 'next'} aria-current={index === stage ? 'step' : undefined}>
              {step}
            </li>
          ))}
        </ol>
      </header>

      <div className={styles.now} data-testid="trip-now">
        {stage === 0 && isDriver && (
          <>
            <p className={styles.headline}><CarFrontFill aria-hidden="true" /> Pick up your riders at <strong>{pickupPlace}</strong></p>
            <p className={styles.sub}>
              {data.riders.length === 0 ? 'No accepted riders yet.' : `${checkedIn} of ${data.riders.length} checked in. Ask each rider for their 4-digit code below.`}
            </p>
            {!data.tripStarted && data.riders.length > 0 && !data.canStart && (
              <p className={styles.sub}>You can start the trip from 1 hour before it leaves.</p>
            )}
            {!data.tripStarted && data.riders.length > 0 && data.canStart && (
              <button type="button" className={`btn btn-success btn-lg ${styles.primary}`} disabled={pending}
                onClick={() => act(async () => { unwrap(await startTrip(rideId)); setShareRequest((n) => n + 1); })}>
                <PlayFill aria-hidden="true" /> Start trip
              </button>
            )}
          </>
        )}
        {stage === 0 && !isDriver && (
          <>
            <p className={styles.headline}><GeoAltFill aria-hidden="true" /> Meet <strong>{data.driverName}</strong>{data.driverCar ? ` (${data.driverCar})` : ''} at <strong>{pickupPlace}</strong></p>
            <p className={styles.sub}>Show your driver this code when you get in:</p>
            <p className={styles.code} data-testid="trip-code">{data.myCode}</p>
            <button type="button" className={`btn btn-success btn-lg ${styles.primary}`} disabled={pending}
              onClick={() => { unlockSound(); setShareRequest((n) => n + 1); setNote('Sharing your location with this ride.'); }}>
              I’m ready: share my location
            </button>
          </>
        )}
        {(stage === 1 || stage === 2) && (
          <>
            <p className={styles.headline}><FlagFill aria-hidden="true" /> {stage === 2 ? 'You’ve arrived at' : 'Heading to'} <strong>{data.destinationName}</strong></p>
            <p className={styles.sub}>
              {toGo !== null && stage === 1 ? `${toGo < 0.1 ? 'Almost there' : `${toGo.toFixed(1)} mi to go`} · ` : ''}
              {isDriver ? `${checkedIn} of ${data.riders.length} riders checked in` : 'You’re checked in'}
            </p>
            <button type="button" className={`btn btn-success btn-lg ${styles.primary}`} disabled={pending} onClick={finish}>
              <CheckCircleFill aria-hidden="true" /> Finish trip
            </button>
          </>
        )}
        {stage === 3 && (
          <>
            <p className={styles.headline}><CheckCircleFill aria-hidden="true" /> Trip finished at <strong>{data.destinationName}</strong></p>
            <p className={styles.sub}>Location verified ✓ Thanks for sharing the ride!</p>
            <Link href="/my-rides" className={`btn btn-outline-success btn-lg ${styles.primary}`}>Rate your {isDriver ? 'riders' : 'driver'}</Link>
          </>
        )}
        {note && <p className={styles.note} role="status">{note}</p>}
      </div>

      {/* arrived pop-up (#216) */}
      {stage === 2 && !arrivalDismissed && (
        <div className={styles.arrive} role="dialog" aria-modal="false" aria-labelledby="arrive-title" data-testid="arrived-popup">
          <p id="arrive-title">📍 You’ve arrived at {data.destinationName}</p>
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-success" disabled={pending} onClick={finish}>Finish trip</button>
            <button type="button" className="btn btn-light" onClick={() => setArrivalDismissed(true)}>Not yet</button>
          </div>
        </div>
      )}

      {!finished && <RideCoordination rideId={rideId} />}
      {/* #223: no Live ride box once the whole ride is completed */}
      {!rideOver && <LiveRidePanel rideId={rideId} center={center} stops={stops} shareRequest={shareRequest} stopNow={finished} onPosition={onPosition} />}
    </section>
  );
}
