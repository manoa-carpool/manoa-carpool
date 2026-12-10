'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { BadgePin } from '@/components/BadgePin';
import { saveBadgePins } from '@/lib/badgeActions';
import { MAX_BADGE_PINS, type Badge } from '@/lib/badgeLabels';
import styles from './profile.module.css';

export default function BadgePinForm({ earned, saved }: { earned: Badge[]; saved: Badge[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState(saved.map(({ id }) => id));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage('');
    try {
      const result = await saveBadgePins(selected);
      setMessage(result.ok ? 'Badge pins saved.' : result.error);
      if (result.ok) router.refresh();
    } catch {
      setMessage('Could not save your badge pins. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={styles.panel} onSubmit={save} aria-label="Edit badge pins">
      <fieldset disabled={pending}>
        <legend>Badge pins</legend>
        <p className={styles.hint}>
          {earned.length ? 'Choose up to three badges to show on your profile.' : 'Confirm your first carpool to earn a badge.'}
        </p>
        {earned.length > 0 && (
          <>
            <div className={styles.badgeChoices}>
              {earned.map((badge) => {
                const checked = selected.includes(badge.id);
                return (
                  <label key={badge.id}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && selected.length >= MAX_BADGE_PINS}
                      onChange={() => setSelected((current) => (
                        checked ? current.filter((id) => id !== badge.id) : [...current, badge.id]
                      ))}
                    />
                    <BadgePin badge={badge} />
                  </label>
                );
              })}
            </div>
            <button className={styles.save} type="submit">{pending ? 'Saving…' : 'Save pins'}</button>
          </>
        )}
      </fieldset>
      <p className={styles.status} role="status">{message}</p>
    </form>
  );
}
