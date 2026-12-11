'use client';

import { unwrap } from '@/lib/actionResult';
import RideFeedback, { type FeedbackEntry } from '@/app/my-rides/RideFeedback';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { yupResolver } from '@hookform/resolvers/yup';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Button, Card, Col, Container, Form, Row } from 'react-bootstrap';
import Swal from 'sweetalert2';
import Avatar from '@/components/Avatar';
import type { PinMode } from '@/components/FindRideMap';
import ProfileLink from '@/components/ProfileCard';
import RatingBadge from '@/components/RatingBadge';
import { AREAS, getArea } from '@/lib/areas';
import { nearestArea, type Point } from '@/lib/matching';
import type { RatingSummary } from '@/lib/ratings';
import { cancelRide, createRide } from '@/lib/rideActions';
import { respondToRequest } from '@/lib/requestActions';
import { RIDE_NOTE_MAX } from '@/lib/textChecks';
import { MAX_DAYS_AHEAD, RideSchema, type RideFormValues } from '@/lib/validationSchemas';

const RidePinMap = dynamic(() => import('@/components/FindRideMap'), {
  ssr: false,
  loading: () => <p className="text-muted small">Loading map…</p>,
});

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
  feedback: FeedbackEntry[];
  requests: { id: number; riderId: number; status: string; riderName: string; riderAvatar: string | null; riderRating?: RatingSummary }[];
};

type DriveClientProps = {
  driverEmail: string;
  profile: { name: string; homeArea: string; car: string; seats: number; points: number };
  rides: PostedRide[];
};

const green = '#103C30';

const CAMPUS_ID = 'manoa-campus';

// Going to campus: the class start time. The ride leaves early enough to get there 15 minutes before it.
const classStarts = [
  { label: '9:00 class', time: '09:00' },
  { label: '10:30 class', time: '10:30' },
  { label: '12:00 class', time: '12:00' },
];

// Leaving campus: when class lets out. The ride leaves 15 minutes after, so riders can walk to the pickup.
const classEnds = [
  { label: 'After 1:30', time: '13:30' },
  { label: 'After 3:00', time: '15:00' },
  { label: 'After 4:30', time: '16:30' },
];

const classDays = [
  { label: 'MWF', name: 'Mon/Wed/Fri', days: [1, 3, 5] },
  { label: 'TTh', name: 'Tue/Thu', days: [2, 4] },
];

const BUFFER_MINUTES = 15;

// Rough Oʻahu drive time: straight-line miles x 1.4 for roads at about 30 mph, plus 5 minutes to park, rounded up to 5.
const driveMinutes = (areaId: string) => {
  const miles = getArea(areaId)?.milesToCampus ?? 0;
  return Math.max(10, Math.ceil((miles * 2.8 + 5) / 5) * 5);
};

const shiftTime = (time: string, minutes: number) => {
  const [hour, minute] = time.split(':').map(Number);
  const total = hour * 60 + minute + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

// The departure for a class preset: early enough to arrive before class, or just after it ends.
const departureTime = (time: string, origin: string, toCampus: boolean) => (toCampus
  ? shiftTime(time, -(BUFFER_MINUTES + driveMinutes(origin)))
  : shiftTime(time, BUFFER_MINUTES));

const clock = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return `${((hour + 11) % 12) + 1}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
};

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
  const [preset, setPreset] = useState<string | null>(null);
  const [pinMode, setPinMode] = useState<PinMode>('pickup');
  const [pins, setPins] = useState<Partial<Record<PinMode, Point>>>({});
  const [pinError, setPinError] = useState(false);
  // Latest departure the date picker allows (#222), in Hawaii time, fixed when the page loads.
  const [latestDeparture] = useState(() => new Date(Date.now() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000 - 10 * 60 * 60 * 1000).toISOString().slice(0, 16));
  const {
    register,
    control,
    setValue,
    getValues,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RideFormValues>({
    resolver: yupResolver(RideSchema),
    defaultValues: { origin: '', destination: '', seats: 3, notes: '' },
  });

  const origin = useWatch({ control, name: 'origin' });
  const destination = useWatch({ control, name: 'destination' });
  // Only show the presets that fit the trip's direction; other trips just use the date and time box.
  const toCampus = destination === CAMPUS_ID && origin !== CAMPUS_ID;
  const fromCampus = origin === CAMPUS_ID && destination !== CAMPUS_ID;
  const presets = toCampus ? classStarts : fromCampus ? classEnds : [];
  const departureFor = (time: string) => departureTime(time, origin, toCampus);
  const activePreset = presets.find((item) => item.time === preset);
  const presetHint = activePreset && (toCampus
    ? `Leaves ${clock(departureFor(activePreset.time))}, about ${driveMinutes(origin)} min from ${getArea(origin)?.name}, so you're on campus by ${clock(shiftTime(activePreset.time, -BUFFER_MINUTES))}.`
    : `Leaves ${clock(departureFor(activePreset.time))}, ${BUFFER_MINUTES} min after class lets out.`);

  const applyPreset = (time: string, pattern: number) => {
    setPreset(time);
    setDayPattern(pattern);
    setDeparture(departureFor(time), pattern);
  };

  const setDeparture = (time: string, pattern: number) => {
    setValue('departureTime', new Date(`${nextClassDeparture(time, classDays[pattern].days)}:00-10:00`), {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  };

  const routeChanged = () => {
    const next = getValues();
    const nextToCampus = next.destination === CAMPUS_ID && next.origin !== CAMPUS_ID;
    const nextFromCampus = next.origin === CAMPUS_ID && next.destination !== CAMPUS_ID;
    const fits = (nextToCampus ? classStarts : nextFromCampus ? classEnds : []).some((item) => item.time === preset);
    if (preset && fits) setDeparture(departureTime(preset, next.origin, nextToCampus), dayPattern);
    else setPreset(null);
  };

  const pickPin = (mode: PinMode, point: Point) => {
    setPins((previous) => ({ ...previous, [mode]: point }));
    setPinError(false);
    setValue(mode === 'pickup' ? 'origin' : 'destination', nearestArea(point).id, {
      shouldDirty: true,
      shouldTouch: true,
    });
    routeChanged();
    if (mode === 'pickup' && !destination) setPinMode('dropoff');
  };

  const chooseArea = (mode: PinMode) => {
    setPins((previous) => ({ ...previous, [mode]: undefined }));
    setPinError(false);
    routeChanged();
  };

  const postRide = async (values: RideFormValues) => {
    try {
      unwrap(await createRide({ ...values, ...pins, driverEmail }));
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
        <section className="driver-strip" aria-label="Driver profile">
          <div className="driver-strip-id">
            <span className="driver-strip-avatar" aria-hidden="true">
              {profile.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}
            </span>
            <div>
              <h2>{profile.name}</h2>
              <p>{[profile.car, `${profile.seats} seats`, profile.homeArea].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <dl className="driver-strip-stats">
            <div><dt>Points</dt><dd>{profile.points}</dd></div>
            <div><dt>Posted</dt><dd>{rides.length}</dd></div>
            <div>
              <dt>Active</dt>
              <dd>{rides.filter((ride) => ride.status === 'OPEN' || ride.status === 'FULL').length}</dd>
            </div>
          </dl>
        </section>

        <Row className="g-4">
          <Col xs={12} lg={5}>
            <Card className="shadow-sm">
              <Card.Body className="p-4">
                <h4 className="fw-bold mb-3">Post a Ride</h4>
                <Form noValidate onSubmit={handleSubmit(postRide)}>
                  <fieldset className="mb-3">
                    <legend className="fs-6 fw-semibold mb-1">Pickup and drop-off map</legend>
                    <p className="small text-muted mb-2">Choose a pin, then tap the map or select an area below. Ride Details shows the pins you place.</p>
                    <div className="d-flex flex-wrap gap-2 mb-2">
                      <Button type="button" variant="outline-success" aria-pressed={pinMode === 'pickup'} onClick={() => setPinMode('pickup')}>
                        A · Pickup
                      </Button>
                      <Button type="button" variant="outline-primary" aria-pressed={pinMode === 'dropoff'} onClick={() => setPinMode('dropoff')}>
                        B · Drop-off
                      </Button>
                    </div>
                    <div role="region" aria-label="Ride pin map">
                      <RidePinMap
                        pickup={pins.pickup ?? getArea(origin) ?? null}
                        dropoff={pins.dropoff ?? getArea(destination) ?? null}
                        mode={pinMode}
                        scrollWheelZoom={false}
                        doubleClickZoom={false}
                        onPick={pickPin}
                        onOutside={() => setPinError(true)}
                      />
                    </div>
                    {pinError && <p role="alert" className="small text-danger mt-2 mb-0">Choose a point on Oʻahu.</p>}
                  </fieldset>
                  <Form.Group className="mb-3" controlId="rideFrom">
                    <Form.Label>From</Form.Label>
                    <Form.Select aria-invalid={!!errors.origin} isInvalid={!!errors.origin} {...register('origin', { onChange: () => chooseArea('pickup') })}>
                      <option value="">Choose starting area</option>
                      <optgroup label="Neighborhoods">{AREAS.filter((area) => !area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
                      <optgroup label="Campus spots (exact)">{AREAS.filter((area) => area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.origin?.message}</Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="rideTo">
                    <Form.Label>Destination</Form.Label>
                    <Form.Select aria-invalid={!!errors.destination} isInvalid={!!errors.destination} {...register('destination', { onChange: () => chooseArea('dropoff') })}>
                      <option value="">Choose destination</option>
                      <optgroup label="Neighborhoods">{AREAS.filter((area) => !area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
                      <optgroup label="Campus spots (exact)">{AREAS.filter((area) => area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.destination?.message}</Form.Control.Feedback>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="rideDepartureTime">
                    <Form.Label>Departure date and time</Form.Label>
                    {/* #220: most real rides leave soon, so the quickest choices come first */}
                    <div className="drive-preset-chips mb-2" role="group" aria-label="Leave soon">
                      {[5, 15, 30].map((minutes) => (
                        <button
                          key={minutes}
                          type="button"
                          onClick={() => {
                            setPreset(null);
                            const when = new Date(Date.now() + minutes * 60 * 1000);
                            when.setSeconds(0, 0);
                            setValue('departureTime', when, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                          }}
                        >
                          {minutes === 5 ? 'Leave now (5 min)' : `In ${minutes} min`}
                        </button>
                      ))}
                    </div>
                    {presets.length > 0 && (
                      <div className="drive-presets">
                        <div className="drive-presets-head">
                          <span>{toCampus ? 'Get me there for a' : 'Leave campus'}</span>
                          <div className="drive-days" role="group" aria-label="Class days">
                            {classDays.map((pattern, index) => (
                              <button
                                key={pattern.label}
                                type="button"
                                aria-label={pattern.name}
                                aria-pressed={dayPattern === index}
                                onClick={() => (preset ? applyPreset(preset, index) : setDayPattern(index))}
                              >
                                {pattern.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="drive-preset-chips" role="group" aria-label="Class-time presets">
                          {presets.map((item) => (
                            <button
                              key={item.time}
                              type="button"
                              aria-pressed={preset === item.time}
                              onClick={() => applyPreset(item.time, dayPattern)}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <Controller
                      name="departureTime"
                      control={control}
                      render={({ field }) => (
                        <Form.Control
                          type="datetime-local"
                          max={latestDeparture}
                          name={field.name}
                          ref={field.ref}
                          onBlur={field.onBlur}
                          value={field.value instanceof Date && Number.isFinite(field.value.getTime())
                            ? new Date(field.value.getTime() - 10 * 60 * 60 * 1000).toISOString().slice(0, 16) : ''}
                          onChange={(event) => {
                            setPreset(null);
                            field.onChange(new Date(`${event.target.value}:00-10:00`));
                          }}
                          aria-invalid={!!errors.departureTime}
                          isInvalid={!!errors.departureTime}
                        />
                      )}
                    />
                    <Form.Text data-testid="departure-hint">{presetHint ?? 'Hawaiʻi time.'}</Form.Text>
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
                    <Form.Control as="textarea" rows={3} maxLength={RIDE_NOTE_MAX * 2} isInvalid={!!errors.notes} {...register('notes')} />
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
            <Card className="shadow-sm">
              <Card.Body className="p-4">
                <h4 className="fw-bold mb-3">Your Posted Rides</h4>
                {rides.length === 0 && <p>No rides posted yet.</p>}
                {rides.map((ride) => {
                  const when = new Date(ride.departureTime);
                  const [clock, meridiem] = when.toLocaleTimeString('en-US', {
                    timeZone: 'Pacific/Honolulu', hour: 'numeric', minute: '2-digit',
                  }).split(' ');
                  const active = ride.status === 'OPEN' || ride.status === 'FULL';
                  return (
                    <article key={ride.id} className="posted-ride" data-testid="posted-ride" data-status={ride.status}>
                      <div className="posted-when">
                        <time dateTime={ride.departureTime}>
                          {clock}<small>{meridiem}</small>
                        </time>
                        <span>
                          {when.toLocaleDateString('en-US', { timeZone: 'Pacific/Honolulu', weekday: 'short', month: 'short', day: 'numeric' })}
                        </span>
                        <span className="visually-hidden">
                          {when.toLocaleString('en-US', { timeZone: 'Pacific/Honolulu', dateStyle: 'medium', timeStyle: 'short' })}
                        </span>
                      </div>
                      <div className="posted-route">
                        <p className="posted-title"><b>{ride.from}</b> <span aria-hidden="true">→</span> <b>{ride.to}</b></p>
                        <p className="posted-meta">
                          Seats left: {Math.max(0, ride.seats - ride.acceptedCount)}
                          {' · '}
                          {ride.requestCount} {ride.requestCount === 1 ? 'request' : 'requests'}
                          {' · '}
                          <Link href={`/rides/${ride.id}`}>Ride #{ride.id}</Link>
                        </p>
                        {ride.notes && <p className="posted-note">{ride.notes}</p>}
                      </div>
                      <span className="posted-status">{ride.status.charAt(0) + ride.status.slice(1).toLowerCase()}</span>

                      {ride.requests.length > 0 && (
                        <ul className="posted-requests" aria-label="Seat requests">
                          {ride.requests.map((request) => (
                            <li key={request.id} data-testid="seat-request">
                              <ProfileLink userId={request.riderId} label={request.riderName} className="posted-rider">
                                <Avatar name={request.riderName} avatar={request.riderAvatar} className="posted-rider-avatar" />
                                <strong>{request.riderName}</strong>
                              </ProfileLink>
                              <RatingBadge rating={request.riderRating} className="posted-rating" />
                              <span className="posted-request-status" data-status={request.status}>
                                {request.status.charAt(0) + request.status.slice(1).toLowerCase()}
                              </span>
                              {request.status === 'PENDING' && active && (
                                <span className="posted-request-actions">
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
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                      {ride.feedback.length > 0 && (
                        <div className="posted-actions">
                          <div className="w-100">
                            <h6 className="fw-semibold mb-2">Rate your riders</h6>
                            <RideFeedback entries={ride.feedback} ratingOnly />
                          </div>
                        </div>
                      )}
                      {active && (
                        <div className="posted-actions">
                          <Button
                            variant="outline-danger"
                            size="sm"
                            disabled={cancelling !== null || responding !== null}
                            onClick={() => handleCancel(ride.id)}
                          >
                            {cancelling === ride.id ? 'Cancelling...' : 'Cancel Ride'}
                          </Button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    </main>
  );
};

export default DriveClient;
