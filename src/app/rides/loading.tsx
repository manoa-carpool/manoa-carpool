import styles from './find.module.css';

const FindRideLoading = () => (
  <main className={styles.page}>
    <p role="status" className="visually-hidden">Loading rides</p>
    <div className={styles.askLayout} aria-hidden="true">
      <div className={styles.mapPane}><div className={`${styles.skeleton}`} style={{ height: '100%', borderRadius: 0 }} /></div>
      <div className={styles.sheet}>
        <h1 className={styles.title}>Find a Ride</h1>
        <span className={styles.skeleton} style={{ height: 52 }} />
        <span className={styles.skeleton} style={{ height: 52 }} />
        <span className={styles.skeleton} style={{ height: 38, width: '70%' }} />
        <span className={styles.skeleton} style={{ height: 52 }} />
      </div>
    </div>
  </main>
);

export default FindRideLoading;
