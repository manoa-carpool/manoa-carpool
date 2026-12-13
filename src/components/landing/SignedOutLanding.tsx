'use client';

import { leaveIntro, rememberIntro } from './intro';
import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { MotionConfig, type MotionValue, motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import type { DemoRide } from '@/app/rides/demoRides';
import { BrandHero, CREAM, INK, Interlude, type Message, NextHint, PAPER, PINE, UhOnlyScene } from './StoryScenes';
import { ChatToMapScene, FindScene, OfferScene, PickupScene, RatingsScene } from './ProductScenes';
import { CloseScene, PodiumScene, PrizesScene, ReviewsScene } from './FriendScenes';
import { Row } from './Scene';
import { SettledContext, SimpleModeContext, useReduce } from './useScene';
import styles from './landing.module.css';

type Props = {
  rides: DemoRide[];
  ridesSharedThisSemester: number;
  semesterLabel: string;
};

function mapHeadline({ rides, ridesSharedThisSemester, semesterLabel }: Props) {
  if (ridesSharedThisSemester > 0) {
    return `${ridesSharedThisSemester} ${ridesSharedThisSemester === 1 ? 'ride' : 'rides'} shared in ${semesterLabel}.`;
  }
  if (rides.length > 0) return `${rides.length} ${rides.length === 1 ? 'ride' : 'rides'} open on the board right now.`;
  return 'No open rides right now. Driving to UH Mānoa? Offer a seat.';
}

/* The texts between sections. Times are seconds into each exchange. */
const UH_ONLY: readonly Message[] = [
  { from: 'me', text: 'No way, its too scary', at: 0.5 },
  { from: 'them', text: "Is chill, it's UH Students only", at: 3 },
  { from: 'me', text: 'Wait how???', at: 5.4 },
];

const HOW_LONG: readonly Message[] = [
  { from: 'them', text: 'how long till you here', at: 0.5 },
  { from: 'me', text: 'bruh 30m, they building the rail 😭', at: 2.8 },
  { from: 'them', text: 'no wayyy 😭😭😭', at: 5.6 },
  { from: 'me', text: 'Shared trip · live location', at: 8, link: true },
];

const POINTS: readonly Message[] = [
  { from: 'them', text: 'how much points u get', at: 0.5 },
  { from: 'me', text: 'brah what u mean points???', at: 3.2 },
  { from: 'them', text: 'wait lemme flex on you rq', at: 5.1 },
];

/**
 * The page's tone, 0 (cream) to 1 (pine), easing toward whichever section is a little below the
 * middle of the screen. The backdrop and the text colour both follow it, so sections never meet at
 * a hard edge.
 */
function usePageTone(rootRef: RefObject<HTMLElement | null>, reduce: boolean) {
  const tone = useMotionValue(1);
  const smooth = useSpring(tone, { stiffness: 110, damping: 24, mass: 1 });

  useEffect(() => {
    if (reduce) return undefined;
    const pick = () => {
      // A little below the middle, so a section coming up the screen takes over a bit sooner.
      const middle = window.innerHeight * 0.6;
      const sections = rootRef.current?.querySelectorAll<HTMLElement>(':scope > [data-tone]') ?? [];
      for (const section of sections) {
        const rect = section.getBoundingClientRect();
        if (rect.top <= middle && rect.bottom > middle) {
          tone.set(section.dataset.tone === 'dark' ? 1 : 0);
          return;
        }
      }
    };
    pick();
    window.addEventListener('scroll', pick, { passive: true });
    window.addEventListener('resize', pick);
    return () => {
      window.removeEventListener('scroll', pick);
      window.removeEventListener('resize', pick);
    };
  }, [reduce, rootRef, tone]);

  return smooth;
}

/** Relative luminance (WCAG) of a colour Motion hands back, as rgba() or #rrggbb. */
function luminance(colour: string) {
  const channels = colour.startsWith('#')
    ? [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16))
    : (colour.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map(Number);
  const [r, g, b] = channels.map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Backdrop luminance where ink and paper text contrast equally (about 3.9:1). Text flips there
 * rather than fading, so it never shares the backdrop's colour mid-glide.
 */
const TEXT_SWITCH = 0.214;

/** One backdrop behind the whole page, with the film grain and contour lines on it. */
const Backdrop = ({ tone, background }: { tone: MotionValue<number>; background: MotionValue<string> }) => {
  const contours = useTransform(tone, [0, 1], [0, 0.09]);
  return (
    <motion.div className={styles.backdrop} style={{ background }} aria-hidden="true">
      <motion.div className={styles.backdropContours} style={{ opacity: contours }} />
    </motion.div>
  );
};

const SIMPLE_MODE_KEY = 'manoa-carpool:landing-simple-mode';
const noSubscribe = () => () => {};

function getSimpleModePreference() {
  try {
    return window.localStorage.getItem(SIMPLE_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

/*
 * #204: the signed-out home page. It opens on the logo, then tells the story of one ride in texts
 * between the product sections; each section builds by itself as you reach it (scrolling speeds it
 * up). Passed conversations and pinned scroll space come out of the page, so scrolling back up
 * finds an ordinary landing page with its sections built.
 */
const SignedOutLanding = (props: Props) => {
  const rootRef = useRef<HTMLElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    rememberIntro();
    skip.current?.focus({ preventScroll: true });
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) leaveIntro();
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, []);

  const systemReduced = useReduce();
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [simpleModeChoice, setSimpleModeChoice] = useState(getSimpleModePreference);
  const simpleMode = hydrated && simpleModeChoice;
  const reduce = systemReduced || simpleMode;
  const tone = usePageTone(rootRef, reduce);
  const background = useTransform(tone, [0, 1], [CREAM, PINE]);
  // Text follows the backdrop: ink on the light half of the glide, paper on the dark half.
  const color = useTransform(background, (value) => (luminance(value) > TEXT_SWITCH ? INK : PAPER));
  const [compiled, setCompiled] = useState<ReadonlySet<string>>(() => new Set());
  const compiledRef = useRef(compiled);
  const anchor = useRef<{ element: Element; top: number } | null>(null);
  const modeAnchor = useRef<{ section: string; top: number } | null>(null);

  function toggleSimpleMode() {
    const readingLine = window.innerHeight / 3;
    for (const section of rootRef.current?.querySelectorAll<HTMLElement>(':scope > [data-story-section]') ?? []) {
      const { top, bottom } = section.getBoundingClientRect();
      const name = section.dataset.storySection;
      if (name && name !== 'Intro' && top <= readingLine && bottom > readingLine) {
        modeAnchor.current = { section: name, top: Math.max(72, top) };
        break;
      }
    }
    const next = !simpleMode;
    setSimpleModeChoice(next);
    if (!next) {
      compiledRef.current = new Set();
      setCompiled(compiledRef.current);
    }
    try {
      window.localStorage.setItem(SIMPLE_MODE_KEY, String(next));
    } catch {
      // The switch still works for this visit when storage is unavailable.
    }
  }

  const compile = useCallback((parts: readonly string[], keep?: Element) => {
    const fresh = parts.filter((part) => !compiledRef.current.has(part));
    if (fresh.length === 0 || anchor.current || !rootRef.current) return;
    // Hold the first section still on screen where it is while the parts above it come out.
    const sections = [...rootRef.current.querySelectorAll(':scope > [data-tone]')];
    const onScreen = keep ?? sections.find((section) => section.getBoundingClientRect().bottom > 0);
    if (onScreen) anchor.current = { element: onScreen, top: onScreen.getBoundingClientRect().top };
    compiledRef.current = new Set([...compiledRef.current, ...fresh]);
    setCompiled(compiledRef.current);
  }, []);

  useLayoutEffect(() => {
    const previous = modeAnchor.current;
    if (!previous) return;
    modeAnchor.current = null;
    const sections = rootRef.current?.querySelectorAll<HTMLElement>(':scope > [data-story-section]') ?? [];
    const section = [...sections].find((item) => item.dataset.storySection === previous.section);
    if (section) window.scrollBy({ top: section.getBoundingClientRect().top - previous.top, behavior: 'instant' });
  }, [simpleMode]);

  useLayoutEffect(() => {
    if (!anchor.current) return;
    const { element, top } = anchor.current;
    const moved = element.getBoundingClientRect().top - top;
    if (moved !== 0) window.scrollBy({ top: moved, behavior: 'instant' });
    anchor.current = null;
  }, [compiled]);

  const context = useMemo(
    () => ({ isCompiled: (part: string) => !reduce && compiled.has(part), compile }),
    [compiled, compile, reduce],
  );
  // Under reduced motion every text shows, finished, so the story still reads.
  const shows = (part: string) => reduce || !compiled.has(part);

  return (
    <SimpleModeContext.Provider value={simpleMode}>
      <SettledContext.Provider value={context}>
        <button ref={skip} type="button" className={`${styles.modeButton} ${styles.skip}`} onClick={leaveIntro}>
          Skip intro
        </button>
        {!systemReduced && (
          <button type="button" className={styles.modeButton} aria-pressed={simpleMode} onClick={toggleSimpleMode}>
            Simple mode
          </button>
        )}
        <motion.main ref={rootRef} className={styles.landing} data-reduced={reduce || undefined} style={{ color: reduce ? PAPER : color }}>
          {!reduce && <Backdrop tone={tone} background={background} />}
          <BrandHero />
          {!reduce && <NextHint root={rootRef} />}
          <MotionConfig key={String(reduce)} isStatic={reduce} reducedMotion={reduce ? 'always' : 'user'}>
            <ChatToMapScene rides={props.rides} headline={mapHeadline(props)} />
            {shows('uh') && <Interlude part="uh" label="UH only" messages={UH_ONLY} seconds={8} />}
            <Row part="find-offer" tone="dark" centerFirst>
              <UhOnlyScene />
              <FindScene />
              <OfferScene />
            </Row>
            {shows('how') && <Interlude part="how" label="How long" messages={HOW_LONG} seconds={11} />}
            {/* The drive finishes before the rating, and the podium before the prizes. */}
            <Row part="pickup-ratings" tone="light">
              <PickupScene />
              <RatingsScene />
            </Row>
            {shows('points') && <Interlude part="points" label="Points" messages={POINTS} seconds={7.8} />}
            <Row part="leaderboard-prizes" tone="dark">
              <PodiumScene />
              <PrizesScene />
            </Row>
            <ReviewsScene />
            <CloseScene />
          </MotionConfig>
        </motion.main>
      </SettledContext.Provider>
    </SimpleModeContext.Provider>
  );
};

export default SignedOutLanding;
