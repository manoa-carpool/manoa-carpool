
'use client';

import { unwrap } from '@/lib/actionResult';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState } from 'react';
import Swal from 'sweetalert2';
import { Badge, Button, Card, Col, Container, Row } from 'react-bootstrap';
import {
  ArrowLeft,
  CarFrontFill,
  Clock,
  GeoAltFill,
  PeopleFill,
} from 'react-bootstrap-icons';
import RatingBadge from '@/components/RatingBadge';
import type { RatingSummary } from '@/lib/ratings';
import { requestSeat } from '@/lib/requestActions';

import TripCard from '@/components/TripCard';

const RideRouteMap = dynamic(() => import('@/components/RideRouteMap'), {
  ssr: false,
  loading: () => (
    <div className="p-4 text-muted text-center">
      Loading route map...
    </div>
  ),
});

const green = '#103C30';

const rideAlert = Swal.mixin({
  confirmButtonColor: green,
  showClass: { popup: 'ride-feedback-in' },
  hideClass: { popup: 'ride-feedback-out' },
});

export type RideDetail = {
  id: number;
  driver: string;
  driverRating?: RatingSummary;
  car: string;
  from: string;
  to: string;
  pickup: [number, number];
  destination: [number, number];
  status: string;
  departure: string;
  day: string;
  seats: number;
  notes: string;
  acceptedRiders: { id: number; name: string; homeArea: string }[];
};

/** What the signed-in viewer can do on this ride (#157). */
export type Viewer = {
  email: string | null;
  isDriver: boolean;
  requestStatus: string | null;
};

/* Ride Details: Donald's page (#100), now filled from the database with a working Request Seat (#157) */
export default function RideDetailClient({ ride, viewer }: { ride: RideDetail; viewer: Viewer }) {
  const [status, setStatus] = useState(viewer.requestStatus);
  const [busy, setBusy] = useState(false);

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

  let note = 'The driver will accept or decline your request.';
  if (!viewer.email) note = 'Sign in to request a seat.';
  else if (viewer.isDriver) note = 'This is your ride. Manage rider requests on the Offer a Ride page.';
  else if (status === 'PENDING') note = 'Requested. Waiting for the driver.';
  else if (status === 'ACCEPTED') note = 'You have a seat on this ride.';
  else if (status === 'DECLINED') note = 'The driver declined this request.';
  else if (ride.seats < 1) note = 'This ride is full.';
  const canRequest = !!viewer.email && !viewer.isDriver && ride.seats > 0
    && (status === null || status === 'CANCELLED');
  let label = 'Request Seat';
  if (status === 'PENDING') label = 'Requested';
  else if (status === 'ACCEPTED') label = 'Seat confirmed';

  // #216/#220: people on the ride see the Trip card; the sticky request bar is only for people who can still ask
  const member = viewer.isDriver || status === 'ACCEPTED';
  const showSeatBar = !viewer.isDriver && status !== 'ACCEPTED';

  return (
    <main
      className={`flex-grow-1 ride-ui-pass ride-details-mobile${showSeatBar ? ' has-seat-action' : ''}`}
    >
      <Container className="py-4 py-md-5">

        {/* Back navigation */}
        <Link
          href="/rides"
          className="ride-back text-decoration-none d-inline-flex align-items-center gap-2 mb-3"
          style={{ color: green }}
        >
          <ArrowLeft aria-hidden="true" />
          Back to rides
        </Link>

        {/* Page heading */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
          <h1 className="fw-bold mb-0" style={{ color: green }}>
            Ride Details
          </h1>
          {/* every ride has its own code, so look-alike rides are easy to tell apart (#191) */}
          <span className="badge text-bg-light border fs-6 me-auto" data-testid="ride-code">Ride #{ride.id}</span>

          <Badge bg="success" className="fs-6">
            {ride.seats} {ride.seats === 1 ? 'seat' : 'seats'} available
          </Badge>
        </div>

        {/* Live ride (#189): only the driver and accepted riders see it */}
        {/* Meet up (#194, #158): pickup spot, pickup code, and ride chat for the same people */}
        {/* Trip mode (#216): the driver and accepted riders get one step-by-step card */}
        {member && ride.status !== 'CANCELLED' && <TripCard rideId={ride.id} rideOver={ride.status === 'COMPLETED'} center={ride.pickup} stops={{ pickup: ride.pickup, dropoff: ride.destination, from: ride.from, to: ride.to }} />}

        {/* everything else about the ride; folded away for people on the ride so the Trip card stays first */}
        <details className={member ? 'ride-info-fold' : 'ride-info-open'} open>
        <summary>Ride info: route, times, driver, and riders</summary>

        {/* Full-width route map at the top */}
        <Card className="border-0 shadow-sm overflow-hidden mb-4">
          <Card.Body className="p-4 pb-2">
            <h2
              className="h4 fw-bold mb-1"
              style={{ color: green }}
            >
              Route Map
            </h2>

            <p className="text-muted small mb-0">
              Route from {ride.from} to {ride.to}
            </p>
          </Card.Body>

          <RideRouteMap
            pickup={ride.pickup}
            destination={ride.destination}
            from={ride.from}
            to={ride.to}
          />
        </Card>

        {/* Trip information and driver profile */}
        <Row className="g-4">

          {/* Left column */}
          <Col lg={8}>
            <Card className="border-0 shadow-sm h-100">
              <Card.Body className="p-4">

                <h2
                  className="h4 fw-bold mb-4"
                  style={{ color: green }}
                >
                  Trip Information
                </h2>

                <Row className="g-4">

                  {/* Departure */}
                  <Col sm={6}>
                    <div className="text-muted small mb-1">
                      <Clock aria-hidden="true" /> Departure
                    </div>
                    <p className="mb-0 fw-semibold ride-departure-time">
                      {ride.departure}
                    </p>
                    <p className="text-muted small mb-0">
                      {ride.day}
                    </p>
                  </Col>

                  {/* Starting location */}
                  <Col sm={6}>
                    <div className="text-muted small mb-1">
                      <GeoAltFill aria-hidden="true" /> From
                    </div>
                    <h3 className="h5 fw-semibold">
                      {ride.from}
                    </h3>
                  </Col>

                  {/* Destination */}
                  <Col sm={6}>
                    <div className="text-muted small mb-1">
                      <GeoAltFill aria-hidden="true" /> To
                    </div>
                    <h3 className="h5 fw-semibold">
                      {ride.to}
                    </h3>
                  </Col>

                  {/* Seats */}
                  <Col sm={6}>
                    <div className="text-muted small mb-1">
                      <PeopleFill aria-hidden="true" /> Seats Left
                    </div>
                    <p className="mb-0 fw-semibold">
                      {ride.seats} available
                    </p>
                  </Col>
                </Row>

                <hr className="my-4" />

                {/* Notes */}
                <h3 className="h6 fw-bold">
                  Driver Notes
                </h3>

                <p className="mb-0" style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>
                  {ride.notes || 'No notes from the driver.'}
                </p>
              </Card.Body>
            </Card>
          </Col>

          {/* Right column */}
          <Col lg={4}>
            <Card className="border-0 shadow-sm h-100">
              <Card.Body className="p-4">

                <h2
                  className="h4 fw-bold mb-3"
                  style={{ color: green }}
                >
                  {viewer.isDriver ? 'You’re driving' : 'Your Driver'}
                </h2>

                <div className="d-flex align-items-center gap-3 mb-3">

                  {/* Driver avatar */}
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                    style={{
                      backgroundColor: '#eef7f0',
                      color: green,
                      width: 56,
                      height: 56,
                    }}
                  >
                    <CarFrontFill
                      size={28}
                      aria-hidden="true"
                    />
                  </div>

                  {/* Driver name and rating */}
                  <div>
                    <h3 className="h5 fw-bold mb-1">
                      {ride.driver}
                      <RatingBadge rating={ride.driverRating} className="ms-2" />
                    </h3>
                    <div className="text-muted small">UH driver</div>
                  </div>
                </div>

                {/* Vehicle */}
                <p className="mb-2">
                  <strong>Car:</strong> {ride.car}
                </p>

                <Badge bg="success" className="mb-4">
                  Verified UH driver
                </Badge>

                {/* Responsive seat request action */}
                <div className={showSeatBar ? 'ride-seat-action' : undefined}>
                  {!viewer.isDriver && (
                    <Button
                      className="w-100 fw-bold"
                      style={{ backgroundColor: green, borderColor: green }}
                      disabled={!canRequest || busy}
                      onClick={askForSeat}
                    >
                      {busy ? 'Requesting...' : label}
                    </Button>
                  )}
                  <p className="text-muted small text-center mt-2 mb-0" aria-live="polite">
                    {note}
                  </p>
                </div>

              </Card.Body>
            </Card>
          </Col>
        </Row>

        {/* Accepted riders are provided by the server only for signed-in users. */}
        <Card className="border-0 shadow-sm mt-4">
          <Card.Body className="p-4">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <h2 className="h4 fw-bold mb-0" style={{ color: green }}>
                Accepted Riders
              </h2>
              <Badge bg="success" className="fs-6">
                Seats left: {ride.seats}
              </Badge>
            </div>
            {!viewer.email ? (
              <p className="text-muted mb-0">Sign in to see accepted riders.</p>
            ) : ride.acceptedRiders.length === 0 ? (
              <p className="text-muted mb-0">No accepted riders yet.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {ride.acceptedRiders.map((rider) => (
                  <li key={rider.id} className="list-group-item px-0 py-3">
                    <div className="d-flex align-items-center gap-3">
                      <PeopleFill size={24} style={{ color: green }} aria-hidden="true" />
                      <div>
                        <div className="fw-semibold">{rider.name}</div>
                        <div className="text-muted small">{rider.homeArea}</div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card.Body>
        </Card>
        </details>
      </Container>
    </main>
  );
}
