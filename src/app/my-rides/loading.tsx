import styles from './my-rides.module.css';

const RideSkeleton = () => (
  <div className={styles.rideRow}>
    <div className={styles.departure}>
      <div className={`${styles.skeletonBar} ${styles.skeletonIdentity}`} />
      <div className={`${styles.skeletonBar} ${styles.skeletonShort}`} />
    </div>
    <div className={styles.rideBody}>
      <div className={`${styles.skeletonBar} ${styles.skeletonHeading}`} />
      <div className={styles.rideMeta}>
        <div className={`${styles.skeletonBar} ${styles.skeletonShort}`} />
      </div>
      <div className={styles.detailsLink}>
        <div className={styles.skeletonBar} />
      </div>
    </div>
    <div className={styles.actions}>
      <div className={`${styles.skeletonBar} ${styles.skeletonAction}`} />
    </div>
  </div>
);

const MyRidesLoading = () => (
  <main className={styles.page}>
    <span role="status" className="visually-hidden">Loading My Rides</span>
    <div className={`${styles.container} ${styles.layout}`} aria-hidden="true">
      <div className={styles.passShell}>
        <div className={styles.pass}>
          <div className={styles.passTop}>
            <div className={`${styles.skeletonBar} ${styles.skeletonHeading}`} />
          </div>
          <div className={styles.passIdentity}>
            <div className={styles.avatar} />
            <div>
              <div className={`${styles.skeletonBar} ${styles.skeletonIdentity}`} />
              <div className={styles.skeletonBar} />
            </div>
          </div>
          <div className={styles.passFacts}>
            <div className={`${styles.skeletonBar} ${styles.skeletonShort}`} />
            <div className={`${styles.skeletonBar} ${styles.skeletonShort}`} />
          </div>
          <div className={styles.passStub}>
            <div className={styles.passStats}>
              {[0, 1, 2].map((index) => (
                <div key={index}>
                  <div className={styles.skeletonBar} />
                  <div className={`${styles.skeletonBar} ${styles.skeletonIdentity}`} />
                </div>
              ))}
            </div>
            <div className={`${styles.skeletonBar} ${styles.skeletonEdit}`} />
          </div>
        </div>
      </div>
      <div className={styles.board}>
        {[2, 1].map((rowCount) => (
          <div key={rowCount} className={styles.card}>
            <div className={styles.boardTitle}>
              <div className={`${styles.skeletonBar} ${styles.skeletonHeading}`} />
            </div>
            {Array.from({ length: rowCount }, (_, index) => <RideSkeleton key={index} />)}
          </div>
        ))}
      </div>
    </div>
  </main>
);

export default MyRidesLoading;
