import styles from './rides.module.css';

const FindRideLoading = () => (
  <main className={styles.page}>
    <p role="status" className="visually-hidden">Loading rides</p>
    <div className={styles.container} aria-hidden="true">
      <header className={styles.header}>
        <h1>Find a Ride</h1>
      </header>
      <div className={styles.filters}>
        {['start', 'destination', 'date', 'seats'].map((field, index) => (
          <div
            key={field}
            className={index < 2 ? `${styles.field} ${styles.locationField}` : styles.field}
          >
            <span className={`${styles.skeleton} ${styles.skeletonLabel}`} />
            <span className={`${styles.skeleton} ${styles.skeletonControl}`} />
          </div>
        ))}
        <span className={`${styles.searchButton} ${styles.skeleton} ${styles.skeletonControl}`} />
      </div>
      <div className={styles.layout}>
        <div className={styles.board}>
          <div className={styles.boardHeader}>
            <h2>Available Rides</h2>
          </div>
          {[1, 2, 3].map((row) => (
            <div key={row} className={`${styles.ride} ${styles.skeletonRow}`}>
              <div className={styles.skeletonTime}>
                <span className={`${styles.skeleton} ${styles.skeletonClock}`} />
                <span className={`${styles.skeleton} ${styles.skeletonLabel}`} />
              </div>
              <div className={styles.skeletonRoute}>
                <span className={`${styles.skeleton} ${styles.skeletonPlace}`} />
                <span className={`${styles.skeleton} ${styles.skeletonLabel}`} />
              </div>
              <span className={`${styles.skeleton} ${styles.skeletonLabel} ${styles.skeletonSeats}`} />
              <span className={`${styles.skeleton} ${styles.skeletonControl} ${styles.skeletonAction}`} />
            </div>
          ))}
        </div>
        <div className={styles.map}>
          <h2>UH Mānoa area</h2>
          <div className={styles.skeletonMap} />
        </div>
      </div>
    </div>
  </main>
);

export default FindRideLoading;
