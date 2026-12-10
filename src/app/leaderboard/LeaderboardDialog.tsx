'use client';

import { useRef, type ReactNode, type Ref } from 'react';
import styles from './leaderboard.module.css';

export function LeaderboardDialog({
  ref, titleId, closeLabel, onClose, children,
}: {
  ref: Ref<HTMLDialogElement>;
  titleId: string;
  closeLabel: string;
  onClose?: () => void;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className={styles.dialogBody}>
        <form method="dialog" className={styles.dialogClose}>
          <button type="submit" aria-label={closeLabel}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </form>
        {children}
      </div>
    </dialog>
  );
}

export function SeasonPrizes({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        className={styles.prizeButton}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <span className={styles.prizeIcon}>
          <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3h8v4.5a4 4 0 0 1-8 0ZM6 5H3.5a2.5 2.5 0 0 0 2.8 3M14 5h2.5a2.5 2.5 0 0 1-2.8 3M10 11.5V16M7 17h6" />
            </g>
          </svg>
        </span>
        Season Prizes
      </button>
      <LeaderboardDialog ref={dialog} titleId="season-prizes-title" closeLabel="Close season prizes">
        {children}
      </LeaderboardDialog>
    </>
  );
}
