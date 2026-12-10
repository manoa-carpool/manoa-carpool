import { prisma } from '@/lib/prisma';
import { currentLeaderboardSemester } from '@/lib/points';
import { SeasonPrizes } from './LeaderboardDialog';
import styles from './leaderboard.module.css';

const formatSemester = (id: string) => {
  const [term, year] = id.split('-');
  return `${term === 'spring' ? 'Spring' : 'Fall'} ${year}`;
};

const formatPlace = (place: number): string => {
  if (place % 100 >= 11 && place % 100 <= 13) {
    return `${place}th`;
  }

  switch (place % 10) {
    case 1:
      return `${place}st`;
    case 2:
      return `${place}nd`;
    case 3:
      return `${place}rd`;
    default:
      return `${place}th`;
  }
};

/**
 * Displays current prizes and saved snapshots of past winners.
 */
export default async function SemesterAwards() {
  const semester = currentLeaderboardSemester();

  const [prizes, winners] = await Promise.all([
    prisma.semesterPrize.findMany({
      where: { semester: semester.id },
      orderBy: { place: 'asc' },
    }),
    prisma.semesterWinner.findMany({
      where: {
        semester: { not: semester.id },
      },
      orderBy: [
        { semester: 'desc' },
        { place: 'asc' },
      ],
    }),
  ]);

  const groups = winners.reduce<Record<string, typeof winners>>(
    (result, winner) => {
      (result[winner.semester] ??= []).push(winner);
      return result;
    },
    {},
  );

  return (
    <SeasonPrizes>
      <h2 id="season-prizes-title">Season Prizes</h2>

      <section className={styles.awardSection} aria-labelledby="semester-prizes-heading">
        <h3 id="semester-prizes-heading">{semester.label} Prizes</h3>
        {prizes.length === 0 ? (
          <p>No prizes announced for this semester yet.</p>
        ) : (
          <ol className={styles.awardList}>
            {prizes.map((prize) => (
              <li key={prize.id}>
                <strong className={styles.prizePlace} data-place={prize.place}>{formatPlace(prize.place)}</strong>
                <span>{prize.description}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className={styles.awardSection} aria-labelledby="past-winners-heading">
        <h3 id="past-winners-heading">Past winners</h3>
        {winners.length === 0 ? (
          <p>No past winners have been recorded yet.</p>
        ) : (
          Object.entries(groups).map(([term, semesterWinners]) => (
            <div key={term} className={styles.winnerGroup}>
              <h4>{formatSemester(term)}</h4>
              <ul className={styles.awardList}>
                {semesterWinners.map((winner) => (
                  <li key={winner.id}>
                    <strong className={styles.prizePlace}>{formatPlace(winner.place)}</strong>
                    <span>{winner.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </SeasonPrizes>
  );
}
