'use client';

import { unwrap } from '@/lib/actionResult';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircleFill, Flag, GeoAltFill, StarFill } from 'react-bootstrap-icons';
import { confirmRide, rateUser, reportUser } from '@/lib/feedbackActions';
import { currentSpot } from '@/lib/currentSpot';
import { REPORT_REASONS } from '@/lib/reportReasons';
import styles from './my-rides.module.css';

export type FeedbackEntry = {
  requestId: number;
  rideId: number;
  /** The other person on this seat: the driver (for a rider) or one rider (for a driver). */
  otherId: number;
  otherName: string;
  myRole: 'Driver' | 'Rider';
  myConfirmed: boolean;
  otherConfirmed: boolean;
  /** #135: confirmed within 3 miles of the drop-off; only yes/no and miles are stored. */
  myVerified: boolean;
  otherVerified: boolean;
  myMiles: number | null;
  pointsAwarded: boolean;
  rated: boolean;
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Try again.');

/** One person on a past ride: confirm it happened (#134), then rate them (#139) or report a problem (#140). */
function Entry({ entry, showName, ratingOnly }: { entry: FeedbackEntry; showName: boolean; ratingOnly: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [panel, setPanel] = useState<'rate' | 'report' | null>(null);
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  // what this person just did, shown right away without waiting for the page to reload
  const [confirmedNow, setConfirmedNow] = useState(false);
  const [otherConfirmedNow, setOtherConfirmedNow] = useState(false);
  const [ratedNow, setRatedNow] = useState(false);
  const [verifiedNow, setVerifiedNow] = useState(false);
  const myConfirmed = entry.myConfirmed || confirmedNow;
  const otherConfirmed = entry.otherConfirmed || otherConfirmedNow;
  const rated = entry.rated || ratedNow;
  const myVerified = entry.myVerified || verifiedNow;
  const who = entry.myRole === 'Rider' ? 'driver' : 'rider';
  const rateLabel = showName ? `Rate ${entry.otherName}` : `Rate ${who}`;

  const run = <T,>(action: () => Promise<T>, done: string, after?: (result: T) => void) => {
    setError('');
    startTransition(async () => {
      try {
        const result = await action();
        if (done) setMessage(done);
        after?.(result);
        setPanel(null);
        router.refresh();
      } catch (err) {
        setError(errorText(err));
      }
    });
  };

  const bothConfirmed = myConfirmed && otherConfirmed;

  return (
    <div className={styles.feedback} data-testid="ride-feedback">
      {/* who this line is about, with its status notes under the name, so the buttons keep one line */}
      <div className={styles.feedbackWho}>
        {showName && <span className={styles.feedbackName}>{entry.otherName}</span>}
        {!ratingOnly && myConfirmed && myVerified && (
          <span className={styles.feedbackNote} data-testid="location-verified"><GeoAltFill aria-hidden="true" /> Verified by location</span>
        )}
        {!ratingOnly && myConfirmed && !otherConfirmed && (
          <span className={styles.feedbackNote}>Waiting for {entry.otherName} to confirm</span>
        )}
      </div>
      <div className={styles.feedbackActions}>
        {!ratingOnly && !myConfirmed && (
          <button
            type="button"
            className={`btn ${styles.rateButton}`}
            disabled={pending}
            onClick={() => run(async () => {
              // #135: the phone's location now is checked against the drop-off area
              setMessage('Checking your location…');
              return unwrap(await confirmRide(entry.requestId, await currentSpot()));
            }, '', (result) => {
              setConfirmedNow(true);
              if (result.bothConfirmed) setOtherConfirmedNow(true);
              if (result.verified) setVerifiedNow(true);
              setMessage(result.verified ? 'Confirmed at the drop-off. Location verified ✓' : result.reason);
            })}
          >
            {showName ? `Confirm ride with ${entry.otherName}` : 'Confirm ride happened'}
          </button>
        )}
        {!ratingOnly && myConfirmed && !myVerified && !entry.pointsAwarded && (
          <button
            type="button"
            className="btn btn-outline-success btn-sm"
            disabled={pending}
            onClick={() => run(async () => {
              setMessage('Checking your location…');
              return unwrap(await confirmRide(entry.requestId, await currentSpot()));
            }, '', (result) => {
              if (result.verified) setVerifiedNow(true);
              setMessage(result.verified ? 'Location verified ✓' : result.reason);
            })}
          >
            <GeoAltFill aria-hidden="true" /> Verify at drop-off
          </button>
        )}
        {bothConfirmed && !rated && (
          <button
            type="button"
            className={`btn ${styles.rateButton}`}
            aria-expanded={panel === 'rate'}
            aria-label={showName ? rateLabel : undefined}
            onClick={() => setPanel(panel === 'rate' ? null : 'rate')}
          >
            {/* the name is already on this line, so the button just says Rate */}
            {showName ? 'Rate' : rateLabel}
          </button>
        )}
        {bothConfirmed && rated && (
          <span className={styles.feedbackNote}><CheckCircleFill aria-hidden="true" /> Rated</span>
        )}
        {!ratingOnly && (
          <button
            type="button"
            className={styles.reportLink}
            aria-label={showName ? `Report ${entry.otherName}` : undefined}
            aria-expanded={panel === 'report'}
            onClick={() => setPanel(panel === 'report' ? null : 'report')}
          >
            <Flag aria-hidden="true" /> <span className={showName ? styles.reportWord : undefined}>Report</span>
          </button>
        )}
      </div>

      {panel === 'rate' && (
        <form
          className={styles.feedbackForm}
          onSubmit={(event) => {
            event.preventDefault();
            if (!score) { setError('Pick 1 to 5 stars.'); return; }
            run(async () => unwrap(await rateUser({ rideId: entry.rideId, rateeId: entry.otherId, score, comment })), 'Thanks for rating!', () => setRatedNow(true));
          }}
        >
          <fieldset className={styles.stars}>
            <legend>How was the ride with {entry.otherName}?</legend>
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`${value} star${value === 1 ? '' : 's'}`}
                aria-pressed={score === value}
                data-on={value <= score}
                onClick={() => setScore(value)}
              >
                <StarFill aria-hidden="true" />
              </button>
            ))}
          </fieldset>
          <label className={styles.feedbackField}>
            Comment (optional, only admins see it)
            <textarea value={comment} maxLength={500} rows={2} onChange={(event) => setComment(event.target.value)} />
          </label>
          <button type="submit" className={`btn ${styles.rateButton}`} disabled={pending}>Send rating</button>
        </form>
      )}

      {panel === 'report' && (
        <form
          className={styles.feedbackForm}
          onSubmit={(event) => {
            event.preventDefault();
            run(
              async () => unwrap(await reportUser({ reportedUserId: entry.otherId, rideId: entry.rideId, reason, details })),
              'Report sent. An admin will review it.',
            );
          }}
        >
          <label className={styles.feedbackField}>
            What happened?
            <select value={reason} required onChange={(event) => setReason(event.target.value)}>
              <option value="" disabled>Pick a reason</option>
              {REPORT_REASONS.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className={styles.feedbackField}>
            Details {reason === 'Other' ? '' : '(optional)'}
            <textarea value={details} maxLength={500} rows={2} onChange={(event) => setDetails(event.target.value)} />
          </label>
          <button type="submit" className={`btn ${styles.rateButton}`} disabled={pending}>Send report</button>
        </form>
      )}

      <p className={error ? styles.feedbackError : styles.feedbackNote} role="status">{error || message}</p>
    </div>
  );
}

/** Feedback for everyone on one past ride. */
export default function RideFeedback({ entries, ratingOnly = false }: { entries: FeedbackEntry[]; ratingOnly?: boolean }) {
  return (
    <div className={styles.feedbackList}>
      {entries.map((entry) => <Entry key={entry.requestId} entry={entry} showName={ratingOnly || entries.length > 1} ratingOnly={ratingOnly} />)}
    </div>
  );
}
