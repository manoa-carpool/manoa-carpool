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
} from 'react-bootstrap-icons';
import styles from './page.module.css';
import type { DemoRide } from './rides/demoRides';
import FirstVisitIntro, { type IntroStats } from '@/components/FirstVisitIntro';
import RideRow from '@/components/RideRow';
import type { AreaLeaderboardEntry } from '@/lib/points';

const HomeActivityMap = dynamic(() => import('@/components/HomeActivityMap'), {
  ssr: false,
  loading: () => <div role="status">Loading ride map...</div>,
});

/* the landing page shows the next few real rides with open seats (#173); searching is on Find a Ride (/rides) */
type Props = {
  rides: DemoRide[];
  topAreas: AreaLeaderboardEntry[];
  isSignedIn: boolean;
  introStats: IntroStats;
};

const HomeClient = ({ rides, topAreas, isSignedIn, introStats }: Props) => (
  <>
    <FirstVisitIntro isSignedIn={isSignedIn} stats={introStats} />
    <main className={styles.home}>
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.heroContent}>
        <h1 id="hero-title">
          <Image className={styles.heroLogo} src="/logo.svg" alt="" width={72} height={72} priority />
          Manoa Carpool
        </h1>
        <p>
          Share rides. Build community.
          <br />
          Get around UH Mānoa together.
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
  </>
);

export default HomeClient;
