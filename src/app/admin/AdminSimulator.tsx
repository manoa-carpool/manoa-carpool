'use client';

import { unwrap } from '@/lib/actionResult';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AREAS } from '@/lib/areas';
import { clearSampleRides, simulateCompletedRide } from '@/lib/feedbackActions';
import styles from './admin.module.css';

/**
 * Admin-only ride simulator (#134): makes a ride that "left" two hours ago and confirms it for
 * both people through the real completion code, so points, ratings, and reports can be demoed
 * and tested without driving anywhere.
 */
export default function AdminSimulator({ emails }: { emails: string[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [driver, setDriver] = useState(emails[0] ?? '');
  const [rider, setRider] = useState(emails[1] ?? '');
  const [origin, setOrigin] = useState('kaimuki');
  const [destination, setDestination] = useState('manoa-campus');
  const [message, setMessage] = useState('');

  const submit = () => {
    setMessage('');
    startTransition(async () => {
      try {
        const result = unwrap(await simulateCompletedRide({ driverEmail: driver, riderEmail: rider, origin, destination }));
        setMessage(`Simulated ride #${result.rideId} completed. ${driver} earned ${result.pointsAwarded} points. Both can now rate each other on My Rides.`);
        router.refresh();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not simulate the ride.');
      }
    });
  };

  const select = (id: string, label: string, value: string, set: (v: string) => void, options: { value: string; label: string }[]) => (
    <div>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => set(event.target.value)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  );
  const people = emails.map((email) => ({ value: email, label: email }));
  const places = AREAS.map((area) => ({ value: area.id, label: area.name }));

  return (
    <section className={styles.panel} aria-labelledby="simulate-heading">
      <header className={styles.panelHeader}>
        <h2 id="simulate-heading">Simulate a completed ride</h2>
      </header>
      <p className={styles.empty}>For demos and testing: creates a past ride and confirms it for both people, using the real points rules.</p>
      <div className={styles.toolbar}>
        {select('sim-driver', 'Driver', driver, setDriver, people)}
        {select('sim-rider', 'Rider', rider, setRider, people)}
        {select('sim-from', 'From', origin, setOrigin, places)}
        {select('sim-to', 'To', destination, setDestination, places)}
      </div>
      <div className={styles.inlineActions}>
        <button type="button" className={styles.primary} disabled={pending} onClick={submit}>
          {pending ? 'Simulating…' : 'Simulate ride'}
        </button>
      </div>
      <p role="status" className={styles.resultCount}>{message}</p>
      <header className={styles.panelHeader}>
        <h2 id="sample-heading">Sample data</h2>
      </header>
      <p className={styles.empty}>Before real students join: remove every ride posted by the sample @foo.com accounts (their ratings and requests go too). The accounts stay.</p>
      <div className={styles.inlineActions}>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (!window.confirm('Delete all rides by the sample @foo.com accounts? This cannot be undone.')) return;
            startTransition(async () => {
              const result = await clearSampleRides().catch(() => null);
              setMessage(result?.ok ? `Removed ${result.value.removed} sample rides.` : (result?.error ?? 'Could not remove sample rides.'));
              router.refresh();
            });
          }}
        >
          Remove sample rides
        </button>
      </div>
    </section>
  );
}
