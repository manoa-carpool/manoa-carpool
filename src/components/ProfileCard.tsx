'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CarFrontFill, CheckCircleFill, HouseDoor, X } from 'react-bootstrap-icons';
import { getProfileCard, type ProfileCard } from '@/lib/profileCard';
import Avatar from './Avatar';
import styles from './ProfileCard.module.css';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Loads one user's public card and shows it as a small pass (#190). */
export function ProfileCardBody({ userId, quiet = false }: { userId: number; quiet?: boolean }) {
  const [card, setCard] = useState<ProfileCard | null | undefined>();
  useEffect(() => {
    let live = true;
    getProfileCard(userId).then((result) => { if (live) setCard(result); }).catch(() => { if (live) setCard(null); });
    return () => { live = false; };
  }, [userId]);

  if (card === undefined) return <div className={styles.loading} aria-busy="true">Loading profile…</div>;
  if (card === null) return quiet ? null : <p className={styles.loading}>This profile isn’t available.</p>;
  const rating = card.rating.average === null ? 'New' : `★ ${card.rating.average.toFixed(1)}`;
  return (
    <article className={styles.card} data-testid="profile-card">
      <div className={styles.head}>
        <p className={styles.eyebrow}>UH Mānoa · {card.isDriver ? 'Driver' : 'Rider'}</p>
        <div className={styles.identity}>
          <Avatar name={card.name} initials={card.initials} avatar={card.avatar} className={styles.avatar} />
          <div>
            <h2 id={`profile-card-${card.id}`}>{card.name}</h2>
            {card.verified && <span className={styles.verified}><CheckCircleFill aria-hidden="true" /> UH verified</span>}
          </div>
        </div>
      </div>
      <div className={styles.body}>
        <div className={styles.facts}>
          <p><HouseDoor aria-hidden="true" /> {card.homeArea ? `From ${card.homeArea}` : 'Home area not shared'}</p>
          {card.isDriver && <p><CarFrontFill aria-hidden="true" /> <span className={styles.clamp}>{card.car} · {plural(card.seats, 'seat')}</span></p>}
        </div>
        {(card.pronouns || card.gender || card.hobbies) && (
          <dl className={styles.profileDetails}>
            {card.pronouns && <div><dt>Pronouns</dt><dd>{card.pronouns}</dd></div>}
            {card.gender && <div><dt>Gender</dt><dd>{card.gender}</dd></div>}
            {card.hobbies && <div><dt>Hobbies</dt><dd>{card.hobbies}</dd></div>}
          </dl>
        )}
        {card.bio && <p className={styles.bio}>{card.bio}</p>}
        <dl className={styles.stats}>
          <div><dt>Rating</dt><dd>{rating}</dd></div>
          <div><dt>Given</dt><dd>{card.ridesGiven}</dd></div>
          <div><dt>Taken</dt><dd>{card.ridesTaken}</dd></div>
          <div><dt>Points</dt><dd>{card.points}</dd></div>
        </dl>
        <p className={styles.since}>Member since {card.memberSince}</p>
      </div>
    </article>
  );
}

/** Wraps a name or avatar so tapping it opens that person's profile card in a popup. */
export default function ProfileLink({ userId, label, className, children }: {
  userId: number; label: string; className?: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  return (
    <>
      <button
        type="button"
        className={`${styles.trigger} ${className ?? ''}`}
        aria-haspopup="dialog"
        aria-label={`View ${label}'s profile`}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {/* Portal to <body> so the host row's styles (fonts, colors, grid) never leak into the card. */}
      {open && createPortal(
        <dialog
          ref={dialog}
          className={styles.dialog}
          aria-labelledby={`profile-card-${userId}`}
          onClose={() => setOpen(false)}
          onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}
        >
          <button type="button" className={styles.close} aria-label="Close profile" onClick={() => dialog.current?.close()}>
            <X aria-hidden="true" />
          </button>
          <ProfileCardBody userId={userId} />
        </dialog>,
        document.body,
      )}
    </>
  );
}
