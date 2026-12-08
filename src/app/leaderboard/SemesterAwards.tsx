import { Card, Col, Container, Row } from 'react-bootstrap';
import { prisma } from '@/lib/prisma';
import { currentLeaderboardSemester } from '@/lib/points';

const formatSemester = (id: string) => {
  const [term, year] = id.split('-');
  return `${term === 'spring' ? 'Spring' : 'Fall'} ${year}`;
};

/** Prize announcements are separate from rankings; past winners are saved snapshots, not recalculated rankings. */
export default async function SemesterAwards() {
  const semester = currentLeaderboardSemester();
  const [prizes, winners] = await Promise.all([
    prisma.semesterPrize.findMany({ where: { semester: semester.id }, orderBy: { place: 'asc' } }),
    prisma.semesterWinner.findMany({ where: { semester: { not: semester.id } }, orderBy: [{ semester: 'desc' }, { place: 'asc' }] }),
  ]);
  const groups = winners.reduce<Record<string, typeof winners>>((result, winner) => {
    (result[winner.semester] ??= []).push(winner);
    return result;
  }, {});
  return (
    <Container className="pt-4">
      <section aria-labelledby="semester-prizes-heading" className="mb-3">
        <h2 id="semester-prizes-heading" className="h4">{semester.label} Prizes</h2>
        {prizes.length === 0 ? (
          <p className="text-muted">No prizes announced for this semester yet.</p>
        ) : (
          <Row className="g-3">
            {prizes.map((prize) => (
              <Col md={4} key={prize.id}>
                <Card className="h-100 shadow-sm"><Card.Body>
                  <Card.Title>{prize.place}{prize.place === 1 ? 'st' : prize.place === 2 ? 'nd' : prize.place === 3 ? 'rd' : 'th'} Place</Card.Title>
                  <Card.Text>{prize.description}</Card.Text>
                </Card.Body></Card>
              </Col>
            ))}
          </Row>
        )}
      </section>
      <section aria-labelledby="past-winners-heading">
        <h2 id="past-winners-heading" className="h4">Past winners</h2>
        {winners.length === 0 ? (
          <p className="text-muted">No past winners have been recorded yet.</p>
        ) : Object.entries(groups).map(([term, semesterWinners]) => (
          <div key={term} className="mb-3">
            <h3 className="h6">{formatSemester(term)}</h3>
            <ol className="mb-0">
              {semesterWinners?.map((winner) => (
                <li key={winner.id}>{winner.place} place: {winner.name}</li>
              ))}
            </ol>
          </div>
        ))}
      </section>
    </Container>
  );
}
