import { Card, Table } from 'react-bootstrap';
import type { AreaLeaderboardEntry } from '@/lib/points';

const AreaRankings = ({ rows }: { rows: AreaLeaderboardEntry[] }) => (
  <Card className="shadow-sm">
    <Card.Body className="p-2 p-md-4">
      {rows.length === 0 ? (
        <p className="text-center text-muted mb-0 py-3">No areas earned points in this period.</p>
      ) : (
        <Table responsive hover className="align-middle mb-0" aria-label="Area rankings">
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
                  <td>{area.points}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Card.Body>
  </Card>
);

export default AreaRankings;
