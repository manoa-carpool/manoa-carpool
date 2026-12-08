import { Col, Container, Form, Row, Table, Button } from 'react-bootstrap';
import { prisma } from '@/lib/prisma';
import { adminProtectedPage } from '@/lib/page-protection';
import { auth } from '@/lib/auth';
import { currentLeaderboardSemester } from '@/lib/points';
import { saveSemesterPrize, saveSemesterWinner } from './prizeActions';

/** Admin page: lists every user. Reports and moderation get added here later. */
const AdminPage = async () => {
  const session = await auth();
  adminProtectedPage(
    session as {
      user: { email: string; id: string; name: string };
    } | null,
  );
  const [users, prizes, winners] = await Promise.all([
    prisma.user.findMany({}),
    prisma.semesterPrize.findMany({ orderBy: [{ semester: 'desc' }, { place: 'asc' }] }),
    prisma.semesterWinner.findMany({ orderBy: [{ semester: 'desc' }, { place: 'asc' }] }),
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
            <section aria-labelledby="prize-admin-heading" className="mt-4">
              <h2 id="prize-admin-heading">Semester prizes</h2>
              <p className="text-muted">Adding the same semester and place updates the existing prize.</p>
              <Form action={saveSemesterPrize} className="mb-3">
                <Row className="g-2">
                  <Col md={3}><Form.Group controlId="prizeSemester"><Form.Label>Semester</Form.Label>
                    <Form.Control name="semester" defaultValue={currentSemester} pattern="(spring|fall)-20[0-9]{2}" required />
                  </Form.Group></Col>
                  <Col md={2}><Form.Group controlId="prizePlace"><Form.Label>Place</Form.Label>
                    <Form.Control type="number" name="place" min={1} max={100} defaultValue={1} required />
                  </Form.Group></Col>
                  <Col md={5}><Form.Group controlId="prizeDescription"><Form.Label>Prize description</Form.Label>
                    <Form.Control name="description" maxLength={500} required />
                  </Form.Group></Col>
                  <Col md={2} className="d-flex align-items-end"><Button type="submit">Save prize</Button></Col>
                </Row>
              </Form>
              {prizes.length > 0 && (
                <ul>{prizes.map((prize) => (
                  <li key={prize.id}>{prize.semester}, place {prize.place}: {prize.description}</li>
                ))}</ul>
              )}
            </section>
            <section aria-labelledby="winner-admin-heading" className="mt-4">
              <h2 id="winner-admin-heading">Record a past winner</h2>
              <p className="text-muted">Use this to record winners from previous semesters. These names stay the same when rankings change.</p>
              <Form action={saveSemesterWinner} className="mb-3">
                <Row className="g-2">
                  <Col md={3}><Form.Group controlId="winnerSemester"><Form.Label>Semester</Form.Label>
                    <Form.Control name="semester" placeholder="spring-2026" pattern="(spring|fall)-20[0-9]{2}" required />
                  </Form.Group></Col>
                  <Col md={2}><Form.Group controlId="winnerPlace"><Form.Label>Place</Form.Label>
                    <Form.Control name="place" type="number" min={1} max={100} defaultValue={1} required />
                  </Form.Group></Col>
                  <Col md={5}><Form.Group controlId="winnerName"><Form.Label>Winner name</Form.Label>
                    <Form.Control name="name" maxLength={100} required />
                  </Form.Group></Col>
                  <Col md={2} className="d-flex align-items-end"><Button type="submit">Save winner</Button></Col>
                </Row>
              </Form>
              {winners.length > 0 && (
                <ul>{winners.map((winner) => (
                  <li key={winner.id}>{winner.semester}, place {winner.place}: {winner.name}</li>
                ))}</ul>
              )}
            </section>
          </Col>
        </Row>
      </Container>
    </main>
  );
};

export default AdminPage;
