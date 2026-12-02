import { Col, Container, Row, Table } from 'react-bootstrap';
import AdminRatingsTable from '@/components/AdminRatingsTable';
import AdminReportsTable from '@/components/AdminReportsTable';
import AdminTabs from '@/components/AdminTabs';
import { prisma } from '@/lib/prisma';
import { adminProtectedPage } from '@/lib/page-protection';
import { auth } from '@/lib/auth';

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'Pacific/Honolulu' });
const rideFields = { origin: true, destination: true } as const;
const formatRide = (ride: { origin: string; destination: string }) => `${ride.origin} → ${ride.destination}`;

const AdminPage = async () => {
  const session = await auth();
  adminProtectedPage(
    session as {
      user: { email: string; id: string; name: string };
    } | null,
  );
  const [users, reports, ratings] = await Promise.all([
    prisma.user.findMany({ select: { id: true, email: true, role: true } }),
    prisma.report.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        reporter: { select: { email: true } },
        reportedUser: { select: { email: true } },
        ride: { select: rideFields },
        createdAt: true,
        reason: true,
        details: true,
        status: true,
      },
    }),
    prisma.rating.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
      select: {
        id: true,
        ratee: { select: { email: true } },
        ride: { select: rideFields },
        score: true,
        comment: true,
        createdAt: true,
      },
    }),
  ]);
  const reportRows = reports
    .sort((a, b) => Number(b.status === 'OPEN') - Number(a.status === 'OPEN'))
    .map((report) => ({
      id: report.id,
      reporter: report.reporter.email,
      reportedUser: report.reportedUser.email,
      ride: report.ride && formatRide(report.ride),
      date: dateFormat.format(report.createdAt),
      reason: report.reason,
      details: report.details,
      status: report.status,
    }));
  const ratingRows = ratings.map((rating) => ({
    id: rating.id,
    ratedUser: rating.ratee.email,
    ride: formatRide(rating.ride),
    score: rating.score,
    comment: rating.comment,
    date: dateFormat.format(rating.createdAt),
  }));

  return (
    <main>
      <Container id="admin" fluid className="py-3">
        <Row>
          <Col>
            <AdminTabs
              users={(
                <>
                  <h1>Users</h1>
                  <Table responsive striped bordered hover>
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
                </>
              )}
              reports={<AdminReportsTable reports={reportRows} />}
              ratings={<AdminRatingsTable ratings={ratingRows} />}
            />
          </Col>
        </Row>
      </Container>
    </main>
  );
};

export default AdminPage;
