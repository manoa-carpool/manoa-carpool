'use client';

import Link from 'next/link';
import { signOut } from 'next-auth/react'; // v5 compatible
import AuthShell from '../AuthShell';
import styles from '../auth.module.css';

/** Sign Out confirmation, styled like Sign In (#187, #190). The navbar usually asks in a popup instead. */
const SignOut = () => (
  <AuthShell>
    <div id="signout-page">
      <h1>Do you want to sign out?</h1>
      <p className={styles.lede}>Your rides and requests stay saved. Sign back in any time with your UH email.</p>
      <button type="button" className={styles.primary} onClick={() => signOut({ callbackUrl: '/', redirect: true })}>
        Sign Out
      </button>
      <p className={styles.switch}><Link href="/">Cancel and go home</Link></p>
    </div>
  </AuthShell>
);

export default SignOut;
