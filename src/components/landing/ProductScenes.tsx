'use client';

import dynamic from 'next/dynamic';
import { type ReactNode, useRef } from 'react';
import { type MotionValue, motion, useTransform } from 'motion/react';
import { CarFrontFill, Clock, GeoAltFill, StarFill } from 'react-bootstrap-icons';
import type { DemoRide } from '@/app/rides/demoRides';
import Scene from './Scene';
import TiltCard from './TiltCard';
import { TRANSITION_SCROLL, useChatStage, useCompileWhenPassed, useLand, useReveal, useScene, useSettled, useStep, useTyped, useWeight } from './useScene';
import { ChatThread, type Message, PAPER, PINE, TEXT_PACE, TRIP_ROUTE, TRIP_STREETS } from './StoryScenes';
import styles from './landing.module.css';

const HomeActivityMap = dynamic(() => import('@/components/HomeActivityMap'), {
  ssr: false,
  loading: () => <div className={styles.mapLoading} role="status">Loading ride map…</div>,
});

/** A chip that switches to "selected" once the section passes `at`, with a pressed-in bounce. */
const Pick = ({ progress, at, reduce, children }: { progress: MotionValue<number>; at: number; reduce: boolean; children: ReactNode }) => {
  const background = useTransform(progress, [at - 0.015, at], ['#ffffff', PINE]);
  const color = useTransform(progress, [at - 0.015, at], [PINE, PAPER]);
  const press = useWeight(useTransform(progress, [at - 0.02, at, at + 0.001], [1, 0.86, 1]), reduce);
  return <motion.span className={styles.chip} style={{ background, color, scale: press }}>{children}</motion.span>;
};

/** A box and its headline, each settling into a slight resting tilt as the section plays. */
const usePose = (progress: MotionValue<number>, side: 1 | -1, reduce: boolean) => {
  const settle = useLand(progress, 0, 0.3, reduce);
  return {
    rotateY: useTransform(settle, [0, 1], [side * 26, side * 5]),
    rotateZ: useTransform(settle, [0, 1], [side * -6, side * -1.2]),
    transformPerspective: 1300,
  };
};

/** The first thread: the friend who says to post it on Mānoa Carpool. Times are in seconds. */
const FIRST_CHAT: readonly Message[] = [
  { from: 'them', text: 'hey are you coming to class?', at: 0.4 },
  { from: 'me', text: "can't, no more ride 😩", at: 3.4 },
  { from: 'them', text: 'just post it on Mānoa Carpool, half your class drives past Kapahulu', at: 6.2 },
];
const FIRST_CHAT_SECONDS = 10.5;

/**
 * The first text, then the ride map. The thread plays by itself; scrolling on pushes the bubbles
 * apart and the map rises out of the middle. Once the page has settled it is just the map section.
 */
export const ChatToMapScene = ({ rides, headline }: { rides: DemoRide[]; headline: string }) => {
  const settled = useSettled().isCompiled('map');
  const { ref, progress, reduce, transition, space } = useChatStage(FIRST_CHAT_SECONDS * TEXT_PACE, {
    after: TRANSITION_SCROLL,
    startLine: 0.28,
  });
  // The bubbles only part, and the map only rises, once the last text has landed.
  const split = useWeight(useStep(transition, 0.24), reduce);
  const rise = useWeight(useStep(transition, 0.3), reduce);
  const mapOpacity = useTransform(rise, [0, 0.4], [0, 1]);
  const mapY = useTransform(rise, (value) => `${(1 - value) * 34}vh`);
  const mapScale = useTransform(rise, [0, 1], [0.55, 1]);
  const mapTilt = useTransform(rise, [0, 1], [28, 0]);
  const story = !settled && !reduce;
  // Once the map has risen and you have moved past, the runway becomes a plain map section.
  useCompileWhenPassed('map', ref, () => progress.get() > 0.97 && rise.get() > 0.98, reduce);

  return (
    <section
      ref={ref}
      className={story ? styles.runway : styles.section}
      data-tone="light"
      data-story-section="Ride map"
      data-story-finished={settled || undefined}
      data-static={reduce || undefined}
      aria-label="Ride map"
    >
      <div className={story ? styles.runwayStage : styles.runwayFlat}>
        <motion.div
          className={styles.runwayLayer}
          data-story-content
          style={story ? { opacity: mapOpacity, y: mapY, scale: mapScale, rotateX: mapTilt, transformPerspective: 1400 } : undefined}
        >
          <div className={styles.centerStack}>
            <h2 className={styles.sceneTitle}>{headline}</h2>
            <div className={styles.mapFrame}>
              <HomeActivityMap rides={rides} animate={!reduce} />
            </div>
          </div>
        </motion.div>
        {!settled && (
          <div className={`${styles.runwayLayer} ${styles.chatLayer}`}>
            <ChatThread messages={FIRST_CHAT} progress={progress} reduce={reduce} label="Text conversation" seconds={FIRST_CHAT_SECONDS} split={split} />
          </div>
        )}
      </div>
      {story && <motion.div style={{ height: space }} aria-hidden="true" />}
    </section>
  );
};

/* Find a ride: the box fills itself in and shows who is driving that way. */
export const FindScene = () => {
  const { ref, progress, reduce } = useScene(5.5);
  const where = useTyped(progress, 'Kailua', 0.14, 0.3);
  const button = useTransform(progress, [0.58, 0.6], ['#c9cfca', PINE]);
  const press = useWeight(useTransform(progress, [0.64, 0.66, 0.661], [1, 0.9, 1]), reduce);
  const results = useReveal(progress, 0.7, 0.86, 28, reduce);
  const words = useReveal(progress, 0, 0.14, 28, reduce);
  const pose = usePose(progress, 1, reduce);

  return (
    <Scene sceneRef={ref} progress={progress} reduce={reduce} label="Find a ride" enter={{ x: -8, rotateY: 30 }}>
      <div className={styles.centerStack}>
        <motion.h2 className={styles.cellTitle} style={words}>Post where you need to go. We’ll show students driving that way.</motion.h2>
        <motion.div style={reduce ? undefined : pose}>
          <TiltCard className={styles.appBox}>
            <p className={styles.boxLabel}>Example search from Kailua</p>
            <div className={styles.field}>
              <span className={styles.destDot} aria-hidden="true" />
              <motion.span className={styles.fieldText}>{reduce ? 'Kailua' : where}</motion.span>
              <span className={styles.fieldPlaceholder}>{reduce ? '' : 'Where to?'}</span>
              <span className={styles.mapPill}><GeoAltFill aria-hidden="true" /> Map</span>
            </div>
            <div className={styles.chipRow}>
              <span className={styles.chip}>UH Mānoa</span>
              <span className={styles.chip}>Kapolei</span>
              <Pick progress={progress} at={0.36} reduce={reduce}>Kailua</Pick>
            </div>
            <div className={styles.chipRow}>
              <span className={styles.chip}>Today</span>
              <Pick progress={progress} at={0.48} reduce={reduce}>Tomorrow</Pick>
            </div>
            <div className={styles.timeRow}>
              <span className={styles.segment}><b>Arrive by</b><span>Leave at</span></span>
              <span className={styles.timeField}>8:00 AM <Clock aria-hidden="true" /></span>
            </div>
            <motion.span className={styles.boxButton} style={{ background: button, scale: press }}>Show rides</motion.span>
            <motion.ul className={styles.results} style={results}>
              <li><b>7:20 AM</b><span>Driver from Kailua</span></li>
              <li><b>7:45 AM</b><span>Driver from Kāneʻohe</span></li>
            </motion.ul>
          </TiltCard>
        </motion.div>
      </div>
    </Scene>
  );
};

/* Offer a ride: reuse a past route, the route draws itself, and riders along it show up. */
export const OfferScene = () => {
  const { ref, progress, reduce } = useScene(5.5);
  const start = useTyped(progress, 'Kailua', 0.24, 0.36);
  const route = useTransform(progress, [0.38, 0.64], [0, 1]);
  const pins = useLand(progress, 0.38, 0.46, reduce);
  const asking = useLand(progress, 0.64, 0.72, reduce);
  const asking2 = useLand(progress, 0.7, 0.78, reduce);
  const button = useTransform(progress, [0.82, 0.84], ['#c9cfca', PINE]);
  const words = useReveal(progress, 0, 0.14, 28, reduce);
  const pose = usePose(progress, -1, reduce);

  return (
    <Scene sceneRef={ref} progress={progress} reduce={reduce} label="Offer a ride" enter={{ x: 8, rotateY: -30 }}>
      <div className={styles.centerStack}>
        <motion.h2 className={styles.cellTitle} style={words}>Driving to campus anyway? Riders on your way can ask for a seat.</motion.h2>
        <motion.div style={reduce ? undefined : pose}>
          <TiltCard className={styles.appBox}>
            <p className={styles.boxLabel}>Example drive from Kailua to UH Mānoa</p>
            <div className={styles.chipRow}>
              <Pick progress={progress} at={0.2} reduce={reduce}>Kailua → UH Mānoa</Pick>
            </div>
            <div className={styles.field}>
              <span className={styles.startDot} aria-hidden="true" />
              <motion.span className={styles.fieldText}>{reduce ? 'Kailua' : start}</motion.span>
            </div>
            <div className={styles.field}>
              <span className={styles.destDot} aria-hidden="true" />
              <span className={styles.fieldText}>UH Mānoa</span>
            </div>
            <svg className={styles.miniMap} viewBox="0 0 320 180" aria-hidden="true">
              <Streets />
              <motion.path d="M70 140 C 120 90, 200 110, 250 40" className={styles.routeLine} style={{ pathLength: route }} />
              <motion.circle cx="70" cy="140" r="7" className={styles.pinStart} style={{ scale: pins }} />
              <motion.rect x="243" y="33" width="14" height="14" rx="3" className={styles.pinDest} style={{ scale: pins }} />
              <motion.g style={{ opacity: asking, scale: asking }} className={styles.askGroup}>
                <circle cx="110" cy="112" r="22" className={styles.askZone} />
                <text x="110" y="92" className={styles.askText} textAnchor="middle">6 asking</text>
              </motion.g>
              <motion.g style={{ opacity: asking2, scale: asking2 }} className={styles.askGroup}>
                <circle cx="232" cy="120" r="16" className={styles.askZone} />
                <text x="232" y="148" className={styles.askText} textAnchor="middle">2 asking</text>
              </motion.g>
            </svg>
            <motion.span className={styles.boxButton} style={{ background: button }}>Next</motion.span>
          </TiltCard>
        </motion.div>
      </div>
    </Scene>
  );
};

const Streets = () => (
  <g className={styles.streets}>
    <path d="M-10 62 C 70 40, 140 80, 330 46 M-10 150 C 90 160, 170 118, 330 132 M48 -10 C 70 60, 40 120, 64 190 M176 -10 C 160 70, 206 120, 186 190 M262 -10 C 280 50, 250 130, 276 190" />
    <ellipse cx="222" cy="88" rx="24" ry="15" className={styles.park} />
    <ellipse cx="28" cy="96" rx="16" ry="12" className={styles.park} />
  </g>
);

const ROUTE = TRIP_ROUTE;

/* Pickup: a stripped-down map where the driver drives to the rider, easing into the stop. */
export const PickupScene = () => {
  const { ref, progress, reduce } = useScene(6);
  // The car pulls away gently, cruises, and brakes into the pickup.
  const trail = useTransform(progress, [0.3, 0.82], [0, 1], { ease: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) });
  const pathRef = useRef<SVGPathElement>(null);
  // Follow the drawn route in SVG units, so the car stays on it at any screen size.
  const point = (share: number) => {
    const path = pathRef.current;
    if (!path) return share >= 1 ? { x: 420, y: 80 } : { x: 40, y: 300 };
    return path.getPointAtLength(share * path.getTotalLength());
  };
  const carX = useTransform(trail, (share) => point(share).x);
  const carY = useTransform(trail, (share) => point(share).y);
  const etaVisibility = useTransform(progress, (value) => (value < 0.86 ? 'visible' : 'hidden'));
  const picked = useLand(progress, 0.86, 0.94, reduce);
  const words = useReveal(progress, 0, 0.14, 28, reduce);
  const lie = useLand(progress, 0.02, 0.4, reduce);
  const mapLean = useTransform(lie, [0, 1], [48, 12]);
  const mapTurn = useTransform(lie, [0, 1], [-12, -3]);
  // The car's details come first (that's the point: you know the car before it pulls up).
  const card = useLand(progress, 0.1, 0.24, reduce);
  const cardScale = useTransform(card, [0, 1], [0.6, 1]);
  const cardTurn = useTransform(card, [0, 1], [16, 3]);

  return (
    <Scene sceneRef={ref} progress={progress} reduce={reduce} label="Pickup" enter={{ rotateX: 30, y: 8 }}>
      <div className={styles.centerStack}>
        <motion.h2 className={styles.cellTitle} style={words}>See your driver’s car before they pull up.</motion.h2>
        <motion.div className={styles.pickupMap} style={reduce ? undefined : { rotateX: mapLean, rotateZ: mapTurn, transformPerspective: 1000 }}>
          <svg viewBox="0 0 460 340" aria-hidden="true">
            <g className={styles.streets}>
              <path d={TRIP_STREETS} />
              <ellipse cx="290" cy="140" rx="52" ry="34" className={styles.park} />
              <ellipse cx="42" cy="262" rx="30" ry="38" className={styles.park} />
            </g>
            <path ref={pathRef} d={ROUTE} className={styles.routeGhost} />
            <motion.path d={ROUTE} className={styles.routeLine} style={{ pathLength: trail }} />
            <circle cx="420" cy="80" r="16" className={styles.riderHalo} />
            <circle cx="420" cy="80" r="8" className={styles.riderDot} />
            <motion.g style={{ x: carX, y: carY }}>
              <circle r="20" className={styles.carDot} />
              <CarFrontFill x={-9} y={-9} width={18} height={18} className={styles.carIcon} />
            </motion.g>
          </svg>
          <motion.span className={styles.pickedChip} style={reduce ? undefined : { opacity: picked, scale: picked }}>Picked up</motion.span>
        </motion.div>
        <motion.div className={styles.carCard} style={reduce ? undefined : { opacity: card, scale: cardScale, rotateZ: cardTurn }}>
          <b>Silver Tacoma</b>
          {!reduce && <motion.span style={{ visibility: etaVisibility }}>Kai is 2 min away</motion.span>}
        </motion.div>
      </div>
    </Scene>
  );
};

/* Ratings: two cards thrown in one after the other; stars fill, then the comment types out. */
export const RatingsScene = () => {
  const { ref, progress, reduce } = useScene(6.5);
  const words = useReveal(progress, 0, 0.14, 28, reduce);
  const cardA = useFling(progress, 0.06, 0.22, -1, reduce);
  const cardB = useFling(progress, 0.44, 0.6, 1, reduce);

  return (
    <Scene sceneRef={ref} progress={progress} reduce={reduce} label="Ratings" enter={{ rotateZ: -6, y: 6 }}>
      <div className={styles.centerStack}>
        <motion.h2 className={styles.cellTitle} style={words}>Rate your driver and your rider after every ride.</motion.h2>
        <div className={styles.cardPair}>
          <motion.div style={reduce ? undefined : cardA}>
            <RatingCard progress={progress} reduce={reduce} who="Rate your driver" name="Kai" start={0.2} comment="thanks hammah 🤙" />
          </motion.div>
          <motion.div style={reduce ? undefined : cardB}>
            <RatingCard progress={progress} reduce={reduce} who="Rate your rider" name="Leilani" start={0.58} comment="Best passenger I ever rode with!!!" />
          </motion.div>
        </div>
      </div>
    </Scene>
  );
};

/** A card thrown in from one side, spinning in depth, that lands with weight at a slight angle. */
const useFling = (progress: MotionValue<number>, start: number, end: number, side: 1 | -1, reduce: boolean) => {
  const landed = useLand(progress, start, end, reduce);
  return {
    opacity: useTransform(progress, [start, start + (end - start) * 0.4], [0, 1]),
    x: useTransform(landed, [0, 1], [side * 160, 0]),
    y: useTransform(landed, [0, 1], [side * -50, 0]),
    rotateY: useTransform(landed, [0, 1], [side * -55, 0]),
    rotateZ: useTransform(landed, [0, 1], [side * 22, side * 3]),
    scale: useTransform(landed, [0, 1], [0.72, 1]),
    transformPerspective: 900,
  };
};

type RatingProps = { progress: MotionValue<number>; reduce: boolean; who: string; name: string; start: number; comment: string };

const RatingCard = ({ progress, reduce, who, name, start, comment }: RatingProps) => {
  const typed = useTyped(progress, comment, start + 0.16, start + 0.34);
  return (
    <TiltCard className={styles.rateCard}>
      <p className={styles.boxLabel}>{who}</p>
      <div className={styles.rateWho}>
        <span className={styles.avatar} aria-hidden="true">{name[0]}</span>
        <b>{name}</b>
      </div>
      <div className={styles.stars} aria-label="5 out of 5 stars">
        {[0, 1, 2, 3, 4].map((index) => (
          <Star key={index} progress={progress} at={start + index * 0.03} reduce={reduce} />
        ))}
      </div>
      <motion.p className={styles.comment}>{reduce ? comment : typed}</motion.p>
    </TiltCard>
  );
};

const Star = ({ progress, at, reduce }: { progress: MotionValue<number>; at: number; reduce: boolean }) => {
  const color = useTransform(progress, [at, at + 0.01], ['#d9d4c7', '#e0a526']);
  // Each star punches up and settles back with a little ring.
  const scale = useWeight(useTransform(progress, [at, at + 0.006, at + 0.02], [1, 1.5, 1]), reduce);
  return (
    <motion.span style={{ color, scale }} className={styles.star}>
      <StarFill aria-hidden="true" />
    </motion.span>
  );
};
