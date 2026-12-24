// POST /api/notify-submitted  { kind, reference }
// Called by the website right after a successful application. Sends the "application received"
// email to the applicant and a "new application" email to the team, once per application.
import { handler, json, HttpError, readJson, getApp, patchApp, getEvent, sendEmail, logEmail, ADMIN_EMAIL, REF_RE } from './_lib.js';
import { applicantEmail, adminEmail } from './_emails.js';

export default handler(async (request) => {
  if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
  const { kind, reference } = await readJson(request);
  if (!['car', 'vendor'].includes(kind) || !REF_RE.test(String(reference || ''))) throw new HttpError(400, 'invalid_request');
  if ((kind === 'car') !== reference.startsWith('RM-C-')) throw new HttpError(400, 'invalid_request');

  const app = await getApp(kind, { reference_code: `eq.${reference}` });
  if (!app) throw new HttpError(404, 'not_found');
  if (app.submitted_email_at) return json({ sent: false, reason: 'already_sent' });
  if (Date.now() - new Date(app.created_at).getTime() > 6 * 3600 * 1000) return json({ sent: false, reason: 'too_old' });

  // Claim the send so two calls can't both send it.
  const claimed = await patchApp(kind, app.id, { submitted_email_at: new Date().toISOString() }, { submitted_email_at: 'is.null' });
  if (!claimed.length) return json({ sent: false, reason: 'already_sent' });

  const event = await getEvent(app.event_id);
  try {
    const mail = applicantEmail('received', { app, event });
    await sendEmail({ to: app.email, ...mail, idempotencyKey: `received-${app.reference_code}` });
    await logEmail(app, 'received');
  } catch (e) {
    await patchApp(kind, app.id, { submitted_email_at: null }).catch(() => {});
    console.error('Applicant email failed', e.message);
    throw new HttpError(502, 'email_failed');
  }
  try {
    const team = adminEmail('new', { app, event });
    await sendEmail({ to: ADMIN_EMAIL, ...team, idempotencyKey: `admin-new-${app.reference_code}` });
  } catch (e) {
    console.error('Team email failed', e.message);
  }
  return json({ sent: true });
});
