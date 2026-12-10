'use client';

import styles from './admin.module.css';

export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <header className={styles.header}><h1>Admin console unavailable</h1></header>
        <button type="button" className={styles.primary} onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
