import styles from './leaderboard.module.css';

export default function LoadingLeaderboard() {
  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <span className={styles.srOnly} role="status">Loading leaderboard</span>
        <div aria-hidden="true">
          <div className={styles.toolbar}>
            <div className={styles.titleRow}>
              <span className={`${styles.loadingBar} ${styles.loadingTitle}`} />
              <span className={styles.loadingBar} />
            </div>
            <div className={styles.filters}>
              <span className={styles.loadingBar} />
              <span className={styles.loadingBar} />
            </div>
          </div>
          <div className={styles.sort}>
            {[1, 2, 3].map((item) => <span key={item} className={styles.loadingBar} />)}
          </div>
          <div className={`${styles.stage} ${styles.loadingStage}`}>
            <div className={styles.podium}>
              {[1, 2, 3].map((place) => (
                <div key={place} className={styles.spot} data-place={place}>
                  <span className={styles.loadingAvatar} />
                  <span className={styles.loadingBar} />
                  <span className={styles.block} />
                </div>
              ))}
            </div>
          </div>
          <div className={styles.standings}>
            {[1, 2, 3].map((item) => <div key={item} className={styles.loadingRow} />)}
          </div>
        </div>
      </div>
    </main>
  );
}
