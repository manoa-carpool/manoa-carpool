'use client';

import { useState } from 'react';
import { Badge, Button, Card, Container, Form, Tab, Table, Tabs } from 'react-bootstrap';
import type { AreaLeaderboardEntry } from '@/lib/points';
import AreaRankings from './AreaRankings';

type SortKey = 'points' | 'miles' | 'studentsDriven' | 'rating';

export type LeaderboardRow = {
  id: number;
  name: string;
  isYou: boolean;
  stats: Record<string, { points: number; studentsDriven: number; miles: number; rating: number | null }>;
};

const sorts: { key: SortKey; label: string; heading: string }[] = [
  { key: 'points', label: 'Points', heading: 'points' },
  { key: 'miles', label: 'Miles', heading: 'miles' },
  { key: 'studentsDriven', label: 'Students driven', heading: 'students driven' },
  { key: 'rating', label: 'Rating', heading: 'rating' },
];

const green = '#024731';
const orange = '#a84c17';
const ringColors = { 1: '#e0a82e', 2: '#a8afb5', 3: '#b9824f' };

// Podium intro: blocks rise 3rd, 2nd, 1st; then the avatar and name fade in.
// Plays once on page load. Skip it with the button, or it ends by itself;
// either way animating becomes false, which removes the animation classes.
const podiumCss = `
@keyframes podium-rise { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes podium-fade { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.podium-anim .podium-block { transform-origin: bottom; animation: podium-rise 700ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.podium-anim .podium-fade { animation: podium-fade 400ms ease-out backwards; }
@media (prefers-reduced-motion: reduce) {
  .podium-anim .podium-block, .podium-anim .podium-fade { animation: none; }
}
`;

const initials = (name: string) => name
  .split(' ')
  .map((part) => part[0])
  .join('')
  .slice(0, 2);

// nobody rated yet shows a dash and sorts below every real rating
const formatRating = (value: number) => (value < 0 ? '—' : `⭐ ${value.toFixed(2)}`);

const formatValue = (key: SortKey, value: number) => {
  if (key === 'rating') return formatRating(value);
  if (key === 'points') return `${value} pts`;
  if (key === 'miles') return `${value} mi`;
  return `${value} students`;
};

// podium order: 2nd, 1st, 3rd (left to right) with block height, color and animation delay
const podiumSlots = [
  { place: 2, height: 110, background: '#7fae96', numeral: '#ffffff', delay: 250 },
  { place: 1, height: 160, background: green, numeral: '#ffffff', delay: 500 },
  { place: 3, height: 80, background: '#cfe3d6', numeral: green, delay: 0 },
] as const;

type Props = {
  rows: LeaderboardRow[];
  areaRows: Record<string, AreaLeaderboardEntry[]>;
  periods: { value: string; label: string }[];
  currentSemester: string;
  initialTab: 'drivers' | 'areas';
};

const LeaderboardClient = ({ rows, areaRows, periods, currentSemester, initialTab }: Props) => {
  const [tab, setTab] = useState(initialTab);
  const [selectedPeriod, setSelectedPeriod] = useState<string>();
  const period = selectedPeriod ?? (tab === 'areas' ? currentSemester : periods[0]?.value ?? 'all-time');
  const [sortKey, setSortKey] = useState<SortKey>('points');
  const [animating, setAnimating] = useState(true);

  // ties are broken by points, then name; tied drivers share a rank ("T-2")
  const sorted = rows
    .map((driver) => {
      const stats = driver.stats[period] ?? { points: 0, studentsDriven: 0, miles: 0, rating: null };
      return { ...driver, ...stats, rating: stats.rating ?? -1 };
    })
    .sort((a, b) => b[sortKey] - a[sortKey]
      || b.points - a.points
      || a.name.localeCompare(b.name));
  const ranked = sorted.map((driver) => {
    const firstIndex = sorted.findIndex((other) => other[sortKey] === driver[sortKey]);
    const tied = sorted.filter((other) => other[sortKey] === driver[sortKey]).length > 1;
    return { ...driver, rank: firstIndex + 1, tied };
  });

  const podium = ranked.slice(0, 3);
  const rest = ranked.slice(3);
  const sortInfo = sorts.find((item) => item.key === sortKey) ?? sorts[0];
  const periodLabel = periods.find((item) => item.value === period)?.label ?? '';
  const activeCell = (key: SortKey) => (key === sortKey ? { backgroundColor: '#eef6f0', fontWeight: 600 } : undefined);

  return (
    <main style={{ background: '#f5f8f5', minHeight: '100vh' }}>
      <Container className="py-4">
        <div className="d-flex justify-content-between align-items-end flex-wrap gap-3 mb-3">
          <div>
            <h1 className="fw-bold mb-1">Leaderboard</h1>
            <p className="text-muted mb-0" aria-live="polite">
              {tab === 'areas' ? 'Top areas by points' : `Top drivers by ${sortInfo.heading}`}, {periodLabel}.
            </p>
          </div>
          <Form.Group controlId="leaderboardPeriod">
            <Form.Label className="small text-muted mb-1">Period</Form.Label>
            <Form.Select
              value={period}
              onChange={(event) => setSelectedPeriod(event.target.value)}
            >
              {periods.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </Form.Select>
          </Form.Group>
        </div>

        <Tabs
          id="leaderboard-tabs"
          activeKey={tab}
          onSelect={(key) => setTab(key === 'areas' ? 'areas' : 'drivers')}
          className="mb-4"
          mountOnEnter
        >
          <Tab eventKey="drivers" title="Drivers">
            <div className="d-flex flex-wrap align-items-center gap-2 mb-4" role="group" aria-label="Sort drivers by">
              <span className="small text-muted me-1">Sort by</span>
              {sorts.map((item) => (
                <Button
                  key={item.key}
                  size="sm"
                  variant={sortKey === item.key ? 'success' : 'outline-secondary'}
                  style={sortKey === item.key ? { backgroundColor: green, borderColor: green } : undefined}
                  aria-pressed={sortKey === item.key}
                  onClick={() => setSortKey(item.key)}
                >
                  {item.label}
                </Button>
              ))}
            </div>

            {/* Podium */}
            <Card className="shadow-sm mb-4 position-relative" style={{ background: 'linear-gradient(#eef6f0, #ffffff)' }}>
              <Card.Body className="px-3 pt-4 pb-0">
                <h2 className="h5 fw-bold text-center mb-4">Top by {sortInfo.heading}</h2>
                <Button
                  size="sm"
                  variant="outline-secondary"
                  className="position-absolute top-0 end-0 m-2"
                  style={{
                    opacity: animating ? 1 : 0,
                    visibility: animating ? 'visible' : 'hidden',
                    transition: 'opacity 400ms ease, visibility 400ms',
                  }}
                  onClick={() => setAnimating(false)}
                >
                  Skip animation
                </Button>
                <style>{podiumCss}</style>
                <ol
                  aria-label="Top three drivers"
                  className={`list-unstyled d-flex align-items-end justify-content-center gap-2 gap-md-3 mb-0${animating ? ' podium-anim' : ''}`}
                  data-testid="podium"
                >
                  {podiumSlots.map((slot) => {
                    const driver = podium[slot.place - 1];
                    if (!driver) return null;
                    const { isYou } = driver;
                    const size = slot.place === 1 ? 72 : 56;
                    return (
                      <li
                        key={slot.place}
                        className="d-flex flex-column align-items-center"
                        style={{ flex: '1 1 0', minWidth: 0, maxWidth: 170 }}
                      >
                        <div
                          className="podium-fade d-flex flex-column align-items-center"
                          style={{ animationDelay: `${slot.delay + 600}ms` }}
                          onAnimationEnd={slot.place === 1 ? () => setAnimating(false) : undefined}
                        >
                          <div
                            aria-hidden="true"
                            className="d-flex align-items-center justify-content-center fw-bold"
                            style={{
                              width: size,
                              height: size,
                              borderRadius: '50%',
                              background: '#dcebe1',
                              color: green,
                              border: `3px solid ${ringColors[slot.place]}`,
                              outline: isYou ? `2px solid ${green}` : undefined,
                              outlineOffset: 2,
                            }}
                          >
                            {initials(driver.name)}
                          </div>
                          <div className="fw-semibold mt-2 text-center">
                            <span className="visually-hidden">
                              {driver.tied ? `Tied rank ${driver.rank}` : `Rank ${driver.rank}`}
                              ,{' '}
                            </span>
                            {driver.name}
                            {isYou && <Badge className="ms-1" style={{ backgroundColor: green }}>You</Badge>}
                          </div>
                          <div className="fw-bold fs-5 mb-2" style={{ color: orange }}>
                            {formatValue(sortKey, driver[sortKey])}
                          </div>
                        </div>
                        <div className="w-100 position-relative" style={{ height: slot.height }} aria-hidden="true">
                          <div
                            className="podium-block position-absolute top-0 start-0 w-100 h-100"
                            style={{
                              background: slot.background,
                              borderRadius: '10px 10px 0 0',
                              animationDelay: `${slot.delay}ms`,
                            }}
                          />
                          <div
                            className="podium-fade position-relative text-center fw-bold fs-3 pt-2"
                            style={{ color: slot.numeral, animationDelay: `${slot.delay + 350}ms` }}
                          >
                            {driver.tied ? `T-${driver.rank}` : driver.rank}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </Card.Body>
            </Card>

            {/* Rest of the drivers */}
            <h2 className="h5 fw-bold mb-3">Rankings</h2>
            <Card className="shadow-sm">
              <Card.Body className="p-2 p-md-4">
                <Table responsive hover className="align-middle mb-0">
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Driver</th>
                      <th style={activeCell('points')} aria-sort={sortKey === 'points' ? 'descending' : undefined}>Points</th>
                      <th style={activeCell('studentsDriven')} aria-sort={sortKey === 'studentsDriven' ? 'descending' : undefined}>Students Driven</th>
                      <th style={activeCell('miles')} aria-sort={sortKey === 'miles' ? 'descending' : undefined}>Miles</th>
                      <th style={activeCell('rating')} aria-sort={sortKey === 'rating' ? 'descending' : undefined}>Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rest.length === 0 && (
                      <tr>
                        <td colSpan={6} className="text-center text-muted py-3">No other drivers yet.</td>
                      </tr>
                    )}
                    {rest.map((driver) => {
                      const { isYou } = driver;
                      return (
                        <tr
                          key={driver.id}
                          data-testid={isYou ? 'leaderboard-you' : undefined}
                          style={isYou ? { fontWeight: 600 } : undefined}
                        >
                          <td style={isYou ? { backgroundColor: '#cfe3d6' } : undefined}>
                            {driver.tied ? `T-${driver.rank}` : driver.rank}
                          </td>
                          <td style={isYou ? { backgroundColor: '#cfe3d6' } : undefined}>
                            {driver.name}
                            {isYou && (
                              <Badge className="ms-2" style={{ backgroundColor: green }}>You</Badge>
                            )}
                          </td>
                          {(['points', 'studentsDriven', 'miles', 'rating'] as SortKey[]).map((key) => (
                            <td
                              key={key}
                              style={{
                                ...(isYou ? { backgroundColor: '#cfe3d6' } : activeCell(key)),
                                color: key === sortKey ? orange : undefined,
                              }}
                            >
                              {key === 'rating' ? formatRating(driver.rating) : driver[key]}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </Card.Body>
            </Card>
          </Tab>
          <Tab eventKey="areas" title="Areas">
            <AreaRankings rows={areaRows[period] ?? []} />
          </Tab>
        </Tabs>
      </Container>
    </main>
  );
};

export default LeaderboardClient;
