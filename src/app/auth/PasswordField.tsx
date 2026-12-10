'use client';

import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import styles from './auth.module.css';

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string };

/** A password box with a Show/Hide button (#187). */
const PasswordField = forwardRef<HTMLInputElement, Props>(({ id, label, error, hint, ...input }, ref) => {
  const [shown, setShown] = useState(false);
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.inputWrap}>
        <input
          {...input}
          ref={ref}
          id={id}
          type={shown ? 'text' : 'password'}
          className={styles.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          className={styles.reveal}
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
        >
          {shown ? 'Hide' : 'Show'}
        </button>
      </div>
      {error && <p id={`${id}-error`} className={styles.fieldError}>{error}</p>}
      {!error && hint && <p id={`${id}-hint`} className={styles.hint}>{hint}</p>}
    </div>
  );
});
PasswordField.displayName = 'PasswordField';

export default PasswordField;
