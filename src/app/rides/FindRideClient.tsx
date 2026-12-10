'use client';

import { type FormEvent, useCallback, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Calendar3,
  Clock,
  Crosshair,
  GeoAltFill,
} from 'react-bootstrap-icons';
import styles from '../page.module.css';
import pinStyles from './pins.module.css';
import type { DemoRide } from './demoRides';
import RideRow from '@/components/RideRow';
import type { PinMode } from '@/components/FindRideMap';
import { AREAS } from '@/lib/areas';
import { isOnOahu, MATCH_RADIUS_MILES, nearestArea, rankRides, type Point } from '@/lib/matching';

// Leaflet needs the browser, so the map loads on the client only (#188)
const FindRideMap = dynamic(() => import('@/components/FindRideMap'), {
  ssr: false,
  loading: () => <div className={pinStyles.mapLoading}>Loading map…</div>,
});

/* Find a Ride: Samuel's search box, ride list, and map (issue #10); the rides now come from the database (#157) */
const FindRideClient = ({ rides, initialFrom = '', initialTo = '' }: { rides: DemoRide[]; initialFrom?: string; initialTo?: string }) => {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  // the home map links here with ?from=Area, so the list starts filtered
  const [search, setSearch] = useState({ from: initialFrom, to: initialTo });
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

  const visibleRides = useMemo(
    () =>
      rides.filter((ride) => {
        const matchesFrom = ride.from.toLowerCase().includes(search.from.toLowerCase());
        const matchesTo = ride.to.toLowerCase().includes(search.to.toLowerCase());
        return matchesFrom && matchesTo;
      }),
    [rides, search],
  );

  const ranked = useMemo(() => rankRides(visibleRides, pickup, dropoff), [visibleRides, pickup, dropoff]);
  const pinned = Boolean(pickup || dropoff);
  // "Best match" only when the top ride is actually close to both pins
  const bestId = pinned && ranked[0]?.match.close && Number.isFinite(ranked[0].match.score) ? ranked[0].ride.id : undefined;
  const anyClose = ranked.some(({ match }) => match.close);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearch({ from: from.trim(), to: to.trim() });
  };

  return (
    <main className={styles.home}>
      <section className={styles.rideContent} aria-label="Find available rides">
        <div className={styles.rideColumn}>
          <form id="find-a-ride" className={styles.searchCard} onSubmit={handleSearch}>
            <h1 className={styles.pageTitle}>Find a Ride</h1>
            <div className={styles.searchFields}>
              <label className={styles.textField}>
                <GeoAltFill aria-hidden="true" />
                <span className={styles.visuallyHidden}>Starting location</span>
                <input
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  placeholder="From: e.g. Kapolei"
                />
              </label>
              <label className={styles.textField}>
                <GeoAltFill aria-hidden="true" />
                <span className={styles.visuallyHidden}>Destination</span>
                <input
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  placeholder="To: e.g. UH Mānoa"
                />
              </label>
              <label className={styles.selectField}>
                <Calendar3 aria-hidden="true" />
                <span className={styles.visuallyHidden}>Date</span>
                <input type="date" aria-label="Date" />
              </label>
              <label className={styles.selectField}>
                <Clock aria-hidden="true" />
                <span className={styles.visuallyHidden}>Time</span>
                <input type="time" aria-label="Time" />
              </label>
            </div>
            <button className={styles.searchButton} type="submit">Search Rides</button>
          </form>

          <section id="available-rides" className={styles.availableCard}>
            <div className={styles.ridesHeading}>
              <div>
                <h2>Available Rides</h2>
                <span className={styles.demoLabel}>{pinned ? 'Closest to your pins first' : 'Live from the database'}</span>
              </div>
            </div>
            {pinned && ranked.length > 0 && !anyClose && (
              <p className={pinStyles.noneClose} role="status">
                No rides start and end within {MATCH_RADIUS_MILES} miles of your pins yet. Here are the closest ones.
              </p>
            )}
            {ranked.length ? (
              <div className={styles.rideList}>
                {ranked.map(({ ride, match }) => (
                  <RideRow
                    ride={ride}
                    key={ride.id}
                    match={pinned ? match : undefined}
                    best={ride.id === bestId}
                    highlighted={ride.id === selectedId}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.emptyState}>No open rides match those locations. Try another search.</p>
            )}
          </section>
        </div>

        <div className={pinStyles.mapColumn}>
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
              onSelectRide={selectRide}
              onOutside={() => setLocationError('Pick a spot on Oʻahu. Rides only run on the island.')}
            />
          </div>
        </div>
      </section>
      <div className={styles.visuallyHidden} aria-live="polite">
        Showing {visibleRides.length} open rides
      </div>
    </main>
  );
};

export default FindRideClient;
