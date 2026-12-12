import type { ReactNode } from 'react';
import styles from './auth.module.css';

export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <section className={styles.formSide}>{children}</section>
    </main>
  );
}
