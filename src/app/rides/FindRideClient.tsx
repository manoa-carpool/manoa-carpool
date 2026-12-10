'use client';

import Link from 'next/link';
import { type FormEvent, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Search } from 'react-bootstrap-icons';
import RideRow from '@/components/RideRow';
import { AREAS } from '@/lib/areas';
import type { DemoRide } from './demoRides';
import styles from './rides.module.css';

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
              </p>
              {hasFilters && visibleRides.length > 0 && (
                <button className={`${styles.action} ${styles.clearButton}`} type="button" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
            {visibleRides.length > 0 ? (
              <div className={styles.rideList}>
                {visibleRides.map((ride) => (
                  <div key={ride.id} className={styles.ride} style={{ viewTransitionName: `find-ride-${ride.id}` }}>
                    <RideRow ride={{ ...ride, verified: false }} />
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

          <aside className={styles.map} aria-labelledby="rides-map-title">
            <h2 id="rides-map-title">UH Mānoa area</h2>
            <iframe
              title="Map around University of Hawaiʻi at Mānoa"
              src="https://www.openstreetmap.org/export/embed.html?bbox=-157.8290%2C21.2850%2C-157.7960%2C21.3130&layer=mapnik&marker=21.2990%2C-157.8170"
              loading="lazy"
            />
          </aside>
        </div>
      </div>
    </main>
  );
};

export default FindRideClient;
