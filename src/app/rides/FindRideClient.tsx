'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { type FormEvent, useCallback, useMemo, useState } from 'react';
import { ArrowLeft, Crosshair, GeoAltFill, SortDown, X } from 'react-bootstrap-icons';
import type { PinMode } from '@/components/FindRideMap';
import { AREAS } from '@/lib/areas';
import { isOnOahu, MATCH_RADIUS_MILES, nearestArea, rankRides, type Point } from '@/lib/matching';
import type { DemoRide } from './demoRides';
import RideRow from '@/components/RideRow';
import styles from './find.module.css';

// Leaflet needs the browser, so the map loads on the client only (#188)
const FindRideMap = dynamic(() => import('@/components/FindRideMap'), {
  ssr: false,
  loading: () => <div className={styles.mapLoading}>Loading map…</div>,
});

const CAMPUS = 'UH Mānoa';
const HST = 'Pacific/Honolulu';
type TimeMode = 'arrive' | 'leave';
type Sort = 'soonest' | 'closest' | 'seats';
type Filters = { from: string; to: string; day: string; seats: string; dir: string; timeMode: TimeMode; time: string };
const emptyFilters: Filters = { from: '', to: '', day: '', seats: '', dir: '', timeMode: 'arrive', time: '' };
const seatOptions = [1, 2, 3, 4, 5, 6, 7];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Lowercase without accents, so "Manoa" finds "Mānoa" and "Kaimuki" finds "Kaimukī". */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯʻ‘’']/g, '').toLowerCase().trim();
const isCampus = (label: string) => label === CAMPUS || label.startsWith('UH ·');
/** A typed or picked place matches a ride's area; "UH Mānoa" also covers the exact campus spots (#229). */
const placeMatches = (label: string, query: string) => {
  const q = plain(query);
  if (!q) return true;
  if (['uh', 'uh manoa', 'manoa campus', 'campus'].includes(q)) return isCampus(label);
  return plain(label).includes(q);
};

const hstDate = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: HST });
const hstMinutes = (iso: string) => {
  const [h, m] = new Date(iso).toLocaleTimeString('en-GB', { timeZone: HST, hour: '2-digit', minute: '2-digit', hour12: false }).split(':');
  return (Number(h) % 24) * 60 + Number(m);
};
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clockLabel = (time: string) => {
  const minutes = toMinutes(time);
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const dayLabel = (day: string) => (DATE.test(day)
  ? new Date(`${day}T12:00:00-10:00`).toLocaleDateString('en-US', { timeZone: HST, weekday: 'short', month: 'short', day: 'numeric' })
  : day);

const matchesDay = (ride: DemoRide, day: string) => {
  if (!day) return true;
  if (DATE.test(day)) return Boolean(ride.departsAt) && hstDate(ride.departsAt!) === day;
  return ride.day === day;
};
/** Arrive by: rides that get there in the 2 hours before. Leave at: rides leaving 30 min before to 90 min after. */
const matchesTime = (ride: DemoRide, filters: Filters) => {
  if (!filters.time) return true;
  const wanted = toMinutes(filters.time);
  if (filters.timeMode === 'arrive') {
    const at = ride.arrivesAt ?? ride.departsAt;
    if (!at) return true;
    const minutes = hstMinutes(at);
    return minutes <= wanted && minutes >= wanted - 120;
  }
  if (!ride.departsAt) return true;
  const minutes = hstMinutes(ride.departsAt);
  return minutes >= wanted - 30 && minutes <= wanted + 90;
};

/**
 * Find a Ride (#229), after the prototype's two Find screens (docs/prototypes/flows.html):
 * step 1 asks where from, where to and when, over the map; step 2 lists the matching rides
 * with a sort and filter bar.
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
  const [sort, setSort] = useState<Sort>('soonest');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pickingDay, setPickingDay] = useState(false);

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
    // after the drop-off, the next tap sets the pickup, as the prototype's sheet does
    if (which === 'dropoff') setMode('pickup');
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
    setMode('dropoff');
  };

  const departureDays = useMemo(() => [...new Set(rides.map((ride) => ride.day))], [rides]);
  const visibleRides = useMemo(
    () => rides.filter((ride) => {
      const matchesDir = !search.dir || (search.dir === 'to' ? isCampus(ride.to) : isCampus(ride.from));
      return placeMatches(ride.from, search.from) && placeMatches(ride.to, search.to)
        && matchesDay(ride, search.day) && matchesTime(ride, search) && matchesDir && ride.seats >= Number(search.seats);
    }),
    [rides, search],
  );
  const hasFilters = Boolean(search.from || search.to || search.day || search.seats || search.dir || search.time);
  const extraFilters = [search.dir, search.seats, search.day && !['Today', 'Tomorrow'].includes(search.day) ? search.day : '']
    .filter(Boolean).length;

  // Quick destination picks: campus first, then the areas rides actually go to or leave from.
  const quickPlaces = useMemo(() => {
    const counts = new Map<string, number>();
    rides.forEach((ride) => {
      const place = isCampus(ride.from) ? ride.to : ride.from;
      if (!isCampus(place)) counts.set(place, (counts.get(place) ?? 0) + 1);
    });
    const busiest = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([place]) => place);
    return [CAMPUS, ...busiest].slice(0, 4);
  }, [rides]);

  const ranked = useMemo(() => rankRides(visibleRides, pickup, dropoff), [visibleRides, pickup, dropoff]);
  const pinned = Boolean(pickup || dropoff);
  const hasDestination = Boolean(draft.to.trim() || dropoff);
  const hasTime = Boolean(draft.day || draft.time);
  // pins rank by distance unless the rider picked another order
  const order: Sort = sort === 'closest' && !pinned ? 'soonest' : pinned && sort === 'soonest' ? 'closest' : sort;
  const listed = useMemo(() => {
    if (order === 'closest') return ranked;
    const byTime = [...ranked].sort((a, b) => (a.ride.departsAt ?? '').localeCompare(b.ride.departsAt ?? ''));
    return order === 'seats' ? [...byTime].sort((a, b) => b.ride.seats - a.ride.seats) : byTime;
  }, [ranked, order]);
  // "Best match" only when the top ride is actually close to both pins
  const bestId = pinned && order === 'closest' && ranked[0]?.match.close && Number.isFinite(ranked[0].match.score) ? ranked[0].ride.id : undefined;
  const anyClose = ranked.some(({ match }) => match.close);

  const showResults = (filters: Filters) => {
    setSelectedId(undefined);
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
    setSort('soonest');
    showResults(emptyFilters);
  };

  const backToAsk = () => {
    setSelectedId(undefined);
    setDraft(search);
    setPickingDay(DATE.test(search.day));
    setStep('ask');
    window.scrollTo({ top: 0 });
  };

  const pinLabel = (point: Point | null) => (point ? `Pin near ${nearestArea(point).name}` : '');
  const summaryRoute = [
    search.from || pinLabel(pickup) || 'Anywhere',
    search.to || pinLabel(dropoff) || 'anywhere',
  ].join(' → ');
  const summaryWhen = [
    search.day ? dayLabel(search.day) : 'Any day',
    search.time ? `${search.timeMode === 'arrive' ? 'by' : 'leaving'} ${clockLabel(search.time)}` : '',
  ].filter(Boolean).join(' · ');
  const routeKnown = Boolean(search.to || dropoff);

  const map = (
    <div className={styles.mapCard} data-testid="find-ride-map">
      <FindRideMap
        rides={visibleRides}
        pickup={pickup}
        dropoff={dropoff}
        mode={mode}
        selectedId={selectedId}
        onPick={pick}
        onSelectRide={step === 'results' ? selectRide : undefined}
        onOutside={() => setLocationError('Pick a spot on Oʻahu. Rides only run on the island.')}
      />
    </div>
  );

  /** One "from" or "to" line: a pin shows as a removable tag, otherwise a text box with a Pin button. */
  const placeField = (which: PinMode) => {
    const isPickup = which === 'pickup';
    const point = isPickup ? pickup : dropoff;
    const key = isPickup ? 'from' : 'to';
    return (
      <div className={styles.field} data-kind={which} data-active={mode === which}>
        <span className={styles.dot} aria-hidden="true" />
        <span className={styles.fieldLabel} aria-hidden="true">{isPickup ? 'From' : 'To'}</span>
        {point ? (
          <span className={styles.pinTag}>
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
            aria-label={isPickup ? 'Starting location' : 'Destination'}
            list="ride-areas"
            value={draft[key]}
            onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
            placeholder={isPickup ? 'Start (optional)' : 'Where to?'}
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
    const dayChoice = (choice: 'Today' | 'Tomorrow') => (
      <button key={choice} type="button" aria-pressed={draft.day === choice} onClick={() => {
        setPickingDay(false);
        setDraft({ ...draft, day: draft.day === choice ? '' : choice });
      }}>
        {choice}
      </button>
    );
    return (
      <main className={styles.page} data-step="ask">
        <div className={styles.askLayout}>
          <div className={styles.mapPane}>{map}</div>
          <form className={styles.sheet} onSubmit={handleAsk} aria-label="Find a ride">
            <h1 className={styles.title}>Find a Ride</h1>
            <div className={styles.fields}>
              {placeField('pickup')}
              {placeField('dropoff')}
            </div>
            <datalist id="ride-areas">
              {AREAS.map((area) => <option key={area.id} value={area.name} />)}
            </datalist>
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
            <p className={styles.mapHint} role="status">
              {mode === 'pickup' ? 'Tap the map to drop your pickup pin.' : 'Tap the map to drop where you’re going.'}
            </p>

            {(hasDestination || hasTime || pickingDay) && (
              <>
                <div className={styles.label} id="when-label">When?</div>
                <div className={styles.chips} role="group" aria-labelledby="when-label">
                  {dayChoice('Today')}
                  {dayChoice('Tomorrow')}
                  <button type="button" aria-pressed={pickingDay} onClick={() => {
                    setPickingDay(!pickingDay);
                    if (pickingDay || !DATE.test(draft.day)) setDraft({ ...draft, day: '' });
                  }}>
                    Pick a day
                  </button>
                </div>
                {pickingDay && (
                  <label className={styles.inputBox}>
                    <span className="visually-hidden">Day</span>
                    <input
                      type="date"
                      value={DATE.test(draft.day) ? draft.day : ''}
                      min={hstDate(new Date().toISOString())}
                      onChange={(event) => setDraft({ ...draft, day: event.target.value })}
                    />
                  </label>
                )}
                <div className={styles.timeRow}>
                  <div className={styles.segmented} role="group" aria-label="Arrive by or leave at">
                    <button type="button" aria-pressed={draft.timeMode === 'arrive'} onClick={() => setDraft({ ...draft, timeMode: 'arrive' })}>Arrive by</button>
                    <button type="button" aria-pressed={draft.timeMode === 'leave'} onClick={() => setDraft({ ...draft, timeMode: 'leave' })}>Leave at</button>
                  </div>
                  <label className={styles.inputBox}>
                    <span className="visually-hidden">Time</span>
                    <input type="time" value={draft.time} onChange={(event) => setDraft({ ...draft, time: event.target.value })} />
                  </label>
                </div>
              </>
            )}

            <div className={styles.extras}>
              <button type="button" onClick={useMyLocation} disabled={locating}>
                <Crosshair aria-hidden="true" /> {locating ? 'Finding you…' : 'Use my location'}
              </button>
              {pinned && <button type="button" onClick={clearPins}>Clear pins</button>}
            </div>
            {locationError && <p className={styles.error} role="alert">{locationError}</p>}

            <button
              className={styles.primary}
              type="submit"
              disabled={!hasDestination && !draft.from.trim() && !pickup && !hasTime && !draft.seats && !draft.dir}
            >
              Show rides
            </button>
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

        <div className={styles.filterBar} aria-label="Sort and filters" role="group">
          <label className={`${styles.pill} ${styles.sortPill}`}>
            <SortDown aria-hidden="true" />
            <span className="visually-hidden">Sort</span>
            <select value={order} onChange={(event) => setSort(event.target.value as Sort)}>
              <option value="soonest">Sort · Soonest</option>
              <option value="closest" disabled={!pinned}>Sort · Closest</option>
              <option value="seats">Sort · Most seats</option>
            </select>
          </label>
          <button
            type="button"
            className={`${styles.pill} ${extraFilters > 0 ? styles.on : ''}`}
            aria-expanded={filtersOpen || extraFilters > 0}
            aria-controls="find-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            Filters{extraFilters > 0 ? ` · ${extraFilters}` : ''}
          </button>
          {(hasFilters || pinned) && listed.length > 0 && (
            <button className={styles.clear} type="button" onClick={clearFilters}>Clear filters</button>
          )}
          {(filtersOpen || extraFilters > 0) && (
            <div className={styles.filterPills} id="find-filters">
              <label className={`${styles.pill} ${search.dir ? styles.on : ''}`}>
                <span className="visually-hidden">Direction</span>
                <select value={search.dir} onChange={(event) => setFilter({ dir: event.target.value })}>
                  <option value="">Any direction</option>
                  <option value="to">To campus</option>
                  <option value="from">From campus</option>
                </select>
              </label>
              <label className={`${styles.pill} ${search.day ? styles.on : ''}`}>
                <span className="visually-hidden">Date</span>
                <select value={DATE.test(search.day) ? dayLabel(search.day) : search.day} onChange={(event) => setFilter({ day: event.target.value })}>
                  <option value="">Any date</option>
                  {departureDays.map((day) => <option key={day}>{day}</option>)}
                  {DATE.test(search.day) && !departureDays.includes(dayLabel(search.day)) && <option>{dayLabel(search.day)}</option>}
                </select>
              </label>
              <label className={`${styles.pill} ${search.seats ? styles.on : ''}`}>
                <span className="visually-hidden">Open seats</span>
                <select value={search.seats} onChange={(event) => setFilter({ seats: event.target.value })}>
                  <option value="">Any seats</option>
                  {seatOptions.map((seats) => <option key={seats} value={seats}>{seats}+ seats</option>)}
                </select>
              </label>
            </div>
          )}
        </div>

        <div className={styles.resultsMap}>{map}</div>

        <section id="available-rides" className={styles.board} aria-labelledby="available-rides-title">
          <div className={styles.boardHeader}>
            <h2 id="available-rides-title">Available Rides</h2>
            <p className={styles.count} role="status">
              {plural(visibleRides.length, 'ride')}
              {order === 'closest' ? ' · closest to your pins first' : ''}
            </p>
          </div>
          {pinned && ranked.length > 0 && !anyClose && (
            <p className={styles.noneClose} role="status">
              No rides start and end within {MATCH_RADIUS_MILES} miles of your pins yet. Here are the closest ones.
            </p>
          )}
          {ranked.length === 0 && (
            <p className={styles.emptyText}>
              {hasFilters || pinned ? 'No rides match your search' : 'No upcoming rides'}
            </p>
          )}
          {listed.length > 0 && (
            <div className={styles.rideList}>
              {listed.map(({ ride, match }, index) => (
                <div key={ride.id} className={styles.rideItem}>
                  {/* soonest first across several days: a small day line where the day changes */}
                  {order === 'soonest' && !search.day && ride.day !== listed[index - 1]?.ride.day && (
                    <h3 className={styles.dayHead}>{ride.day}</h3>
                  )}
                  <RideRow
                    ride={ride}
                    match={pinned ? match : undefined}
                    best={ride.id === bestId}
                    highlighted={ride.id === selectedId}
                    onPreview={setSelectedId}
                    routeKnown={routeKnown}
                  />
                </div>
              ))}
            </div>
          )}
          <div className={styles.moreCard}>
            <p>{ranked.length === 0 ? 'Try another day or area, or drive this trip yourself.' : 'Not the right time? Drive this trip yourself.'}</p>
            <div className={styles.moreActions}>
              {(hasFilters || pinned) && ranked.length === 0 && <button type="button" onClick={clearFilters}>Clear filters</button>}
              <Link href="/drive">Offer a Ride</Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};

export default FindRideClient;
