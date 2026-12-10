'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { type FormEvent, useCallback, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChevronDown, Crosshair, GeoAltFill, Search } from 'react-bootstrap-icons';
import ProfileLink from '@/components/ProfileCard';
import RatingBadge from '@/components/RatingBadge';
import RideRow from '@/components/RideRow';
import type { PinMode } from '@/components/FindRideMap';
import { AREAS } from '@/lib/areas';
import { isOnOahu, MATCH_RADIUS_MILES, nearestArea, rankRides, type Point } from '@/lib/matching';
import type { DemoRide } from './demoRides';
import pinStyles from './pins.module.css';
import styles from './rides.module.css';

// Leaflet needs the browser, so the map loads on the client only (#188)
const FindRideMap = dynamic(() => import('@/components/FindRideMap'), {
  ssr: false,
  loading: () => <div className={pinStyles.mapLoading}>Loading map…</div>,
});

const CAMPUS = 'UH Mānoa';
const emptyFilters = { from: '', to: '', day: '', seats: '', dir: '' };
const directions = [
  { value: '', label: 'Any direction' },
  { value: 'to', label: 'To campus' },
  { value: 'from', label: 'From campus' },
];

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** The next ride's time as a split-flap clock; the key restarts the flip when the ride changes. */
const FlapTime = ({ ride }: { ride: DemoRide }) => {
  const [clock, meridiem] = ride.time.split(' ');
  return (
    <div className={styles.flap} key={ride.id} role="img" aria-label={`${ride.time} ${ride.day}`}>
      <span aria-hidden="true">{clock}</span>
      <span className={styles.topLeaf} aria-hidden="true">{clock}</span>
      <span className={styles.bottomLeaf} aria-hidden="true">{clock}</span>
      <small aria-hidden="true">{meridiem}</small>
    </div>
  );
};

const SeatDots = ({ seats }: { seats: number }) => (
  <span className={styles.seatDots} data-low={seats === 1}>
    <span aria-hidden="true">{Array.from({ length: Math.min(seats, 7) }, (_, i) => <i key={i} />)}</span>
    {plural(seats, 'seat')} open
  </span>
);
const seatOptions = [1, 2, 3, 4, 5, 6, 7];

const FindRideClient = ({
  rides,
  initialFrom = '',
  initialTo = '',
}: {
  rides: DemoRide[];
  initialFrom?: string;
  initialTo?: string;
}) => {
  // The home map links here with ?from=Area, so the list starts filtered.
  const initialFilters = { ...emptyFilters, from: initialFrom, to: initialTo };
  const [draft, setDraft] = useState(initialFilters);
  const [search, setSearch] = useState(initialFilters);
  const fromInput = useRef<HTMLInputElement>(null);

  // the rider's dropped pins and which one the next map tap sets (#188)
  const [pickup, setPickup] = useState<Point | null>(null);
  const [dropoff, setDropoff] = useState<Point | null>(null);
  const [mode, setMode] = useState<PinMode>('pickup');
  const [selectedId, setSelectedId] = useState<number>();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  const pick = useCallback((which: PinMode, point: Point) => {
    setLocationError('');
    if (which === 'pickup') {
      setPickup(point);
      setMode('dropoff');
    } else {
      setDropoff(point);
    }
  }, []);

  const selectRide = useCallback((id: number) => {
    setSelectedId(id);
    document.getElementById(`ride-row-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Your browser can’t share its location. Tap the map instead.');
      return;
    }
    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const here = { lat: coords.latitude, lng: coords.longitude };
        if (isOnOahu(here)) pick('pickup', here);
        else setLocationError('You’re not on Oʻahu right now. Tap the map to set your pickup.');
      },
      () => {
        setLocating(false);
        setLocationError('Couldn’t get your location. Tap the map to set your pickup.');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const clearPins = () => {
    setPickup(null);
    setDropoff(null);
    setMode('pickup');
    setSelectedId(undefined);
  };

  const departureDays = [...new Set(rides.map((ride) => ride.day))];
  const visibleRides = useMemo(
    () =>
      rides.filter((ride) => {
        const matchesFrom = ride.from.toLowerCase().includes(search.from.toLowerCase());
        const matchesTo = ride.to.toLowerCase().includes(search.to.toLowerCase());
        const matchesDay = !search.day || ride.day === search.day;
        const matchesDir = !search.dir || (search.dir === 'to' ? ride.to === CAMPUS : ride.from === CAMPUS);
        return matchesFrom && matchesTo && matchesDay && matchesDir && ride.seats >= Number(search.seats);
      }),
    [rides, search],
  );
  const hasFilters = Boolean(search.from || search.to || search.day || search.seats || search.dir);

  // Board summary (exp-8): soonest ride first, then the next three, plus totals for what's showing.
  const [next, ...later] = visibleRides;
  const upNext = later.slice(0, 3);
  const seatsOpen = visibleRides.reduce((sum, ride) => sum + ride.seats, 0);
  const drivers = new Set(visibleRides.map((ride) => ride.driver)).size;
  const areaCount = new Set(rides.flatMap((ride) => [ride.from, ride.to]).filter((name) => name !== CAMPUS)).size;
  // Area chips: every non-campus area with a ride, counted against the other filters.
  const areaChips = useMemo(() => {
    const counts = new Map<string, number>();
    rides.forEach((ride) => {
      const area = ride.from === CAMPUS ? ride.to : ride.from;
      counts.set(area, (counts.get(area) ?? 0) + 1);
    });
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [rides]);
  const chipArea = search.from && search.from !== CAMPUS ? search.from : search.to !== CAMPUS ? search.to : '';
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const days = useMemo(() => {
    const groups = new Map<string, DemoRide[]>();
    visibleRides.forEach((ride) => groups.set(ride.day, [...(groups.get(ride.day) ?? []), ride]));
    return [...groups.entries()];
  }, [visibleRides]);
  const toggleDay = (day: string) => setCollapsed((current) => {
    const nextSet = new Set(current);
    if (nextSet.has(day)) nextSet.delete(day);
    else nextSet.add(day);
    return nextSet;
  });

  const applySearch = (filters: typeof emptyFilters) => {
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSearch(filters);
      return;
    }

    const transition = document.startViewTransition({
      types: ['ride-filter'],
      update: () => flushSync(() => setSearch(filters)),
    });
    void transition.ready.catch(() => { /* A newer search may replace this transition. */ });
  };

  const ranked = useMemo(() => rankRides(visibleRides, pickup, dropoff), [visibleRides, pickup, dropoff]);
  const pinned = Boolean(pickup || dropoff);
  // "Best match" only when the top ride is actually close to both pins
  const bestId = pinned && ranked[0]?.match.close && Number.isFinite(ranked[0].match.score) ? ranked[0].ride.id : undefined;
  const anyClose = ranked.some(({ match }) => match.close);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    applySearch({ ...draft, from: draft.from.trim(), to: draft.to.trim() });
  };

  const setFilter = (patch: Partial<typeof emptyFilters>) => {
    const filters = { ...search, ...patch };
    setDraft(filters);
    applySearch(filters);
  };

  // An area chip matches rides starting there (or ending there, for rides leaving campus).
  const pickArea = (area: string) => {
    if (!area || area === chipArea) setFilter({ from: '', to: '' });
    else if (search.dir === 'from') setFilter({ from: CAMPUS, to: area });
    else setFilter({ from: area, to: search.dir === 'to' ? CAMPUS : '' });
  };

  const showRide = (id: number) => {
    setCollapsed(new Set());
    selectRide(id);
  };

  const renderRow = (ride: DemoRide, match?: ReturnType<typeof rankRides>[number]['match']) => (
    <div key={ride.id} className={styles.ride} style={{ viewTransitionName: `find-ride-${ride.id}` }}>
      <RideRow
        ride={ride}
        match={pinned ? match : undefined}
        best={ride.id === bestId}
        highlighted={ride.id === selectedId}
        showDay={pinned}
      />
    </div>
  );

  const clearFilters = () => {
    setDraft(emptyFilters);
    fromInput.current?.focus();
    applySearch(emptyFilters);
  };

  const mapColumn = (
    <aside className={`${pinStyles.mapColumn} ${styles.mapPanel}`} aria-label="Ride map">
      <div className={pinStyles.pinBar} role="group" aria-label="Drop pins on the map">
        <p className={pinStyles.pinHelp}>
          {mode === 'pickup' ? 'Tap the map where you want to be picked up.' : 'Now tap where you’re going.'}
        </p>
        <div className={pinStyles.modes}>
          <button
            type="button"
            className={pinStyles.mode}
            data-kind="pickup"
            aria-pressed={mode === 'pickup'}
            onClick={() => setMode('pickup')}
          >
            <span aria-hidden="true">A</span>
            {pickup ? `Pickup near ${nearestArea(pickup).name}` : 'Set pickup'}
          </button>
          <button
            type="button"
            className={pinStyles.mode}
            data-kind="dropoff"
            aria-pressed={mode === 'dropoff'}
            onClick={() => setMode('dropoff')}
          >
            <span aria-hidden="true">B</span>
            {dropoff ? `Drop-off near ${nearestArea(dropoff).name}` : 'Set drop-off'}
          </button>
        </div>
        <div className={pinStyles.areaPicks}>
          {(['pickup', 'dropoff'] as const).map((which) => (
            <select
              key={which}
              aria-label={which === 'pickup' ? 'Or choose a pickup area' : 'Or choose a drop-off area'}
              value=""
              onChange={(event) => {
                const area = AREAS.find((item) => item.id === event.target.value);
                if (area) pick(which, { lat: area.lat, lng: area.lng });
              }}
            >
              <option value="">{which === 'pickup' ? 'or pick a pickup area' : 'or pick a drop-off area'}</option>
              <optgroup label="Neighborhoods">{AREAS.filter((area) => !area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
              <optgroup label="Campus spots (exact)">{AREAS.filter((area) => area.spot).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</optgroup>
            </select>
          ))}
        </div>
        <div className={pinStyles.extras}>
          <button type="button" onClick={useMyLocation} disabled={locating}>
            <Crosshair aria-hidden="true" /> {locating ? 'Finding you…' : 'Use my location'}
          </button>
          {pinned && <button type="button" onClick={clearPins}>Clear pins</button>}
        </div>
        {locationError && <p className={pinStyles.error} role="alert">{locationError}</p>}
      </div>
      <div className={pinStyles.mapCard} data-testid="find-ride-map">
        <FindRideMap
          rides={visibleRides}
          pickup={pickup}
          dropoff={dropoff}
          mode={mode}
          selectedId={selectedId}
          onPick={pick}
          onSelectRide={showRide}
          onOutside={() => setLocationError('Pick a spot on Oʻahu. Rides only run on the island.')}
        />
      </div>
      <dl className={styles.stats}>
        <div><dt>Rides</dt><dd>{visibleRides.length}</dd></div>
        <div><dt>Seats open</dt><dd>{seatsOpen}</dd></div>
        <div><dt>Drivers</dt><dd>{drivers}</dd></div>
        <div><dt>Areas</dt><dd>{areaCount}</dd></div>
      </dl>
    </aside>
  );

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <h1>Find a Ride</h1>
        </header>

        <section className={styles.summary} aria-label="Ride board summary">
          <article className={styles.nextCard} aria-labelledby="next-departure-title">
            <p className={styles.eyebrow} id="next-departure-title">Next departure</p>
            {next ? (
              <>
                <div className={styles.nextTime}>
                  <FlapTime ride={next} />
                  <span className={styles.nextDay}>{next.day}</span>
                </div>
                <p className={styles.nextRoute}>
                  <b>{next.from}</b> → <b>{next.to}</b>
                  <span><GeoAltFill aria-hidden="true" /> {next.pickup}{next.arrive !== '—' ? ` · arrives ${next.arrive}` : ''}</span>
                </p>
                <div className={styles.nextDriver}>
                  <span className={styles.initials} aria-hidden="true">
                    {next.driver.split(' ').map((part) => part[0]).join('').slice(0, 2)}
                  </span>
                  <p>
                    {next.driverId
                      ? <ProfileLink userId={next.driverId} label={next.driver}><b>{next.driver}</b></ProfileLink>
                      : <b>{next.driver}</b>}
                    <span>{next.car}</span>
                  </p>
                  <RatingBadge rating={next.driverRating} />
                </div>
                {next.note && <p className={styles.nextNote}>“{next.note}”</p>}
                <div className={styles.nextActions}>
                  <SeatDots seats={next.seats} />
                  <div>
                    <button type="button" className={styles.ghost} onClick={() => showRide(next.id)}>Show on map</button>
                    <Link className={styles.nextRequest} href={`/rides/${next.id}`}>Request seat</Link>
                  </div>
                </div>
                {upNext.length > 0 && (
                  <div className={styles.upNext}>
                    <p className={styles.eyebrow}>Then</p>
                    <ul>
                      {upNext.map((ride) => {
                        const [clock, meridiem] = ride.time.split(' ');
                        return (
                          <li key={ride.id}>
                            <button type="button" onClick={() => showRide(ride.id)}>
                              <b>{clock}<small>{meridiem}</small></b>
                              <span>
                                {ride.from} → {ride.to}
                                <small>{ride.day} · {ride.driver} · {plural(ride.seats, 'seat')} open</small>
                              </span>
                              <span aria-hidden="true">→</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <p className={styles.nextRoute}>
                {hasFilters ? 'No rides match these filters.' : 'No upcoming rides yet.'}
                <span>Check back soon, or offer one yourself.</span>
              </p>
            )}
          </article>
          {mapColumn}
        </section>

        <section className={styles.filterCard} aria-label="Filters">
          <div className={styles.chips} role="group" aria-label="Areas">
            <button type="button" aria-pressed={!chipArea} onClick={() => pickArea('')}>
              All areas <i>{rides.length}</i>
            </button>
            {areaChips.map(([area, count]) => (
              <button key={area} type="button" aria-pressed={chipArea === area} onClick={() => pickArea(area)}>
                {area} <i>{count}</i>
              </button>
            ))}
          </div>
          <div className={styles.segmented} role="group" aria-label="Direction">
            {directions.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={search.dir === option.value}
                onClick={() => setFilter({ dir: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>

          <form id="find-a-ride" className={styles.filters} onSubmit={handleSearch} aria-label="Filter rides">
            <label className={`${styles.field} ${styles.locationField}`}>
              <span>Starting location</span>
              <input
                ref={fromInput}
                list="ride-areas"
                value={draft.from}
                onChange={(event) => setDraft({ ...draft, from: event.target.value })}
                placeholder="e.g. Kapolei"
              />
            </label>
            <label className={`${styles.field} ${styles.locationField}`}>
              <span>Destination</span>
              <input
                list="ride-areas"
                value={draft.to}
                onChange={(event) => setDraft({ ...draft, to: event.target.value })}
                placeholder="e.g. UH Mānoa"
              />
            </label>
            <datalist id="ride-areas">
              {AREAS.map((area) => <option key={area.id} value={area.name} />)}
            </datalist>
            <label className={styles.field}>
              <span>Date</span>
              <select value={draft.day} onChange={(event) => setDraft({ ...draft, day: event.target.value })}>
                <option value="">Any date</option>
                {departureDays.map((day) => <option key={day}>{day}</option>)}
              </select>
            </label>
            <label className={styles.field}>
              <span>Open seats</span>
              <select value={draft.seats} onChange={(event) => setDraft({ ...draft, seats: event.target.value })}>
                <option value="">Any number</option>
                {seatOptions.map((seats) => <option key={seats} value={seats}>{seats}+</option>)}
              </select>
            </label>
            <button className={`${styles.action} ${styles.primary} ${styles.searchButton}`} type="submit">
              <Search aria-hidden="true" />
              Search Rides
            </button>
          </form>
        </section>

        <section id="available-rides" className={styles.board} aria-labelledby="available-rides-title">
          <div className={styles.boardHeader}>
            <h2 id="available-rides-title">Available Rides</h2>
            <p className={styles.count} role="status">
              {visibleRides.length} {visibleRides.length === 1 ? 'ride' : 'rides'}
              {pinned ? ' · closest to your pins first' : ''}
            </p>
            {hasFilters && visibleRides.length > 0 && (
              <button className={`${styles.action} ${styles.clearButton}`} type="button" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
          {pinned && ranked.length > 0 && !anyClose && (
            <p className={pinStyles.noneClose} role="status">
              No rides start and end within {MATCH_RADIUS_MILES} miles of your pins yet. Here are the closest ones.
            </p>
          )}
          {ranked.length === 0 && (
            <div className={styles.empty}>
              <h3>{hasFilters ? 'No rides match your filters' : 'No upcoming rides'}</h3>
              <div className={styles.emptyActions}>
                {hasFilters && (
                  <button className={styles.action} type="button" onClick={clearFilters}>Clear filters</button>
                )}
                <Link className={`${styles.action} ${styles.primary}`} href="/drive">Offer a Ride</Link>
              </div>
            </div>
          )}
          {ranked.length > 0 && pinned && (
            <div className={styles.rideList}>{ranked.map(({ ride, match }) => renderRow(ride, match))}</div>
          )}
          {ranked.length > 0 && !pinned && days.map(([day, dayRides]) => {
            const open = !collapsed.has(day);
            const panelId = `ride-day-${day.replace(/\W+/g, '-').toLowerCase()}`;
            return (
              <div key={day} className={styles.group} data-open={open}>
                <h3 className={styles.groupHead}>
                  <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => toggleDay(day)}>
                    <ChevronDown className={styles.groupIcon} aria-hidden="true" />
                    <b>{day}</b>
                    <span className={styles.groupCount}>
                      {plural(dayRides.length, 'ride')} · {plural(dayRides.reduce((sum, ride) => sum + ride.seats, 0), 'seat')}
                    </span>
                  </button>
                </h3>
                <div className={styles.groupBody} id={panelId} inert={!open}>
                  <div className={styles.groupClip}>
                    <div className={styles.rideList}>{dayRides.map((ride) => renderRow(ride))}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
};

export default FindRideClient;
