'use client';

import { leaveIntro } from './intro';
import Image from 'next/image';
import Link from 'next/link';
import { type MotionValue, motion, useAnimationFrame, useInView, useMotionValue, useMotionValueEvent, useSpring, useTransform } from 'motion/react';
import { CheckCircleFill, ChevronDown, Clock, Controller, CupHotFill, ExclamationCircleFill, GeoAltFill, MortarboardFill, PeopleFill, StarFill, CarFrontFill } from 'react-bootstrap-icons';
import { type CSSProperties, type RefObject, useEffect, useRef } from 'react';
import Scene from './Scene';
import { EASE_IN_OUT, EASE_OUT, TRANSITION_SCROLL, useChatStage, useCompileWhenPassed, useLand, useReduce, useReveal, useScene } from './useScene';
import styles from './landing.module.css';

const CREAM = '#f4f2ec';
const PINE = '#103c30';
const INK = '#1d2420';
const PAPER = '#fffefa';

/** Small things that float around the title, the way t3.codes surrounds its own. */
const FLOATERS = [
  // x, y: desktop position (%). px, py: phone position, kept to the edges above and below the text.
  { Icon: CarFrontFill, x: 9, y: 18, px: 9, py: 13, delay: 0, tilt: -8 },
  { Icon: GeoAltFill, x: 86, y: 14, px: 88, py: 11, delay: -2.2, tilt: 7 },
  { Icon: Clock, x: 14, y: 62, px: 8, py: 78, delay: -4.1, tilt: 6 },
  { Icon: MortarboardFill, x: 84, y: 56, px: 91, py: 76, delay: -1.3, tilt: -6 },
  { Icon: CupHotFill, x: 22, y: 86, px: 24, py: 91, delay: -3.4, tilt: 9 },
  { Icon: StarFill, x: 76, y: 84, px: 76, py: 91, delay: -5.2, tilt: -10 },
  { Icon: PeopleFill, x: 4, y: 40, px: 0, py: 0, delay: -0.7, tilt: 4 },
  { Icon: Controller, x: 93, y: 36, px: 0, py: 0, delay: -2.9, tilt: -4 },
] as const;

/** Streets for the blurred map behind the hero, in a 1200 by 800 box. */
const HERO_STREETS = 'M-20 120 C 220 60, 520 180, 820 110 S 1120 60, 1240 90 M-20 330 C 260 300, 420 380, 700 330 S 1040 260, 1240 300 M-20 560 C 200 600, 480 500, 760 560 S 1080 640, 1240 590 M-20 740 C 300 700, 600 780, 900 730 S 1140 700, 1240 720 M160 -20 C 120 200, 220 420, 150 820 M420 -20 C 460 240, 360 480, 440 820 M700 -20 C 660 220, 760 500, 690 820 M980 -20 C 1020 260, 920 540, 1010 820';
const HERO_ROUTES = [
  'M60 700 C 220 640, 300 520, 430 470 S 640 380, 760 330 S 980 220, 1120 140',
  'M1150 680 C 980 640, 900 560, 760 560 S 520 600, 420 470',
  'M120 160 C 260 220, 380 280, 430 470',
];

/* Opening: it lands as it is. Things float around the title over a soft map with cars on it. */
export const BrandHero = () => {
  const reduce = useReduce();
  const ref = useRef<HTMLElement>(null);
  const mapRef = useRef<SVGSVGElement>(null);
  const onScreen = useInView(ref);
  // Nothing moves while the hero is off screen.
  useEffect(() => {
    if (onScreen) mapRef.current?.unpauseAnimations();
    else mapRef.current?.pauseAnimations();
  }, [onScreen, reduce]);
  return (
    <section
      ref={ref}
      className={`${styles.section} ${styles.heroSection}`}
      data-tone="dark"
      data-story-section="Intro"
      data-static={reduce || undefined}
      data-paused={!onScreen || undefined}
      aria-label="Intro"
    >
      {!reduce && <div className={styles.heroMapFade}>
      <svg ref={mapRef} className={styles.heroMap} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d={HERO_STREETS} className={styles.heroStreets} />
        {HERO_ROUTES.map((route, index) => (
          <g key={route}>
            <path d={route} className={styles.heroRoute} data-route={index} />
            <circle r="9" className={styles.heroCar} data-route={index}>
              <animateMotion dur={`${16 + index * 5}s`} begin={`${-index * 4}s`} repeatCount="indefinite" path={route} />
            </circle>
          </g>
        ))}
      </svg>
      </div>}
      {!reduce && <div className={styles.floaters} aria-hidden="true">
        {FLOATERS.map(({ Icon, x, y, px, py, delay, tilt }) => (
          <span
            key={`${x}-${y}`}
            className={styles.floater}
            style={{ '--x': `${x}%`, '--y': `${y}%`, '--px': `${px}%`, '--py': `${py}%`, animationDelay: `${delay}s`, '--tilt': `${tilt}deg` } as CSSProperties}
          >
            <Icon />
          </span>
        ))}
      </div>}
      <div className={styles.hero} data-story-content>
        <Image src="/logo.svg" alt="" width={96} height={96} className={styles.titleLogo} priority />
        <p className={styles.wordmark}>Mānoa Carpool</p>
        <h1>Find a ride to UH Mānoa.</h1>
        <p className={styles.heroSub}>Sign up with your @hawaii.edu email to find a driver or offer a seat.</p>
        <div className={styles.heroCta}>
          <div className={styles.actions}>
            <Link href="/auth/signup" className={styles.primaryButton}>Sign up</Link>
            <button type="button" className={styles.lookAround} onClick={leaveIntro}>Look around</button>
          </div>
          <p className={styles.heroAccount}>
            Already have an account? <Link href="/auth/signin">Sign in</Link>
          </p>
          <Link href="/safety" className={styles.termsLink}>Terms and privacy</Link>
        </div>
      </div>
      {!reduce && <ChevronDown className={styles.scrollHint} aria-hidden="true" />}
    </section>
  );
};

/** Scale the four chats before sign-up without changing the closing conversation. */
export const TEXT_PACE = 0.56;

export type Message = {
  from: 'me' | 'them';
  text: string;
  /** Seconds into the thread when the typing dots appear. */
  at: number;
  /** A shared-location link preview instead of plain text. */
  link?: boolean;
};

/** Typing dots show this long (seconds) before the bubble opens; the other person takes longer. */
const TYPING = { them: 1.5, me: 0.9 };
/** How long the bubble takes to grow from the dots into the full message. */
const GROW = 0.7;

/**
 * A text thread that plays across a section's progress, over `seconds`. Each message starts as a
 * bubble of typing dots, waits a beat, then grows out into the full message. `split` (0 to 1) pushes
 * the bubbles apart, theirs to the left and yours to the right.
 */
export const ChatThread = ({ messages, progress, reduce, label, seconds, split, push = false, className = '' }: {
  messages: readonly Message[];
  progress: MotionValue<number>;
  reduce: boolean;
  label: string;
  seconds: number;
  split?: MotionValue<number>;
  /** Bubbles take no room until they appear, so each new one pushes what's below it down. */
  push?: boolean;
  className?: string;
}) => {
  const ref = useRef<HTMLOListElement>(null);
  useMotionValueEvent(progress, 'change', (value) => {
    ref.current?.toggleAttribute('data-story-finished', value >= 0.99);
  });
  return (
    <ol ref={ref} className={`${styles.chat} ${className}`} data-story-chat data-push={push || undefined} aria-label={label}>
      {messages.map((message, index) => (
        <ChatBubble
          key={message.text}
          message={message}
          newSender={index === 0 || messages[index - 1].from !== message.from}
          tail={!message.link && (index === messages.length - 1 || messages[index + 1].from !== message.from)}
          progress={progress}
          reduce={reduce}
          seconds={seconds}
          split={split}
          push={push}
          first={index === 0}
        />
      ))}
    </ol>
  );
};

/** The larger of two values, as a motion value. */
const useMax = (a: MotionValue<number>, b: MotionValue<number>) =>
  useTransform([a, b] as MotionValue<number>[], ([x, y]: number[]) => Math.max(x, y));

type BubbleProps = {
  message: Message;
  newSender: boolean;
  tail: boolean;
  progress: MotionValue<number>;
  reduce: boolean;
  seconds: number;
  split?: MotionValue<number>;
  push: boolean;
  first: boolean;
};

const ChatBubble = ({ message, newSender, tail, progress, reduce, seconds, split, push, first }: BubbleProps) => {
  const { from, text, at, link } = message;
  const dotsAt = at / seconds;
  const growAt = (at + TYPING[from]) / seconds;
  // The dots pill eases in and settles; then the bubble opens out of it.
  const growEnd = growAt + GROW / seconds;
  // Once the thread is well past this bubble's turn it is fully open, whatever its springs are doing.
  const caught = useTransform(progress, [growEnd, growEnd + 0.04], [0, 1], { clamp: true });
  const appear = useMax(useLand(progress, dotsAt, dotsAt + 0.45 / seconds, reduce), caught);
  const open = useMax(useLand(progress, growAt, growEnd, reduce), caught);
  const pillScale = useTransform(appear, [0, 1], [0.5, 1]);
  const pillY = useTransform(appear, [0, 1], [16, 0]);
  const pillOpacity = useTransform(progress, [dotsAt, dotsAt + 0.2 / seconds], [0, 1]);
  const clipPath = useTransform(open, (value) => {
    const closed = Math.min(1, Math.max(0, 1 - value));
    // Fully open: no clip at all, so the tail outside the bubble shows.
    if (closed < 0.002) return 'none';
    const top = `calc(${closed} * (100% - 2.24em))`;
    const side = `calc(${closed} * (100% - 3.65em))`;
    return from === 'me' ? `inset(${top} 0 0 ${side} round 1.12em 1.12em .3em 1.12em)` : `inset(${top} ${side} 0 0 round 1.12em 1.12em 1.12em .3em)`;
  });
  const dots = useTransform(open, [0, 0.35], [1, 0]);
  const words = useTransform(open, [0.3, 0.9], [0, 1]);
  const none = useMotionValue(0);
  const apart = split ?? none;
  const x = useTransform(apart, (value) => `${(from === 'me' ? 1 : -1) * value * 42}vw`);
  const rotate = useTransform(apart, (value) => (from === 'me' ? 1 : -1) * value * 9);
  const opacity = useTransform([pillOpacity, apart] as MotionValue<number>[], ([shown, away]: number[]) => shown * (1 - away));

  // Push mode: the bubble's slot grows to the typing pill, then to the full message, as it opens.
  const bubbleRef = useRef<HTMLDivElement>(null);
  const full = useMotionValue(0);
  const pill = useMotionValue(0);
  const gap = useMotionValue(0);
  useEffect(() => {
    const bubble = bubbleRef.current;
    if (!push || !bubble) return undefined;
    const measure = () => {
      const em = parseFloat(getComputedStyle(bubble).fontSize);
      full.set(bubble.offsetHeight);
      pill.set(Math.min(bubble.offsetHeight, 2.24 * em));
      gap.set(first ? 0 : (newSender ? 0.7 : 0.18) * em);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bubble);
    return () => observer.disconnect();
  }, [push, first, newSender, full, pill, gap]);
  const height = useTransform([appear, open, full, pill, gap] as MotionValue<number>[], ([a, o, f, p, g]: number[]) =>
    Math.max(0, Math.min(1, a) * (p + g) + Math.min(1, Math.max(0, o)) * (f - p)),
  );

  const bubble = (
    <motion.div
      ref={bubbleRef}
      className={styles.bubble}
      data-story-content
      data-from={from}
      data-new={(!push && newSender) || undefined}
      data-tail={tail || undefined}
      data-link={link || undefined}
      style={reduce ? undefined : { opacity, x, rotate, y: pillY, scale: pillScale, clipPath, transformOrigin: from === 'me' ? 'right bottom' : 'left bottom' }}
    >
      {!reduce && (
        <motion.span className={styles.dots} style={{ opacity: dots }} aria-hidden="true">
          <i /><i /><i />
        </motion.span>
      )}
      <motion.span className={styles.bubbleText} style={reduce ? undefined : { opacity: words }}>
        {link ? <LocationLink text={text} /> : text}
      </motion.span>
    </motion.div>
  );

  return (
    <motion.li className={styles.slot} data-from={from} data-new={(!push && newSender) || undefined} style={push && !reduce ? { height } : undefined}>
      {bubble}
    </motion.li>
  );
};

/** The streets and route of the ride, shared by the location link and the pickup map after it. */
export const TRIP_STREETS = 'M-10 96 C 120 60, 260 120, 470 70 M-10 214 C 110 240, 250 170, 470 196 M-10 318 C 140 300, 300 330, 470 300 M84 -10 C 110 120, 60 220, 100 350 M226 -10 C 200 110, 250 230, 214 350 M360 -10 C 380 100, 330 200, 372 350';
export const TRIP_ROUTE = 'M40 300 C 120 300, 140 200, 220 190 S 330 90, 420 80';

/**
 * A shared-location preview, the kind a phone makes from a link. It is the same map, route and car
 * as the pickup that follows, so scrolling on opens the link.
 */
const LocationLink = ({ text }: { text: string }) => (
  <span className={styles.linkCard}>
    <svg viewBox="0 60 460 260" aria-hidden="true" className={styles.linkMap}>
      <rect y="60" width="460" height="260" fill="#e9e6dd" />
      <g className={styles.streets}>
        <path d={TRIP_STREETS} />
        <ellipse cx="290" cy="140" rx="52" ry="34" className={styles.park} />
        <ellipse cx="42" cy="262" rx="30" ry="38" className={styles.park} />
      </g>
      <path d={TRIP_ROUTE} className={styles.routeGhost} />
      <circle cx="420" cy="80" r="11" className={styles.riderDot} />
      <circle cx="40" cy="300" r="17" className={styles.carDot} />
    </svg>
    <span className={styles.linkText}>
      <b>{text}</b>
      <small>Live until you’re dropped off</small>
    </span>
  </span>
);

/**
 * A short exchange between the bigger sections. It holds still on screen while it plays: it plays
 * by itself, scrolling plays it faster, and it has always finished well before the page moves on,
 * so no text is skipped. It fades as you scroll on, and un-sends if you scroll back up before you
 * have left it. Once you have moved past it and paused, it is taken out of the page.
 */
export const Interlude = ({ part, label, messages, seconds }: { part: string; label: string; messages: readonly Message[]; seconds: number }) => {
  const { ref, progress, reduce, transition, space } = useChatStage(seconds * TEXT_PACE, { reversible: true });
  const fade = useTransform(transition, [0, 1], [1, 0], { ease: EASE_IN_OUT });
  const arrive = useTransform(progress, [0, 0.06], [0, 1], { ease: EASE_OUT });
  // It only fades once the last text has landed, however fast the page is moving.
  const opacity = useTransform([fade, arrive, progress] as MotionValue<number>[], ([out, inn, played]: number[]) =>
    (played < 0.99 ? 1 : out) * inn,
  );
  // Once it has played and you have moved past it, it is taken out: scrolling back finds the plain page.
  useCompileWhenPassed(part, ref, () => progress.get() > 0.995, reduce);
  return (
    <section
      ref={ref}
      className={reduce ? `${styles.section} ${styles.interlude}` : styles.talk}
      data-tone="light"
      data-story-section={part}
      data-static={reduce || undefined}
      aria-label={label}
    >
      <motion.div className={reduce ? styles.chatHolder : styles.talkStage} style={reduce ? undefined : { opacity }}>
        <ChatThread messages={messages} progress={progress} reduce={reduce} label={label} seconds={seconds} />
      </motion.div>
      {!reduce && <motion.div style={{ height: space }} aria-hidden="true" />}
    </section>
  );
};

/** Keep one hint on screen across gaps, until the next scene has visible content. */
export const NextHint = ({ root }: { root: RefObject<HTMLElement | null> }) => {
  const show = useMotionValue(0);
  const opacity = useSpring(show, { stiffness: 70, damping: 18 });
  const lastCheck = useRef(-80);
  useAnimationFrame((time) => {
    const landing = root.current;
    if (!landing || time - lastCheck.current < 80) return;
    lastCheck.current = time;
    const viewport = window.innerHeight;
    const sections = landing.querySelectorAll<HTMLElement>(':scope > [data-story-section]');
    for (const section of sections) {
      const { top, bottom } = section.getBoundingClientRect();
      if (bottom <= 72 || top >= viewport) continue;
      for (const content of section.querySelectorAll<HTMLElement>('[data-story-content]')) {
        if (content.closest('[data-story-finished]')) continue;
        const rect = content.getBoundingClientRect();
        const visibleHeight = Math.min(rect.bottom, viewport) - Math.max(rect.top, 72);
        if (visibleHeight >= 16 && rect.right > 0 && rect.left < window.innerWidth && Number(getComputedStyle(content).opacity) >= 0.2) {
          show.set(0);
          if (content.closest('[data-story-chat]') && opacity.get() > 0) opacity.jump(0);
          return;
        }
      }
    }
    show.set(landing.getBoundingClientRect().bottom > viewport ? 1 : 0);
  });
  const y = useTransform(opacity, [0, 1], [10, 0]);
  const visibility = useTransform(opacity, (value) => value > 0.04 ? 'visible' : 'hidden');
  return (
    <motion.button
      type="button"
      className={styles.nextHint}
      style={{ opacity, y, visibility }}
      onClick={() => window.scrollBy({ top: TRANSITION_SCROLL, behavior: 'smooth' })}
    >
      Keep scrolling <ChevronDown aria-hidden="true" />
    </motion.button>
  );
};

/* A sign-up field rejects a Gmail address, then takes a @hawaii.edu one. */
export const UhOnlyScene = () => {
  const { ref, progress, reduce } = useScene(5);
  const bad = 'you@gmail.com';
  const good = 'you@hawaii.edu';
  const typed = useTransform(progress, (value) => {
    if (value < 0.12) return '';
    if (value < 0.34) return bad.slice(0, Math.round(((value - 0.12) / 0.22) * bad.length));
    if (value < 0.5) return bad;
    if (value < 0.56) return bad.slice(0, Math.round((1 - (value - 0.5) / 0.06) * bad.length));
    if (value < 0.82) return good.slice(0, Math.round(((value - 0.56) / 0.26) * good.length));
    return good;
  });
  const error = useTransform(progress, [0.36, 0.39, 0.5, 0.52], [0, 1, 1, 0]);
  // The shake is a hit with follow-through: a hard knock that rings out.
  const shake = useTransform(progress, [0.36, 0.37, 0.385, 0.4, 0.415, 0.43, 0.45], [0, -14, 11, -7, 4, -2, 0]);
  const ok = useLand(progress, 0.84, 0.92, reduce);
  const border = useTransform(progress, [0.35, 0.37, 0.5, 0.52, 0.84, 0.88], ['#d9d4c7', '#b53a4e', '#b53a4e', '#d9d4c7', '#d9d4c7', '#197653']);
  const words = useReveal(progress, 0, 0.12, 28, reduce);
  return (
    <Scene sceneRef={ref} progress={progress} reduce={reduce} label="UH students only" enter={{ rotateX: 18, y: 6 }}>
      <div className={styles.centerStack}>
        <motion.h2 className={styles.cellTitle} style={words}>Only @hawaii.edu emails can sign up.</motion.h2>
        <motion.div className={styles.emailField} style={reduce ? { borderColor: border } : { x: shake, borderColor: border }}>
          <span className={styles.fieldLabel}>Email</span>
          <motion.span className={styles.fieldValue}>{reduce ? good : typed}</motion.span>
          <motion.span className={styles.fieldOk} style={reduce ? undefined : { opacity: ok, scale: ok }}>
            <CheckCircleFill aria-hidden="true" />
          </motion.span>
        </motion.div>
        <motion.p className={styles.fieldError} style={{ opacity: error }} aria-hidden="true">
          <ExclamationCircleFill /> UH emails only
        </motion.p>
      </div>
    </Scene>
  );
};

export { CREAM, INK, PAPER, PINE };
