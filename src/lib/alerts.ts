'use client';

// In-app alerts (#219): a short chime made with the Web Audio API (no sound files), plus a phone
// buzz where supported (Android; iPhones ignore vibration). Browsers only allow sound after the
// person has tapped the page once, so the context is created on the first tap.

export type ChimeKind = 'info' | 'good' | 'arrive' | 'complete' | 'soft';

let context: AudioContext | null = null;

const soundOn = () => {
  try {
    return window.localStorage.getItem('mc-sound') !== 'off';
  } catch {
    return true;
  }
};

export function setSound(on: boolean) {
  try {
    window.localStorage.setItem('mc-sound', on ? 'on' : 'off');
  } catch {
    // private mode: sound stays on for this visit
  }
}

export const isSoundOn = soundOn;

/** Call from any tap so later chimes are allowed to play. */
export function unlockSound() {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  if (!context) context = new Ctx();
  if (context.state === 'suspended') context.resume().catch(() => {});
}

const notes: Record<ChimeKind, number[]> = {
  info: [660, 880],
  good: [523, 659, 784],
  arrive: [784, 659, 784, 988],
  complete: [523, 659, 784, 1047],
  soft: [880],
};

export function chime(kind: ChimeKind = 'info') {
  if (!soundOn() || !context || context.state !== 'running') return;
  const start = context.currentTime;
  notes[kind].forEach((frequency, index) => {
    const oscillator = context!.createOscillator();
    const gain = context!.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    const at = start + index * 0.13;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(kind === 'soft' ? 0.08 : 0.22, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
    oscillator.connect(gain).connect(context!.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.4);
  });
}

export function buzz(pattern: number | number[] = [120, 60, 120]) {
  if (!soundOn()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // not supported
  }
}

/** Which chime fits a notification kind. */
export function chimeFor(kind: string): ChimeKind {
  if (kind === 'ride-complete') return 'complete';
  if (kind === 'accepted' || kind === 'picked-up') return 'good';
  if (kind === 'chat') return 'soft';
  return 'info';
}
