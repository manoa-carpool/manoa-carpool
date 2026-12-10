import type { Badge } from '@/lib/badgeLabels';
import styles from './BadgePin.module.css';

export function BadgePin({ badge, compact = false }: { badge: Badge; compact?: boolean }) {
  return (
    <span className={styles.pin} title={compact ? badge.label : undefined}>
      <span className={styles.emblem} data-tone={badge.tone} aria-hidden="true">{badge.mark}</span>
      <span className={compact ? styles.srOnly : undefined}>{badge.label}</span>
    </span>
  );
}

export function BadgePins({ badges }: { badges: Badge[] }) {
  if (!badges.length) return null;

  return (
    <ul className={styles.pins} aria-label="Pinned badges" role="list">
      {badges.map((badge) => <li key={badge.id}><BadgePin badge={badge} /></li>)}
    </ul>
  );
}
