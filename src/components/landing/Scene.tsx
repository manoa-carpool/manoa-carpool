'use client';

import { Children, type CSSProperties, type ReactNode, type RefObject, useContext, useRef, useState } from 'react';
import { type MotionValue, motion, useAnimationFrame, useMotionValueEvent, useTransform } from 'motion/react';
import { EASE_OUT, PANEL_SCROLL, RowContext, TRANSITION_SCROLL, useCompileWhenPassed, useLand, useReduce, useSettled } from './useScene';
import styles from './landing.module.css';

/**
 * Where content sits before its section starts playing. x is in vw, y in vh, z is a scale
 * (below 1 starts far away), rotations are in degrees.
 */
export type Move = { x?: number; y?: number; z?: number; rotateX?: number; rotateY?: number; rotateZ?: number };

const RISE: Move = { y: 6 };

export type Tone = 'light' | 'dark';

type Props = {
  sceneRef: RefObject<HTMLElement | null>;
  progress: MotionValue<number>;
  reduce: boolean;
  label: string;
  /** Light (cream) or dark (pine). The page's one backdrop glides to it; ignored inside a Row. */
  tone?: Tone;
  className?: string;
  /** How the content arrives in the first moments of the section playing. */
  enter?: Move;
  children: ReactNode;
};

/**
 * One section of the landing page, in normal page flow, or one slot of a Row. When it plays, its
 * content arrives with `enter` (with weight) and then its own animation runs; once played it stays
 * finished, so scrolling back up shows an ordinary landing page.
 */
const Scene = ({ sceneRef, progress, reduce, label, tone = 'light', className = '', enter = RISE, children }: Props) => {
  const row = useContext(RowContext);
  const contentRef = useRef<HTMLDivElement>(null);
  useMotionValueEvent(progress, 'change', (value) => {
    contentRef.current?.toggleAttribute('data-story-finished', !reduce && label !== 'Sign up' && value >= 0.99);
  });
  // 0 before the section plays, 1 once its content has landed; overshoots a touch, then settles.
  const landed = useLand(progress, 0, 0.18, reduce);
  const opacity = useTransform(progress, [0, 0.1], [0, 1], { ease: EASE_OUT });
  const away = useTransform(landed, (value) => 1 - value);
  const side = row?.centerFirst && row.index > 0 ? (row.index === 1 ? -24 : 24) : enter.x ?? 0;
  const x = useTransform(away, (a) => `${side * a}vw`);
  const y = useTransform(away, (a) => `${(enter.y ?? 0) * a}vh`);
  const scale = useTransform(away, (a) => 1 + ((enter.z ?? 1) - 1) * a);
  const rotateX = useTransform(away, (a) => (enter.rotateX ?? 0) * a);
  const rotateY = useTransform(away, (a) => (enter.rotateY ?? 0) * a);
  const rotateZ = useTransform(away, (a) => (enter.rotateZ ?? 0) * a);

  return (
    <motion.section
      ref={sceneRef}
      className={`${row ? styles.cell : styles.section} ${className}`}
      data-static={reduce || undefined}
      data-tone={row ? undefined : tone}
      data-story-section={row ? undefined : label}
      aria-label={label}
    >
      <motion.div ref={contentRef} className={styles.stageInner} data-story-content style={reduce ? undefined : { opacity, x, y, scale, rotateX, rotateY, rotateZ }}>
        {children}
      </motion.div>
    </motion.section>
  );
};

/** Release unused pinning space as soon as playback has finished. */
function usePanelExit(
  ref: RefObject<HTMLDivElement | null>,
  enabled: () => boolean,
  finished: () => boolean,
  property: string,
  distance: number,
) {
  useAnimationFrame(() => {
    const track = ref.current;
    if (!track || track.style.getPropertyValue(property) || !enabled() || !finished()) return;
    const used = Math.min(distance, Math.max(0, -track.getBoundingClientRect().top));
    track.style.setProperty(property, `${used + TRANSITION_SCROLL}px`);
  });
}

const RowSlot = ({ children, finished, reduce }: { children: ReactNode; finished: () => boolean; reduce: boolean }) => {
  const ref = useRef<HTMLDivElement>(null);
  usePanelExit(ref, () => !reduce && window.innerWidth < 761, finished, '--panel-exit', PANEL_SCROLL);
  return <div ref={ref} className={styles.rowSlot}>{children}</div>;
};

/** Side-by-side panels unfold while pinned on desktop and stack in reading order on phones. */
export const Row = ({ part, tone, centerFirst = false, children }: {
  part: string;
  tone: Tone;
  centerFirst?: boolean;
  children: ReactNode;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [panels] = useState(() => new Map<number, MotionValue<number>>());
  const compiled = useSettled().isCompiled(part);
  const reduce = useReduce() || compiled;
  useCompileWhenPassed(part, ref, () => true, reduce);
  const phases = centerFirst ? 2 : Children.count(children);
  usePanelExit(ref, () => !reduce && window.innerWidth >= 761,
    () => panels.size === Children.count(children) && [...panels.values()].every((panel) => panel.get() >= 0.99),
    '--row-exit', phases * PANEL_SCROLL);
  return (
    <div
      ref={ref}
      className={styles.rowTrack}
      data-tone={tone}
      data-story-section={part}
      data-scroll={!reduce || undefined}
      style={{
        '--row-scroll': `${phases * PANEL_SCROLL + TRANSITION_SCROLL}px`,
        '--panel-scroll': `${PANEL_SCROLL + TRANSITION_SCROLL}px`,
      } as CSSProperties}
    >
      <div className={styles.row} data-center-first={centerFirst || undefined}>
        {Children.map(children, (child, index) => (
          <RowContext.Provider value={{ index, ref, centerFirst, compiled, panels }}>
            <RowSlot reduce={reduce} finished={() => (panels.get(index)?.get() ?? 0) >= 0.99}>{child}</RowSlot>
          </RowContext.Provider>
        ))}
      </div>
    </div>
  );
};

export default Scene;
