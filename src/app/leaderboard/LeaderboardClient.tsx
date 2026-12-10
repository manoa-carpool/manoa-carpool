'use client';

import { useState, type KeyboardEvent, type ReactNode } from 'react';
import type { AreaLeaderboardEntry, LeaderboardStats } from '@/lib/points';
import AreaRankings from './AreaRankings';
import DriverRankings from './DriverRankings';
import styles from './leaderboard.module.css';

export type LeaderboardRow = {
  id: number;
  name: string;
  avatar: string | null;
  isYou: boolean;
  stats: Record<string, LeaderboardStats>;
};

const tabs = [
  { id: 'drivers', label: 'Drivers' },
  { id: 'areas', label: 'Areas' },
] as const;

type Tab = (typeof tabs)[number]['id'];

type Props = {
  rows: LeaderboardRow[];
  areaRows: Record<string, AreaLeaderboardEntry[]>;
  periods: { value: string; label: string }[];
  currentSemester: string;
  initialTab: Tab;
  awards: ReactNode;
};

const LeaderboardClient = ({ rows, areaRows, periods, currentSemester, initialTab, awards }: Props) => {
  const [tab, setTab] = useState(initialTab);
  const [selectedPeriod, setSelectedPeriod] = useState<string>();
  const period = selectedPeriod ?? (tab === 'areas' ? currentSemester : periods[0]?.value ?? 'all-time');
  const periodLabel = periods.find((item) => item.value === period)?.label ?? '';

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    let nextTab: Tab;

    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        nextTab = tab === 'drivers' ? 'areas' : 'drivers';
        break;
      case 'Home':
        nextTab = 'drivers';
        break;
      case 'End':
        nextTab = 'areas';
        break;
      default:
        return;
    }

    event.preventDefault();
    setTab(nextTab);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#leaderboard-tab-${nextTab}`)?.focus();
  }

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.toolbar}>
          <div className={styles.titleRow}>
            <h1>Leaderboard</h1>
            {awards}
          </div>
          <div className={styles.filters}>
            <div className={styles.tabs} role="tablist" aria-label="Rankings">
              {tabs.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`leaderboard-tab-${id}`}
                  aria-controls={`leaderboard-panel-${id}`}
                  aria-selected={tab === id}
                  tabIndex={tab === id ? 0 : -1}
                  onClick={() => setTab(id)}
                  onKeyDown={handleTabKey}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className={styles.period}>
              <label htmlFor="leaderboardPeriod">Period</label>
              <select id="leaderboardPeriod" value={period} onChange={(event) => setSelectedPeriod(event.target.value)}>
                {periods.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>
        </header>

        <section
          id="leaderboard-panel-drivers"
          role="tabpanel"
          aria-labelledby="leaderboard-tab-drivers"
          hidden={tab !== 'drivers'}
        >
          <DriverRankings
            rows={rows}
            period={period}
            periodLabel={periodLabel}
            livePeriod={period === 'all-time' || period === currentSemester}
          />
        </section>
        <section
          id="leaderboard-panel-areas"
          role="tabpanel"
          aria-labelledby="leaderboard-tab-areas"
          hidden={tab !== 'areas'}
          tabIndex={0}
        >
          <AreaRankings rows={areaRows[period] ?? []} />
        </section>
      </div>
    </main>
  );
};

export default LeaderboardClient;
