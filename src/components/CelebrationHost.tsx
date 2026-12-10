'use client';

import { useEffect, useRef, useState } from 'react';
import RideCompleteCelebration from './RideCompleteCelebration';

// #218: one celebration at a time, from anywhere: the Trip card when you finish, or the bell when the
// other person's finish completes the ride. The same ride never celebrates twice.

type Celebration = { rideId: number; points: number; detail?: string };
const EVENT = 'mc:celebrate';

export function celebrate(detail: Celebration) {
  window.dispatchEvent(new CustomEvent<Celebration>(EVENT, { detail }));
}

export default function CelebrationHost() {
  const [current, setCurrent] = useState<Celebration | null>(null);
  const seen = useRef(new Set<number>());

  useEffect(() => {
    const onCelebrate = (event: Event) => {
      const next = (event as CustomEvent<Celebration>).detail;
      if (seen.current.has(next.rideId)) return;
      seen.current.add(next.rideId);
      setCurrent(next);
    };
    window.addEventListener(EVENT, onCelebrate);
    return () => window.removeEventListener(EVENT, onCelebrate);
  }, []);

  if (!current) return null;
  return <RideCompleteCelebration points={current.points} detail={current.detail} onClose={() => setCurrent(null)} />;
}
