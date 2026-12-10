// Displays a driver or rider rating summary for issue #162.
import { StarFill } from 'react-bootstrap-icons';
import type { RatingSummary } from '@/lib/ratings';

type RatingBadgeProps = {
  rating?: RatingSummary;
  className?: string;
};

export default function RatingBadge({ rating, className }: RatingBadgeProps) {
  const classes = `small text-nowrap${className ? ` ${className}` : ''}`;

  if (!rating || rating.average === null) {
    const label = 'New: fewer than 5 ratings';
    return (
      <span className={classes} data-testid="rating-badge" role="img" aria-label={label} title={label}>
        New
      </span>
    );
  }

  const average = rating.average.toFixed(1);
  return (
    <span
      className={classes}
      data-testid="rating-badge"
      role="img"
      aria-label={`Rated ${average} out of 5 from ${rating.count} ratings`}
    >
      <StarFill className="text-warning me-1" aria-hidden="true" />
      {average}
      <span className="text-muted">{` (${rating.count})`}</span>
    </span>
  );
}
