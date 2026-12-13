'use client';

import { leaveIntro } from './intro';
import Link from 'next/link';
import { type RefObject } from 'react';
import { type MotionValue, motion, useTransform } from 'motion/react';
import { Controller, GiftFill } from 'react-bootstrap-icons';
import Scene from './Scene';
import TiltCard from './TiltCard';
import { useLand, useReveal, useScene } from './useScene';
import { ChatThread, type Message } from './StoryScenes';
import styles from './landing.module.css';

const podium = [
  { place: 2, label: '2nd', points: 140 },
  { place: 1, label: '1st', points: 210 },
  { place: 3, label: '3rd', points: 95 },
] as const;

const prizes = [
  { place: '1st', name: 'PlayStation 5', icon: Controller },
  { place: '2nd', name: '$100 gift card', icon: GiftFill },
  { place: '3rd', name: '$50 gift card', icon: GiftFill },
] as const;

/* The podium rises, third place first, each block landing with a bounce. */
export const PodiumScene = () => {
  const { ref, progress, reduce } = useScene(5);
  const heading = useReveal(progress, 0, 0.14, 28, reduce);
  const tip = useLand(progress, 0.06, 0.4, reduce);
  const lean = useTransform(tip, [0, 1], [55, 0]);

  return (
    <Scene sceneRef={ref} progress={progress} reduce={reduce} label="Leaderboard" enter={{ y: 6 }}>
      <div className={styles.layer}>
        <motion.h2 className={styles.cellTitle} style={heading}>Top drivers and riders earn points every semester.</motion.h2>
        <motion.ol className={styles.podium} aria-label="Example podium" style={reduce ? undefined : { rotateX: lean, transformPerspective: 900, transformOrigin: '50% 100%' }}>
          {podium.map((spot, index) => (
            <PodiumSpot key={spot.place} spot={spot} index={index} progress={progress} reduce={reduce} />
          ))}
        </motion.ol>
        <p className={styles.example}>Example standings</p>
      </div>
    </Scene>
  );
};

const PodiumSpot = ({ spot, index, progress, reduce }: { spot: (typeof podium)[number]; index: number; progress: MotionValue<number>; reduce: boolean }) => {
  // Third rises first and first rises last, like the leaderboard on main.
  const order = { 3: 0, 2: 1, 1: 2 }[spot.place];
  const start = 0.16 + order * 0.16;
  const scaleY = useLand(progress, start, start + 0.16, reduce);
  const avatar = useLand(progress, start + 0.12, start + 0.22, reduce);
  return (
    <li className={styles.spot} data-place={spot.place} style={{ gridColumn: index + 1 }}>
      <motion.span className={styles.spotAvatar} style={reduce ? undefined : { opacity: avatar, scale: avatar }}>
        {spot.place === 1 && <Crown />}
        <span className={styles.avatar} aria-hidden="true">{spot.label}</span>
      </motion.span>
      <motion.span className={styles.spotScore} style={reduce ? undefined : { opacity: avatar }}><b>{spot.points}</b> pts</motion.span>
      <motion.span className={styles.block} style={reduce ? undefined : { scaleY, transformOrigin: 'bottom' }}>
        <span>{spot.label}</span>
      </motion.span>
    </li>
  );
};

const Crown = () => (
  <svg className={styles.crown} viewBox="0 0 32 20" aria-hidden="true">
    <path d="M3 17 1.5 4l8 6L16 1l6.5 9 8-6L29 17Z" fill="#f6dcc6" stroke="#ad5116" strokeWidth="2" strokeLinejoin="round" />
    <circle cx="16" cy="12" r="2" fill="#ad5116" />
  </svg>
);

/* Then the punchline: prizes flip in and land fanned out. */
export const PrizesScene = () => {
  const { ref, progress, reduce } = useScene(4.5);
  const ask = useLand(progress, 0, 0.2, reduce);
  const askScale = useTransform(ask, [0, 1], [0.5, 1]);
  const note = useReveal(progress, 0.05, 0.22, 8, reduce);

  return (
    <Scene sceneRef={ref} progress={progress} reduce={reduce} label="Prizes" enter={{ z: 0.9 }}>
      <div className={styles.layer}>
        <motion.p className={styles.bigAsk} style={reduce ? undefined : { opacity: ask, scale: askScale }}>
          Example semester prizes
        </motion.p>
        <div className={styles.prizeRow}>
          {prizes.map((prize, index) => (
            <PrizeCard key={prize.place} prize={prize} index={index} progress={progress} reduce={reduce} />
          ))}
        </div>
        <motion.p className={styles.disclaimer} style={note}>
          These are examples. No prizes are confirmed here.
        </motion.p>
      </div>
    </Scene>
  );
};

const PrizeCard = ({ prize, index, progress, reduce }: { prize: (typeof prizes)[number]; index: number; progress: MotionValue<number>; reduce: boolean }) => {
  const start = 0.3 + index * 0.14;
  const landed = useLand(progress, start, start + 0.2, reduce);
  const opacity = useTransform(progress, [start, start + 0.06], [0, 1]);
  const fan = [-7, 0, 7][index];
  const y = useTransform(landed, [0, 1], [64, Math.abs(fan) * 3]);
  const rotateY = useTransform(landed, [0, 1], [-35, 0]);
  const rotateZ = useTransform(landed, [0, 1], [fan * 3, fan]);
  const Icon = prize.icon;
  return (
    <motion.div style={reduce ? undefined : { opacity, y, rotateY, rotateZ, transformPerspective: 800 }}>
      <TiltCard className={styles.prizeCard}>
        <span className={styles.prizePlace}>{prize.place}</span>
        <Icon className={styles.prizeIcon} aria-hidden="true" />
        <b>{prize.name}</b>
      </TiltCard>
    </motion.div>
  );
};

const reviews = [
  { quote: 'Got a ride from Mililani for my 8:30 and the driver sat two rows behind me in lab.', who: 'Junior, Mililani' },
  { quote: 'Stopped paying for a parking pass. Kāneʻohe to campus three days a week.', who: 'Senior, Kāneʻohe' },
  { quote: 'Posted a Kailua drive and had two riders by the time I finished lunch.', who: 'Driver, Kailua' },
  { quote: 'The pickup pin was right outside Hamilton. No “where are you” texts.', who: 'Freshman, Waikīkī' },
  { quote: 'Driver had the aux ready. Pali was gorgeous at 7 a.m.', who: 'Sophomore, Kailua' },
  { quote: 'I’m third on the leaderboard and I only drive Tuesdays.', who: 'Driver, Kapolei' },
  { quote: 'Found someone leaving ʻEwa at the same time as me every day.', who: 'Grad student, ʻEwa' },
  { quote: 'Rode with a stranger in August. We room together now.', who: 'Junior, Mānoa' },
];

/* Two rows of review cards drifting in opposite directions. */
export const ReviewsScene = () => {
  const { ref, progress, reduce } = useScene(1.6);
  return (
    <Scene sceneRef={ref} progress={progress} reduce={reduce} label="What a ride sounds like" tone="light" enter={{ rotateX: -16, y: 8 }}>
      <div className={styles.reviews}>
        <h2 className={styles.sceneTitle}>What a ride sounds like</h2>
        <p className={styles.sampleNote}>Sample reviews until real ones come in.</p>
        {[reviews.slice(0, 4), reviews.slice(4)].map((row, rowIndex) => (
          <div key={rowIndex} className={styles.marquee} data-reverse={rowIndex === 1 || undefined}>
            <ul className={styles.marqueeTrack}>
              {(reduce ? row : [...row, ...row]).map((review, index) => (
                <li key={index} className={styles.reviewCard} aria-hidden={index >= row.length || undefined}>
                  <span className={styles.sampleTag}>Sample review</span>
                  <p>“{review.quote}”</p>
                  <small>{review.who}</small>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Scene>
  );
};

/*
 * The end: just the sign-up. After a beat, the last texts type in below it and push the footer down.
 */
const LAST_TEXTS: readonly Message[] = [
  { from: 'me', text: 'ima get first place bro,', at: 2 },
  { from: 'me', text: 'yo btw', at: 4 },
  { from: 'me', text: "can i invite my driver he's in our class", at: 5.4 },
  { from: 'them', text: '???', at: 8.2 },
  { from: 'them', text: 'dude', at: 10.6 },
  { from: 'them', text: 'just pay attention to the lecture man 😭', at: 13 },
];
const LAST_SECONDS = 15.9;

export const CloseScene = () => {
  const { ref, progress, reduce } = useScene(2);
  const inner = useReveal(progress, 0.05, 0.5, 40, reduce);
  const { ref: sideRef, progress: sideProgress } = useScene(LAST_SECONDS * 0.8, { amount: 0.1, startLine: 0.5 });

  return (
    <Scene sceneRef={ref} progress={progress} reduce={reduce} label="Sign up" tone="dark" enter={{ z: 0.94 }}>
      <div ref={sideRef as RefObject<HTMLDivElement>} className={styles.closeStack}>
        <motion.div className={styles.closeInner} style={reduce ? undefined : inner}>
          <h2 id="close-title">See who’s driving to UH Mānoa for your 8 a.m.</h2>
          <div className={styles.actions}>
            <Link href="/auth/signup" className={styles.primaryButton}>Sign up with your @hawaii.edu email</Link>
            <button type="button" className={styles.lookAround} onClick={leaveIntro}>Look around</button>
          </div>
          <p>
            Already have an account? <Link href="/auth/signin">Sign in</Link>
          </p>
        </motion.div>
        <ChatThread messages={LAST_TEXTS} progress={sideProgress} reduce={reduce} label="Your texts" seconds={LAST_SECONDS} push />
      </div>
    </Scene>
  );
};
