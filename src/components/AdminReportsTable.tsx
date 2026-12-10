import { Badge, Table } from 'react-bootstrap';
import AdminReportActions from '@/components/AdminReportActions';

type ReportRow = {
  id: number;
  reporter: string;
  reportedUser: string;
  ride: string | null;
  date: string;
  reason: string;
  details: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
};

const statusBadges = {
  OPEN: { label: 'Open', variant: 'danger' },
  RESOLVED: { label: 'Resolved', variant: 'success' },
  DISMISSED: { label: 'Dismissed', variant: 'secondary' },
};

const AdminReportsTable = ({ reports }: { reports: ReportRow[] }) => {
  if (reports.length === 0) return <p>No reports yet.</p>;

  return (
    <Table responsive striped bordered hover>
      <thead>
        <tr>
          <th scope="col">Reporter</th>
          <th scope="col">Reported user</th>
          <th scope="col">Ride</th>
          <th scope="col">Date</th>
          <th scope="col">Reason</th>
          <th scope="col">Details</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {reports.map((report) => (
          <tr key={report.id}>
            <td>{report.reporter}</td>
            <td>{report.reportedUser}</td>
            <td>{report.ride ?? '—'}</td>
            <td>{report.date}</td>
            <td>{report.reason}</td>
            <td>{report.details || '—'}</td>
            <td>
              <Badge bg={statusBadges[report.status].variant}>{statusBadges[report.status].label}</Badge>
              {report.status === 'OPEN' && <AdminReportActions reportId={report.id} />}
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
};

export default AdminReportsTable;
