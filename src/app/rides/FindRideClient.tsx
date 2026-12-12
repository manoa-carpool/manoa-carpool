'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { type FormEvent, useCallback, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, Crosshair, GeoAltFill, Sliders, X } from 'react-bootstrap-icons';
import RideRow from '@/components/RideRow';
import type { PinMode } from '@/components/FindRideMap';
import { AREAS } from '@/lib/areas';
import { isOnOahu, MATCH_RADIUS_MILES, nearestArea, rankRides, type Point } from '@/lib/matching';
import type { DemoRide } from './demoRides';
import styles from './find.module.css';

// Leaflet needs the browser, so the map loads on the client only (#188)
const FindRideMap = dynamic(() => import('@/components/FindRideMap'), {
  ssr: false,
  loading: () => <div className={styles.mapLoading}>Loading map…</div>,
});

const CAMPUS = 'UH Mānoa';
type Filters = { from: string; to: string; day: string; seats: string; dir: string };
const emptyFilters: Filters = { from: '', to: '', day: '', seats: '', dir: '' };
const directions = [
  { value: '', label: 'Any direction' },
  { value: 'to', label: 'To campus' },
  { value: 'from', label: 'From campus' },
];
const seatOptions = [1, 2, 3, 4, 5, 6, 7];
const whenChoices = ['Any day', 'Today', 'Tomorrow'];

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Find a Ride (#229): one question per screen.
 * Step 1 asks where to and when, over the map. Step 2 lists the matching rides, with filters folded away.
 */
const FindRideClient = ({
  rides,
  initialFrom = '',
  initialTo = '',
  startOnResults = false,
}: {
  rides: DemoRide[];
  initialFrom?: string;
  initialTo?: string;
  startOnResults?: boolean;
}) => {
  // The home map links here with ?from=Area, so those visits start on the filtered list.
  const initialFilters = { ...emptyFilters, from: initialFrom, to: initialTo };
  const [step, setStep] = useState<'ask' | 'results'>(startOnResults || initialFrom || initialTo ? 'results' : 'ask');
  const [draft, setDraft] = useState(initialFilters);
  const [search, setSearch] = useState(initialFilters);

  // the rider's dropped pins and which one the next map tap sets (#188)
  const [pickup, setPickup] = useState<Point | null>(null);
  const [dropoff, setDropoff] = useState<Point | null>(null);
  const [mode, setMode] = useState<PinMode>('dropoff');
  const [selectedId, setSelectedId] = useState<number>();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  const pick = useCallback((which: PinMode, point: Point) => {
    setLocationError('');
    // a pin replaces the typed place on that side, so the hidden text must not keep filtering
    setDraft((d) => ({ ...d, [which === 'pickup' ? 'from' : 'to']: '' }));
    if (which === 'pickup') setPickup(point);
    else setDropoff(point);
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
    setSelectedId(undefined);
  };

  const departureDays = useMemo(() => [...new Set(rides.map((ride) => ride.day))], [rides]);
  const visibleRides = useMemo(
    () => rides.filter((ride) => {
      const matchesFrom = ride.from.toLowerCase().includes(search.from.toLowerCase());
      const matchesTo = ride.to.toLowerCase().includes(search.to.toLowerCase());
      const matchesDay = !search.day || ride.day === search.day;
      const matchesDir = !search.dir || (search.dir === 'to' ? ride.to === CAMPUS : ride.from === CAMPUS);
      return matchesFrom && matchesTo && matchesDay && matchesDir && ride.seats >= Number(search.seats);
    }),
    [rides, search],
  );
  const hasFilters = Boolean(search.from || search.to || search.day || search.seats || search.dir);
  const extraFilters = [search.dir, search.seats, search.day && !['Today', 'Tomorrow'].includes(search.day) ? search.day : '']
    .filter(Boolean).length;

  // Quick destination picks: campus first, then the areas rides actually go to or leave from.
  const quickPlaces = useMemo(() => {
    const counts = new Map<string, number>();
    rides.forEach((ride) => {
      const area = ride.from === CAMPUS ? ride.to : ride.from;
      counts.set(area, (counts.get(area) ?? 0) + 1);
    });
    const busiest = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([area]) => area);
    return [CAMPUS, ...busiest.filter((area) => area !== CAMPUS)].slice(0, 4);
  }, [rides]);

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

  const ranked = useMemo(() => rankRides(visibleRides, pickup, dropoff), [visibleRides, pickup, dropoff]);
  const pinned = Boolean(pickup || dropoff);
  // "Best match" only when the top ride is actually close to both pins
  const bestId = pinned && ranked[0]?.match.close && Number.isFinite(ranked[0].match.score) ? ranked[0].ride.id : undefined;
  const anyClose = ranked.some(({ match }) => match.close);

  const showResults = (filters: Filters) => {
    setSearch(filters);
    setDraft(filters);
    setStep('results');
    window.scrollTo({ top: 0 });
  };

  const handleAsk = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    showResults({ ...draft, from: draft.from.trim(), to: draft.to.trim() });
  };

  const browseAll = () => {
    clearPins();
    showResults(emptyFilters);
  };

  const setFilter = (patch: Partial<Filters>) => showResults({ ...search, ...patch });

  const clearFilters = () => {
    clearPins();
    showResults(emptyFilters);
  };

  const backToAsk = () => {
    setDraft(search);
    setStep('ask');
    window.scrollTo({ top: 0 });
  };

  const showRide = (id: number) => {
    setCollapsed(new Set());
    selectRide(id);
  };

  const pinLabel = (point: Point | null) => (point ? `Pin near ${nearestArea(point).name}` : '');
  const summaryRoute = [
    search.from || pinLabel(pickup) || 'Anywhere',
    search.to || pinLabel(dropoff) || 'anywhere',
  ].join(' → ');
  const summaryWhen = search.day || 'Any day';

  const map = (
    <div className={styles.mapCard} data-testid="find-ride-map">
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
  );

  /** One "from" or "to" line: a pin shows as a removable tag, otherwise a text box with a Pin button. */
  const placeField = (which: PinMode) => {
    const isPickup = which === 'pickup';
    const point = isPickup ? pickup : dropoff;
    const key = isPickup ? 'from' : 'to';
    const label = isPickup ? 'Starting location' : 'Destination';
    return (
      <div className={styles.field} data-kind={which}>
        <span className={styles.dot} aria-hidden="true" />
        {point ? (
          <span className={styles.pinTag}>
            <GeoAltFill aria-hidden="true" />
            <span>{isPickup ? 'Pickup' : 'Drop-off'} near {nearestArea(point).name}</span>
            <button
              type="button"
              aria-label={`Remove ${isPickup ? 'pickup' : 'drop-off'} pin`}
              onClick={() => (isPickup ? setPickup(null) : setDropoff(null))}
            >
              <X aria-hidden="true" />
            </button>
          </span>
        ) : (
          <input
            aria-label={label}
            list="ride-areas"
            value={draft[key]}
            onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
            placeholder={isPickup ? 'Starting from (optional)' : 'Where to?'}
            autoComplete="off"
          />
        )}
        <button
          type="button"
          className={styles.pinButton}
          aria-pressed={mode === which}
          aria-label={isPickup ? 'Pin pickup on the map' : 'Pin drop-off on the map'}
          onClick={() => setMode(which)}
        >
          <GeoAltFill aria-hidden="true" /> Pin
        </button>
      </div>
    );
  };

  if (step === 'ask') {
    return (
      <main className={styles.page} data-step="ask">
        <div className={styles.askLayout}>
          <div className={styles.mapPane}>{map}</div>
          <form className={styles.sheet} onSubmit={handleAsk} aria-label="Find a ride">
            <h1 className={styles.title}>Find a Ride</h1>
            <div className={styles.fields}>
              {placeField('dropoff')}
              {placeField('pickup')}
            </div>
            <datalist id="ride-areas">
              {AREAS.map((area) => <option key={area.id} value={area.name} />)}
            </datalist>
            <p className={styles.mapHint} role="status">
              {mode === 'pickup' ? 'Tap the map to drop your pickup pin.' : 'Tap the map to drop where you’re going.'}
            </p>
            <div className={styles.chips} role="group" aria-label="Popular places">
              {quickPlaces.map((place) => (
                <button key={place} type="button" aria-pressed={draft.to === place} onClick={() => {
                  setDropoff(null);
                  setDraft({ ...draft, to: draft.to === place ? '' : place });
                }}>
                  {place}
                </button>
              ))}
            </div>

            <div className={styles.label} id="when-label">When?</div>
            <div className={styles.chips} role="group" aria-labelledby="when-label">
              {whenChoices.map((choice) => {
                const value = choice === 'Any day' ? '' : choice;
                return (
                  <button key={choice} type="button" aria-pressed={draft.day === value} onClick={() => setDraft({ ...draft, day: value })}>
                    {choice}
                  </button>
                );
              })}
            </div>

            <div className={styles.extras}>
              <button type="button" onClick={useMyLocation} disabled={locating}>
                <Crosshair aria-hidden="true" /> {locating ? 'Finding you…' : 'Use my location'}
              </button>
              {pinned && <button type="button" onClick={clearPins}>Clear pins</button>}
            </div>
            {locationError && <p className={styles.error} role="alert">{locationError}</p>}

            <button className={styles.primary} type="submit">Show rides</button>
            <button className={styles.textButton} type="button" onClick={browseAll}>Or browse all rides</button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page} data-step="results">
      <div className={styles.resultsLayout}>
          <header className={styles.top}>
            <button type="button" className={styles.back} aria-label="Back to search" onClick={backToAsk}>
              <ArrowLeft aria-hidden="true" />
            </button>
            <h1 className="visually-hidden">Find a Ride</h1>
            <button type="button" className={styles.query} onClick={backToAsk} aria-label={`Change search: ${summaryRoute}, ${summaryWhen}`}>
              <b>{summaryRoute}</b>
              <small>{summaryWhen}</small>
            </button>
          </header>

          <details className={styles.filters} open={extraFilters > 0 ? true : undefined}>
            <summary>
              <Sliders aria-hidden="true" /> Filters{extraFilters > 0 ? ` (${extraFilters})` : ''}
              <ChevronDown className={styles.chev} aria-hidden="true" />
            </summary>
            <div className={styles.filterBody}>
              <div className={styles.segmented} role="group" aria-label="Direction">
                {directions.map((option) => (
                  <button key={option.value} type="button" aria-pressed={search.dir === option.value} onClick={() => setFilter({ dir: option.value })}>
                    {option.label}
                  </button>
                ))}
              </div>
              <div className={styles.selects}>
                <label>
                  <span>Date</span>
                  <select value={search.day} onChange={(event) => setFilter({ day: event.target.value })}>
                    <option value="">Any date</option>
                    {departureDays.map((day) => <option key={day}>{day}</option>)}
                  </select>
                </label>
                <label>
                  <span>Open seats</span>
                  <select value={search.seats} onChange={(event) => setFilter({ seats: event.target.value })}>
                    <option value="">Any number</option>
                    {seatOptions.map((seats) => <option key={seats} value={seats}>{seats}+</option>)}
                  </select>
                </label>
              </div>
            </div>
          </details>

          <div className={styles.resultsMap}>{map}</div>

          <section id="available-rides" className={styles.board} aria-labelledby="available-rides-title">
            <div className={styles.boardHeader}>
              <h2 id="available-rides-title">Available Rides</h2>
              <p className={styles.count} role="status">
                {plural(visibleRides.length, 'ride')}
                {pinned ? ' · closest to your pins first' : ''}
              </p>
              {(hasFilters || pinned) && visibleRides.length > 0 && (
                <button className={styles.clear} type="button" onClick={clearFilters}>Clear filters</button>
              )}
            </div>
            {pinned && ranked.length > 0 && !anyClose && (
              <p className={styles.noneClose} role="status">
                No rides start and end within {MATCH_RADIUS_MILES} miles of your pins yet. Here are the closest ones.
              </p>
            )}
            {ranked.length === 0 && (
              <div className={styles.empty}>
                <h3>{hasFilters ? 'No rides match your search' : 'No upcoming rides'}</h3>
                <div className={styles.emptyActions}>
                  {hasFilters && <button type="button" onClick={clearFilters}>Clear filters</button>}
                  <Link href="/drive">Offer a Ride</Link>
                </div>
              </div>
            )}
            {ranked.length > 0 && pinned && (
              <div className={styles.rideList}>
                {ranked.map(({ ride, match }) => (
                  <RideRow key={ride.id} ride={ride} match={match} best={ride.id === bestId} highlighted={ride.id === selectedId} />
                ))}
              </div>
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
                      <span>{plural(dayRides.length, 'ride')}</span>
                    </button>
                  </h3>
                  <div className={styles.rideList} id={panelId} hidden={!open}>
                    {dayRides.map((ride) => (
                      <RideRow key={ride.id} ride={ride} highlighted={ride.id === selectedId} showDay={false} />
                    ))}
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
