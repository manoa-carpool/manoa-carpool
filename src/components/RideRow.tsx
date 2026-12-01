import Link from 'next/link';
import { CheckCircleFill } from 'react-bootstrap-icons';
import type { DemoRide } from '@/app/rides/demoRides';
import styles from './RideRow.module.css';

/* One ride as a "departure board" row: time first, then the route, then seats and the action.
   Shared by Home (Rides Leaving Soon) and Find a Ride so both pages stay in step (issue #129). */
const RideRow = ({ ride }: { ride: DemoRide }) => {
  const [clock, meridiem] = ride.time.split(' ');
  const seatLabel = `${ride.seats} ${ride.seats === 1 ? 'seat' : 'seats'} open`;
  return (
    <article className={styles.row}>
      <div className={styles.when}>
        <time className={styles.clock}>
          {clock}
          <span className={styles.meridiem}>{meridiem}</span>
        </time>
        <span className={styles.day}>{ride.day}</span>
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
          Driver {ride.driver}
          {ride.verified && <CheckCircleFill className={styles.verified} aria-label="Verified driver" />}
        </span>
      </div>

      <div className={styles.seats}>
        <span className={styles.seatDots} aria-hidden="true">
          {Array.from({ length: ride.seats }, (_, i) => <span key={i} />)}
        </span>
        <span>{seatLabel}</span>
      </div>

      <Link className={styles.request} href="/auth/signin">Request Ride</Link>
    </article>
  );
};

export default RideRow;
