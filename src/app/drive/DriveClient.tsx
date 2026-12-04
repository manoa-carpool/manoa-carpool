'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { yupResolver } from '@hookform/resolvers/yup';
import { useForm } from 'react-hook-form';
import { Badge, Button, Card, Col, Container, Form, Row } from 'react-bootstrap';
import Swal from 'sweetalert2';
import { AREAS } from '@/lib/areas';
import { cancelRide, createRide } from '@/lib/rideActions';
import { respondToRequest } from '@/lib/requestActions';
import { RideSchema, type RideFormValues } from '@/lib/validationSchemas';

type PostedRide = {
  id: number;
  from: string;
  to: string;
  departureTime: string;
  seats: number;
  notes: string;
  status: string;
  requestCount: number;
  acceptedCount: number;
  requests: { id: number; status: string; riderName: string }[];
};

type DriveClientProps = {
  driverEmail: string;
  profile: { name: string; homeArea: string; car: string; seats: number; points: number };
  rides: PostedRide[];
};

const green = '#103C30';

const rideAlert = Swal.mixin({
  confirmButtonColor: green,
  showClass: { popup: 'ride-feedback-in' },
  hideClass: { popup: 'ride-feedback-out' },
});

const DriveClient = ({ driverEmail, profile, rides }: DriveClientProps) => {
  const router = useRouter();
  const [responding, setResponding] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RideFormValues>({
    resolver: yupResolver(RideSchema),
    defaultValues: { origin: '', destination: '', seats: 3, notes: '' },
  });

  const postRide = async (values: RideFormValues) => {
    try {
      await createRide({ ...values, driverEmail });
      await rideAlert.fire({ icon: 'success', title: 'Ride posted!', text: 'Your ride is saved.' });
      router.refresh();
    } catch (error) {
      await rideAlert.fire({
        icon: 'error',
        title: 'Could not post ride',
        text: error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  const handleCancel = async (rideId: number) => {
    const confirmation = await rideAlert.fire({
      icon: 'warning',
      title: 'Cancel this ride?',
      showCancelButton: true,
      confirmButtonText: 'Cancel ride',
    });
    if (!confirmation.isConfirmed) return;
    setCancelling(rideId);
    try {
      await cancelRide(rideId, driverEmail);
      await rideAlert.fire({ icon: 'success', title: 'Ride cancelled' });
      router.refresh();
    } catch (error) {
      await rideAlert.fire({
        icon: 'error',
        title: 'Could not cancel ride',
        text: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setCancelling(null);
    }
  };

  const handleResponse = async (requestId: number, status: 'ACCEPTED' | 'DECLINED') => {
    setResponding(requestId);
    try {
      await respondToRequest(requestId, driverEmail, status === 'ACCEPTED');
      router.refresh();
    } catch (error) {
      await rideAlert.fire({
        icon: 'error',
        title: 'Could not respond to request',
        text: error instanceof Error ? error.message : 'Please try again.',
      });
      router.refresh();
    } finally {
      setResponding(null);
    }
  };

  return (
    <main className="ride-ui-pass">
      <Container className="py-4">
        <h1 className="fw-bold mb-4">Drive</h1>
        <Card className="mb-4 shadow-sm">
          <Card.Body>
            <h4 className="fw-bold mb-3">Driver Profile</h4>
            <Row className="g-3">
              <Col md={4}>
                <h5 className="fw-bold">{profile.name}</h5>
                <p className="text-muted mb-1">{driverEmail}</p>
                <Badge bg="success">Signed-in Driver</Badge>
              </Col>
              <Col md={4}>
                <p className="mb-1"><strong>Car:</strong> {profile.car}</p>
                <p className="mb-1"><strong>Seats:</strong> {profile.seats}</p>
                <p className="mb-1"><strong>Home Area:</strong> {profile.homeArea}</p>
              </Col>
              <Col md={4}>
                <p className="mb-1"><strong>Points:</strong> {profile.points}</p>
                <p className="text-muted mb-0">Rides posted: {rides.length}</p>
              </Col>
            </Row>
          </Card.Body>
        </Card>

        <Row className="g-4">
          <Col lg={5}>
            <Card className="shadow-sm">
              <Card.Body className="p-4">
                <h4 className="fw-bold mb-3">Post a Ride</h4>
                <Form noValidate onSubmit={handleSubmit(postRide)}>
                  <Form.Group className="mb-3" controlId="rideFrom">
                    <Form.Label>From</Form.Label>
                    <Form.Select aria-invalid={!!errors.origin} isInvalid={!!errors.origin} {...register('origin')}>
                      <option value="">Choose starting area</option>
                      {AREAS.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.origin?.message}</Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="rideTo">
                    <Form.Label>Destination</Form.Label>
                    <Form.Select aria-invalid={!!errors.destination} isInvalid={!!errors.destination} {...register('destination')}>
                      <option value="">Choose destination</option>
                      {AREAS.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.destination?.message}</Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="rideDepartureTime">
                    <Form.Label>Departure date and time</Form.Label>
                    <Form.Control
                      type="datetime-local"
                      aria-invalid={!!errors.departureTime}
                      isInvalid={!!errors.departureTime}
                      {...register('departureTime', { valueAsDate: true })}
                    />
                    <Form.Control.Feedback type="invalid">{errors.departureTime?.message}</Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="rideSeats">
                    <Form.Label>Open Seats</Form.Label>
                    <Form.Control
                      type="number"
                      min={1}
                      max={7}
                      step={1}
                      aria-invalid={!!errors.seats}
                      isInvalid={!!errors.seats}
                      {...register('seats', { valueAsNumber: true })}
                    />
                    <Form.Control.Feedback type="invalid">{errors.seats?.message}</Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="rideNotes">
                    <Form.Label>Notes (optional)</Form.Label>
                    <Form.Control as="textarea" rows={3} maxLength={1000} isInvalid={!!errors.notes} {...register('notes')} />
                    <Form.Control.Feedback type="invalid">{errors.notes?.message}</Form.Control.Feedback>
                  </Form.Group>

                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-100"
                    style={{ backgroundColor: green, borderColor: green }}
                  >
                    {isSubmitting ? 'Posting...' : 'Post Ride'}
                  </Button>
                </Form>
              </Card.Body>
            </Card>
          </Col>

          <Col lg={7}>
            <Card className="shadow-sm mb-4">
              <Card.Body className="p-4">
                <h4 className="fw-bold mb-3">Your Stats</h4>
                <Row className="text-center ride-stats">
                  {[
                    { value: profile.points, label: 'Points' },
                    { value: rides.length, label: 'Rides Posted' },
                    { value: rides.filter((ride) => ride.status === 'OPEN' || ride.status === 'FULL').length, label: 'Active Rides' },
                  ].map((stat) => (
                    <Col key={stat.label} xs={4}>
                      <h2 className="fw-bold">{stat.value}</h2>
                      <span>{stat.label}</span>
                    </Col>
                  ))}
                </Row>
              </Card.Body>
            </Card>

            <Card className="shadow-sm">
              <Card.Body className="p-4">
                <h4 className="fw-bold mb-3">Your Posted Rides</h4>
                {rides.length === 0 && <p>No rides posted yet.</p>}
                {rides.map((ride) => (
                  <Card key={ride.id} className="mb-3 ride-departure">
                    <Card.Body>
                      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
                        <div>
                          <p className="ride-departure-time mb-2">
                            {new Date(ride.departureTime).toLocaleString('en-US', {
                              timeZone: 'Pacific/Honolulu', dateStyle: 'medium', timeStyle: 'short',
                            })}
                          </p>
                          <h5 className="fw-bold">{ride.from} → {ride.to}</h5>
                        </div>
                        <Badge bg={ride.status === 'CANCELLED' ? 'secondary' : 'success'}>
                          {ride.status}
                        </Badge>
                      </div>
                      {ride.notes && <p className="mb-2">{ride.notes}</p>}
                      <p className="text-muted mb-2">Seats left: {Math.max(0, ride.seats - ride.acceptedCount)}</p>
                      <p className="text-muted mb-2">Seat requests: {ride.requestCount}</p>
                      {ride.requests.length > 0 && (
                        <ul className="list-unstyled mb-3" aria-label="Seat requests">
                          {ride.requests.map((request) => (
                              <li key={request.id} data-testid="seat-request" className="border rounded p-2 mb-2">
                                <div className="d-flex justify-content-between align-items-center gap-2">
                                  <strong>{request.riderName}</strong>
                                  <Badge bg={request.status === 'ACCEPTED' ? 'success' : 'secondary'}>
                                    {request.status.charAt(0) + request.status.slice(1).toLowerCase()}
                                  </Badge>
                                </div>
                                {request.status === 'PENDING' && (ride.status === 'OPEN' || ride.status === 'FULL') && (
                                  <div className="d-flex flex-wrap gap-2 mt-2">
                                    <Button
                                      size="sm"
                                      variant="success"
                                      disabled={responding !== null || cancelling !== null || ride.status === 'FULL'
                                        || ride.acceptedCount >= ride.seats}
                                      onClick={() => handleResponse(request.id, 'ACCEPTED')}
                                    >
                                      Accept
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline-danger"
                                      disabled={responding !== null || cancelling !== null}
                                      onClick={() => handleResponse(request.id, 'DECLINED')}
                                    >
                                      Decline
                                    </Button>
                                  </div>
                                )}
                              </li>
                          ))}
                        </ul>
                      )}
                      {(ride.status === 'OPEN' || ride.status === 'FULL') && (
                        <Button
                          variant="outline-danger"
                          size="sm"
                          disabled={cancelling !== null || responding !== null}
                          onClick={() => handleCancel(ride.id)}
                        >
                          {cancelling === ride.id ? 'Cancelling...' : 'Cancel Ride'}
                        </Button>
                      )}
                    </Card.Body>
                  </Card>
                ))}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    </main>
  );
};

export default DriveClient;
