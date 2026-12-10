'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveMyName } from '@/lib/dbActions';

/** The "add your name" bar shown under the navbar to accounts without a name (#192). */
export default function NameNudgeForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [error, setError] = useState('');

  return (
    <form
      role="region"
      aria-label="Add your name"
      className="d-flex flex-wrap align-items-center justify-content-center gap-2 px-3 py-2"
      style={{ background: '#fff6e8', borderBottom: '1px solid #f0dcb8', color: '#6b4a14' }}
      onSubmit={(event) => {
        event.preventDefault();
        setError('');
        startTransition(async () => {
          const result = await saveMyName({ firstName: first, lastName: last });
          if (result.ok) router.refresh();
          else setError(result.error);
        });
      }}
    >
      <strong className="small">Add your name so drivers and riders can recognize you:</strong>
      <input aria-label="First name" placeholder="First name" className="form-control form-control-sm" style={{ width: 140 }} value={first} onChange={(e) => setFirst(e.target.value)} required />
      <input aria-label="Last name" placeholder="Last name" className="form-control form-control-sm" style={{ width: 140 }} value={last} onChange={(e) => setLast(e.target.value)} required />
      <button type="submit" className="btn btn-sm btn-success" disabled={pending}>Save name</button>
      {error && <span className="small text-danger" role="alert">{error}</span>}
    </form>
  );
}
