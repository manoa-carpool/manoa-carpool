'use client';

import { type RefObject, createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  type MotionValue,
  cubicBezier,
  useAnimationFrame,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';

const noSubscribe = () => () => {};

export const SimpleModeContext = createContext(false);

/** Soft ease-out used by fades and colour changes: quick start, long gentle landing. */
export const EASE_OUT = cubicBezier(0.22, 1, 0.36, 1);

/** Slow in, slow out: what every move follows before its spring adds weight. */
export const EASE_IN_OUT = cubicBezier(0.65, 0, 0.35, 1);

/**
 * How things move: with mass, a small overshoot, then they settle. The input already eases in, so
 * nothing jumps off the mark; the spring adds the weight on arrival.
 */
const WEIGHT = { stiffness: 85, damping: 15, mass: 1.3 };

/** Playback itself is heavy too: it eases up to speed and eases out, so scrolling never jolts it. */
const PLAYBACK = { stiffness: 30, damping: 12, mass: 1.3, restDelta: 0.0005 };

/** How much faster a section plays per 1000 px/s of scrolling, and the most it speeds up. */
const SCROLL_BOOST = 1.6;
const MAX_SPEED = 4;

export const UNFOLD_SCROLL = 720;
export const TRANSITION_SCROLL = 120;
export const PANEL_SCROLL = 520;

/** Scroll speed (px/s) that counts as the visitor heading back down the page again (ends a rewind). */
const UPWARD = -60;

/**
 * Faster than this (px/s) is not a person scrolling but the page holding its place after the story
 * settles, so it never starts a rewind.
 */
const JUMP = -6000;

/** A move this far (px) in one frame is a jump, not scrolling. */
const JUMP_PX = 600;

/** How far (px) the visitor must scroll back up before a section rewinds. */
const REWIND_AFTER = 150;

/** The most (in progress) that what's shown may trail where scrolling has pushed a section. */
const MAX_LAG = 0.05;

/** How long a reversible section takes to un-play. */
const REWIND_SECONDS = 1.3;

export const RowContext = createContext<{
  index: number;
  ref: RefObject<HTMLDivElement | null>;
  centerFirst: boolean;
  compiled: boolean;
  panels: Map<number, MotionValue<number>>;
} | null>(null);

/**
 * The page as a story or as a plain landing page. Each conversation is taken out ("compiled") once
 * the visitor has moved past it, so scrolling back finds the plain landing page.
 */
export type StoryParts = {
  isCompiled: (part: string) => boolean;
  compile: (parts: readonly string[]) => void;
};
export const SettledContext = createContext<StoryParts>({ isCompiled: () => false, compile: () => {} });
export const useSettled = () => useContext(SettledContext);

/** How long (ms) the page must be still before a passed conversation is taken out. */
const STILL_MS = 250;

/**
 * Take `part` out of the page once `finished()` and it has scrolled off the top, at a moment the
 * visitor isn't scrolling (so holding the screen in place never fights a fling on a phone).
 */
export function useCompileWhenPassed(part: string, ref: RefObject<HTMLElement | null>, finished: () => boolean, reduce: boolean) {
  const { compile } = useSettled();
  const { scrollY } = useScroll();
  const stillSince = useRef(0);
  useAnimationFrame((time) => {
    if (reduce || !ref.current) return;
    if (Math.abs(scrollY.getVelocity()) > 20) {
      stillSince.current = 0;
      return;
    }
    if (!stillSince.current) stillSince.current = time;
    if (time - stillSince.current >= STILL_MS && finished() && ref.current.getBoundingClientRect().bottom < 0) compile([part]);
  });
}

type Options = {
  /** Scrolling back up through the section plays it backwards (conversations un-send). */
  reversible?: boolean;
  /** Share of the section that must be on screen before it starts playing. */
  amount?: number;
  /** How far the section must be played given where it sits on screen; scrolling past finishes it. */
  floor?: (rect: DOMRect, viewport: number) => number;
  /**
   * It only starts once its top has come up to this share of the screen height (and it still fills
   * the screen past a third of the way down), so nothing plays while it's still peeking in at the
   * bottom of a phone screen.
   */
  startLine?: number;
};

const defaultFloor = (rect: DOMRect) => -rect.top / (rect.height * 0.7);

/** The page preference can opt into the same layout as the system's reduced-motion setting. */
export function useReduce() {
  const simpleMode = useContext(SimpleModeContext);
  const prefersReduced = Boolean(useReducedMotion());
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  return simpleMode || (hydrated && prefersReduced);
}

/**
 * Progress (0 to 1) through one section of the page. It plays by itself over `seconds` once the
 * section is in view. Forward scroll speeds up playback. A completed scene stays put until
 * the visitor scrolls on.
 * Under prefers-reduced-motion every section sits at 1, finished.
 */
export function useScene(seconds: number, { reversible = false, amount = 0.3, floor = defaultFloor, startLine = 0.6 }: Options = {}): {
  ref: RefObject<HTMLElement | null>;
  progress: MotionValue<number>;
  reduce: boolean;
} {
  const ref = useRef<HTMLElement | null>(null);
  const row = useContext(RowContext);
  const reduce = useReduce() || Boolean(row?.compiled);
  const inView = useInView(ref, { amount });
  const { scrollY } = useScroll();

  const target = useMotionValue(reduce ? 1 : 0);
  const progress = useSpring(target, PLAYBACK);
  const started = useRef(false);
  const rewinding = useRef(false);
  const peak = useRef(0);
  const lastY = useRef(0);

  useEffect(() => {
    if (!row) return undefined;
    const { panels, index } = row;
    panels.set(index, progress);
    return () => { panels.delete(index); };
  }, [progress, row]);

  // Motion caps frame deltas for spring stability. Keep the script on time even on
  // slower phones, without counting long stalls or time spent in a background tab.
  const lastFrame = useRef<number | null>(null);
  useEffect(() => {
    const resetClock = () => { lastFrame.current = null; };
    document.addEventListener('visibilitychange', resetClock);
    return () => document.removeEventListener('visibilitychange', resetClock);
  }, []);
  useAnimationFrame((time) => {
    const elapsed = lastFrame.current === null ? 0 : time - lastFrame.current;
    const delta = document.hidden ? 0 : Math.min(elapsed, 250);
    lastFrame.current = document.hidden ? null : time;
    if (reduce) return;
    const velocity = scrollY.getVelocity();
    const element = ref.current;
    let next = target.get();
    // Heading back up (a real scroll, not a bounce or one stray reading) starts a rewind that runs
    // to the start by itself, unless the visitor turns back down again.
    const y = scrollY.get();
    // A jump (the page holding its place after it settles) is not the visitor scrolling back.
    if (y > peak.current || Math.abs(y - lastY.current) > JUMP_PX) peak.current = y;
    lastY.current = y;
    if (reversible && started.current && inView && peak.current - y > REWIND_AFTER && velocity < UPWARD && velocity > JUMP) {
      rewinding.current = true;
    }
    if (rewinding.current && velocity > -UPWARD) {
      rewinding.current = false;
      peak.current = y;
    }
    if (rewinding.current) {
      target.set(Math.max(0, next - delta / 1000 / REWIND_SECONDS));
      return;
    }
    if (next >= 1) return;
    if (row) {
      const desktop = window.innerWidth >= 761;
      const track = desktop ? row.ref.current : element?.parentElement;
      const phase = desktop ? (row.centerFirst ? Math.min(row.index, 1) : row.index) : 0;
      if (!track) return;
      const { top, bottom } = track.getBoundingClientRect();
      const previous = phase > 0 ? row.panels.get(phase - 1) : undefined;
      const chat = row.ref.current?.previousElementSibling?.querySelector('[data-story-chat]');
      const chatReady = !chat || chat.hasAttribute('data-story-finished');
      if (chatReady && (!previous || previous.get() >= 0.99)
        && top <= window.innerHeight * (chat ? 0.36 : 0.28) && bottom > 0) {
        started.current = true;
      }
      if (bottom <= 0) next = 1;
      else if (started.current) next = Math.max(next, -top / PANEL_SCROLL - phase);
    } else if (element) {
      const rect = element.getBoundingClientRect();
      const screen = window.innerHeight;
      if (!started.current && inView && document.visibilityState === 'visible'
        && rect.top <= screen * startLine && rect.bottom >= screen * 0.35) {
        started.current = true;
      }
      if (velocity >= 0) next = Math.max(next, floor(rect, screen));
    }
    if (started.current && document.visibilityState === 'visible') {
      const speed = Math.min(MAX_SPEED, 1 + (Math.max(0, velocity) / 1000) * SCROLL_BOOST);
      next += (delta / 1000 / seconds) * speed;
    }
    next = Math.min(1, next);
    target.set(next);
    // What's shown may ease behind, but never so far that scrolling leaves it unfinished.
    // (jump() stops the spring, so set() right after it to let it ease the rest of the way.)
    if (next - progress.get() > MAX_LAG) {
      progress.jump(next - MAX_LAG);
      progress.set(next);
    }
  });

  useEffect(() => {
    if (reduce) {
      target.jump(1);
      progress.jump(1);
    }
  }, [reduce, target, progress]);

  return { ref, progress, reduce };
}

/** A chat can finish while you're reading or scrolling. Either way its exit starts there. */
export function useChatStage(seconds: number, { reversible = false, after = 0, startLine = 0 } = {}) {
  const scene = useScene(seconds, {
    reversible,
    amount: 0.2,
    startLine,
    floor: (rect) => -rect.top / UNFOLD_SCROLL,
  });
  const transition = useMotionValue(0);
  const space = useMotionValue(UNFOLD_SCROLL + TRANSITION_SCROLL + after);
  const finishAt = useRef<number | null>(null);

  useAnimationFrame(() => {
    if (scene.reduce || !scene.ref.current) return;
    const distance = Math.max(0, -scene.ref.current.getBoundingClientRect().top);
    const finished = scene.progress.get() >= 0.99;
    if (finished && finishAt.current === null) {
      finishAt.current = Math.min(distance, UNFOLD_SCROLL);
      space.set(finishAt.current + TRANSITION_SCROLL + after);
    }
    transition.set(finished && finishAt.current !== null
      ? Math.min(1, Math.max(0, (distance - finishAt.current) / TRANSITION_SCROLL))
      : 0);
  });

  return { ...scene, transition, space };
}

/** Give a moving value weight: it trails, overshoots a little and settles. Untouched under reduced motion. */
export function useWeight(value: MotionValue<number>, reduce: boolean): MotionValue<number> {
  const spring = useSpring(value, WEIGHT);
  return reduce ? value : spring;
}

/** Fade in and rise into place, easing in and out, across [start, end] of a section's progress. */
export function useReveal(progress: MotionValue<number>, start: number, end: number, rise = 28, reduce = false) {
  const opacity = useTransform(progress, [start, end], [0, 1], { ease: EASE_OUT });
  const y = useWeight(useTransform(progress, [start, end], [rise, 0], { ease: EASE_IN_OUT }), reduce);
  return reduce ? undefined : { opacity, y };
}

/** 0 before `start`, rising to 1 by `end`: eases off the mark, then lands with weight. */
export function useLand(progress: MotionValue<number>, start: number, end: number, reduce = false) {
  return useWeight(useTransform(progress, [start, end], [0, 1], { clamp: true, ease: EASE_IN_OUT }), reduce);
}

/** Types `text` out across [start, end] of a section's progress. */
export function useTyped(progress: MotionValue<number>, text: string, start: number, end: number) {
  return useTransform(progress, (value) => {
    const share = Math.min(1, Math.max(0, (value - start) / (end - start)));
    return text.slice(0, Math.round(share * text.length));
  });
}

/** 0 before `at`, 1 after it: for states that flip, like a selected chip. */
export function useStep(progress: MotionValue<number>, at: number) {
  return useTransform(progress, (value): number => (value >= at ? 1 : 0));
}
