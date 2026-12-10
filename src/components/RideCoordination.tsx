'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { ChatDots, FlagFill, GeoAltFill, ShieldCheck } from 'react-bootstrap-icons';
import { useRouter } from 'next/navigation';
import { AREAS } from '@/lib/areas';
import { changeDropoff, finishRide } from '@/lib/feedbackActions';
import { unwrap } from '@/lib/actionResult';
import { currentSpot } from '@/lib/currentSpot';
import { confirmPickup, getCoordination, sendRideMessage, setPickupSpot, type Coordination } from '@/lib/rideChatActions';
import { CHAT_MESSAGE_MAX, messageProblem } from '@/lib/textChecks';

const POLL_MS = 4000;
const green = '#103c30';

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'Pacific/Honolulu', hour: 'numeric', minute: '2-digit' });

/**
 * Everything the driver and accepted riders need to meet up (#194, #158):
 * the exact pickup spot, the rider's pickup code (the driver checks it), and a ride chat.
 */
export default function RideCoordination({ rideId }: { rideId: number }) {
  const router = useRouter();
  const [data, setData] = useState<Coordination | null>(null);
  const [finishNote, setFinishNote] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [error, setError] = useState('');
  const [spot, setSpot] = useState('');
  const [editingSpot, setEditingSpot] = useState(false);
  const [message, setMessage] = useState('');
  const [codes, setCodes] = useState<Record<number, string>>({});
  const [codeNote, setCodeNote] = useState<Record<number, string>>({});
  const [pending, startTransition] = useTransition();
  const chatEnd = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      setData(unwrap(await getCoordination(rideId)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the ride chat.');
    }
  }, [rideId]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, POLL_MS);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [load]);

  // keep the newest message in view when one arrives
  useEffect(() => {
    const count = data?.messages.length ?? 0;
    if (count > lastCount.current) chatEnd.current?.scrollIntoView({ block: 'nearest' });
    lastCount.current = count;
  }, [data?.messages.length]);

  const act = (run: () => Promise<void>) => {
    setError('');
    startTransition(async () => {
      try {
        await run();
        await load();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
      }
    });
  };

  if (!data) {
    return error ? <p className="text-danger small">{error}</p> : null;
  }
  const isDriver = data.role === 'Driver';

  return (
    <section className="card border-0 shadow-sm mb-4" aria-labelledby="coordination-heading" data-testid="ride-coordination">
      <div className="card-body p-4">
        <h2 id="coordination-heading" className="h4 fw-bold mb-3" style={{ color: green }}>Meet up</h2>

        {/* #210: finish the ride at the drop-off (checked by location), shown once the ride has left */}
        {data.departed && (!data.over || data.finished) && (
          <div className="p-3 mb-3 rounded-3" style={{ background: '#eef7f0', border: '1px solid #cfe7d6' }} data-testid="finish-ride">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <strong className="d-flex align-items-center gap-2" style={{ color: green }}>
                  <FlagFill aria-hidden="true" /> Arrived at {data.destinationName}?
                </strong>
                <span className="small text-muted">
                  {isDriver ? 'Finish the ride for all your riders. Your phone checks you’re at the drop-off.' : 'Finish your ride. Your phone checks you’re at the drop-off.'}
                </span>
              </div>
              {data.finished ? (
                <span className="badge text-bg-success fs-6">Finished ✓ Location verified</span>
              ) : (
                <button
                  type="button"
                  className="btn btn-success btn-lg"
                  disabled={pending}
                  onClick={() => act(async () => {
                    setFinishNote('Checking your location…');
                    const result = unwrap(await finishRide(rideId, await currentSpot()));
                    setFinishNote(result.verified
                      ? `Finished at ${data.destinationName}. Location verified ✓${result.pointsAwarded ? ` · +${result.pointsAwarded} points` : ''}`
                      : result.reason);
                    router.refresh();
                  })}
                >
                  Finish ride
                </button>
              )}
            </div>
            {finishNote && <p className="small mb-0 mt-2" role="status">{finishNote}</p>}
          </div>
        )}

        {/* #210: the driver can change where the ride ends, even mid-ride */}
        {isDriver && !data.over && (
          <form
            className="d-flex flex-wrap align-items-end gap-2 mb-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!dropoff) return;
              act(async () => { unwrap(await changeDropoff(rideId, dropoff)); setDropoff(''); router.refresh(); });
            }}
          >
            <label className="small fw-semibold" style={{ color: green, flex: '1 1 220px' }}>
              Drop-off: {data.destinationName}
              <select className="form-select mt-1" aria-label="New drop-off" value={dropoff} onChange={(event) => setDropoff(event.target.value)}>
                <option value="">Change drop-off…</option>
                <optgroup label="Campus spots (exact)">
                  {AREAS.filter((area) => area.spot && area.id !== data.origin).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                </optgroup>
                <optgroup label="Neighborhoods">
                  {AREAS.filter((area) => !area.spot && area.id !== data.origin).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                </optgroup>
              </select>
            </label>
            <button type="submit" className="btn btn-outline-success" disabled={pending || !dropoff || dropoff === data.destinationId}>Change</button>
          </form>
        )}

        {/* pickup spot */}
        <div className="mb-3" data-testid="pickup-spot">
          <div className="d-flex align-items-center gap-2 fw-semibold" style={{ color: green }}>
            <GeoAltFill aria-hidden="true" /> Pickup spot
          </div>
          {isDriver && editingSpot ? (
            <form
              className="d-flex flex-wrap gap-2 mt-2"
              onSubmit={(event) => {
                event.preventDefault();
                act(async () => { unwrap(await setPickupSpot(rideId, spot)); setEditingSpot(false); });
              }}
            >
              <input
                aria-label="Pickup spot"
                className="form-control"
                style={{ flex: '1 1 220px' }}
                maxLength={200}
                placeholder="e.g. Kaimukī Safeway parking lot, by the ATM"
                value={spot}
                onChange={(event) => setSpot(event.target.value)}
              />
              <button type="submit" className="btn btn-success" disabled={pending}>Save spot</button>
            </form>
          ) : (
            <p className="mb-0 mt-1">
              {data.pickupSpot || <span className="text-muted">{isDriver ? 'Tell your riders exactly where to meet.' : 'The driver hasn’t set an exact spot yet.'}</span>}
              {isDriver && (
                <button type="button" className="btn btn-link btn-sm" onClick={() => { setSpot(data.pickupSpot); setEditingSpot(true); }}>
                  {data.pickupSpot ? 'Change' : 'Set pickup spot'}
                </button>
              )}
            </p>
          )}
        </div>

        {/* pickup code */}
        <div className="mb-3">
          <div className="d-flex align-items-center gap-2 fw-semibold" style={{ color: green }}>
            <ShieldCheck aria-hidden="true" /> Pickup check
          </div>
          {!isDriver && (
            data.pickedUp ? (
              <p className="mb-0 mt-1">You’re checked in. Have a good ride!</p>
            ) : (
              <p className="mb-0 mt-1">
                Show the driver this code when you get in:{' '}
                <strong className="fs-4 ms-1" style={{ letterSpacing: '0.2em' }} data-testid="my-pickup-code">{data.myCode}</strong>
                <span className="d-block small text-muted">Keep “Share my location” on so the check-in can confirm you’re together.</span>
              </p>
            )
          )}
          {isDriver && data.riders.length === 0 && <p className="text-muted mb-0 mt-1">No accepted riders yet.</p>}
          {isDriver && data.riders.length > 0 && (
            <ul className="list-unstyled mb-0 mt-1">
              {data.riders.map((rider) => (
                <li key={rider.requestId} className="d-flex flex-wrap align-items-center gap-2 py-1" data-testid="pickup-rider">
                  <strong style={{ minWidth: 90 }}>{rider.name}</strong>
                  {rider.pickedUp ? (
                    <span className="badge text-bg-success">
                      Picked up{rider.pickupMiles !== null ? ` · ${rider.pickupMiles < 0.05 ? 'same spot' : `${rider.pickupMiles.toFixed(2)} mi apart`}` : ''}
                    </span>
                  ) : (
                    <form
                      className="d-flex gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        act(async () => {
                          // the driver's location is compared with the rider's live location (#135)
                          const spot = await currentSpot();
                          const result = unwrap(await confirmPickup(rideId, rider.requestId, codes[rider.requestId] ?? '', spot));
                          setCodeNote((notes) => ({
                            ...notes,
                            [rider.requestId]: result.ok ? '' : `Wrong code. ${result.triesLeft} ${result.triesLeft === 1 ? 'try' : 'tries'} left.`,
                          }));
                        });
                      }}
                    >
                      <input
                        aria-label={`Pickup code for ${rider.name}`}
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        maxLength={4}
                        placeholder="0000"
                        className="form-control"
                        style={{ width: 90 }}
                        value={codes[rider.requestId] ?? ''}
                        onChange={(event) => setCodes((all) => ({ ...all, [rider.requestId]: event.target.value.replace(/\D/g, '') }))}
                      />
                      <button type="submit" className="btn btn-outline-success" disabled={pending || rider.triesLeft === 0}>Check in</button>
                    </form>
                  )}
                  {codeNote[rider.requestId] && <span className="small text-danger">{codeNote[rider.requestId]}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* chat */}
        <div>
          <div className="d-flex align-items-center gap-2 fw-semibold mb-2" style={{ color: green }}>
            <ChatDots aria-hidden="true" /> Ride chat
          </div>
          <div
            className="border rounded-3 p-2 mb-2"
            style={{ maxHeight: 260, overflowY: 'auto', background: '#faf8f3' }}
            aria-live="polite"
            data-testid="ride-chat"
          >
            {data.messages.length === 0 && <p className="small text-muted mb-0 p-1">No messages yet. Say hi and confirm the plan.</p>}
            {data.messages.map((item) => (
              <div key={item.id} className={`d-flex mb-1 ${item.mine ? 'justify-content-end' : ''}`}>
                <div
                  className="px-3 py-1 rounded-4"
                  style={{ maxWidth: '80%', background: item.mine ? '#197653' : '#fff', color: item.mine ? '#fff' : '#1d2420', border: item.mine ? 0 : '1px solid #e6e1d6' }}
                >
                  {!item.mine && <span className="d-block fw-semibold" style={{ fontSize: '0.75rem' }}>{item.from}{item.driver ? ' · Driver' : ''}</span>}
                  <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{item.body}</span>
                  <span className="d-block text-end" style={{ fontSize: '0.68rem', opacity: 0.75 }}>{clock(item.at)}</span>
                </div>
              </div>
            ))}
            <div ref={chatEnd} />
          </div>
          <form
            className="d-flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const text = message;
              // the server checks again; this just answers right away (#206)
              const problem = messageProblem(text, { max: CHAT_MESSAGE_MAX, label: 'Messages' });
              if (problem) { setError(problem); return; }
              act(async () => { unwrap(await sendRideMessage(rideId, text)); setMessage(''); });
            }}
          >
            <input
              aria-label="Message"
              className="form-control"
              maxLength={CHAT_MESSAGE_MAX * 2}
              placeholder="Running 5 min late, I’m in a blue Civic…"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
            <button type="submit" className="btn btn-success" disabled={pending || !message.trim()}>Send</button>
          </form>
        </div>
        {error && <p className="text-danger small mt-2 mb-0" role="alert">{error}</p>}
      </div>
    </section>
  );
}
