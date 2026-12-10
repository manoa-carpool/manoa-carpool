import type { AreaLeaderboardEntry } from '@/lib/points';
import styles from './leaderboard.module.css';

const AreaRankings = ({ rows }: { rows: AreaLeaderboardEntry[] }) => (
  rows.length === 0 ? (
    <p className={styles.empty}>No areas earned points in this period.</p>
  ) : (
    <table className={`${styles.rankTable} ${styles.areaTable}`} aria-label="Area rankings">
      <thead>
        <tr>
          <th scope="col">Rank</th>
          <th scope="col">Area</th>
          <th scope="col">Drivers</th>
          <th scope="col" aria-sort="descending">Points</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((area, index) => {
          const firstIndex = rows.findIndex(({ points }) => points === area.points);
          const tied = firstIndex !== index || rows[index + 1]?.points === area.points;
          return (
            <tr key={area.areaId}>
              <td>{tied ? `T-${firstIndex + 1}` : firstIndex + 1}</td>
              <th scope="row">{area.name}</th>
              <td>{area.drivers}</td>
              <td className={styles.activeMetric}>{area.points}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  )
);

export default AreaRankings;
