'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { signOut } from 'next-auth/react';
import { BoxArrowRight } from 'react-bootstrap-icons';

/**
 * Asks "Sign out?" in a small popup instead of a separate page (#190).
 * Styles live in globals.css (.signout-dialog) so the navbar and Profile share them.
 */
export function SignOutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (open && el && !el.open) el.showModal();
    if (!open && el?.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className="signout-dialog"
      aria-labelledby="signout-dialog-title"
      onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
    >
      <div className="signout-dialog-body">
        <span className="signout-dialog-icon" aria-hidden="true"><BoxArrowRight /></span>
        <h2 id="signout-dialog-title">Sign out of Mānoa Carpool?</h2>
        <p>Your rides and requests stay saved. Sign back in any time with your UH email.</p>
        <div className="signout-dialog-actions">
          <button type="button" className="signout-cancel" onClick={onClose}>Stay signed in</button>
          <button type="button" className="signout-confirm" onClick={() => signOut({ callbackUrl: '/', redirect: true })}>
            Sign out
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** A button that opens the sign-out popup. */
export default function SignOutButton({ className, children }: { className?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children ?? <><BoxArrowRight aria-hidden="true" /> Sign Out</>}
      </button>
      <SignOutDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
