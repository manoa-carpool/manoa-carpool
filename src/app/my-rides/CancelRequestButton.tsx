'use client';

import { unwrap } from '@/lib/actionResult';

import { useState, useTransition } from 'react';
import { Button } from 'react-bootstrap';
import { cancelMyRequest } from './actions';
import styles from './my-rides.module.css';

/** Cancels a pending seat request. The page reloads its data afterwards, so the badge changes to Cancelled. */
const CancelRequestButton = ({ requestId, label }: { requestId: number; label: string }) => {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');

  const cancel = () => {
    setError('');
    startTransition(async () => {
      try {
        unwrap(await cancelMyRequest(requestId));
      } catch {
        setError('Could not cancel. Try again.');
      }
    });
  };

  return (
    <>
      <Button
        variant="link"
        className={styles.cancelButton}
        onClick={cancel}
        disabled={pending}
        aria-label={label}
      >
        {pending ? 'Cancelling…' : 'Cancel'}
      </Button>
      {error && <div className={styles.cancelError} role="alert">{error}</div>}
    </>
  );
};

export default CancelRequestButton;
