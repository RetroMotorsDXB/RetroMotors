// Tests for the server functions with Supabase, Resend and Stripe replaced by an in-memory fake.
// Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
process.env.RESEND_API_KEY = 're_test';
process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';

const TOKEN = 'a'.repeat(64);
let db; let calls;
const now = () => new Date().toISOString();
function reset() {
  calls = { resend: [], stripe: [], patches: [], rpc: [], activity: [] };
  db = {
    car_applications: [{
      id: '11111111-1111-4111-8111-111111111111', reference_code: 'RM-C-1003', applicant_name: 'سارة', email: 'sara@example.com', phone: '+971501234567',
      language: 'ar', make: 'GMC', model: 'Sierra', model_year: 2017, status: 'pending', fee_amount: null, payment_status: 'unpaid', payment_token: TOKEN,
      event_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', created_at: now(), updated_at: now(), submitted_email_at: null, notified_status: null, stripe_session_id: null,
      plate_source: 'Sharjah', plate_code: '3', plate_number: '71100',
    }],
    vendor_applications: [{
      id: '22222222-2222-4222-8222-222222222222', reference_code: 'RM-V-1001', applicant_name: 'Omar', email: 'omar@example.com', phone: '+971559998877',
      language: 'en', business_name: 'Karak House', status: 'approved', fee_amount: 250, payment_status: 'unpaid', payment_token: 'b'.repeat(64),
      event_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', created_at: '2026-12-01T10:00:00Z', updated_at: now(), submitted_email_at: null, notified_status: null,
      stripe_session_id: null, kiosk_length_m: 3, kiosk_width_m: 2.5, kiosk_height_m: null,
    }],
    events: [{ id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', title_en: 'Retro Moto at Al Safa Park', title_ar: 'ريترو موتو في حديقة الصفا', venue_en: 'Al Safa Park', venue_ar: 'حديقة الصفا', city_en: 'Dubai', city_ar: 'دبي', starts_at: '2027-01-09T06:00:00Z' }],
    admin_users: [{ email: 'retromoto.971@gmail.com' }],
    sessions: {},
  };
}

function matches(row, params) {
  for (const [k, v] of params) {
    if (['select', 'limit'].includes(k)) continue;
    if (v.startsWith('eq.') && String(row[k]) !== v.slice(3)) return false;
    if (v === 'is.null' && row[k] != null) return false;
  }
  return true;
}
const res = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const method = (init.method || 'GET').toUpperCase();
  const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
  if (url.host === 'api.resend.com') {
    assert.equal(headers.authorization, 'Bearer re_test');
    calls.resend.push({ ...JSON.parse(init.body), idem: headers['idempotency-key'] });
    return res(200, { id: `email_${calls.resend.length}` });
  }
  if (url.host === 'api.stripe.com') {
    assert.equal(headers.authorization, 'Bearer sk_test_x');
    const body = init.body ? Object.fromEntries(new URLSearchParams(init.body)) : null;
    calls.stripe.push({ method, path: url.pathname, body });
    if (method === 'POST' && url.pathname === '/v1/checkout/sessions') {
      const id = `cs_test_${Object.keys(db.sessions).length + 1}`;
      db.sessions[id] = { id, object: 'checkout.session', status: 'open', amount_total: Number(body['line_items[0][price_data][unit_amount]']), url: `https://checkout.stripe.com/c/pay/${id}` };
      return res(200, db.sessions[id]);
    }
    const m = url.pathname.match(/^\/v1\/checkout\/sessions\/(.+)$/);
    if (m) return db.sessions[m[1]] ? res(200, db.sessions[m[1]]) : res(404, { error: { message: 'No such session' } });
    return res(404, { error: { message: 'unknown' } });
  }
  if (url.pathname === '/auth/v1/user') {
    const tok = (headers.authorization || '').replace('Bearer ', '');
    if (tok === 'admin-token') return res(200, { id: 'u1', email: 'Retromoto.971@gmail.com' });
    if (tok === 'other-token') return res(200, { id: 'u2', email: 'someone@example.com' });
    return res(401, { message: 'invalid' });
  }
  assert.equal(headers.apikey, 'sb_secret_test');
  const m = url.pathname.match(/^\/rest\/v1\/(rpc\/)?([a-z_]+)$/);
  if (m[1]) {
    const args = JSON.parse(init.body);
    calls.rpc.push({ name: m[2], args });
    const table = args.p_kind === 'car' ? 'car_applications' : 'vendor_applications';
    const row = db[table].find((r) => r.id === args.p_id);
    if (row.payment_status === 'paid') return res(200, { already: true, status: row.status });
    if (args.p_result === 'paid') Object.assign(row, { payment_status: 'paid', status: 'payment_completed', amount_paid: args.p_amount, paid_at: now() });
    else Object.assign(row, { payment_status: 'failed', status: row.status === 'approved' ? 'payment_failed' : row.status });
    return res(200, { already: false, status: row.status });
  }
  const table = m[2];
  if (table === 'application_activity') { calls.activity.push(JSON.parse(init.body)); return res(201); }
  const rows = db[table].filter((r) => matches(r, url.searchParams));
  if (method === 'GET') return res(200, rows.slice(0, Number(url.searchParams.get('limit') || 1000)));
  if (method === 'PATCH') {
    const patch = JSON.parse(init.body);
    calls.patches.push({ table, patch });
    rows.forEach((r) => Object.assign(r, patch));
    return res(200, rows);
  }
  throw new Error(`Unhandled ${method} ${url}`);
};

const { default: notifySubmitted } = await import('../api/notify-submitted.js');
const { default: notifyStatus } = await import('../api/notify-status.js');
const { default: pay } = await import('../api/pay.js');
const { default: webhook } = await import('../api/stripe-webhook.js');
const { verifyStripeSignature } = await import('../api/_lib.js');

const post = (path, body, headers = {}) => new Request(`https://retromotors.ae${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const sign = (payload, t = Math.floor(Date.now() / 1000), secret = 'whsec_test') => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')}`;
const stripeEvent = (type, session) => JSON.stringify({ id: `evt_${Math.random()}`, type, data: { object: { object: 'checkout.session', ...session } } });

beforeEach(reset);

test('submission emails: applicant in Arabic and the team, only once', async () => {
  let r = await notifySubmitted.fetch(post('/api/notify-submitted', { kind: 'car', reference: 'RM-C-1003' }));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { sent: true });
  assert.equal(calls.resend.length, 2);
  const [applicant, team] = calls.resend;
  assert.deepEqual(applicant.to, ['sara@example.com']);
  assert.match(applicant.subject, /استلمنا طلبك.*RM-C-1003/);
  assert.match(applicant.html, /dir="rtl"/);
  assert.match(applicant.html, /ريترو موتو في حديقة الصفا/);
  assert.equal(applicant.reply_to, 'Retromoto.971@gmail.com');
  assert.match(applicant.from, /notify\.retromotors\.ae/);
  assert.deepEqual(team.to, ['Retromoto.971@gmail.com']);
  assert.match(team.subject, /New car application: GMC Sierra \(2017\) \(RM-C-1003\)/);
  assert.match(team.html, /Sharjah · 3 · 71100/);
  r = await notifySubmitted.fetch(post('/api/notify-submitted', { kind: 'car', reference: 'RM-C-1003' }));
  assert.deepEqual(await r.json(), { sent: false, reason: 'already_sent' });
  assert.equal(calls.resend.length, 2);
  assert.equal(calls.activity[0].action, 'email');
});

test('submission emails: rejects bad input and old applications', async () => {
  assert.equal((await notifySubmitted.fetch(post('/api/notify-submitted', { kind: 'car', reference: 'X' }))).status, 400);
  assert.equal((await notifySubmitted.fetch(post('/api/notify-submitted', { kind: 'car', reference: 'RM-V-1001' }))).status, 400);
  assert.equal((await notifySubmitted.fetch(post('/api/notify-submitted', { kind: 'car', reference: 'RM-C-9999' }))).status, 404);
  const r = await notifySubmitted.fetch(post('/api/notify-submitted', { kind: 'vendor', reference: 'RM-V-1001' }));
  assert.deepEqual(await r.json(), { sent: false, reason: 'too_old' });
  assert.equal(calls.resend.length, 0);
});

test('missing key gives a clear "not configured" answer', async () => {
  const saved = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  const r = await notifySubmitted.fetch(post('/api/notify-submitted', { kind: 'car', reference: 'RM-C-1003' }));
  process.env.RESEND_API_KEY = saved;
  assert.equal(r.status, 502);
  assert.equal(db.car_applications[0].submitted_email_at, null, 'claim is released so it can be retried');
});

test('status emails need an admin sign-in', async () => {
  const body = { kind: 'vendor', id: '22222222-2222-4222-8222-222222222222' };
  assert.equal((await notifyStatus.fetch(post('/api/notify-status', body))).status, 401);
  assert.equal((await notifyStatus.fetch(post('/api/notify-status', body, { authorization: 'Bearer bad' }))).status, 401);
  assert.equal((await notifyStatus.fetch(post('/api/notify-status', body, { authorization: 'Bearer other-token' }))).status, 403);
  assert.equal(calls.resend.length, 0);
});

test('approval email has the fee and a working pay link; not sent twice unless asked', async () => {
  const body = { kind: 'vendor', id: '22222222-2222-4222-8222-222222222222' };
  const auth = { authorization: 'Bearer admin-token' };
  let r = await notifyStatus.fetch(post('/api/notify-status', body, auth));
  assert.deepEqual(await r.json(), { sent: true, type: 'approved' });
  const mail = calls.resend[0];
  assert.match(mail.subject, /Approved – please complete your payment \(RM-V-1001\)/);
  assert.match(mail.html, /Pay AED 250/);
  assert.match(mail.html, new RegExp(`https://retromotors.ae/api/pay\\?ref=RM-V-1001&amp;t=${'b'.repeat(64)}`));
  assert.match(mail.html, /3 m × 2.5 m|Karak House/);
  r = await notifyStatus.fetch(post('/api/notify-status', body, auth));
  assert.deepEqual(await r.json(), { sent: false, reason: 'already_sent' });
  r = await notifyStatus.fetch(post('/api/notify-status', { ...body, force: true }, auth));
  assert.deepEqual(await r.json(), { sent: true, type: 'approved' });
  assert.equal(calls.resend.length, 2);
  db.car_applications[0].status = 'pending';
  r = await notifyStatus.fetch(post('/api/notify-status', { kind: 'car', id: '11111111-1111-4111-8111-111111111111' }, auth));
  assert.deepEqual(await r.json(), { sent: false, reason: 'no_email_for_status' });
});

test('pay link: wrong token, not approved, creates and reuses checkout, already paid', async () => {
  const go = async (q) => { const r = await pay.fetch(new Request(`https://retromotors.ae/api/pay?${q}`)); return { status: r.status, loc: r.headers.get('location') }; };
  assert.match((await go(`ref=RM-V-1001&t=${'c'.repeat(64)}`)).loc, /payment\?state=invalid/);
  assert.match((await go('ref=RM-V-1001&t=short')).loc, /state=invalid/);
  assert.match((await go(`ref=RM-C-1003&t=${TOKEN}`)).loc, /state=unavailable&ref=RM-C-1003/);
  let r = await go(`ref=RM-V-1001&t=${'b'.repeat(64)}`);
  assert.equal(r.status, 303);
  assert.equal(r.loc, 'https://checkout.stripe.com/c/pay/cs_test_1');
  const created = calls.stripe.find((c) => c.method === 'POST').body;
  assert.equal(created['line_items[0][price_data][currency]'], 'aed');
  assert.equal(created['line_items[0][price_data][unit_amount]'], '25000');
  assert.equal(created['metadata[application_id]'], '22222222-2222-4222-8222-222222222222');
  assert.equal(created['metadata[kind]'], 'vendor');
  assert.equal(created.customer_email, 'omar@example.com');
  assert.match(created.success_url, /^https:\/\/retromotors\.ae\/payment\?state=success&ref=RM-V-1001$/);
  r = await go(`ref=RM-V-1001&t=${'b'.repeat(64)}`);
  assert.equal(r.loc, 'https://checkout.stripe.com/c/pay/cs_test_1', 'open checkout is reused');
  assert.equal(calls.stripe.filter((c) => c.method === 'POST').length, 1);
  db.vendor_applications[0].payment_status = 'paid';
  assert.match((await go(`ref=RM-V-1001&t=${'b'.repeat(64)}`)).loc, /state=paid/);
});

test('webhook: rejects bad or old signatures', async () => {
  const payload = stripeEvent('checkout.session.completed', { id: 'cs_x', payment_status: 'paid', amount_total: 25000, currency: 'aed', metadata: { kind: 'vendor', application_id: '22222222-2222-4222-8222-222222222222' } });
  const req = (sig) => new Request('https://retromotors.ae/api/stripe-webhook', { method: 'POST', headers: { 'stripe-signature': sig }, body: payload });
  assert.equal((await webhook.fetch(req('t=1,v1=bad'))).status, 400);
  assert.equal((await webhook.fetch(req(sign(payload, Math.floor(Date.now() / 1000) - 3600)))).status, 400);
  assert.equal((await webhook.fetch(req(sign(payload, undefined, 'whsec_wrong')))).status, 400);
  assert.equal(calls.rpc.length, 0);
});

test('webhook: payment marks the application paid, emails once even if Stripe retries', async () => {
  const payload = stripeEvent('checkout.session.completed', { id: 'cs_test_1', payment_status: 'paid', amount_total: 25000, currency: 'aed', payment_intent: 'pi_1', metadata: { kind: 'vendor', application_id: '22222222-2222-4222-8222-222222222222' } });
  const req = () => new Request('https://retromotors.ae/api/stripe-webhook', { method: 'POST', headers: { 'stripe-signature': sign(payload) }, body: payload });
  let r = await webhook.fetch(req());
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { received: true, status: 'payment_completed' });
  assert.deepEqual(calls.rpc[0].args, { p_kind: 'vendor', p_id: '22222222-2222-4222-8222-222222222222', p_result: 'paid', p_session: 'cs_test_1', p_intent: 'pi_1', p_amount: 250, p_currency: 'aed' });
  assert.equal(db.vendor_applications[0].status, 'payment_completed');
  assert.equal(calls.resend.length, 2);
  assert.match(calls.resend[0].subject, /Payment received – thank you \(RM-V-1001\)/);
  assert.match(calls.resend[0].html, /AED 250/);
  assert.match(calls.resend[1].subject, /Payment received: RM-V-1001 – AED 250/);
  r = await webhook.fetch(req());
  assert.deepEqual(await r.json(), { received: true, already: true });
  assert.equal(calls.resend.length, 2);
});

test('webhook: failed async payment and unrelated events', async () => {
  const failed = stripeEvent('checkout.session.async_payment_failed', { id: 'cs_f', payment_status: 'unpaid', amount_total: 25000, currency: 'aed', metadata: { kind: 'vendor', application_id: '22222222-2222-4222-8222-222222222222' } });
  let r = await webhook.fetch(new Request('https://retromotors.ae/api/stripe-webhook', { method: 'POST', headers: { 'stripe-signature': sign(failed) }, body: failed }));
  assert.equal((await r.json()).status, 'payment_failed');
  assert.match(calls.resend[0].subject, /didn’t go through/);
  assert.match(calls.resend[0].html, /api\/pay\?ref=RM-V-1001/);
  const unpaid = stripeEvent('checkout.session.completed', { id: 'cs_u', payment_status: 'unpaid', metadata: { kind: 'vendor', application_id: '22222222-2222-4222-8222-222222222222' } });
  r = await webhook.fetch(new Request('https://retromotors.ae/api/stripe-webhook', { method: 'POST', headers: { 'stripe-signature': sign(unpaid) }, body: unpaid }));
  assert.equal((await r.json()).ignored, 'checkout.session.completed');
  const other = stripeEvent('checkout.session.completed', { id: 'cs_o', payment_status: 'paid', metadata: {} });
  r = await webhook.fetch(new Request('https://retromotors.ae/api/stripe-webhook', { method: 'POST', headers: { 'stripe-signature': sign(other) }, body: other }));
  assert.equal((await r.json()).ignored, 'not_a_retro_moto_payment');
  assert.equal(calls.rpc.length, 1);
});

test('signature check handles several v1 values', () => {
  const p = '{"a":1}';
  const t = Math.floor(Date.now() / 1000);
  const good = crypto.createHmac('sha256', 'whsec_test').update(`${t}.${p}`).digest('hex');
  assert.equal(verifyStripeSignature(p, `t=${t},v1=deadbeef,v1=${good}`, 'whsec_test'), true);
  assert.equal(verifyStripeSignature(p, `t=${t},v0=${good}`, 'whsec_test'), false);
  assert.equal(verifyStripeSignature(p, '', 'whsec_test'), false);
});
