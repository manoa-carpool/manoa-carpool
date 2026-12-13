'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import ProfileLink from '@/components/ProfileCard';
import Link from 'next/link';
import {
  ArrowRight,
  CarFrontFill,
  PersonFill,
  Search,
} from 'react-bootstrap-icons';
import styles from './page.module.css';
import type { DemoRide } from './rides/demoRides';
import RideRow from '@/components/RideRow';
import RiderPass from './my-rides/RiderPass';
import type { AreaLeaderboardEntry } from '@/lib/points';

const HomeActivityMap = dynamic(() => import('@/components/HomeActivityMap'), {
  ssr: false,
  loading: () => <div role="status">Loading ride map...</div>,
});

/* the landing page shows the next few real rides with open seats (#173); searching is on Find a Ride (/rides) */
export type Hub = {
  profile: React.ComponentProps<typeof RiderPass>['profile'];
  recent: { rideId: number; route: string; when: string }[];
  people: { id: number; name: string }[];
  next: {
    rideId: number;
    role: 'Driver' | 'Rider';
    route: string;
    when: string;
    detail: string;
    status: string;
  } | null;
};

type Props = {
  rides: DemoRide[];
  topAreas: AreaLeaderboardEntry[];
  hub: Hub | null;
};

const firstName = (name: string) => (name.includes('@') ? '' : name.split(' ')[0]);

/** Signed-in top of Home: greeting, next ride (or Find/Offer), and the rider pass. */
const HubTop = ({ hub }: { hub: Hub }) => {
  const { next, profile, recent, people } = hub;
  const name = firstName(profile.name);
  return (
    <section className={styles.hub} aria-labelledby="hero-title">
      <h1 id="hero-title" className={styles.hubTitle}>{name ? `Aloha, ${name}` : 'Aloha'}</h1>
      <div className={styles.hubGrid}>
        <section className={styles.hubNext} aria-labelledby="next-ride-title">
          <h2 id="next-ride-title" className={styles.hubLabel}>Next ride</h2>
          {next ? (
            <Link href={`/rides/${next.rideId}`} className={styles.nextCard} data-testid="home-next-ride">
              <span className={styles.nextWhen}>{next.when}</span>
              <strong className={styles.nextRoute}>{next.route}</strong>
              <span className={styles.nextMeta}>
                <span className={styles.nextRole}>
                  {next.role === 'Driver' ? <CarFrontFill aria-hidden="true" /> : <PersonFill aria-hidden="true" />}
                  {next.role === 'Driver' ? 'Driving' : 'Riding'}
                </span>
                <span>{next.status}</span>
                <span>{next.detail}</span>
              </span>
              <span className={styles.nextOpen}>Open ride <ArrowRight aria-hidden="true" /></span>
            </Link>
          ) : (
            <p className={styles.nextEmpty}>No rides booked. Find one, or offer a seat in your car.</p>
          )}
          <div className={styles.hubActions}>
            <Link href="/rides" className={styles.hubAction}><Search aria-hidden="true" /> Find a ride</Link>
            <Link href="/drive" className={styles.hubAction}><CarFrontFill aria-hidden="true" /> Offer a ride</Link>
          </div>
          <Link href="/my-rides" className={styles.hubAll}>All your rides <ArrowRight aria-hidden="true" /></Link>
        </section>
        <RiderPass profile={profile} compact />
        <div className={styles.history}>
          {recent.length > 0 && (
            <section aria-labelledby="recent-title">
              <h2 id="recent-title">Recent rides</h2>
              {recent.map((ride) => (
                <Link key={ride.rideId} href={`/rides/${ride.rideId}`} className={styles.recent}>
                  <strong>{ride.route}</strong>
                  <span>{ride.when}</span>
                  <ArrowRight aria-hidden="true" />
                </Link>
              ))}
            </section>
          )}
          {people.length > 0 && (
            <section aria-labelledby="people-title">
              <h2 id="people-title">People you’ve ridden with</h2>
              <div className={styles.people}>
                {people.map(({ id, name: label }) => (
                  <ProfileLink key={id} userId={id} label={label} className={styles.person}>{label}</ProfileLink>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  );
};

const Community = ({ rides, topAreas }: Pick<Props, 'rides' | 'topAreas'>) => {
  const [showMap, setShowMap] = useState(false);
  return (
    <>
      <section className={styles.soonContent} aria-label="Rides leaving soon">
        <div className={styles.ridesHeading}>
          <div>
            <h2>Leaving soon</h2>
          </div>
          <Link href="/rides">See all rides <ArrowRight aria-hidden="true" /></Link>
        </div>
        <div className={styles.rideList}>
          {!rides.length && <p>No open rides right now.</p>}
          {rides.slice(0, 3).map((ride) => (
            <RideRow ride={ride} key={ride.id} showDay />
          ))}
        </div>
      </section>

      <section className={styles.soonContent} aria-labelledby="steps-title">
        <h2 id="steps-title">How it works</h2>
        <ol className={styles.steps}>
          <li>Sign up with your UH email.</li>
          <li>Find a ride or offer a seat.</li>
          <li>Confirm your pickup in ride chat.</li>
        </ol>
      </section>

      <section className={styles.soonContent} aria-labelledby="top-areas-title">
        <div className={styles.ridesHeading}>
          <div><h2 id="top-areas-title">Top Areas This Semester</h2></div>
          <Link href="/leaderboard?tab=areas">See area rankings <ArrowRight aria-hidden="true" /></Link>
        </div>
        {topAreas.length > 0 ? (
          <ol className="list-group list-group-numbered list-group-flush">
            {topAreas.map(({ areaId, name, points }) => (
              <li key={areaId} className="list-group-item">
                <span className="ms-2">{name}</span>
                <span className="float-end fw-semibold">{points} pts</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted mb-0 p-3">No areas earned points this semester yet.</p>
        )}
      </section>

      <details className={styles.soonContent} onToggle={(event) => setShowMap(event.currentTarget.open)}>
        <summary>Ride activity across Oʻahu <span className={styles.demoLabel}>Demo activity</span></summary>
        {showMap && <HomeActivityMap rides={rides} />}
      </details>
    </>
  );
};

const HomeClient = ({ rides, topAreas, hub }: Props) => (
  <main className={styles.home}>
    {hub ? <HubTop hub={hub} /> : (
      <header className={styles.hero}>
        <h1 id="hero-title">Find or share a ride to UH Mānoa</h1>
        <div className={styles.hubActions}>
          <Link className={styles.hubAction} href="/rides">Find a ride <ArrowRight aria-hidden="true" /></Link>
          <Link className={styles.hubAction} href="/auth/signup">Make account</Link>
        </div>
      </header>
    )}

    {hub ? (
      <details className={styles.soonContent}>
        <summary>Leaving soon and community activity</summary>
        <Community rides={rides} topAreas={topAreas} />
      </details>
    ) : <Community rides={rides} topAreas={topAreas} />}
  </main>
);

export default HomeClient;
