'use client';

import { useRef, useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import type { SemesterPrize, SemesterWinner } from '@prisma/client';
import { deleteSemesterPrize } from './consoleActions';
import { saveSemesterPrize, saveSemesterWinner } from './prizeActions';
import styles from './admin.module.css';

export type AwardProps = {
  prizes: SemesterPrize[];
  winners: SemesterWinner[];
  semester: string;
};

function SaveAwardButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={styles.primary} disabled={pending}>{pending ? 'Saving…' : label}</button>;
}

function AwardForm({
  kind,
  initialSemester,
  prize,
  onSaved,
}: {
  kind: 'prize' | 'winner';
  initialSemester: string;
  prize?: SemesterPrize;
  onSaved?: () => void;
}) {
  const isPrize = kind === 'prize';
  const valueId = isPrize ? 'prizeDescription' : 'winnerName';
  const [semester, setSemester] = useState(prize?.semester ?? initialSemester);
  const [place, setPlace] = useState(String(prize?.place ?? 1));
  const [value, setValue] = useState(prize?.description ?? '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function save(data: FormData) {
    setError('');
    setNotice('');
    try {
      await (isPrize ? saveSemesterPrize(data) : saveSemesterWinner(data));
      setSemester(initialSemester);
      setPlace('1');
      setValue('');
      setNotice(isPrize ? 'Prize saved.' : 'Winner saved.');
      onSaved?.();
    } catch {
      setError(isPrize ? 'Could not save the prize. Check the description and try again.' : 'Could not save the winner. Check the name and try again.');
    }
  }

  return (
    <form action={save} className={styles.awardForm}>
      <div className={styles.formFields}>
        <label htmlFor={`${kind}Semester`}>
          <span>Semester</span>
          <input
            id={`${kind}Semester`}
            name="semester"
            value={semester}
            onChange={(event) => setSemester(event.target.value)}
            placeholder={isPrize ? undefined : 'spring-2026'}
            pattern="(spring|fall)-20[0-9]{2}"
            title="Use spring-YYYY or fall-YYYY."
            readOnly={Boolean(prize)}
            required
          />
        </label>
        <label htmlFor={`${kind}Place`}>
          <span>Place</span>
          <input
            id={`${kind}Place`}
            name="place"
            type="number"
            min={1}
            max={100}
            value={place}
            onChange={(event) => setPlace(event.target.value)}
            readOnly={Boolean(prize)}
            required
          />
        </label>
        <label htmlFor={valueId}>
          <span>{isPrize ? 'Prize description' : 'Winner name'}</span>
          <input
            id={valueId}
            name={isPrize ? 'description' : 'name'}
            maxLength={isPrize ? 500 : 100}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            required
          />
        </label>
        <SaveAwardButton label={isPrize ? 'Save prize' : 'Save winner'} />
      </div>
      {error && <p role="alert" className={styles.errorMessage}>{error}</p>}
      {notice && <p role="status" className={styles.formNotice}>{notice}</p>}
    </form>
  );
}

export default function AdminAwards({ prizes, winners, semester }: AwardProps) {
  const prizeHeading = useRef<HTMLHeadingElement>(null);
  const [editingId, setEditingId] = useState<number>();
  const [deletingId, setDeletingId] = useState<number>();
  const [deletePending, startDelete] = useTransition();
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const editing = prizes.find((prize) => prize.id === editingId);

  function finishEdit(saved = false) {
    setEditingId(undefined);
    if (saved) setFeedback({ text: 'Prize updated.' });
    prizeHeading.current?.focus();
  }

  function remove(id: number) {
    startDelete(async () => {
      try {
        await deleteSemesterPrize(id);
        setDeletingId(undefined);
        if (editingId === id) setEditingId(undefined);
        setFeedback({ text: 'Prize deleted.' });
        prizeHeading.current?.focus();
      } catch {
        setDeletingId(undefined);
        setFeedback({ text: 'Could not delete the prize. Try again.', error: true });
        prizeHeading.current?.focus();
      }
    });
  }

  return (
    <div className={styles.awards}>
      <section className={styles.panel} aria-labelledby="prize-admin-heading">
        <header className={styles.panelHeader}>
          <h2 id="prize-admin-heading" ref={prizeHeading} tabIndex={-1}>{editing ? 'Edit prize' : 'Manage prizes'}</h2>
          {editing && <button type="button" onClick={() => finishEdit()}>Cancel edit</button>}
        </header>
        <p className={styles.formHint}>Saving the same semester and place updates the existing prize.</p>
        <AwardForm key={editing?.id ?? 'new'} kind="prize" initialSemester={semester} prize={editing} onSaved={editing ? () => finishEdit(true) : undefined} />
        {feedback && (
          <p role={feedback.error ? 'alert' : 'status'} className={feedback.error ? styles.errorMessage : styles.formNotice}>{feedback.text}</p>
        )}
        {prizes.length === 0 ? <p className={styles.empty}>No prizes recorded.</p> : (
          <ul className={styles.awardList}>
            {prizes.map((prize) => (
              <li key={prize.id}>
                <div><small>{prize.semester}, place {prize.place}</small><strong>{prize.description}</strong></div>
                {deletingId === prize.id ? (
                  <div className={styles.inlineActions}>
                    <button type="button" className={styles.danger} disabled={deletePending} onClick={() => remove(prize.id)}>
                      {deletePending ? 'Deleting…' : 'Confirm deletion'}
                    </button>
                    <button type="button" disabled={deletePending} onClick={() => setDeletingId(undefined)}>Cancel</button>
                  </div>
                ) : (
                  <div className={styles.inlineActions}>
                    <button type="button" disabled={deletePending} onClick={() => {
                      setFeedback(null);
                      setEditingId(prize.id);
                      prizeHeading.current?.focus();
                    }}>Edit</button>
                    <button type="button" className={styles.danger} disabled={deletePending} onClick={() => {
                      setFeedback(null);
                      setDeletingId(prize.id);
                    }}>Delete</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={styles.panel} aria-labelledby="winner-admin-heading">
        <header className={styles.panelHeader}><h2 id="winner-admin-heading">Record a past winner</h2></header>
        <AwardForm kind="winner" initialSemester="" />
        {winners.length === 0 ? <p className={styles.empty}>No past winners recorded.</p> : (
          <ul className={styles.awardList}>
            {winners.map((winner) => (
              <li key={winner.id}><div><small>{winner.semester}, place {winner.place}</small><strong>{winner.name}</strong></div></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
