'use client';

import { unwrap } from '@/lib/actionResult';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { yupResolver } from '@hookform/resolvers/yup';
import { Controller, useForm } from 'react-hook-form';
import { Badge, Button, Card, Col, Container, Form, Row } from 'react-bootstrap';
import Swal from 'sweetalert2';
import Avatar from '@/components/Avatar';
import ProfileLink from '@/components/ProfileCard';
import RatingBadge from '@/components/RatingBadge';
import { AREAS } from '@/lib/areas';
import type { RatingSummary } from '@/lib/ratings';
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
  requests: { id: number; riderId: number; status: string; riderName: string; riderAvatar: string | null; riderRating?: RatingSummary }[];
};

type DriveClientProps = {
  driverEmail: string;
  profile: { name: string; homeArea: string; car: string; seats: number; points: number };
  rides: PostedRide[];
};

const green = '#103C30';

const classTimes = [
  { label: 'Arrive by 8:30 for a 9:00 class', time: '08:30' },
  { label: 'Arrive by 10:00', time: '10:00' },
  { label: 'Leave after 3:00', time: '15:00' },
  { label: 'Leave after 4:30', time: '16:30' },
];

const classDays = [
  { label: 'Mon/Wed/Fri', days: [1, 3, 5] },
  { label: 'Tue/Thu', days: [2, 4] },
];

// Hawaii is UTC-10 year-round. Use UTC methods on the shifted clock
// so the next class day does not depend on the browser's time zone.
const nextClassDeparture = (time: string, days: number[]) => {
  const now = new Date();
  const local = new Date(now.getTime() - 10 * 60 * 60 * 1000);
  const [hour, minute] = time.split(':').map(Number);
  local.setUTCHours(hour, minute, 0, 0);
  while (!days.includes(local.getUTCDay()) || local.getTime() + 10 * 60 * 60 * 1000 <= now.getTime()) {
    local.setUTCDate(local.getUTCDate() + 1);
  }
  return local.toISOString().slice(0, 16);
};

const rideAlert = Swal.mixin({
  confirmButtonColor: green,
  showClass: { popup: 'ride-feedback-in' },
  hideClass: { popup: 'ride-feedback-out' },
});

const DriveClient = ({ driverEmail, profile, rides }: DriveClientProps) => {
  const router = useRouter();
  const [responding, setResponding] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [dayPattern, setDayPattern] = useState(0);
  const [presetTime, setPresetTime] = useState('08:30');
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RideFormValues>({
    resolver: yupResolver(RideSchema),
    defaultValues: { origin: '', destination: '', seats: 3, notes: '' },
  });

  const applyPreset = (time: string, pattern: number) => {
    setPresetTime(time);
    setDayPattern(pattern);
    setValue('departureTime', new Date(`${nextClassDeparture(time, classDays[pattern].days)}:00-10:00`), {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  };

  const postRide = async (values: RideFormValues) => {
    try {
      unwrap(await createRide({ ...values, driverEmail }));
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
      unwrap(await cancelRide(rideId, driverEmail));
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
      unwrap(await respondToRequest(requestId, driverEmail, status === 'ACCEPTED'));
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
    <main className="ride-ui-pass drive-mobile">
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
          <Col xs={12} lg={5}>
            <Card className="shadow-sm">
              <Card.Body className="p-4">
                <h4 className="fw-bold mb-3">Post a Ride</h4>
                <Form noValidate onSubmit={handleSubmit(postRide)}>
                  <Form.Group className="mb-3" controlId="rideFrom">
                    <Form.Label>From</Form.Label>
                    <Form.Select aria-invalid={!!errors.origin} isInvalid={!!errors.origin} {...register('origin')}>
                      <option value="">Choose starting area</option>
                      <optgroup label="Neighborhoods">{AREAS.filter((area) => !area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
                      <optgroup label="Campus spots (exact)">{AREAS.filter((area) => area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.origin?.message}</Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="rideTo">
                    <Form.Label>Destination</Form.Label>
                    <Form.Select aria-invalid={!!errors.destination} isInvalid={!!errors.destination} {...register('destination')}>
                      <option value="">Choose destination</option>
                      <optgroup label="Neighborhoods">{AREAS.filter((area) => !area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
                      <optgroup label="Campus spots (exact)">{AREAS.filter((area) => area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.destination?.message}</Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="rideDepartureTime">
                    <Form.Label>Departure date and time</Form.Label>
                    <div className="mb-2">
                      <div className="small text-muted mb-1">Class days</div>
                      <div className="d-flex flex-wrap gap-2 mb-2" role="group" aria-label="Class days">
                        {classDays.map((pattern, index) => (
                          <Button
                            key={pattern.label}
                            type="button"
                            size="sm"
                            variant={dayPattern === index ? 'success' : 'outline-success'}
                            aria-pressed={dayPattern === index}
                            onClick={() => applyPreset(presetTime, index)}
                          >
                            {pattern.label}
                          </Button>
                        ))}
                      </div>
                      <div className="d-flex flex-wrap gap-2" role="group" aria-label="Class-time presets">
                        {classTimes.map((preset) => (
                          <Button
                            key={preset.time}
                            type="button"
                            size="sm"
                            variant="outline-success"
                            onClick={() => applyPreset(preset.time, dayPattern)}
                          >
                            {preset.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                    <Controller
                      name="departureTime"
                      control={control}
                      render={({ field }) => (
                        <Form.Control
                          type="datetime-local"
                          name={field.name}
                          ref={field.ref}
                          onBlur={field.onBlur}
                          value={field.value instanceof Date && Number.isFinite(field.value.getTime())
                            ? new Date(field.value.getTime() - 10 * 60 * 60 * 1000).toISOString().slice(0, 16) : ''}
                          onChange={(event) => field.onChange(new Date(`${event.target.value}:00-10:00`))}
                          aria-invalid={!!errors.departureTime}
                          isInvalid={!!errors.departureTime}
                        />
                      )}
                    />
                    <Form.Text>Hawaiʻi time. Adjust departure time for your travel needs.</Form.Text>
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

          <Col xs={12} lg={7}>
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
                          <p className="small text-muted mb-0">Ride #{ride.id}</p>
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
                                <span>
                                  <ProfileLink userId={request.riderId} label={request.riderName}>
                                    <Avatar name={request.riderName} avatar={request.riderAvatar} className="me-2" />
                                    <strong>{request.riderName}</strong>
                                  </ProfileLink>
                                  <RatingBadge rating={request.riderRating} className="ms-2" />
                                </span>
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
