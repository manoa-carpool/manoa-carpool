'use client';

import { useSyncExternalStore } from 'react';

// True on devices with a mouse or trackpad (hover works); false on phones and tablets.
// Maps use it to show details on hover with a mouse, and on tap on touch screens.
const query = '(hover: hover) and (pointer: fine)';
const subscribe = (callback: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
};

export default function useCanHover(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
