// POST /api/notify-status  { kind, id, force? }   (Authorization: Bearer <admin sign-in token>)
// Called by the admin page after a status change. Emails the applicant about their new status.
import { handler, json, HttpError, readJson, adminFromRequest, getApp, patchApp, getEvent, sendEmail, logEmail, payUrl, UUID_RE } from './_lib.js';
import { applicantEmail, STATUS_EMAIL } from './_emails.js';

export default handler(async (request) => {
  if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
  await adminFromRequest(request);
  const { kind, id, force } = await readJson(request);
  if (!['car', 'vendor'].includes(kind) || !UUID_RE.test(String(id || ''))) throw new HttpError(400, 'invalid_request');

  const app = await getApp(kind, { id: `eq.${id}` });
  if (!app) throw new HttpError(404, 'not_found');
  const type = STATUS_EMAIL[app.status];
  if (!type) return json({ sent: false, reason: 'no_email_for_status' });
  if (!force && app.notified_status === app.status) return json({ sent: false, reason: 'already_sent' });
  if ((type === 'approved' || type === 'payment_failed') && !(Number(app.fee_amount) > 0)) return json({ sent: false, reason: 'fee_missing' });

  const event = await getEvent(app.event_id);
  const mail = applicantEmail(type, { app, event, payLink: payUrl(app) });
  const key = force ? `${type}-${app.reference_code}-resend-${Date.now()}` : `${type}-${app.reference_code}-${app.updated_at}`;
  try {
    await sendEmail({ to: app.email, ...mail, idempotencyKey: key });
  } catch (e) {
    console.error('Status email failed', e.message);
    throw new HttpError(502, 'email_failed');
  }
  await patchApp(kind, app.id, { notified_status: app.status });
  await logEmail(app, type);
  return json({ sent: true, type });
});
