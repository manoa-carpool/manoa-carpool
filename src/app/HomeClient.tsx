'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  CarFrontFill,
  GeoAltFill,
  LeafFill,
  PeopleFill,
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
  const { next, profile } = hub;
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
        <RiderPass profile={profile} />
      </div>
    </section>
  );
};

const HomeClient = ({ rides, topAreas, hub }: Props) => (
  <main className={styles.home}>
    {hub ? <HubTop hub={hub} /> : (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.heroContent}>
        <h1 id="hero-title">
          <Image className={styles.heroLogo} src="/logo.svg" alt="" width={72} height={72} priority />
          Manoa Carpool
        </h1>
        <p>
          Rides to and from UH Mānoa,
          <br />
          shared by students with a UH email.
        </p>
        <Link className={styles.heroButton} href="/rides">
          Find a Ride <ArrowRight aria-hidden="true" />
        </Link>
      </div>
      <div className={styles.universityMark} aria-label="University of Hawaiʻi at Mānoa">
        <span className={styles.universityH}>H</span>
        <span>UNIVERSITY OF</span>
        <span>HAWAIʻI</span>
        <span>MĀNOA</span>
      </div>
    </section>
    )}

    {!hub && (
    <section className={styles.benefits} aria-label="Benefits of sharing rides">
      <div className={styles.benefit}>
        <CarFrontFill aria-hidden="true" />
        <div><strong>Save Money</strong><span>Split the cost</span></div>
      </div>
      <div className={styles.benefit}>
        <LeafFill aria-hidden="true" />
        <div><strong>Go Green</strong><span>Reduce your carbon footprint</span></div>
      </div>
      <div className={styles.benefit}>
        <PeopleFill aria-hidden="true" />
        <div><strong>Meet Fellow ʻOhana</strong><span>Ride with other UH students</span></div>
      </div>
      <div className={styles.benefit}>
        <GeoAltFill aria-hidden="true" />
        <div><strong>Easy &amp; Convenient</strong><span>Find rides near you</span></div>
      </div>
    </section>
    )}

    <section className={styles.soonContent} aria-label="Rides leaving soon">
      <div className={styles.availableCard}>
        <div className={styles.ridesHeading}>
          <div>
            <h2>Rides Leaving Soon</h2>
            <span className={styles.demoLabel}>Live</span>
          </div>
          <Link href="/rides">See all rides <ArrowRight aria-hidden="true" /></Link>
        </div>
        <div className={styles.rideList}>
          {rides.slice(0, 3).map((ride) => (
            <RideRow ride={ride} key={`${ride.driver}-${ride.time}`} />
          ))}
        </div>
      </div>
    </section>

    <section className={styles.soonContent} aria-labelledby="top-areas-title">
      <div className={styles.availableCard}>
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
      </div>
    </section>

    <section className={styles.soonContent} aria-labelledby="activity-title">
      <div className={styles.availableCard}>
        <div className={styles.ridesHeading}>
          <div>
            <h2 id="activity-title">Ride Activity Across Oʻahu</h2>
            <span className={styles.demoLabel}>Demo activity</span>
          </div>
        </div>
        <HomeActivityMap rides={rides} />
      </div>
    </section>
  </main>
);

export default HomeClient;
