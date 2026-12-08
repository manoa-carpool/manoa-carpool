import { Col, Container, Row, Table } from 'react-bootstrap';
import { prisma } from '@/lib/prisma';
import { adminProtectedPage } from '@/lib/page-protection';
import { auth } from '@/lib/auth';
import { currentLeaderboardSemester } from '@/lib/points';
import { saveSemesterPrize, saveSemesterWinner } from './prizeActions';

/** Admin page: manages users, semester prizes, and past winners. */
const AdminPage = async () => {
  const session = await auth();

  adminProtectedPage(
    session as {
      user: { email: string; id: string; name: string };
    } | null,
  );

  const [users, prizes, winners] = await Promise.all([
    prisma.user.findMany({}),
    prisma.semesterPrize.findMany({
      orderBy: [{ semester: 'desc' }, { place: 'asc' }],
    }),
    prisma.semesterWinner.findMany({
      orderBy: [{ semester: 'desc' }, { place: 'asc' }],
    }),
  ]);

  const currentSemester = currentLeaderboardSemester().id;

  return (
    <main>
      <Container id="admin" fluid className="py-3">
        <Row>
          <Col>
            <h1>Users</h1>

            <Table striped bordered hover>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.email}</td>
                    <td>{user.role}</td>
                  </tr>
                ))}
              </tbody>
            </Table>

            {/* Semester prizes */}
            <section
              aria-labelledby="prize-admin-heading"
              className="mt-4"
            >
              <h2 id="prize-admin-heading">Semester prizes</h2>

              <p className="text-muted">
                Adding the same semester and place updates the existing prize.
              </p>

              <form action={saveSemesterPrize} className="mb-3">
                <Row className="g-2">
                  <Col md={3}>
                    <label htmlFor="prizeSemester" className="form-label">
                      Semester
                    </label>
                    <input
                      id="prizeSemester"
                      className="form-control"
                      name="semester"
                      defaultValue={currentSemester}
                      pattern="(spring|fall)-20[0-9]{2}"
                      required
                    />
                  </Col>

                  <Col md={2}>
                    <label htmlFor="prizePlace" className="form-label">
                      Place
                    </label>
                    <input
                      id="prizePlace"
                      className="form-control"
                      type="number"
                      name="place"
                      min={1}
                      max={100}
                      defaultValue={1}
                      required
                    />
                  </Col>

                  <Col md={5}>
                    <label htmlFor="prizeDescription" className="form-label">
                      Prize description
                    </label>
                    <input
                      id="prizeDescription"
                      className="form-control"
                      name="description"
                      maxLength={500}
                      required
                    />
                  </Col>

                  <Col md={2} className="d-flex align-items-end">
                    <button type="submit" className="btn btn-success">
                      Save prize
                    </button>
                  </Col>
                </Row>
              </form>

              {prizes.length > 0 && (
                <ul>
                  {prizes.map((prize) => (
                    <li key={prize.id}>
                      {prize.semester}, place {prize.place}: {prize.description}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Past winners */}
            <section
              aria-labelledby="winner-admin-heading"
              className="mt-4"
            >
              <h2 id="winner-admin-heading">Record a past winner</h2>

              <p className="text-muted">
                Use this to record winners from previous semesters.
                These names stay the same when rankings change.
              </p>

              <form action={saveSemesterWinner} className="mb-3">
                <Row className="g-2">
                  <Col md={3}>
                    <label htmlFor="winnerSemester" className="form-label">
                      Semester
                    </label>
                    <input
                      id="winnerSemester"
                      className="form-control"
                      name="semester"
                      placeholder="spring-2026"
                      pattern="(spring|fall)-20[0-9]{2}"
                      required
                    />
                  </Col>

                  <Col md={2}>
                    <label htmlFor="winnerPlace" className="form-label">
                      Place
                    </label>
                    <input
                      id="winnerPlace"
                      className="form-control"
                      name="place"
                      type="number"
                      min={1}
                      max={100}
                      defaultValue={1}
                      required
                    />
                  </Col>

                  <Col md={5}>
                    <label htmlFor="winnerName" className="form-label">
                      Winner name
                    </label>
                    <input
                      id="winnerName"
                      className="form-control"
                      name="name"
                      maxLength={100}
                      required
                    />
                  </Col>

                  <Col md={2} className="d-flex align-items-end">
                    <button type="submit" className="btn btn-success">
                      Save winner
                    </button>
                  </Col>
                </Row>
              </form>

              {winners.length > 0 && (
                <ul>
                  {winners.map((winner) => (
                    <li key={winner.id}>
                      {winner.semester}, place {winner.place}: {winner.name}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </Col>
        </Row>
      </Container>
    </main>
  );
};

export default AdminPage;