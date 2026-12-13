'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import ProfileLink from '@/components/ProfileCard';
import { useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import { ArrowLeft, ArrowsAngleContract, ArrowsAngleExpand, CalendarEvent, CarFrontFill, Clock, GeoAltFill, PeopleFill } from 'react-bootstrap-icons';
import Avatar from '@/components/Avatar';
import RatingBadge from '@/components/RatingBadge';
import TripCard from '@/components/TripCard';
import { unwrap } from '@/lib/actionResult';
import type { RatingSummary } from '@/lib/ratings';
import { requestSeat } from '@/lib/requestActions';
import styles from './ride.module.css';

const RideRouteMap = dynamic(() => import('@/components/RideRouteMap'), {
  ssr: false,
  loading: () => <div className={styles.mapLoading}>Loading route map…</div>,
});

const rideAlert = Swal.mixin({
  confirmButtonColor: '#0d4033',
  showClass: { popup: 'ride-feedback-in' },
  hideClass: { popup: 'ride-feedback-out' },
});

export type RideDetail = {
  id: number;
  driver: string;
  driverId: number;
  driverAvatar: string | null;
  driverRating?: RatingSummary;
  car: string;
  carSeats: number | null;
  driverHomeArea: string;
  from: string;
  to: string;
  pickup: [number, number];
  destination: [number, number];
  status: string;
  departure: string;
  day: string;
  gasSplit: number;
  /** estimated arrival time from the route length, or null when unknown */
  arrives: string | null;
  /** the departure time has passed, so requestSeat refuses new requests */
  departed: boolean;
  seats: number;
  notes: string;
  acceptedRiders: { id: number; name: string; avatar: string | null; homeArea: string }[];
};

/** What the signed-in viewer can do on this ride (#157). */
export type Viewer = {
  email: string | null;
  isDriver: boolean;
  requestStatus: string | null;
};

const seatsText = (count: number) => `${count} ${count === 1 ? 'seat' : 'seats'} open`;

/**
 * Ride page (#229): the screen follows the ride's stage, one main action at a time.
 * Before joining: time, driver, Request Seat. Waiting: the request status.
 * On the ride: the step-by-step trip card (#216). Everything else sits behind "Ride details".
 */
export default function RideDetailClient({ ride, viewer }: { ride: RideDetail; viewer: Viewer }) {
  const [status, setStatus] = useState(viewer.requestStatus);
  const [busy, setBusy] = useState(false);
  // "Bigger map" fills the window with the route map; Escape or the same button closes it
  const [bigMap, setBigMap] = useState(false);
  useEffect(() => {
    if (!bigMap) return undefined;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setBigMap(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [bigMap]);

  const askForSeat = async () => {
    if (!viewer.email) return;
    setBusy(true);
    try {
      unwrap(await requestSeat(ride.id, viewer.email));
      setStatus('PENDING');
      await rideAlert.fire({ icon: 'success', title: 'Seat requested!', text: 'The driver will accept or decline.' });
    } catch (error) {
      await rideAlert.fire({
        icon: 'error',
        title: 'Could not request a seat',
        text: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const member = viewer.isDriver || status === 'ACCEPTED';
  const cancelled = ride.status === 'CANCELLED';
  const finished = ride.status === 'COMPLETED';
  const canRequest = !!viewer.email && !viewer.isDriver && ride.seats > 0 && !cancelled && !finished && !ride.departed
    && (status === null || status === 'CANCELLED');

  /** The one thing this viewer should see first, by stage. */
  const stage = (() => {
    if (member && !cancelled) return 'trip';
    if (cancelled) return 'cancelled';
    if (finished) return 'finished';
    if (status === 'PENDING') return 'requested';
    if (status === 'DECLINED') return 'declined';
    return 'before';
  })();

  const driverCard = (
    <div className={styles.person} data-testid="ride-driver">
      <Avatar name={ride.driver} avatar={ride.driverAvatar} size={40} />
      <div>
        <h2 className={styles.personName}>
          {viewer.isDriver && 'You’re driving'}
          {!viewer.isDriver && !viewer.email && ride.driver}
          {!viewer.isDriver && viewer.email && (
            <ProfileLink userId={ride.driverId} label={ride.driver}>{ride.driver}</ProfileLink>
          )}
        </h2>
        <p className={styles.car}>
          <RatingBadge rating={ride.driverRating} className={styles.rating} /> · Car: {ride.car}
        </p>
      </div>
    </div>
  );

  const details = (
    <details className={styles.fold}>
      <summary>Ride details</summary>
      <div className={styles.foldBody}>
        {stage === 'trip' && (
          <div className={styles.foldMap}>
            <RideRouteMap pickup={ride.pickup} destination={ride.destination} from={ride.from} to={ride.to} />
          </div>
        )}
        <dl className={styles.rows}>
          <div><dt>Departure</dt><dd>{ride.departure} · {ride.day}</dd></div>
          <div><dt>Pickup</dt><dd>{ride.from}</dd></div>
          <div><dt>Drop-off</dt><dd>{ride.to}</dd></div>
          <div><dt>Driver</dt><dd>{ride.driver}</dd></div>
          <div><dt>Car</dt><dd>{ride.car}</dd></div>
          <div><dt>Passenger seats</dt><dd>{ride.carSeats ?? 'Not listed'}</dd></div>
          <div><dt>Driver’s home area</dt><dd>{ride.driverHomeArea}</dd></div>
          <div><dt>Seats left</dt><dd>{ride.seats}</dd></div>
          {stage !== 'before' && (
            <div className={styles.wide}>
              <dt>Driver note</dt>
              <dd className={styles.note}>{ride.notes || 'No notes from the driver.'}</dd>
            </div>
          )}
        </dl>
        <h3 className={styles.foldHead}>Riders</h3>
        {!viewer.email ? (
          <p className={styles.muted}>Sign in to see who’s riding.</p>
        ) : ride.acceptedRiders.length === 0 ? (
          <p className={styles.muted}>No accepted riders yet.</p>
        ) : (
          <ul className={styles.riders}>
            {ride.acceptedRiders.map((rider) => (
              <li key={rider.id}>
                <Avatar name={rider.name} avatar={rider.avatar} />
                <span><b>{rider.name}</b><small>{rider.homeArea}</small></span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );

  let main: React.ReactNode;
  if (stage === 'trip') {
    main = (
      <TripCard rideId={ride.id} rideOver={finished} center={ride.pickup}
        stops={{ pickup: ride.pickup, dropoff: ride.destination, from: ride.from, to: ride.to }} />
    );
  } else if (stage === 'cancelled' || stage === 'finished' || stage === 'declined') {
    const title = stage === 'cancelled' ? 'This ride was cancelled.' : stage === 'finished' ? 'This ride is finished.' : 'The driver declined this request.';
    main = (
      <>
        <p className={styles.big}>{title}</p>
        <p className={styles.muted}>{stage === 'finished' ? `It left ${ride.from} ${ride.day.toLowerCase() === 'today' ? 'today' : `on ${ride.day}`} at ${ride.departure}.` : 'You can look for another ride on the same route.'}</p>
        <Link className={styles.primary} href={`/rides?from=${encodeURIComponent(ride.from)}&to=${encodeURIComponent(ride.to)}`}>Find another ride</Link>
      </>
    );
  } else if (stage === 'requested') {
    main = (
      <>
        <p className={styles.big} aria-live="polite">Requested. Waiting for the driver.</p>
        <p className={styles.muted}>You’ll get a notification when {ride.driver} answers.</p>
        <Link href="/my-rides">Manage or cancel your request</Link>
        {driverCard}
      </>
    );
  } else {
    let note = 'The driver will accept or decline your request.';
    if (!viewer.email) note = '';
    else if (ride.seats < 1) note = 'This ride is full.';
    main = (
      <>
        <p className={styles.big}>{ride.departure}</p>
        <p className={styles.sub}><CalendarEvent aria-hidden="true" /> {ride.day}</p>
        {driverCard}
        <p className={styles.sub}><GeoAltFill aria-hidden="true" /> Pickup in {ride.from}</p>
        <p className={styles.sub}>
          {ride.arrives ? <><Clock aria-hidden="true" /> Arrives about {ride.arrives} · {seatsText(ride.seats)}</>
            : <><PeopleFill aria-hidden="true" /> {seatsText(ride.seats)}</>}
        </p>
        {/* the note often decides whether to ask (where to wait, bag space), so it stays on this step */}
        {ride.notes && <p className={styles.quote}>{ride.notes}</p>}
        <div className={styles.action}>
          {viewer.email ? (
            <button type="button" className={styles.request} disabled={!canRequest || busy} onClick={askForSeat}>
              {busy ? 'Requesting...' : ride.departed ? 'This ride already left' : 'Request Seat'}
            </button>
          ) : (
            <Link className={styles.request} href={`/auth/signin?callbackUrl=${encodeURIComponent(`/rides/${ride.id}`)}`}>
              Sign in to request a seat
            </Link>
          )}
          {note && <p className={styles.actionNote} aria-live="polite">{note}</p>}
        </div>
      </>
    );
  }

  return (
    <main className={styles.page} data-stage={stage}>
      <header className={styles.top}>
        <Link href="/rides" className={styles.back} aria-label="Back to rides"><ArrowLeft aria-hidden="true" /></Link>
        <h1 className={styles.title}>
          {ride.from} <span aria-hidden="true">→</span><span className="visually-hidden"> to </span> {ride.to}
        </h1>
        {/* every ride has its own code, so look-alike rides are easy to tell apart (#191) */}
        <span className={styles.code} data-testid="ride-code">Ride #{ride.id}</span>
      </header>
      <div className={styles.layout}>
        <div className={styles.mapPane} hidden={stage === 'trip'} data-big={bigMap}>
          {stage !== 'trip' && (
            <>
              <RideRouteMap pickup={ride.pickup} destination={ride.destination} from={ride.from} to={ride.to} />
              <button type="button" className={styles.bigger} aria-pressed={bigMap} onClick={() => setBigMap(!bigMap)}>
                {bigMap ? <><ArrowsAngleContract aria-hidden="true" /> Smaller map</> : <><ArrowsAngleExpand aria-hidden="true" /> Bigger map</>}
              </button>
            </>
          )}
        </div>
        <div className={styles.sheet}>
          {stage === 'trip' && viewer.isDriver && (
            <p className={styles.driverLine}>
              <CarFrontFill aria-hidden="true" /> You’re driving · {ride.departure} {ride.day} · <Link href="/drive?view=rides">Manage requests</Link>
            </p>
          )}
          {main}
          <p className={styles.muted} data-testid="gas-split">
            Suggested gas split: about ${ride.gasSplit.toFixed(2)} per rider (pay the driver directly, e.g. Venmo or cash)
          </p>
          {details}
        </div>
      </div>
    </main>
  );
}
