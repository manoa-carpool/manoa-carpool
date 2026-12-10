import type { ReactNode } from 'react';
import { CheckCircleFill } from 'react-bootstrap-icons';
import styles from './auth.module.css';

const perks = [
  'Only UH students: every account uses a @hawaii.edu email',
  'Share rides from your part of Oʻahu to campus and back',
  'Earn leaderboard points for every ride you share',
];

/** The brand panel + form card shared by Sign In and Sign Up (#187). */
export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <aside className={styles.brand}>
          <div>
            <p className={styles.eyebrow}>UH Mānoa carpool</p>
            <h2>Get to campus together.</h2>
          </div>
          <ul className={styles.perks}>
            {perks.map((perk) => (
              <li key={perk}>
                <CheckCircleFill aria-hidden="true" />
                {perk}
              </li>
            ))}
          </ul>
        </aside>
        <section className={styles.formSide}>{children}</section>
      </div>
    </main>
  );
}
