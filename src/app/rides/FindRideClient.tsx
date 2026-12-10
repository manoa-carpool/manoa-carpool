'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { type FormEvent, useCallback, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Crosshair, Search } from 'react-bootstrap-icons';
import RideRow from '@/components/RideRow';
import type { PinMode } from '@/components/FindRideMap';
import { AREAS } from '@/lib/areas';
import { MATCH_RADIUS_MILES, nearestArea, rankRides, type Point } from '@/lib/matching';
import type { DemoRide } from './demoRides';
import pinStyles from './pins.module.css';
import styles from './rides.module.css';

// Leaflet needs the browser, so the map loads on the client only (#188)
const FindRideMap = dynamic(() => import('@/components/FindRideMap'), {
  ssr: false,
  loading: () => <div className={pinStyles.mapLoading}>Loading map…</div>,
});

const emptyFilters = { from: '', to: '', day: '', seats: '' };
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
        pick('pickup', { lat: coords.latitude, lng: coords.longitude });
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
        return matchesFrom && matchesTo && matchesDay && ride.seats >= Number(search.seats);
      }),
    [rides, search],
  );
  const hasFilters = Boolean(search.from || search.to || search.day || search.seats);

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

  const clearFilters = () => {
    setDraft(emptyFilters);
    fromInput.current?.focus();
    applySearch(emptyFilters);
  };

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <h1>Find a Ride</h1>
        </header>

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

        <div className={styles.layout}>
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
            {ranked.length > 0 ? (
              <div className={styles.rideList}>
                {ranked.map(({ ride, match }) => (
                  <div key={ride.id} className={styles.ride} style={{ viewTransitionName: `find-ride-${ride.id}` }}>
                    <RideRow
                      ride={ride}
                      match={pinned ? match : undefined}
                      best={ride.id === bestId}
                      highlighted={ride.id === selectedId}
                    />
                  </div>
                ))}
              </div>
            ) : (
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
          </section>

          <aside className={pinStyles.mapColumn} aria-label="Ride map">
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
                onSelectRide={selectRide}
              />
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
};

export default FindRideClient;
