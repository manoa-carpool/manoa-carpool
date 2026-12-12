'use client';

import type { PointerEvent } from 'react';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import { CarFrontFill, HouseDoor, PersonFill, StarFill } from 'react-bootstrap-icons';
import styles from './my-rides.module.css';

type Profile = {
  initials: string;
  avatar: string | null;
  name: string;
  email: string;
  homeArea: string;
  car: string | null;
  seats: number;
  rating: string | null;
  points: number;
  ridesTaken: number;
  ridesGiven: number;
};

// Read the untilted bounds and write directly to CSS so pointer moves don't re-render the pass.
function tiltPass(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== 'mouse' || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;

  const el = event.currentTarget;
  const { left, top, width, height } = el.getBoundingClientRect();
  const x = (event.clientX - left) / width;
  const y = (event.clientY - top) / height;
  el.style.setProperty('--tilt-x', `${(0.5 - y) * 8}deg`);
  el.style.setProperty('--tilt-y', `${(x - 0.5) * 10}deg`);
  el.style.setProperty('--shine-x', `${x * 100}%`);
  el.style.setProperty('--shine-y', `${y * 100}%`);
  el.dataset.tilt = '';
}

function resetPass(event: PointerEvent<HTMLDivElement>) {
  delete event.currentTarget.dataset.tilt;
}

const RiderPass = ({ profile, compact = false }: { profile: Profile; compact?: boolean }) => {
  const badges = [
    { earned: profile.ridesTaken > 0, label: 'Completed a ride as a rider', icon: PersonFill, className: styles.riderSticker },
    { earned: profile.ridesGiven > 0, label: 'Completed a ride as a driver', icon: CarFrontFill, className: styles.driverSticker },
    { earned: profile.points > 0, label: 'Earned carpool points', icon: StarFill, className: styles.pointsSticker },
  ].filter((badge) => badge.earned);

  return (
    <div className={styles.passShell} data-compact={compact || undefined} onPointerMove={tiltPass} onPointerLeave={resetPass} onPointerCancel={resetPass}>
      <article className={styles.pass} data-testid="my-profile" aria-label="Rider Pass">
        <div className={styles.passTop}>
          <span className={styles.passLabel}>UH Mānoa · Carpool Pass</span>
          {badges.length > 0 && (
            <ul className={styles.stickers} aria-label="Pass badges">
              {badges.map(({ label, icon: Icon, className }) => (
                <li key={label} className={`${styles.sticker} ${className}`} title={label}>
                  <Icon aria-hidden="true" />
                  <span className="visually-hidden">{label}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={styles.passIdentity}>
          <Avatar name={profile.name} avatar={profile.avatar} initials={profile.initials} className={styles.avatar} />
          <div className={styles.passName}>
            <h2>{profile.name}</h2>
            {!compact && profile.name !== profile.email && <p>{profile.email}</p>}
          </div>
        </div>
        {!compact && (
          <div className={styles.passFacts}>
            <p><HouseDoor aria-hidden="true" /> <span>Home area: {profile.homeArea}</span></p>
            {profile.car && (
              <p>
                <CarFrontFill aria-hidden="true" />
                <span>{profile.car} · {profile.seats} {profile.seats === 1 ? 'seat' : 'seats'}</span>
              </p>
            )}
          </div>
        )}
        <div className={styles.passStub}>
          <dl className={styles.passStats}>
            <div><dt>Points</dt><dd>{profile.points}</dd></div>
            <div><dt>Rides completed</dt><dd>{profile.ridesTaken + profile.ridesGiven}</dd></div>
            <div>
              <dt>Rating</dt>
              <dd>
                {profile.rating ?? (
                  <>
                    <span aria-hidden="true">—</span>
                    <span className="visually-hidden">No ratings yet</span>
                  </>
                )}
              </dd>
            </div>
          </dl>
          <Link href="/profile" className={`btn btn-outline-light ${styles.editButton}`}>Edit profile</Link>
        </div>
      </article>
    </div>
  );
};

export default RiderPass;
