// POST /api/stripe-webhook   (called by Stripe; every request is checked with the signing secret)
// Records payments and updates the application's status automatically, then emails the applicant
// and the team. Safe if Stripe sends the same event more than once.
import { handler, json, env, rpc, getApp, getEvent, patchApp, sendEmail, logEmail, verifyStripeSignature, payUrl, ADMIN_EMAIL, UUID_RE } from './_lib.js';
import { applicantEmail, adminEmail } from './_emails.js';

export default handler(async (request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const secret = env('STRIPE_WEBHOOK_SECRET');
  const payload = await request.text();
  if (!verifyStripeSignature(payload, request.headers.get('stripe-signature'), secret)) {
    return json({ error: 'invalid_signature' }, 400);
  }
  const event = JSON.parse(payload);
  const s = event?.data?.object;
  if (!s || s.object !== 'checkout.session') return json({ received: true, ignored: 'not_a_checkout_session' });
  const kind = s.metadata?.kind;
  const id = s.metadata?.application_id;
  if (!['car', 'vendor'].includes(kind) || !UUID_RE.test(String(id || ''))) return json({ received: true, ignored: 'not_a_retro_moto_payment' });

  let outcome = null;
  if (event.type === 'checkout.session.completed' && s.payment_status === 'paid') outcome = 'paid';
  else if (event.type === 'checkout.session.async_payment_succeeded') outcome = 'paid';
  else if (event.type === 'checkout.session.async_payment_failed') outcome = 'failed';
  if (!outcome) return json({ received: true, ignored: event.type });

  const intent = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id || null;
  const res = await rpc('payment_record', {
    p_kind: kind, p_id: id, p_result: outcome, p_session: s.id, p_intent: intent,
    p_amount: (s.amount_total ?? 0) / 100, p_currency: s.currency || 'aed',
  });
  if (res?.already) return json({ received: true, already: true });

  // Emails are best effort: the payment is already recorded.
  try {
    const app = await getApp(kind, { id: `eq.${id}` });
    const ev = await getEvent(app.event_id);
    const type = outcome === 'paid' ? 'payment_completed' : 'payment_failed';
    const mail = applicantEmail(type, { app, event: ev, payLink: payUrl(app) });
    await sendEmail({ to: app.email, ...mail, idempotencyKey: `${type}-${app.reference_code}-${s.id}` });
    await patchApp(kind, app.id, { notified_status: app.status });
    await logEmail(app, type);
    if (outcome === 'paid') {
      const team = adminEmail('paid', { app, event: ev });
      await sendEmail({ to: ADMIN_EMAIL, ...team, idempotencyKey: `admin-paid-${app.reference_code}-${s.id}` });
    }
  } catch (e) {
    console.error('Payment email failed', e.message);
  }
  return json({ received: true, status: res?.status });
});
