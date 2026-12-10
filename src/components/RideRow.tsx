'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CheckCircleFill, ChevronDown } from 'react-bootstrap-icons';
import type { DemoRide } from '@/app/rides/demoRides';
import type { RideMatch } from '@/lib/matching';
import Avatar from './Avatar';
import RatingBadge from './RatingBadge';
import styles from './RideRow.module.css';

/* One ride as a "departure board" row: time first, then the route, then seats and the action.
   Details opens the ride's pickup, car and note in place, with a link to the full ride page.
   Shared by Home (Rides Leaving Soon) and Find a Ride so both pages stay in step (issue #129). */
type RowProps = {
  ride: DemoRide;
  /* Find a Ride's pin matching (#188): distances from the rider's pins, and whether this is the top match. */
  match?: RideMatch;
  best?: boolean;
  highlighted?: boolean;
};

const miles = (value: number) => `${value < 0.1 ? '<0.1' : value.toFixed(1)} mi`;

const RideRow = ({ ride, match, best = false, highlighted = false }: RowProps) => {
  const [open, setOpen] = useState(false);
  const panelId = `ride-details-${ride.id}`;
  const [clock, meridiem] = ride.time.split(' ');
  const seatLabel = `${ride.seats} ${ride.seats === 1 ? 'seat' : 'seats'} open`;
  return (
    <article
      id={`ride-row-${ride.id}`}
      className={`${styles.row} ${open ? styles.open : ''} ${highlighted ? styles.highlighted : ''}`}
    >
      <div className={styles.when}>
        <time className={styles.clock}>
          {clock}
          <span className={styles.meridiem}>{meridiem}</span>
        </time>
        <span className={styles.day}>{ride.day}</span>
        <span className={styles.code}>Ride #{ride.id}</span>
      </div>

      <div className={styles.route}>
        <div className={styles.stops}>
          <span className={styles.stop}>
            <span className={styles.micro}>From</span>
            {ride.from}
          </span>
          <span className={styles.arrow} aria-hidden="true">→</span>
          <span className={styles.stop}>
            <span className={styles.micro}>To</span>
            {ride.to}
          </span>
        </div>
        <span className={styles.driver}>
          <Avatar name={ride.driver} avatar={ride.driverAvatar} />
          Driver {ride.driver}
          {ride.verified && <CheckCircleFill className={styles.verified} aria-label="Verified driver" />}
          <RatingBadge rating={ride.driverRating} className="ms-2" />
        </span>
        {match && (match.pickupMiles !== undefined || match.dropoffMiles !== undefined) && (
          <span className={styles.match} data-testid="ride-match">
            {best && <strong className={styles.best}>Best match</strong>}
            {!best && match.close && <strong className={styles.close}>Close match</strong>}
            {match.pickupMiles !== undefined && <span>Pickup {miles(match.pickupMiles)} from you</span>}
            {match.dropoffMiles !== undefined && <span>Drop-off {miles(match.dropoffMiles)} from yours</span>}
          </span>
        )}
      </div>

      <div className={styles.seats}>
        <span className={styles.seatDots} aria-hidden="true">
          {Array.from({ length: ride.seats }, (_, i) => <span key={i} />)}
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
              <dd>{ride.car}</dd>
            </div>
            {ride.note && (
              <div className={styles.note}>
                <dt className={styles.micro}>Driver&apos;s note</dt>
                <dd>{ride.note}</dd>
              </div>
            )}
          </dl>
          <Link className={styles.fullPage} href={`/rides/${ride.id}`}>
            Full ride page →
          </Link>
        </div>
      )}
    </article>
  );
};

export default RideRow;
