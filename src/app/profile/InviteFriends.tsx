'use client';

import { useRef, useState } from 'react';

export type InviteData = { code: string; friendsInvited: number };

type Props = { invite?: InviteData | null };

/** #180: referral UI. The authenticated referral backend (#167) supplies the code and count. */
export default function InviteFriends({ invite }: Props) {
  const [message, setMessage] = useState('');
  const linkInput = useRef<HTMLInputElement>(null);
  const path = invite ? `/auth/signup?ref=${encodeURIComponent(invite.code)}` : '';

  const copy = async () => {
    if (!invite) return;
    const url = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Invite link copied.');
    } catch {
      if (linkInput.current) {
        linkInput.current.value = url;
        linkInput.current.focus();
        linkInput.current.select();
      }
      setMessage('Select and copy the invite link manually.');
    }
  };

  return (
    <section className="border rounded-4 bg-white p-3" aria-labelledby="invite-heading">
      <h2 id="invite-heading" className="h6 fw-bold">Invite friends</h2>
      <p className="small text-muted">Invite a UH friend and earn bonus points when they complete their first ride.</p>
      {invite ? (
        <>
          <label htmlFor="invite-link" className="small fw-semibold">Your personal invite link</label>
          <div className="d-flex flex-wrap gap-2 mt-1">
            <input
              ref={linkInput}
              id="invite-link"
              className="form-control"
              style={{ minWidth: 0, flex: '1 1 160px' }}
              defaultValue={path}
              readOnly
              onFocus={(event) => {
                event.currentTarget.value = new URL(path, window.location.origin).href;
                event.currentTarget.select();
              }}
            />
            <button type="button" className="btn btn-success" style={{ minHeight: 44 }} onClick={copy}>Copy</button>
          </div>
          <p className="small mt-2 mb-0">Friends invited: {invite.friendsInvited}</p>
          <p className="small mb-0" role="status">{message}</p>
        </>
      ) : (
        <p className="small mb-0" role="status">Personal invite links are not available yet.</p>
      )}
    </section>
  );
}
