import type { ReactNode } from 'react';
import Link from 'next/link';
import { Badge } from 'react-bootstrap';
import { ArrowRight, CarFrontFill, PersonFill } from 'react-bootstrap-icons';
import { auth } from '@/lib/auth';
import { loggedInProtectedPage } from '@/lib/page-protection';
import CancelRequestButton from './CancelRequestButton';
import { formatRideDate } from './formatRideDate';
import RiderPass from './RiderPass';
import RideFeedback from './RideFeedback';
import { loadMyRides, type Ride as MyRide } from './loadMyRides';
import ProfileLink from '@/components/ProfileCard';
import styles from './my-rides.module.css';

type Status = MyRide['status'];

const statusClass: Record<Status, string> = {
  Confirmed: styles.statusConfirmed,
  Full: styles.statusConfirmed,
  Requested: styles.statusRequested,
  Open: 'visually-hidden',
  Cancelled: styles.statusMuted,
  Declined: styles.statusMuted,
};

const initials = (name: string) => name.split(' ').map((part) => part.charAt(0)).join('').slice(0, 2).toUpperCase();

/** A departure-board row in the Find a Ride hierarchy: time, face, route, then status and actions. */
const RideRow = ({ ride, action }: { ride: MyRide; action: ReactNode }) => {
  const roleClass = ride.role === 'Driver' ? styles.driver : styles.rider;
  const when = formatRideDate(ride.start);
  const [day, time] = when.split(' · ');
  const [clock, meridiem] = time.split(' ');
  const faces = ride.people.slice(0, 2);

  return (
    <div
      className={ride.isPast ? `${styles.rideRow} ${styles.pastRow}` : styles.rideRow}
      data-testid="my-ride"
      data-confirmed={!ride.isPast && ride.role === 'Rider' && ride.status === 'Confirmed' ? true : undefined}
    >
      <time className={styles.departure} dateTime={ride.start.toISOString()}>
        <strong className={styles.clock}>{clock}<small>{meridiem}</small></strong>
        <span className={styles.day}>{day}</span>
      </time>
      {/* avatars stack on purpose; the layout check in tests/layout-checks.ts skips them */}
      <div className={styles.faces} data-overlap-ok>
        {faces.length === 0 && (
          <span className={`${styles.face} ${styles.faceEmpty}`} aria-hidden="true">
            {ride.role === 'Driver' ? <CarFrontFill /> : <PersonFill />}
          </span>
        )}
        {faces.map((person) => (
          <ProfileLink key={person.id} userId={person.id} label={person.name} className={styles.faceLink}>
            <span className={styles.face} aria-hidden="true">{initials(person.name)}</span>
          </ProfileLink>
        ))}
        {ride.people.length > 2 && <span className={styles.faceMore}>+{ride.people.length - 2}</span>}
      </div>
      <div className={styles.rideBody}>
        <strong className={styles.route}>
          {ride.route.split(' → ').map((place, index) => (
            <span key={index}>
              {index > 0 && <span className={styles.arrow}> → </span>}
              {place}
            </span>
          ))}
        </strong>
        <div className={styles.rideMeta}>
          <span className={`${styles.roleTag} ${roleClass}`}>
            {ride.role === 'Driver' ? <CarFrontFill aria-hidden="true" /> : <PersonFill aria-hidden="true" />}
            {ride.role === 'Driver' ? 'Driving' : 'Riding'}
          </span>
          <span className={styles.detail}>{ride.detail}</span>
          <span className="visually-hidden">Ride #{ride.rideId}</span>
        </div>
      </div>
      <div className={styles.actions}>
        {action}
        <Link
          href={`/rides/${ride.rideId}`}
          className={styles.detailsLink}
          aria-label={`Details for ${ride.route}, ${when}`}
        >
          Details <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
};

/** My Rides page: the signed-in user's profile card plus their upcoming and past rides, from the database. */
const MyRidesPage = async () => {
  const session = await auth();
  loggedInProtectedPage(session as { user: { email: string; id: string; name: string } } | null);
  const data = await loadMyRides(session?.user?.email ?? '');

  if (!data) {
    return (
      <main className={styles.page}>
        <div id="my-rides-page" className={styles.container}>
          <div className={styles.card}>We couldn&apos;t find your account. Try signing out and back in.</div>
        </div>
      </main>
    );
  }

  const { profile, upcoming, past } = data;

  return (
    <main className={styles.page}>
      <div id="my-rides-page" className={styles.container}>
        <div className={styles.layout}>
          <header className={styles.heading}>
            <h1>My rides</h1>
            <details>
              <summary>Rider pass</summary>
              <RiderPass profile={profile} />
            </details>
          </header>
          <div className={styles.board}>
            <section className={styles.card} aria-labelledby="upcoming-heading">
              <h2 id="upcoming-heading" className={styles.boardTitle}>Upcoming rides</h2>
              {upcoming.length === 0 && (
                <div className={styles.empty}>
                  <p>No upcoming rides.</p>
                  <div className={styles.emptyActions}>
                    <Link href="/rides">Find a ride</Link>
                    <Link href="/drive">Offer a ride</Link>
                  </div>
                </div>
              )}
              {upcoming.map((ride) => (
                <RideRow
                  key={ride.key}
                  ride={ride}
                  action={(
                    <>
                      <Badge bg="none" className={`${styles.statusBadge} ${statusClass[ride.status]}`}>
                        {ride.status}
                      </Badge>
                      {ride.cancellableRequestId !== undefined && (
                        <CancelRequestButton
                          requestId={ride.cancellableRequestId}
                          label={`Cancel request for ${ride.route}, ${formatRideDate(ride.start)}`}
                        />
                      )}
                    </>
                  )}
                />
              ))}
            </section>
            <section className={styles.card} aria-labelledby="past-heading">
              <h2 id="past-heading" className={styles.boardTitle}>Past rides</h2>
              {past.length === 0 && (
                <div className={styles.empty}>
                  <p>No past rides yet.</p>
                  <div className={styles.emptyActions}>
                    <Link href="/rides">Browse rides</Link>
                  </div>
                </div>
              )}
              {past.map((ride) => (
                <RideRow
                  key={ride.key}
                  ride={ride}
                  action={ride.canRate && ride.feedback.length > 0 && <RideFeedback entries={ride.feedback} />}
                />
              ))}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
};

export default MyRidesPage;
