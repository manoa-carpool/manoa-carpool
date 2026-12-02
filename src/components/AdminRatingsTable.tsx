import { Table } from 'react-bootstrap';

type RatingRow = {
  id: number;
  ratedUser: string;
  ride: string;
  score: number;
  comment: string;
  date: string;
};

const AdminRatingsTable = ({ ratings }: { ratings: RatingRow[] }) => {
  if (ratings.length === 0) return <p>No ratings yet.</p>;

  return (
    <Table responsive striped bordered hover>
      <thead>
        <tr>
          <th scope="col">Rated user</th>
          <th scope="col">Ride</th>
          <th scope="col">Score</th>
          <th scope="col">Comment</th>
          <th scope="col">Date</th>
        </tr>
      </thead>
      <tbody>
        {ratings.map((rating) => (
          <tr key={rating.id}>
            <td>{rating.ratedUser}</td>
            <td>{rating.ride}</td>
            <td>{rating.score}</td>
            <td>{rating.comment || '—'}</td>
            <td>{rating.date}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
};

export default AdminRatingsTable;
