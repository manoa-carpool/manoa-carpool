'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { buzz, chime } from '@/lib/alerts';
import styles from './RideCompleteCelebration.module.css';

/** #218: the "ride complete" moment: points, chime, confetti, and a nudge to rate. */
export default function RideCompleteCelebration({
  points,
  title = 'Ride complete!',
  detail,
  onClose,
}: { points: number; title?: string; detail?: string; onClose: () => void }) {
  useEffect(() => {
    chime('complete');
    buzz([200, 80, 200, 80, 300]);
  }, []);

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="celebration-title" data-testid="ride-complete">
      <div className={styles.confetti} aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => <i key={i} style={{ ['--i' as string]: i }} />)}
      </div>
      <div className={styles.card}>
        <p className={styles.eyebrow}>Manoa Carpool</p>
        <h2 id="celebration-title">{title}</h2>
        {points > 0 ? (
          <p className={styles.points} data-testid="points-earned">+{points} points</p>
        ) : (
          <p className={styles.noPoints}>Thanks for riding together!</p>
        )}
        {detail && <p className={styles.detail}>{detail}</p>}
        <div className={styles.actions}>
          <Link href="/my-rides" className="btn btn-success btn-lg" onClick={onClose}>Rate your ride</Link>
          <button type="button" className="btn btn-light btn-lg" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
