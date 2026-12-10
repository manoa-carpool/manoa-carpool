import type { ReactNode } from 'react';
import Link from 'next/link';
import { Badge } from 'react-bootstrap';
import { ArrowRight, CarFrontFill, PersonFill } from 'react-bootstrap-icons';
import { RequestStatus, RideStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { loggedInProtectedPage } from '@/lib/page-protection';
import { prisma } from '@/lib/prisma';
import { areaName } from './areaName';
import CancelRequestButton from './CancelRequestButton';
import { formatRideDate } from './formatRideDate';
import RiderPass from './RiderPass';
import RideFeedback, { type FeedbackEntry } from './RideFeedback';
import ProfileLink from '@/components/ProfileCard';
import styles from './my-rides.module.css';

type Status = 'Confirmed' | 'Requested' | 'Open' | 'Full' | 'Cancelled' | 'Declined';
type Role = 'Driver' | 'Rider';

type Ride = {
  key: string;
  rideId: number;
  role: Role;
  start: Date;
  route: string;
  detail: string;
  /** The other people on the ride: the driver for a seat, or the accepted riders for a drive. */
  people: { id: number; name: string }[];
  status: Status;
  isPast: boolean;
  /** False for a drive nobody joined, so there is no one to rate. */
  canRate: boolean;
  /** Set for the user's own PENDING request, so the row can offer Cancel. */
  cancellableRequestId?: number;
  /** Past rides: confirm, rate, or report each person on the ride (#134, #139, #140). */
  feedback: FeedbackEntry[];
};

const statusClass: Record<Status, string> = {
  Confirmed: styles.statusConfirmed,
  Full: styles.statusConfirmed,
  Requested: styles.statusRequested,
  Open: styles.statusOpen,
  Cancelled: styles.statusMuted,
  Declined: styles.statusMuted,
};

const requestStatus: Record<RequestStatus, Status> = {
  PENDING: 'Requested',
  ACCEPTED: 'Confirmed',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
};

const rideStatus: Record<RideStatus, Status> = {
  OPEN: 'Open',
  FULL: 'Full',
  COMPLETED: 'Confirmed',
  CANCELLED: 'Cancelled',
};

/** "John F." style short name, so other users' full names aren't shown. */
const shortName = (user: { firstName: string; lastName: string; email: string }): string => {
  if (!user.firstName) return user.email.split('@')[0];
  return user.lastName ? `${user.firstName} ${user.lastName.charAt(0)}.` : user.firstName;
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Loads the signed-in user's profile, the rides they drive, and their seat requests, as My Rides rows. */
const loadMyRides = async (email: string) => {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      activeCar: { select: { description: true, seats: true } },
      ratingsReceived: { select: { score: true } },
      ratingsGiven: { select: { rideId: true, rateeId: true } },
      ridesDriven: {
        include: {
          requests: {
            select: {
              id: true,
              status: true,
              riderId: true,
              driverConfirmed: true,
              riderConfirmed: true,
              driverLocVerified: true,
              riderLocVerified: true,
              driverLocMiles: true,
              pointsAwarded: true,
              rider: { select: { firstName: true, lastName: true, email: true } },
            },
          },
        },
      },
      rideRequests: { include: { ride: { include: { driver: true } } } },
    },
  });
  if (!user) return null;

  const now = new Date();
  const rated = new Set(user.ratingsGiven.map((rating) => `${rating.rideId}:${rating.rateeId}`));
  const hasEnded = (ride: { departureTime: Date; status: RideStatus }) => (
    ride.departureTime < now || ride.status === RideStatus.COMPLETED
  );

  const driving: Ride[] = user.ridesDriven.map((ride) => {
    const riders = ride.requests.filter((r) => r.status === RequestStatus.ACCEPTED).length;
    const waiting = ride.requests.filter((r) => r.status === RequestStatus.PENDING).length;
    const isPast = hasEnded(ride);
    let detail = riders > 0 ? plural(riders, 'rider') : 'No riders yet';
    if (isPast) detail = riders > 0 ? `Gave ${plural(riders, 'rider')} a ride` : 'No riders';
    else if (waiting > 0) detail += ` · ${plural(waiting, 'request')} waiting`;
    return {
      key: `ride-${ride.id}`,
      rideId: ride.id,
      role: 'Driver',
      start: ride.departureTime,
      route: `${areaName(ride.origin)} → ${areaName(ride.destination)}`,
      detail,
      people: ride.requests
        .filter((r) => r.status === RequestStatus.ACCEPTED)
        .map((r) => ({ id: r.riderId, name: shortName(r.rider) })),
      status: rideStatus[ride.status],
      isPast,
      canRate: riders > 0,
      feedback: ride.requests
        .filter((r) => r.status === RequestStatus.ACCEPTED)
        .map((r) => ({
          requestId: r.id,
          rideId: ride.id,
          otherId: r.riderId,
          otherName: shortName(r.rider),
          myRole: 'Driver' as const,
          myConfirmed: r.driverConfirmed,
          otherConfirmed: r.riderConfirmed,
          myVerified: Boolean(r.driverLocVerified),
          otherVerified: Boolean(r.riderLocVerified),
          myMiles: r.driverLocMiles,
          pointsAwarded: r.pointsAwarded,
          rated: rated.has(`${ride.id}:${r.riderId}`),
        })),
    };
  });

  const riding: Ride[] = user.rideRequests.map((request) => ({
    key: `request-${request.id}`,
    rideId: request.rideId,
    role: 'Rider',
    start: request.ride.departureTime,
    route: `${areaName(request.ride.origin)} → ${areaName(request.ride.destination)}`,
    detail: `With ${shortName(request.ride.driver)}`,
    people: [{ id: request.ride.driverId, name: shortName(request.ride.driver) }],
    status: request.ride.status === RideStatus.CANCELLED ? 'Cancelled' : requestStatus[request.status],
    isPast: hasEnded(request.ride),
    canRate: true,
    cancellableRequestId: request.status === RequestStatus.PENDING ? request.id : undefined,
    feedback: request.status === RequestStatus.ACCEPTED ? [{
      requestId: request.id,
      rideId: request.rideId,
      otherId: request.ride.driverId,
      otherName: shortName(request.ride.driver),
      myRole: 'Rider' as const,
      myConfirmed: request.riderConfirmed,
      otherConfirmed: request.driverConfirmed,
      myVerified: Boolean(request.riderLocVerified),
      otherVerified: Boolean(request.driverLocVerified),
      myMiles: request.riderLocMiles,
      pointsAwarded: request.pointsAwarded,
      rated: rated.has(`${request.rideId}:${request.ride.driverId}`),
    }] : [],
  }));

  const all = [...driving, ...riding];
  const upcoming = all.filter((r) => !r.isPast).sort((a, b) => a.start.getTime() - b.start.getTime());
  // Past rides only list rides that happened: not cancelled, and only seats the driver accepted.
  const past = all
    .filter((r) => r.isPast && r.status !== 'Cancelled' && (r.role === 'Driver' || r.status === 'Confirmed'))
    .sort((a, b) => b.start.getTime() - a.start.getTime());

  const scores = user.ratingsReceived.map((r) => r.score);
  const rating = scores.length > 0 ? (scores.reduce((sum, s) => sum + s, 0) / scores.length).toFixed(1) : null;
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email;
  const initials = (user.firstName.charAt(0) + user.lastName.charAt(0)).toUpperCase() || user.email.charAt(0).toUpperCase();

  return {
    profile: {
      initials,
      name,
      email: user.email,
      homeArea: areaName(user.homeArea),
      car: user.activeCar?.description ?? null,
      seats: user.activeCar?.seats ?? 0,
      rating,
      points: user.points,
      ridesTaken: user.rideRequests.filter((request) => (
        request.status === RequestStatus.ACCEPTED && request.ride.status === RideStatus.COMPLETED
      )).length,
      ridesGiven: user.ridesDriven.filter((ride) => (
        ride.status === RideStatus.COMPLETED && ride.requests.some((request) => request.status === RequestStatus.ACCEPTED)
      )).length,
    },
    upcoming,
    past,
  };
};

const initials = (name: string) => name.split(' ').map((part) => part.charAt(0)).join('').slice(0, 2).toUpperCase();

/** A departure-board row in the Find a Ride hierarchy: time, face, route, then status and actions. */
const RideRow = ({ ride, action }: { ride: Ride; action: ReactNode }) => {
  const roleClass = ride.role === 'Driver' ? styles.driver : styles.rider;
  const when = formatRideDate(ride.start);
  const [day, time] = when.split(' · ');
  const [clock, meridiem] = time.split(' ');
  const faces = ride.people.slice(0, 2);

  return (
    <div className={ride.isPast ? `${styles.rideRow} ${styles.pastRow}` : styles.rideRow} data-testid="my-ride">
      <time className={styles.departure} dateTime={ride.start.toISOString()}>
        <strong className={styles.clock}>{clock}<small>{meridiem}</small></strong>
        <span className={styles.day}>{day}</span>
      </time>
      <div className={styles.faces}>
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
          <span className={styles.code}>Ride #{ride.rideId}</span>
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
          <RiderPass profile={profile} />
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
