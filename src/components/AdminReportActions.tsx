'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from 'react-bootstrap';
import { resolveReport } from '@/lib/resolveReportTemp';

const AdminReportActions = ({ reportId }: { reportId: number }) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState('');

  const updateStatus = (status: 'RESOLVED' | 'DISMISSED') => {
    setError('');
    startTransition(async () => {
      try {
        await resolveReport(reportId, status);
        router.refresh();
      } catch {
        setError('Could not update this report. Refresh and try again.');
      }
    });
  };

  return (
    <div className="mt-2">
      <div className="d-flex flex-wrap gap-2">
        <Button size="sm" disabled={isPending} onClick={() => updateStatus('RESOLVED')}>
          Resolve
        </Button>
        <Button size="sm" variant="outline-secondary" disabled={isPending} onClick={() => updateStatus('DISMISSED')}>
          Dismiss
        </Button>
      </div>
      {error && <p className="small text-danger mt-1 mb-0" role="alert">{error}</p>}
    </div>
  );
};

export default AdminReportActions;
