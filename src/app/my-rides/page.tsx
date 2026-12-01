import type { ReactNode } from 'react';
import Link from 'next/link';
import { Badge, Button, Col, Container, Row } from 'react-bootstrap';
import { ArrowRight, CarFrontFill, HouseDoor, PersonFill, StarFill } from 'react-bootstrap-icons';
import { RequestStatus, RideStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { loggedInProtectedPage } from '@/lib/page-protection';
import { prisma } from '@/lib/prisma';
import { areaName } from './areaName';
import CancelRequestButton from './CancelRequestButton';
import { formatRideDate } from './formatRideDate';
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
  status: Status;
  isPast: boolean;
  /** False for a drive nobody joined, so there is no one to rate. */
  canRate: boolean;
  /** Set for the user's own PENDING request, so the row can offer Cancel. */
  cancellableRequestId?: number;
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
      ratingsReceived: { select: { score: true } },
      ridesDriven: { include: { requests: { select: { status: true } } } },
      rideRequests: { include: { ride: { include: { driver: true } } } },
    },
  });
  if (!user) return null;

  const now = new Date();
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
      status: rideStatus[ride.status],
      isPast,
      canRate: riders > 0,
    };
  });

  const riding: Ride[] = user.rideRequests.map((request) => ({
    key: `request-${request.id}`,
    rideId: request.rideId,
    role: 'Rider',
    start: request.ride.departureTime,
    route: `${areaName(request.ride.origin)} → ${areaName(request.ride.destination)}`,
    detail: `With ${shortName(request.ride.driver)}`,
    status: request.ride.status === RideStatus.CANCELLED ? 'Cancelled' : requestStatus[request.status],
    isPast: hasEnded(request.ride),
    canRate: true,
    cancellableRequestId: request.status === RequestStatus.PENDING ? request.id : undefined,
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
      verifiedUh: user.email.toLowerCase().endsWith('@hawaii.edu'),
      homeArea: areaName(user.homeArea),
      car: user.carDescription,
      seats: user.seatsAvailable,
      rating,
      points: user.points,
    },
    upcoming,
    past,
  };
};

/** One ride row: role icon and tag, ride info with the Details link under it, and a status or action on the right. */
const RideRow = ({ ride, action }: { ride: Ride; action: ReactNode }) => {
  const roleClass = ride.role === 'Driver' ? styles.driver : styles.rider;
  const when = formatRideDate(ride.start);
  return (
    <div className={styles.rideRow} data-testid="my-ride">
      <div className={styles.rideBody}>
        <div className={`${styles.roleIcon} ${roleClass}`} aria-hidden="true">
          {ride.role === 'Driver' ? <CarFrontFill size={22} /> : <PersonFill size={22} />}
        </div>
        <div className={styles.rideText}>
          <div className={styles.title}>
            <span className={`${styles.roleTag} ${roleClass}`}>{ride.role}</span>
            <strong>{when}</strong> <span className={styles.route}>{ride.route}</span>
          </div>
          <div className={styles.detail}>{ride.detail}</div>
          <Link
            href={`/rides/${ride.rideId}`}
            className={styles.detailsLink}
            aria-label={`Details for ${ride.route}, ${when}`}
          >
            Details <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className={styles.actions}>{action}</div>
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
        <Container id="my-rides-page">
          <div className={styles.card}>We couldn&apos;t find your account. Try signing out and back in.</div>
        </Container>
      </main>
    );
  }

  const { profile, upcoming, past } = data;

  return (
    <main className={styles.page}>
      <Container id="my-rides-page">
        <Row className="g-3">
          <Col md={4}>
            <div className={`${styles.card} text-center`} data-testid="my-profile">
              <div className={styles.avatar} aria-hidden="true">{profile.initials}</div>
              <h2 className="h4 mb-1">{profile.name}</h2>
              <p className={`${styles.detail} mb-3`}>
                {profile.email}
                {profile.verifiedUh && ' · Verified UH'}
              </p>
              <hr />
              <p className="mb-2"><HouseDoor aria-hidden="true" /> Home area: {profile.homeArea}</p>
              {profile.car && (
                <p className="mb-2">
                  <CarFrontFill aria-hidden="true" /> {profile.car} · {plural(profile.seats, 'seat')}
                </p>
              )}
              <p className="mb-2">
                <StarFill className="text-warning" aria-hidden="true" />
                {' '}
                {profile.rating ? `${profile.rating} rating` : 'No ratings yet'}
              </p>
              <Badge bg="none" className={styles.points}>{profile.points} points</Badge>
              <Button variant="outline-secondary" className="w-100 mt-3">Edit profile</Button>
            </div>
          </Col>
          <Col md={8}>
            <section className={`${styles.card} mb-3`} aria-labelledby="upcoming-heading">
              <h2 id="upcoming-heading" className="h4 mb-3">Upcoming rides</h2>
              {upcoming.length === 0 && (
                <p className={styles.empty}>
                  No upcoming rides. <Link href="/rides">Find a ride</Link> or <Link href="/drive">offer one</Link>.
                </p>
              )}
              {upcoming.map((ride) => (
                <RideRow
                  key={ride.key}
                  ride={ride}
                  action={(
                    <>
                      <Badge bg="none" pill={false} className={`${styles.statusBadge} ${statusClass[ride.status]}`}>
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
              <h2 id="past-heading" className="h4 mb-3">Past rides</h2>
              {past.length === 0 && <p className={styles.empty}>No past rides yet.</p>}
              {past.map((ride) => (
                <RideRow
                  key={ride.key}
                  ride={ride}
                  action={ride.canRate && (
                    <Button className={styles.rateButton}>{ride.role === 'Rider' ? 'Rate driver' : 'Rate rider'}</Button>
                  )}
                />
              ))}
            </section>
          </Col>
        </Row>
      </Container>
    </main>
  );
};

export default MyRidesPage;
