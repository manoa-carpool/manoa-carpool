'use client';

import { useEffect, useRef, useState } from 'react';
import { BadgePin } from '@/components/BadgePin';
import { placementBadge, withCompetitionRanks } from '@/lib/badgeLabels';
import { ProfileCardBody } from '@/components/ProfileCard';
import type { LeaderboardRow } from './LeaderboardClient';
import { LeaderboardDialog } from './LeaderboardDialog';
import styles from './leaderboard.module.css';

const metrics = [
  { key: 'points', label: 'Points', heading: 'points', unit: 'pts' },
  { key: 'miles', label: 'Miles', heading: 'miles', unit: 'mi' },
  { key: 'studentsDriven', label: 'Students driven', heading: 'students driven', unit: 'students' },
  { key: 'rating', label: 'Rating', heading: 'rating', unit: '' },
] as const;

type Metric = (typeof metrics)[number];
type SortKey = Metric['key'];

const emptyStats = { points: 0, studentsDriven: 0, miles: 0, rating: null };
const podiumPlaces = [1, 2, 3] as const;

function rankDrivers(rows: LeaderboardRow[], period: string, sortKey: SortKey) {
  const sorted = rows
    .map(({ id, name, isYou, stats }) => {
      const values = stats[period] ?? emptyStats;
      return { id, name, isYou, ...values, rating: values.rating ?? -1 };
    })
    .sort((a, b) => b[sortKey] - a[sortKey] || b.points - a.points || a.name.localeCompare(b.name));

  if (!sorted.some((row) => row.points > 0 || row.studentsDriven > 0 || row.miles > 0 || row.rating >= 0)) {
    return [];
  }

  // Equal values in the chosen metric share a rank, even when points break the display order.
  return withCompetitionRanks(sorted, (driver) => driver[sortKey]);
}

type RankedDriver = ReturnType<typeof rankDrivers>[number];

const metricValue = (driver: RankedDriver, key: SortKey) => {
  if (key === 'rating') return driver.rating < 0 ? '—' : driver.rating.toFixed(2);
  return driver[key];
};

function Avatar({ name, isYou }: Pick<LeaderboardRow, 'name' | 'isYou'>) {
  const initials = name.trim().split(/\s+/).slice(0, 2)
    .map((part) => Array.from(part)[0]?.toUpperCase())
    .join('');

  return <span className={styles.avatar} data-you={isYou || undefined} aria-hidden="true">{initials || '?'}</span>;
}

function Progress({ value, highest }: { value: number; highest: number }) {
  const width = highest > 0 ? (Math.max(0, value) / highest) * 100 : 0;

  return (
    <span className={styles.progress} aria-hidden="true">
      <span style={{ width: `${width}%` }} />
    </span>
  );
}

function Crown() {
  return (
    <svg className={styles.crown} viewBox="0 0 32 20" aria-hidden="true">
      <path d="M3 17 1.5 4l8 6L16 1l6.5 9 8-6L29 17Z" fill="var(--accent-tint)" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="16" cy="12" r="2" fill="var(--accent)" />
    </svg>
  );
}

const tableMetrics = [metrics[0], metrics[2], metrics[1], metrics[3]];

export default function DriverRankings({ rows, period, periodLabel, livePeriod }: {
  rows: LeaderboardRow[];
  period: string;
  periodLabel: string;
  livePeriod: boolean;
}) {
  const [sortKey, setSortKey] = useState<SortKey>('points');
  const [animating, setAnimating] = useState(true);
  const [selectedId, setSelectedId] = useState<number>();
  const profile = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (selectedId !== undefined && profile.current && !profile.current.open) {
      profile.current.showModal();
    }
  }, [selectedId]);

  const ranked = rankDrivers(rows, period, sortKey);
  const rest = ranked.slice(3);
  const metric = metrics.find(({ key }) => key === sortKey) ?? metrics[0];
  const highest = ranked[0]?.[sortKey] ?? 0;
  const rankBadge = (driver: RankedDriver) => {
    const badge = livePeriod && sortKey === 'points' && driver.points > 0
      ? placementBadge({ id: period, label: periodLabel }, driver.rank)
      : undefined;
    return badge && <BadgePin badge={badge} compact />;
  };
  const selected = ranked.find(({ id }) => id === selectedId);

  return (
    <>
      <div className={styles.sort} role="group" aria-label="Sort drivers by">
        <span>Sort by</span>
        {metrics.map(({ key, label }) => (
          <button type="button" key={key} aria-pressed={sortKey === key} onClick={() => setSortKey(key)}>
            {label}
          </button>
        ))}
      </div>
      {ranked.length === 0 ? (
        <div className={styles.empty}>
          <h2>No ranked drivers yet</h2>
          <p>Confirmed carpools will appear here for this period.</p>
        </div>
      ) : (
        <>
          <section className={styles.stage} aria-labelledby="leaderboard-podium-title" data-animate={animating || undefined}>
            <div className={styles.stageHeader}>
              <h2 id="leaderboard-podium-title">Top by {metric.heading}</h2>
              {animating && (
                <button type="button" className={styles.skip} onClick={() => setAnimating(false)}>
                  Skip animation
                </button>
              )}
            </div>
            <ol className={styles.podium} aria-label="Top three drivers" data-testid="podium" role="list">
              {podiumPlaces.map((place) => {
                const driver = ranked[place - 1];
                if (!driver) return null;
                const value = metricValue(driver, sortKey);

                return (
                  <li key={place} className={styles.spot} data-place={place}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setSelectedId(driver.id)}
                      className={styles.spotButton}
                    >
                      <span className={styles.spotAvatar}>
                        {place === 1 && <Crown />}
                        <Avatar name={driver.name} isYou={driver.isYou} />
                      </span>
                      <span className={styles.srOnly}>{driver.tied ? 'Tied rank' : 'Rank'} {driver.rank}{', '}</span>
                      <span className={styles.spotName}>{driver.name}</span>
                      {driver.isYou && <span className={styles.you}>You</span>}
                      <span className={styles.spotScore}>
                        <strong>{value}</strong>{metric.unit && ` ${metric.unit}`}
                      </span>
                      {rankBadge(driver)}
                      <Progress value={driver[sortKey]} highest={highest} />
                      <span
                        className={styles.block}
                        onAnimationEnd={place === 1 ? () => setAnimating(false) : undefined}
                      >
                        <span className={styles.blockRank} aria-hidden="true">{driver.rank}</span>
                        {driver.tied && <span className={styles.tied} aria-hidden="true">Tied</span>}
                        <span className={styles.blockMeta}>
                          {driver.studentsDriven} {driver.studentsDriven === 1 ? 'student' : 'students'} driven
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className={styles.standings} aria-labelledby="leaderboard-rankings-title">
            <h2 id="leaderboard-rankings-title">Rankings</h2>
            {rest.length === 0 ? (
              <p className={styles.empty}>No other drivers yet.</p>
            ) : (
              <table className={`${styles.rankTable} ${styles.driverTable}`} aria-label="Driver rankings">
                <thead>
                  <tr>
                    <th scope="col">Rank</th>
                    <th scope="col">Driver</th>
                    {tableMetrics.map(({ key, label }) => (
                      <th key={key} scope="col" aria-sort={key === sortKey ? 'descending' : undefined}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rest.map((driver) => (
                    <tr key={driver.id} data-testid={driver.isYou ? 'leaderboard-you' : undefined}>
                      <td>{driver.rank}{driver.tied && <span className={styles.tied}>Tied</span>}</td>
                      <th scope="row">
                        <button type="button" className={styles.driverButton} aria-haspopup="dialog" onClick={() => setSelectedId(driver.id)}>
                          <Avatar name={driver.name} isYou={driver.isYou} />
                          <span>
                            {driver.name}{driver.isYou && <span className={styles.you}>You</span>}
                            {rankBadge(driver)}
                          </span>
                        </button>
                      </th>
                      {tableMetrics.map(({ key }) => (
                        <td key={key} className={key === sortKey ? styles.activeMetric : undefined}>
                          {metricValue(driver, key)}
                          {key === sortKey && <Progress value={driver[key]} highest={highest} />}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}

      <LeaderboardDialog
        ref={profile}
        titleId="leaderboard-driver-name"
        closeLabel="Close driver profile"
        onClose={() => setSelectedId(undefined)}
      >
        {selected && (
          <>
            <div className={styles.profileTitle}>
              <Avatar name={selected.name} isYou={selected.isYou} />
              <div>
                <h2 id="leaderboard-driver-name">{selected.name}</h2>
                <p>{selected.tied ? 'Tied rank' : 'Rank'} {selected.rank} by {metric.heading} · {periodLabel}</p>
              </div>
            </div>
            <dl className={styles.profileStats}>
              {tableMetrics.map(({ key, label }) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{metricValue(selected, key)}</dd>
                </div>
              ))}
            </dl>
            <ProfileCardBody key={selected.id} userId={selected.id} quiet />
          </>
        )}
      </LeaderboardDialog>
    </>
  );
}
