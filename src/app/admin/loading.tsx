import styles from './admin.module.css';

export default function AdminLoading() {
  return (
    <main className={styles.page} aria-busy="true" aria-label="Loading admin console">
      <div className={styles.shell} aria-hidden="true">
        <aside className={styles.sidebar}>
          <div className={styles.brand}><span>m.</span><strong>Admin console</strong></div>
          {[0, 1, 2, 3, 4].map((item) => (
            <div className={styles.skeletonRow} key={item}><span className={styles.skeleton} /></div>
          ))}
        </aside>
        <div className={styles.content}>
          <div className={styles.header}><span className={`${styles.skeleton} ${styles.skeletonTitle}`} /></div>
          <div className={styles.kpis}>
            {[0, 1, 2, 3].map((item) => (
              <div className={`${styles.kpi} ${styles.panel}`} key={item}>
                <span className={styles.skeleton} />
                <span className={`${styles.skeleton} ${styles.skeletonValue}`} />
              </div>
            ))}
          </div>
          <div className={styles.overview}>
            {[0, 1].map((panel) => (
              <div className={styles.panel} key={panel}>
                <div className={styles.panelHeader}><span className={styles.skeleton} /></div>
                {[0, 1, 2].map((row) => (
                  <div className={styles.skeletonRow} key={row}><span className={styles.skeleton} /></div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
