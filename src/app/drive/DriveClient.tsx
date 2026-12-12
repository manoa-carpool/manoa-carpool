'use client';

import { unwrap } from '@/lib/actionResult';
import RideFeedback, { type FeedbackEntry } from '@/app/my-rides/RideFeedback';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { yupResolver } from '@hookform/resolvers/yup';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Button, Form } from 'react-bootstrap';
import { ArrowLeft, GeoAltFill } from 'react-bootstrap-icons';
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
import styles from './drive.module.css';

const RidePinMap = dynamic(() => import('@/components/FindRideMap'), {
  ssr: false,
  loading: () => <p className={styles.mapLoading}>Loading map…</p>,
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

const green = '#0d4033';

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

const hawaiiWhen = (date: Date) => date.toLocaleString('en-US', {
  timeZone: 'Pacific/Honolulu', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

const rideAlert = Swal.mixin({
  confirmButtonColor: green,
  showClass: { popup: 'ride-feedback-in' },
  hideClass: { popup: 'ride-feedback-out' },
});

const STEP_TITLES = ['Where are you driving?', 'When, and how many seats?', 'Confirm your ride'] as const;
type Step = 0 | 1 | 2;

const areaOptions = (
  <>
    <optgroup label="Neighborhoods">{AREAS.filter((area) => !area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
    <optgroup label="Campus spots (exact)">{AREAS.filter((area) => area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
  </>
);

/**
 * Offer a Ride (#229): route on a map, then time and seats, then notes and review, with Back on each step.
 * "Your rides" lists the rides this driver posted, with seat requests to accept or decline.
 */
const DriveClient = ({ driverEmail, profile, rides }: DriveClientProps) => {
  const router = useRouter();
  // The view lives in the URL, so a notification link to /drive?view=rides works even while on /drive.
  const searchParams = useSearchParams();
  const view = searchParams.get('view') === 'rides' ? 'rides' : 'offer';
  const setView = (next: 'offer' | 'rides') => {
    window.history.replaceState(null, '', next === 'rides' ? '/drive?view=rides' : '/drive');
  };
  const [step, setStep] = useState<Step>(0);
  const [responding, setResponding] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [dayPattern, setDayPattern] = useState(0);
  const [preset, setPreset] = useState<string | null>(null);
  const [pinMode, setPinMode] = useState<PinMode>('pickup');
  const [pins, setPins] = useState<Partial<Record<PinMode, Point>>>({});
  const [pinError, setPinError] = useState(false);
  // Latest departure the date picker allows (#222), in Hawaii time, fixed when the page loads.
  const [loadedAt] = useState(() => Date.now());
  const [latestDeparture] = useState(() => new Date(Date.now() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000 - 10 * 60 * 60 * 1000).toISOString().slice(0, 16));
  const {
    register,
    control,
    setValue,
    getValues,
    trigger,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RideFormValues>({
    resolver: yupResolver(RideSchema),
    defaultValues: { origin: '', destination: '', seats: Math.min(Math.max(profile.seats, 1), 7) || 3, notes: '' },
  });

  const origin = useWatch({ control, name: 'origin' });
  const destination = useWatch({ control, name: 'destination' });
  const departure = useWatch({ control, name: 'departureTime' });
  const seats = useWatch({ control, name: 'seats' });
  // Only show the presets that fit the trip's direction; other trips just use the date and time box.
  const toCampus = destination === CAMPUS_ID && origin !== CAMPUS_ID;
  const fromCampus = origin === CAMPUS_ID && destination !== CAMPUS_ID;
  const presets = toCampus ? classStarts : fromCampus ? classEnds : [];
  const departureFor = (time: string) => departureTime(time, origin, toCampus);
  const activePreset = presets.find((item) => item.time === preset);
  const presetHint = activePreset && (toCampus
    ? `Leaves ${clock(departureFor(activePreset.time))}, about ${driveMinutes(origin)} min from ${getArea(origin)?.name}, so you're on campus by ${clock(shiftTime(activePreset.time, -BUFFER_MINUTES))}.`
    : `Leaves ${clock(departureFor(activePreset.time))}, ${BUFFER_MINUTES} min after class lets out.`);

  // Routes this driver has posted before, newest first, for a one-tap start.
  const pastRoutes = [...new Map(rides.map((ride) => {
    const fromId = AREAS.find((area) => area.name === ride.from)?.id;
    const toId = AREAS.find((area) => area.name === ride.to)?.id;
    return [`${fromId}>${toId}`, { from: ride.from, to: ride.to, fromId, toId }];
  })).values()].filter((route) => route.fromId && route.toId).slice(0, 4);

  const setDeparture = (time: string, pattern: number) => {
    setValue('departureTime', new Date(`${nextClassDeparture(time, classDays[pattern].days)}:00-10:00`), {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  };

  const applyPreset = (time: string, pattern: number) => {
    setPreset(time);
    setDayPattern(pattern);
    setDeparture(departureFor(time), pattern);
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

  const applyPastRoute = (fromId: string, toId: string) => {
    setPins({});
    setValue('origin', fromId, { shouldDirty: true, shouldValidate: true });
    setValue('destination', toId, { shouldDirty: true, shouldValidate: true });
    routeChanged();
  };

  const goTo = async (next: Step) => {
    // moving forward checks the fields on the steps being left, so errors show where they belong
    if (next > step) {
      const fields: (keyof RideFormValues)[] = step === 0 ? ['origin', 'destination'] : ['departureTime', 'seats'];
      if (!(await trigger(fields))) return;
    }
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const postRide = async (values: RideFormValues) => {
    try {
      unwrap(await createRide({ ...values, ...pins, driverEmail }));
      await rideAlert.fire({ icon: 'success', title: 'Ride posted!', text: 'Riders can find it now. You’ll get a notification when someone asks for a seat.' });
      reset({ origin: '', destination: '', seats: values.seats, notes: '' });
      setPins({});
      setPreset(null);
      setStep(0);
      setView('rides');
      router.refresh();
    } catch (error) {
      await rideAlert.fire({
        icon: 'error',
        title: 'Could not post ride',
        text: error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  // a rule broken on an earlier step (like a date too far ahead) sends the driver back to it
  const onInvalid = (invalid: typeof errors) => {
    if (invalid.origin || invalid.destination) setStep(0);
    else if (invalid.departureTime || invalid.seats) setStep(1);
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

  const activeRides = rides.filter((ride) => ride.status === 'OPEN' || ride.status === 'FULL');
  const pendingCount = activeRides.reduce((sum, ride) => sum + ride.requests.filter((r) => r.status === 'PENDING').length, 0);
  const validDeparture = departure instanceof Date && Number.isFinite(departure.getTime());

  const renderPosted = (ride: PostedRide) => {
            const when = new Date(ride.departureTime);
            const [time, meridiem] = when.toLocaleTimeString('en-US', {
              timeZone: 'Pacific/Honolulu', hour: 'numeric', minute: '2-digit',
            }).split(' ');
            const active = ride.status === 'OPEN' || ride.status === 'FULL';
            // a ride that already left can't be cancelled or take new riders; its riders only need rating
            const canCancel = active && when.getTime() > loadedAt;
            return (
              <article key={ride.id} className="posted-ride" data-testid="posted-ride" data-status={ride.status}>
                <div className="posted-when">
                  <time dateTime={ride.departureTime}>
                    {time}<small>{meridiem}</small>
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
                                || ride.acceptedCount >= ride.seats || !canCancel}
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
                {(ride.feedback.length > 0 || canCancel) && (
                  <div className={`posted-actions ${styles.postedActions}`}>
                    {ride.feedback.length > 0 && (
                      <section className={styles.rateRiders} aria-labelledby={`rate-riders-${ride.id}`}>
                        <h2 id={`rate-riders-${ride.id}`}>Rate your riders</h2>
                        <RideFeedback entries={ride.feedback} ratingOnly />
                      </section>
                    )}
                    {canCancel && (
                      <Button
                        variant="outline-danger"
                        size="sm"
                        disabled={cancelling !== null || responding !== null}
                        onClick={() => handleCancel(ride.id)}
                      >
                        {cancelling === ride.id ? 'Cancelling...' : 'Cancel Ride'}
                      </Button>
                    )}
                  </div>
                )}
              </article>
            );
  };

  // what needs the driver now comes first: rides still to drive, and finished rides with riders to rate
  const needsDriver = (ride: PostedRide) => ride.status === 'OPEN' || ride.status === 'FULL'
    || ride.feedback.some((entry) => !entry.rated);
  const byTime = (x: PostedRide, y: PostedRide) => x.departureTime.localeCompare(y.departureTime);
  const upcoming = rides.filter(needsDriver).sort(byTime);
  const past = rides.filter((ride) => !needsDriver(ride)).sort((x, y) => byTime(y, x));

  const switcher = (
    <div className={styles.switcher} role="group" aria-label="Drive">
      <button type="button" aria-pressed={view === 'offer'} onClick={() => setView('offer')}>Offer a ride</button>
      <button type="button" aria-pressed={view === 'rides'} onClick={() => setView('rides')}>
        Your rides{pendingCount > 0 && <span className={styles.badge}>{pendingCount} new</span>}
      </button>
    </div>
  );

  if (view === 'rides') {
    return (
      <main className={`${styles.page} drive-mobile`}>
        <header className={styles.top}>
          <h1>Your rides</h1>
        </header>
        {switcher}
        <div className={styles.body}>
          {rides.length === 0 && (
            <div className={styles.empty}>
              <p>No rides posted yet.</p>
              <button type="button" className={styles.primary} onClick={() => setView('offer')}>Offer a ride</button>
            </div>
          )}
          {upcoming.map(renderPosted)}
          {past.length > 0 && (
            <details className={styles.past}>
              <summary>Past rides ({past.length})</summary>
              {past.map(renderPosted)}
            </details>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className={`${styles.page} ${styles.offer} drive-mobile`}>
      <header className={styles.top}>
        {step > 0 ? (
          <button type="button" className={styles.back} aria-label="Back" onClick={() => goTo((step - 1) as Step)}>
            <ArrowLeft aria-hidden="true" />
          </button>
        ) : null}
        <h1>{STEP_TITLES[step]}</h1>
        <span className={styles.where} aria-label={`Step ${step + 1} of 3`}>{step + 1} of 3</span>
      </header>
      <div className={styles.steps} aria-hidden="true">
        {[0, 1, 2].map((index) => <span key={index} data-done={index <= step} />)}
      </div>
      {step === 0 && switcher}

      <Form noValidate onSubmit={handleSubmit(postRide, onInvalid)} className={styles.form}>
        <div className={styles.body} hidden={step !== 0}>
          {/* Find-style rows (#229): dot, From/To, area list, and a Pin button that picks which pin the next map tap sets */}
          <div className={styles.fields}>
            {(['pickup', 'dropoff'] as const).map((which) => {
              const isPickup = which === 'pickup';
              const field = isPickup ? 'origin' : 'destination';
              const error = errors[field]?.message;
              return (
                <div key={which}>
                  <div className={styles.field} data-kind={which} data-active={pinMode === which} data-invalid={!!error}>
                    <span className={styles.dot} aria-hidden="true" />
                    <label className={styles.fieldLabel} htmlFor={isPickup ? 'rideFrom' : 'rideTo'}>
                      {isPickup ? 'From' : 'To'}
                    </label>
                    <select
                      id={isPickup ? 'rideFrom' : 'rideTo'}
                      aria-label={isPickup ? undefined : 'Destination'}
                      aria-invalid={!!error}
                      aria-describedby={error ? `${field}-error` : undefined}
                      {...register(field, { onChange: () => chooseArea(which) })}
                    >
                      <option value="">{isPickup ? 'Starting from' : 'Where to?'}</option>
                      {areaOptions}
                    </select>
                    <button
                      type="button"
                      className={styles.pinButton}
                      aria-pressed={pinMode === which}
                      aria-label={isPickup ? 'Pin pickup on the map' : 'Pin drop-off on the map'}
                      onClick={() => setPinMode(which)}
                    >
                      <GeoAltFill aria-hidden="true" /> Pin
                    </button>
                  </div>
                  {error && <p id={`${field}-error`} className={styles.error}>{error}</p>}
                </div>
              );
            })}
          </div>
          {pastRoutes.length > 0 && (
            <details className={styles.pastRoutes}>
              <summary>Drive a past route again</summary>
              <div className={styles.chips}>
                {pastRoutes.map((route) => (
                  <button key={`${route.fromId}>${route.toId}`} type="button" onClick={() => applyPastRoute(route.fromId!, route.toId!)}>
                    {route.from} → {route.to}
                  </button>
                ))}
              </div>
            </details>
          )}
          <p className={styles.hint}>Choose an area, or press Pin and tap the map to set the {pinMode === 'pickup' ? 'pickup' : 'drop-off'} spot. The ride page shows the pins you place.</p>
          {pinError && <p role="alert" className={styles.error}>Choose a point on Oʻahu.</p>}
        </div>
        {/* on wide screens the map fills the right side on every step; on phones it sits under step 1 */}
        <div role="region" aria-label="Ride pin map" className={styles.map} data-step={step}>
          <RidePinMap
            pickup={pins.pickup ?? getArea(origin) ?? null}
            dropoff={pins.dropoff ?? getArea(destination) ?? null}
            editable={step === 0}
            mode={pinMode}
            scrollWheelZoom={false}
            doubleClickZoom={false}
            onPick={pickPin}
            onOutside={() => setPinError(true)}
          />
        </div>

        <div className={styles.body} hidden={step !== 1}>
          <Form.Group controlId="rideDepartureTime">
            <Form.Label>Departure date and time</Form.Label>
            {/* #220: most real rides leave soon, so the quickest choices come first */}
            <div className={styles.chips} role="group" aria-label="Leave soon">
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
              <details className={styles.presets}>
                <summary>Use a class time</summary>
                <div className={styles.presetsHead}>
                  <span>{toCampus ? 'Get me there for a' : 'Leave campus'}</span>
                  <div className={styles.days} role="group" aria-label="Class days">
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
                <div className={styles.chips} role="group" aria-label="Class-time presets">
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
              </details>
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

          <p className={styles.car}>
            Car: <b>{profile.car}</b>{profile.seats ? ` · ${profile.seats} passenger seats` : ''} · <Link href="/profile">Change in Profile</Link>
          </p>

          <Form.Group controlId="rideSeats">
            <Form.Label>Open Seats</Form.Label>
            <div className={styles.stepper}>
              <button type="button" aria-label="Fewer seats" onClick={() => setValue('seats', Math.max(1, (Number(seats) || 1) - 1), { shouldValidate: true })}>−</button>
              <Form.Control
                type="number"
                min={1}
                max={7}
                step={1}
                aria-invalid={!!errors.seats}
                isInvalid={!!errors.seats}
                {...register('seats', { valueAsNumber: true })}
              />
              <button type="button" aria-label="More seats" onClick={() => setValue('seats', Math.min(7, (Number(seats) || 0) + 1), { shouldValidate: true })}>+</button>
            </div>
            <Form.Control.Feedback type="invalid" className={errors.seats ? 'd-block' : undefined}>{errors.seats?.message}</Form.Control.Feedback>
          </Form.Group>
        </div>

        <div className={styles.body} hidden={step !== 2}>
          <dl className={styles.summary}>
            <div>
              <dt>Route</dt>
              <dd>{getArea(origin)?.name ?? '—'} → {getArea(destination)?.name ?? '—'}</dd>
              <button type="button" onClick={() => setStep(0)} aria-label="Edit route">Edit</button>
            </div>
            <div>
              <dt>Leaves</dt>
              <dd>{validDeparture ? hawaiiWhen(departure) : '—'}</dd>
              <button type="button" onClick={() => setStep(1)} aria-label="Edit departure">Edit</button>
            </div>
            <div>
              <dt>Seats</dt>
              <dd>{seats}</dd>
              <button type="button" onClick={() => setStep(1)} aria-label="Edit seats">Edit</button>
            </div>
            <div>
              <dt>Car</dt>
              <dd>{profile.car}</dd>
            </div>
          </dl>
          <Form.Group controlId="rideNotes">
            <Form.Label>Notes (optional)</Form.Label>
            <Form.Control as="textarea" rows={3} maxLength={RIDE_NOTE_MAX * 2} placeholder="Car color, where exactly to wait, bag space…" isInvalid={!!errors.notes} {...register('notes')} />
            <Form.Control.Feedback type="invalid">{errors.notes?.message}</Form.Control.Feedback>
          </Form.Group>
        </div>

        <div className={styles.foot}>
          {/* separate keys: reusing one element would turn the Next click into a submit (#229) */}
          {step < 2 ? (
            <button key="next" type="button" className={styles.primary} disabled={step === 0 && !(origin && destination)} onClick={() => goTo((step + 1) as Step)}>
              Next
            </button>
          ) : (
            <button key="post" type="submit" className={`${styles.primary} ${styles.orange}`} disabled={isSubmitting}>
              {isSubmitting ? 'Posting...' : 'Post Ride'}
            </button>
          )}
        </div>
      </Form>
    </main>
  );
};

export default DriveClient;
