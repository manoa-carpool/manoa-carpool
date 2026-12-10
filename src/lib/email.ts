// Email alerts (#174) through Brevo's transactional API. In-app alerts (#219) only work while the
// app is open; these reach people when it's closed. Without BREVO_API_KEY (local dev, CI) nothing
// is sent, so tests never email anyone.
import { prisma } from './prisma';

/** Notification kinds worth an email (not chat: that's too chatty for an inbox). */
export const EMAIL_KINDS = [
  'seat-requested', 'accepted', 'declined', 'ride-cancelled', 'rider-cancelled',
  'trip-started', 'dropoff-changed', 'ride-complete',
];

const SITE = process.env.AUTH_URL || 'https://manoacarpool.vercel.app';
const MAX_AGE_MS = 10 * 60 * 1000;

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function html(text: string, href: string) {
  const link = `${SITE}${href}`;
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:auto;padding:20px;color:#1d2420">
  <p style="margin:0 0 12px;color:#197653;font-weight:700;letter-spacing:.08em;font-size:12px">MANOA CARPOOL</p>
  <p style="font-size:17px;line-height:1.45;margin:0 0 18px">${escape(text)}</p>
  <a href="${link}" style="display:inline-block;background:#103c30;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700">Open in Manoa Carpool</a>
  <p style="color:#68717a;font-size:12px;margin-top:24px">You get these because you're on a ride in Manoa Carpool, a UH Mānoa student project.</p>
</div>`;
}

async function send(to: string, name: string, text: string, href: string): Promise<boolean> {
  const key = process.env.BREVO_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: process.env.EMAIL_FROM_NAME || 'Manoa Carpool', email: from },
      to: [{ email: to, name: name || undefined }],
      subject: text.length > 70 ? `${text.slice(0, 67)}…` : text,
      htmlContent: html(text, href),
      textContent: `${text}\n\n${SITE}${href}`,
    }),
  });
  return response.ok;
}

/**
 * Emails notifications that haven't been emailed yet (recent ones of the kinds above). Each row is
 * claimed before sending, so two calls at once never email twice. Safe to call often.
 */
export async function flushEmails(): Promise<number> {
  if (!process.env.BREVO_API_KEY || !process.env.EMAIL_FROM) return 0;
  const pending = await prisma.notification.findMany({
    where: { emailedAt: null, kind: { in: EMAIL_KINDS }, createdAt: { gte: new Date(Date.now() - MAX_AGE_MS) } },
    orderBy: { id: 'asc' },
    take: 25,
    select: { id: true, text: true, href: true, user: { select: { email: true, firstName: true } } },
  });
  let sent = 0;
  for (const note of pending) {
    const claimed = await prisma.notification.updateMany({ where: { id: note.id, emailedAt: null }, data: { emailedAt: new Date() } });
    if (!claimed.count) continue;
    try {
      if (await send(note.user.email, note.user.firstName, note.text, note.href)) sent += 1;
    } catch (error) {
      console.error('email failed', error);
    }
  }
  return sent;
}
