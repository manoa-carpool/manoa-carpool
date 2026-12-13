'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useState } from 'react';
import { CheckCircleFill, ChevronDown, Cursor, PersonFill } from 'react-bootstrap-icons';
import ProfileLink from '@/components/ProfileCard';
import RatingBadge from '@/components/RatingBadge';
import type { RideMatch } from '@/lib/matching';
import { RIDE_NOTE_MAX, truncateText } from '@/lib/textChecks';
import type { DemoRide } from '@/app/rides/demoRides';
import styles from './RideRow.module.css';

const miles = (value: number) => `${value < 0.1 ? '<0.1' : value.toFixed(1)} mi`;

/**
 * Home and Find a Ride share one result in the prototype's compact layout (#229): departure and arrival times,
 * where it starts, distance, driver and rating, and a seat count. The whole row opens the ride page;
 * Details unfolds the pickup, car and note in place.
 */
const RideRow = ({ ride, match, onPreview, showDay = false, best = false, highlighted = false, routeKnown = false }: {
  ride: DemoRide;
  onPreview?: (id: number) => void;
  showDay?: boolean;
  match?: RideMatch;
  best?: boolean;
  highlighted?: boolean;
  /** the search already names the destination, so the row only says where the ride starts */
  routeKnown?: boolean;
}) => {
  const { status } = useSession();
  const [open, setOpen] = useState(false);
  const [clock, meridiem] = ride.time.split(' ');
  const panelId = `ride-details-${ride.id}`;
  const seatLabel = `${ride.seats} ${ride.seats === 1 ? 'seat' : 'seats'} open`;
  const close = match?.pickupMiles !== undefined ? match.pickupMiles : undefined;

  return (
    // the row's link covers the whole card on purpose; Details and the driver sit above it
    <article
      id={`ride-row-${ride.id}`}
      className={`${styles.row} ${highlighted ? styles.selected : ''} ${open ? styles.open : ''}`}
      onMouseEnter={() => onPreview?.(ride.id)}
      onFocus={() => onPreview?.(ride.id)}
      data-preview={highlighted || undefined}
      data-overlap-ok
    >
      <div className={styles.when}>
        {showDay && <span className={styles.arrive}>{ride.day}</span>}
        <time className={styles.clock}>{clock}<small>{meridiem}</small></time>
        {ride.arrive && ride.arrive !== '—' && <span className={styles.arrive}>→ {ride.arrive}</span>}
      </div>

      <div className={styles.body}>
        <p className={styles.title}>
          {routeKnown ? <>From <b>{ride.from}</b></> : <><b>{ride.from}</b> → <b>{ride.to}</b></>}
        </p>
        <p className={styles.meta}>
          {close !== undefined && <span><Cursor aria-hidden="true" className={styles.icon} /> {miles(close)}</span>}
          {ride.driverId && status === 'authenticated'
            ? <ProfileLink userId={ride.driverId} label={ride.driver} className={styles.driver}>{ride.driver}</ProfileLink>
            : <span className={styles.driver}>{ride.driver}</span>}
          {ride.verified && <CheckCircleFill aria-label="Verified driver" />}
          <RatingBadge rating={ride.driverRating} className={styles.rating} />
        </p>
        {ride.gasSplit !== undefined && (
          <p className={styles.gasSplit} data-testid="gas-split">
            Suggested gas split: about ${ride.gasSplit.toFixed(2)} per rider (pay the driver directly, e.g. Venmo or cash)
          </p>
        )}
        {match && (match.pickupMiles !== undefined || match.dropoffMiles !== undefined) && (
          <p className={styles.match} data-testid="ride-match">
            {best && <strong className={styles.best}>Best match</strong>}
            {!best && match.close && <strong className={styles.closeMatch}>Close match</strong>}
            {match.pickupMiles !== undefined && <span>Pickup {miles(match.pickupMiles)} from you</span>}
            {match.dropoffMiles !== undefined && <span>Drop-off {miles(match.dropoffMiles)} from yours</span>}
          </p>
        )}
      </div>

      <span className={styles.seats} data-low={ride.seats === 1} title={seatLabel}>
        <PersonFill aria-hidden="true" /> {ride.seats}
        <span className="visually-hidden"> {ride.seats === 1 ? 'seat' : 'seats'} open</span>
      </span>

      <button
        type="button"
        className={styles.details}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        Details <ChevronDown aria-hidden="true" className={styles.chevron} />
      </button>

      <Link className={styles.cover} href={`/rides/${ride.id}`}>
        <span className="visually-hidden">Request Ride</span>
      </Link>

      {open && (
        <div className={styles.panel} id={panelId}>
          <dl>
            <div><dt>Pickup spot</dt><dd>{ride.pickup}</dd></div>
            <div><dt>Day</dt><dd>{ride.day}</dd></div>
            <div><dt>Car</dt><dd>{ride.car}</dd></div>
            {ride.note && (
              <div className={styles.note}>
                <dt>Driver&apos;s note</dt>
                <dd data-testid="ride-note">{truncateText(ride.note, RIDE_NOTE_MAX)}</dd>
              </div>
            )}
          </dl>
          <Link className={styles.fullPage} href={`/rides/${ride.id}`}>Full ride page →</Link>
        </div>
      )}
    </article>
  );
};

export default RideRow;
