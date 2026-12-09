import { Col, Container, Row } from 'react-bootstrap';
import { prisma } from '@/lib/prisma';
import { currentLeaderboardSemester } from '@/lib/points';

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
 * Prize announcements are separate from rankings.
 * Past winners are saved snapshots, not recalculated rankings.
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
    <Container className="pt-4">
      {/* Current semester prizes */}
      <section
        aria-labelledby="semester-prizes-heading"
        className="mb-4"
      >
        <h2
          id="semester-prizes-heading"
          className="h4 fw-bold"
        >
          {semester.label} Prizes
        </h2>

        {prizes.length === 0 ? (
          <p className="text-muted">
            No prizes announced for this semester yet.
          </p>
        ) : (
          <Row className="g-3">
            {prizes.map((prize) => (
              <Col md={4} key={prize.id}>
                <div className="card h-100 shadow-sm">
                  <div className="card-body">
                    <h3 className="h5 card-title fw-bold text-success">
                      {formatPlace(prize.place)} Place
                    </h3>

                    <p className="card-text">
                      {prize.description}
                    </p>
                  </div>
                </div>
              </Col>
            ))}
          </Row>
        )}
      </section>

      {/* Past semester winners */}
      <section
        aria-labelledby="past-winners-heading"
        className="mb-4"
      >
        <h2
          id="past-winners-heading"
          className="h4 fw-bold"
        >
          Past winners
        </h2>

        {winners.length === 0 ? (
          <p className="text-muted">
            No past winners have been recorded yet.
          </p>
        ) : (
          Object.entries(groups).map(([term, semesterWinners]) => (
            <div key={term} className="card shadow-sm mb-3">
              <div className="card-body">
                <h3 className="h6 fw-bold text-success">
                  {formatSemester(term)}
                </h3>

                <ul className="list-unstyled mb-0">
                  {semesterWinners.map((winner) => (
                    <li key={winner.id} className="py-1">
                      <strong>
                        {formatPlace(winner.place)} Place:
                      </strong>
                      {' '}
                      {winner.name}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))
        )}
      </section>
    </Container>
  );
}