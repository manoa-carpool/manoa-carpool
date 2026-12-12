'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CheckCircleFill, ChevronDown, GeoAltFill } from 'react-bootstrap-icons';
import type { DemoRide } from '@/app/rides/demoRides';
import type { RideMatch } from '@/lib/matching';
import { RIDE_NOTE_MAX, truncateText } from '@/lib/textChecks';
import Avatar from './Avatar';
import ProfileLink from './ProfileCard';
import RatingBadge from './RatingBadge';
import styles from './RideRow.module.css';

/* One ride as a departure-board row, in the exp-8 hierarchy (#143): time and trip length first,
   then the driver's face, the route in bold, pickup and arrival, the driver line, seats, and actions.
   Details opens the pickup, car and note in place, with a link to the full ride page.
   Shared by Home (Rides Leaving Soon) and Find a Ride so both pages stay in step (issue #129). */
type RowProps = {
  ride: DemoRide;
  /* Find a Ride's pin matching (#188): distances from the rider's pins, and whether this is the top match. */
  match?: RideMatch;
  best?: boolean;
  highlighted?: boolean;
  /* Find a Ride groups rows by day, so it hides the day on each row. */
  showDay?: boolean;
};

const miles = (value: number) => `${value < 0.1 ? '<0.1' : value.toFixed(1)} mi`;

const RideRow = ({ ride, match, best = false, highlighted = false, showDay = true }: RowProps) => {
  const [open, setOpen] = useState(false);
  const panelId = `ride-details-${ride.id}`;
  const [clock, meridiem] = ride.time.split(' ');
  const seatLabel = `${ride.seats} ${ride.seats === 1 ? 'seat' : 'seats'} open`;
  const avatar = (
    <span className={styles.avatar} aria-hidden={ride.driverId ? undefined : true}>
      <Avatar name={ride.driver} avatar={ride.driverAvatar} className={styles.avatarContent} />
      {ride.verified && <CheckCircleFill className={styles.verified} aria-label="Verified driver" />}
    </span>
  );
  const meta = [
    showDay ? ride.day : null,
    ride.pickup && ride.pickup !== ride.from ? ride.pickup : null,
    ride.arrive && ride.arrive !== '—' ? `arrives ${ride.arrive}` : null,
  ].filter(Boolean).join(' · ');

  return (
    <div className={styles.shell}>
    <article
      id={`ride-row-${ride.id}`}
      className={`${styles.row} ${open ? styles.open : ''} ${highlighted ? styles.highlighted : ''}`}
    >
      <div className={styles.when}>
        <time className={styles.clock}>
          {clock}
          <span className={styles.meridiem}>{meridiem}</span>
        </time>
        <span className={styles.day}>{ride.minutes ? `${ride.minutes} min` : ride.day}</span>
        <span className={styles.code}>Ride #{ride.id}</span>
      </div>

      <div className={styles.face}>
        {ride.driverId ? <ProfileLink userId={ride.driverId} label={ride.driver}>{avatar}</ProfileLink> : avatar}
      </div>

      <div className={styles.route}>
        <p className={styles.title}>
          <b>{ride.from}</b>
          <span className={styles.arrow} aria-hidden="true">→</span>
          <span className="visually-hidden"> to </span>
          <b>{ride.to}</b>
        </p>
        {meta && (
          <p className={styles.meta}>
            <GeoAltFill aria-hidden="true" />
            {meta}
          </p>
        )}
        <p className={styles.driver}>
          {ride.driverId
            ? <ProfileLink userId={ride.driverId} label={ride.driver} className={styles.driverName}>{ride.driver}</ProfileLink>
            : <span className={styles.driverName}>{ride.driver}</span>}
          <RatingBadge rating={ride.driverRating} className={styles.rating} />
          {ride.car && ride.car !== 'Not listed' && <span className={`${styles.dim} ${styles.clamp}`}>· {ride.car}</span>}
        </p>
        {match && (match.pickupMiles !== undefined || match.dropoffMiles !== undefined) && (
          <span className={styles.match} data-testid="ride-match">
            {best && <strong className={styles.best}>Best match</strong>}
            {!best && match.close && <strong className={styles.close}>Close match</strong>}
            {match.pickupMiles !== undefined && <span>Pickup {miles(match.pickupMiles)} from you</span>}
            {match.dropoffMiles !== undefined && <span>Drop-off {miles(match.dropoffMiles)} from yours</span>}
          </span>
        )}
      </div>

      <div className={styles.seats} data-low={ride.seats === 1}>
        <span className={styles.seatDots} aria-hidden="true">
          {Array.from({ length: Math.min(ride.seats, 7) }, (_, i) => <span key={i} />)}
        </span>
        <span>{seatLabel}</span>
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.details}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          Details
          <ChevronDown className={styles.chevron} aria-hidden="true" />
        </button>
        <Link className={styles.request} href={`/rides/${ride.id}`}>Request Ride</Link>
      </div>

      {open && (
        <div className={styles.panel} id={panelId}>
          <dl className={styles.facts}>
            <div>
              <dt className={styles.micro}>Pickup spot</dt>
              <dd>{ride.pickup}</dd>
            </div>
            <div>
              <dt className={styles.micro}>Arrives</dt>
              <dd className={styles.mono}>{ride.arrive}</dd>
            </div>
            <div>
              <dt className={styles.micro}>Car</dt>
              <dd className={styles.clamp}>{ride.car}</dd>
            </div>
            {ride.note && (
              <div className={styles.note}>
                <dt className={styles.micro}>Driver&apos;s note</dt>
                {/* at most 2 lines here (#206); the full note is on the ride page */}
                <dd className={styles.clamp} data-testid="ride-note">{truncateText(ride.note, RIDE_NOTE_MAX)}</dd>
              </div>
            )}
          </dl>
          <Link className={styles.fullPage} href={`/rides/${ride.id}`}>
            Full ride page →
          </Link>
        </div>
      )}
    </article>
    </div>
  );
};

export default RideRow;
