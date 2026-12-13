import type { Metadata } from 'next';
import Link from 'next/link';
import { ChatDots, ExclamationCircleFill, ExclamationTriangle, EyeSlash, GeoAltFill, PeopleFill, ShieldCheck } from 'react-bootstrap-icons';

export const metadata: Metadata = { title: 'Safety and privacy | Manoa Carpool' };

const green = '#103c30';

const tips = [
  { icon: PeopleFill, title: 'UH students only', text: 'Every account uses a @hawaii.edu email. Check the driver’s name and car on the ride page before you get in.' },
  { icon: ShieldCheck, title: 'Use the pickup code', text: 'When a driver accepts you, the ride page shows you a 4-digit code. The driver checks it at pickup, so both of you know it’s the right person.' },
  { icon: GeoAltFill, title: 'Meet in public', text: 'Pick public spots: campus parking structures, bus stops, shopping-center lots. Never share or meet at a home address.' },
  { icon: ShieldCheck, title: 'Gas contributions', text: 'If you choose to chip in for gas, agree on the amount directly with the driver. Payments happen outside the app, e.g. Venmo or cash.' },
  { icon: ChatDots, title: 'Keep it in the ride chat', text: 'Plan the pickup in the ride chat on the ride page. You don’t have to share your phone number.' },
  { icon: ExclamationTriangle, title: 'Report problems', text: 'After a ride, use Report on My Rides for no-shows, unsafe driving, or anything that made you uncomfortable. An admin reviews every report.' },
  { icon: EyeSlash, title: 'Trust your gut', text: 'If something feels off, don’t get in. Cancel the seat on My Rides. In an emergency call 911; on campus, Campus Security is (808) 956-6911.' },
];

/** Safety and privacy (#160): how to ride safely and what we store. */
export default function SafetyPage() {
  return (
    <main className="py-4 py-md-5" style={{ background: '#faf8f3' }}>
      <div className="container" style={{ maxWidth: 880 }}>
        <h1 className="fw-bold" style={{ color: green }}>Safety and privacy</h1>
        {/* the emergency numbers come first, before any tips (#229) */}
        <div
          role="note"
          aria-label="Emergency numbers"
          className="d-flex align-items-start gap-2 my-3 p-3 rounded-4"
          style={{ background: '#fbe9ec', border: '1px solid #f1c7cf', color: '#9b2335' }}
        >
          <ExclamationCircleFill aria-hidden="true" className="flex-shrink-0 mt-1" />
          <p className="mb-0">
            <strong>In danger right now?</strong>{' '}
            Call <a href="tel:911" className="fw-bold" style={{ color: 'inherit' }}>911</a>
            {' '}· Campus Security{' '}
            <a href="tel:+18089566911" className="fw-bold" style={{ color: 'inherit' }}>(808) 956-6911</a>
          </p>
        </div>
        <p className="lead">
          Manoa Carpool is a student project by UH Mānoa students for UH Mānoa students. It helps you share rides; it doesn’t
          employ or screen drivers, so please use these habits every time.
        </p>

        <div className="row g-3 my-2">
          {tips.map(({ icon: Icon, title, text }) => (
            <div className="col-12 col-md-6" key={title}>
              <div className="h-100 p-3 bg-white border rounded-4">
                <h2 className="h6 fw-bold d-flex align-items-center gap-2" style={{ color: green }}>
                  <Icon aria-hidden="true" /> {title}
                </h2>
                <p className="mb-0 small">{text}</p>
              </div>
            </div>
          ))}
        </div>

        <h2 className="h4 fw-bold mt-4" style={{ color: green }}>What we store</h2>
        <ul>
          <li>Your UH email, name, and a hashed password (we never see your password).</li>
          <li>Your home <em>area</em> (like Kaimukī), never your street address.</li>
          <li>Rides you post or join, ride chat messages, ratings (shown only as an average after 5), and reports.</li>
          <li>
            <strong>Live location</strong> only while you have “Share my location” on during a ride, only visible to the driver and
            riders on that ride, and deleted when you stop sharing.
          </li>
        </ul>

        <h2 className="h4 fw-bold mt-4" style={{ color: green }}>Delete your account</h2>
        <p>
          Open an issue titled “Delete my account” on the{' '}
          <a href="https://github.com/manoa-carpool/manoa-carpool/issues" target="_blank" rel="noreferrer">project page</a>{' '}
          (no personal details needed). We’ll confirm with you by UH email, then delete your account and everything tied to it.
        </p>

        <div className="d-flex flex-wrap gap-2 mt-4">
          <Link href="/rides" className="btn btn-success">Find a ride</Link>
          <Link href="/drive" className="btn btn-outline-success">Offer a ride</Link>
        </div>
      </div>
    </main>
  );
}
