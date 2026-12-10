'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  ArrowRight,
  CarFrontFill,
  GeoAltFill,
  PatchCheckFill,
  TrophyFill,
  X,
} from 'react-bootstrap-icons';
import styles from './FirstVisitIntro.module.css';

export const INTRO_SEEN_KEY = 'manoa-carpool-intro-seen';
export const OPEN_INTRO_EVENT = 'manoa-carpool:open-intro';

export type IntroStats = {
  openRidesToday: number;
  openRidesCount: number;
  ridesSharedThisSemester: number;
  semesterLabel: string;
};

type Props = {
  isSignedIn: boolean;
  stats: IntroStats;
};

function hasSeenIntro(): boolean {
  try {
    return window.localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markIntroSeen(): void {
  try {
    window.localStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

const subscribeHydration = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(subscribeHydration, () => true, () => false);
}

function clearIntroQueryParam(): void {
  const params = new URLSearchParams(window.location.search);
  if (params.get('intro') !== '1') return;
  params.delete('intro');
  const nextUrl = params.toString() ? `${window.location.pathname}?${params.toString()}` : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}

const FirstVisitIntro = ({ isSignedIn, stats }: Props) => {
  const { data: session, status } = useSession();
  const isClient = useIsClient();
  const [dismissed, setDismissed] = useState(false);
  const [forcedOpen, setForcedOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const signedIn = isSignedIn || status === 'authenticated' || Boolean(session);
  const urlIntro = isClient && !dismissed && new URLSearchParams(window.location.search).get('intro') === '1';
  const shouldAutoOpen = isClient && !dismissed && !signedIn && status !== 'loading' && !hasSeenIntro();
  const open = forcedOpen || urlIntro || shouldAutoOpen;

  const closeIntro = useCallback(() => {
    markIntroSeen();
    clearIntroQueryParam();
    setDismissed(true);
    setForcedOpen(false);
  }, []);

  useEffect(() => {
    const handleReplay = () => {
      previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setDismissed(false);
      setForcedOpen(true);
    };
    window.addEventListener(OPEN_INTRO_EVENT, handleReplay);
    return () => window.removeEventListener(OPEN_INTRO_EVENT, handleReplay);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    if (open) {
      if (!dialog.open) dialog.showModal();
      document.body.style.overflow = 'hidden';
      closeButtonRef.current?.focus();
    } else {
      if (dialog.open) dialog.close();
      document.body.style.overflow = '';
      if (previousFocusRef.current && document.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus();
      }
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'Tab') return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    );
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const openCount = stats.openRidesToday > 0 ? stats.openRidesToday : stats.openRidesCount;
  const openLabel = stats.openRidesToday > 0
    ? `${openCount === 1 ? 'open ride' : 'open rides'} to or from UH Mānoa today`
    : `${openCount === 1 ? 'open UH Mānoa ride' : 'open UH Mānoa rides'} on the board`;
  const semesterCount = stats.ridesSharedThisSemester;
  const semesterText = `${semesterCount === 1 ? 'UH Mānoa ride' : 'UH Mānoa rides'} shared in ${stats.semesterLabel}`;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="first-visit-intro-title"
      aria-describedby="first-visit-intro-lead"
      onCancel={(event) => {
        event.preventDefault();
        closeIntro();
      }}
      onClose={() => {
        if (open) closeIntro();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className={styles.inner}>
        <div className={styles.topBar}>
          <div className={styles.brandRow}>
            <Image
              className={styles.logo}
              src="/logo.svg"
              alt=""
              width={40}
              height={40}
              priority
            />
            <span className={styles.eyebrow}>University of Hawaiʻi at Mānoa</span>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className={styles.closeButton}
            aria-label="Close Mānoa Carpool intro"
            onClick={closeIntro}
          >
            <X size={26} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.heroBlock}>
          <h2 id="first-visit-intro-title" className={styles.headline}>
            Catch a ride to UH Mānoa from your Oʻahu neighborhood.
          </h2>
          <p id="first-visit-intro-lead" className={styles.lead}>
            Students with @hawaii.edu emails share seats from Mililani, Kailua, Kapolei, and town, and drivers earn
            semester leaderboard points and prizes.
          </p>
        </div>

        <div className={styles.routeVisual} role="img" aria-label="Oʻahu routes heading to UH Mānoa">
          <div className={styles.routeTrack}>
            <div className={styles.origins}>
              <span className={styles.originPill}>Kapolei</span>
              <span className={styles.originPill}>Mililani</span>
              <span className={styles.originPill}>Kailua</span>
            </div>
            <div className={styles.lanes} aria-hidden="true">
              <div className={styles.lane}>
                <span className={styles.carBadge}><CarFrontFill size={14} /></span>
              </div>
              <div className={styles.lane}>
                <span className={`${styles.carBadge} ${styles.carSecond}`}><CarFrontFill size={14} /></span>
              </div>
              <div className={styles.lane}>
                <span className={`${styles.carBadge} ${styles.carThird}`}><CarFrontFill size={14} /></span>
              </div>
            </div>
            <div className={styles.campusPin}>
              <GeoAltFill aria-hidden="true" />
              <span>UH Mānoa</span>
            </div>
          </div>
        </div>

        <div className={styles.statsRow} aria-label="Live UH Mānoa ride counts">
          <div className={styles.statCard}>
            <span className={styles.statNumber}>{openCount}</span>
            <span className={styles.statLabel}>{openLabel}</span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statNumber}>{semesterCount}</span>
            <span className={styles.statLabel}>{semesterText}</span>
          </div>
        </div>

        <ul className={styles.points}>
          <li className={styles.point}>
            <span className={styles.pointIcon} aria-hidden="true"><CarFrontFill /></span>
            <h3>Split Oʻahu gas and UH parking</h3>
            <p>Share H-1 and Pali drives to Mānoa instead of paying for gas and campus parking alone.</p>
          </li>
          <li className={styles.point}>
            <span className={styles.pointIcon} aria-hidden="true"><PatchCheckFill /></span>
            <h3>Verified @hawaii.edu accounts only</h3>
            <p>Every driver and rider signs up with a University of Hawaiʻi email address before posting a drive or requesting a seat.</p>
          </li>
          <li className={styles.point}>
            <span className={styles.pointIcon} aria-hidden="true"><TrophyFill /></span>
            <h3>Earn semester leaderboard prizes</h3>
            <p>Drivers earn 10 points per confirmed UH rider plus a 5-point first-time bonus toward semester prizes.</p>
          </li>
        </ul>

        <div className={styles.actions}>
          <Link
            href="/auth/signup"
            className={styles.primaryAction}
            onClick={markIntroSeen}
          >
            Sign up with @hawaii.edu <ArrowRight aria-hidden="true" />
          </Link>
          <button
            type="button"
            className={styles.secondaryAction}
            onClick={closeIntro}
          >
            Look around open UH rides
          </button>
        </div>
      </div>
    </dialog>
  );
};

export const WatchIntroLink = () => {
  const pathname = usePathname();
  return (
    <Link
      href="/?intro=1"
      onClick={(event) => {
        if (pathname === '/') {
          event.preventDefault();
          window.dispatchEvent(new CustomEvent(OPEN_INTRO_EVENT));
        }
      }}
    >
      Watch UH intro
    </Link>
  );
};

export default FirstVisitIntro;
