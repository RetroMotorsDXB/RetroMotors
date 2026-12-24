// GET /api/pay?ref=RM-C-1003&t=<payment token>
// The "Pay" button in the approval email. Creates (or reuses) a Stripe Checkout page for the
// application's fee and sends the applicant there. Amounts always come from the database.
import { handler, redirect, getApp, patchApp, getEvent, stripe, SITE_URL, REF_RE, kindFromRef } from './_lib.js';

const result = (state, ref) => redirect(`${SITE_URL}/payment?state=${state}${ref ? `&ref=${encodeURIComponent(ref)}` : ''}`);

export default handler(async (request) => {
  const url = new URL(request.url);
  const ref = url.searchParams.get('ref') || '';
  const token = url.searchParams.get('t') || '';
  if (!REF_RE.test(ref) || !/^[0-9a-f]{64}$/.test(token)) return result('invalid');
  const kind = kindFromRef(ref);
  try {
    const app = await getApp(kind, { reference_code: `eq.${ref}`, payment_token: `eq.${token}` });
    if (!app) return result('invalid');
    if (app.payment_status === 'paid') return result('paid', ref);
    if (!['approved', 'payment_failed'].includes(app.status) || !(Number(app.fee_amount) > 0)) return result('unavailable', ref);
    const amount = Math.round(Number(app.fee_amount) * 100);
    const lang = app.language === 'ar' ? 'ar' : 'en';

    if (app.stripe_session_id) {
      try {
        const s = await stripe(`/checkout/sessions/${encodeURIComponent(app.stripe_session_id)}`);
        if (s.status === 'open' && s.amount_total === amount && s.url) return redirect(s.url);
        if (s.status === 'complete') return result('processing', ref);
      } catch (e) { console.warn('Previous checkout not reusable', e.message); }
    }

    const event = await getEvent(app.event_id);
    const label = kind === 'car' ? 'Car registration' : 'Kiosk / business registration';
    const eventName = event ? (event.title_en || event.title_ar) : 'Retro Moto';
    const s = await stripe('/checkout/sessions', {
      method: 'POST',
      idempotencyKey: `checkout-${app.id}-${amount}-${Math.floor(Date.now() / 60000)}`,
      params: {
        mode: 'payment',
        'line_items[0][quantity]': 1,
        'line_items[0][price_data][currency]': 'aed',
        'line_items[0][price_data][unit_amount]': amount,
        'line_items[0][price_data][product_data][name]': `${eventName} – ${label}`,
        'line_items[0][price_data][product_data][description]': `Reference ${ref}`,
        customer_email: app.email,
        client_reference_id: ref,
        'metadata[kind]': kind,
        'metadata[application_id]': app.id,
        'metadata[reference]': ref,
        'payment_intent_data[description]': `Retro Moto ${ref}`,
        'payment_intent_data[metadata][reference]': ref,
        locale: 'auto',
        success_url: `${SITE_URL}/payment?state=success&ref=${encodeURIComponent(ref)}${lang === 'ar' ? '&lang=ar' : ''}`,
        cancel_url: `${SITE_URL}/payment?state=cancelled&ref=${encodeURIComponent(ref)}${lang === 'ar' ? '&lang=ar' : ''}`,
      },
    });
    await patchApp(kind, app.id, { stripe_session_id: s.id });
    return redirect(s.url);
  } catch (e) {
    console.error('Pay link failed', e.message);
    return result('error', ref);
  }
});
