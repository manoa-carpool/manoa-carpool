'use client';

import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { useReduce } from './useScene';
import styles from './landing.module.css';

// Same tilt as the Rider Pass on My Rides: write straight to CSS so pointer moves never re-render.
function tilt(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== 'mouse' || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  const el = event.currentTarget;
  const { left, top, width, height } = el.getBoundingClientRect();
  const x = (event.clientX - left) / width;
  const y = (event.clientY - top) / height;
  el.style.setProperty('--tilt-x', `${(0.5 - y) * 10}deg`);
  el.style.setProperty('--tilt-y', `${(x - 0.5) * 12}deg`);
  el.style.setProperty('--shine-x', `${x * 100}%`);
  el.style.setProperty('--shine-y', `${y * 100}%`);
  el.dataset.tilt = '';
}

function reset(event: PointerEvent<HTMLDivElement>) {
  delete event.currentTarget.dataset.tilt;
}

type Props = { children: ReactNode; className?: string; style?: CSSProperties };

const TiltCard = ({ children, className = '', style }: Props) => {
  const reduce = useReduce();
  return (
    <div className={styles.tiltShell} style={style} onPointerMove={reduce ? undefined : tilt} onPointerLeave={reset} onPointerCancel={reset}>
      <div className={`${styles.tiltCard} ${className}`}>{children}</div>
    </div>
  );
};

export default TiltCard;
