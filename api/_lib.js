// Shared helpers for the server functions. Secrets come only from Vercel environment variables:
//   SUPABASE_SECRET_KEY   Supabase secret (server) key
//   RESEND_API_KEY        Resend API key (sending access)
//   STRIPE_SECRET_KEY     Stripe secret key (sk_test_... while testing, sk_live_... when live)
//   STRIPE_WEBHOOK_SECRET Signing secret of the Stripe webhook endpoint (whsec_...)
import crypto from 'node:crypto';

export const SITE_URL = (process.env.SITE_URL || 'https://retromotors.ae').replace(/\/$/, '');
export const SUPABASE_URL = process.env.SUPABASE_URL || 'https://povbruxhkzhszkwgopij.supabase.co';
// Public by design (same key the website uses); only used to check an admin's sign-in.
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_sxl3FjA4AjnSD-dPxNfXNA_AFsc4bn5';
export const ADMIN_EMAIL = process.env.ADMIN_NOTIFY_EMAIL || 'Retromoto.971@gmail.com';
export const EMAIL_FROM = process.env.EMAIL_FROM || 'Retro Moto <noreply@notify.retromotors.ae>';
export const REPLY_TO = process.env.EMAIL_REPLY_TO || 'Retromoto.971@gmail.com';
export const TABLE = { car: 'car_applications', vendor: 'vendor_applications' };
export const REF_RE = /^RM-[CV]-\d{4,8}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
export function env(name) {
  const v = process.env[name];
  if (!v) throw new HttpError(503, `not_configured:${name}`);
  return v;
}
export const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const redirect = (url) => new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store' } });

export function handler(fn) {
  return {
    async fetch(request) {
      try {
        return await fn(request);
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.code }, e.status);
        console.error('Unhandled error', e);
        return json({ error: 'server_error' }, 500);
      }
    },
  };
}

export async function readJson(request) {
  try { return await request.json(); } catch { throw new HttpError(400, 'invalid_json'); }
}

/* ---------- Supabase (server key) ---------- */
async function sb(path, { method = 'GET', body, prefer } = {}) {
  const key = env('SUPABASE_SECRET_KEY');
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${SUPABASE_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) {
    const err = new Error(`Supabase ${r.status}: ${data?.message || text}`);
    err.status = r.status;
    err.data = data;
    throw err;
  }
  return data;
}
export async function getApp(kind, filters) {
  const qs = new URLSearchParams({ select: '*', limit: '1', ...filters });
  const rows = await sb(`/rest/v1/${TABLE[kind]}?${qs}`);
  return rows?.[0] ? { ...rows[0], kind } : null;
}
export async function patchApp(kind, id, patch, extraFilters = {}) {
  const qs = new URLSearchParams({ id: `eq.${id}`, ...extraFilters });
  const rows = await sb(`/rest/v1/${TABLE[kind]}?${qs}`, { method: 'PATCH', body: patch, prefer: 'return=representation' });
  return rows || [];
}
export async function getEvent(id) {
  if (!id) return null;
  const rows = await sb(`/rest/v1/events?${new URLSearchParams({ id: `eq.${id}`, select: '*', limit: '1' })}`);
  return rows?.[0] || null;
}
export const rpc = (name, args) => sb(`/rest/v1/rpc/${name}`, { method: 'POST', body: args });
export async function logEmail(app, template) {
  try {
    await sb('/rest/v1/application_activity', {
      method: 'POST', prefer: 'return=minimal',
      body: { kind: app.kind, application_id: app.id, reference_code: app.reference_code, action: 'email', to_value: template, actor: 'system' },
    });
  } catch (e) { console.error('Could not log email', e.message); }
}
export async function adminFromRequest(request) {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) throw new HttpError(401, 'not_signed_in');
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new HttpError(401, 'not_signed_in');
  const user = await r.json();
  const email = String(user?.email || '').toLowerCase();
  if (!email) throw new HttpError(401, 'not_signed_in');
  const rows = await sb(`/rest/v1/admin_users?${new URLSearchParams({ email: `eq.${email}`, select: 'email' })}`);
  if (!rows?.length) throw new HttpError(403, 'not_admin');
  return email;
}

/* ---------- Resend ---------- */
export async function sendEmail({ to, subject, html, text, idempotencyKey }) {
  const key = env('RESEND_API_KEY');
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey.slice(0, 256);
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers,
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], reply_to: REPLY_TO, subject, html, text }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Resend ${r.status}: ${data?.message || data?.name || 'error'}`);
  return data.id;
}

/* ---------- Stripe ---------- */
export async function stripe(path, { method = 'GET', params, idempotencyKey } = {}) {
  const key = env('STRIPE_SECRET_KEY');
  const headers = { Authorization: `Bearer ${key}` };
  let body;
  if (params) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)])).toString();
  }
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const r = await fetch(`https://api.stripe.com/v1${path}`, { method, headers, body });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(`Stripe ${r.status}: ${data?.error?.message || 'error'}`);
    err.status = r.status;
    throw err;
  }
  return data;
}

// Checks the Stripe-Signature header against the raw request body (HMAC-SHA256).
export function verifyStripeSignature(payload, header, secret, toleranceSeconds = 300, now = Date.now()) {
  if (!header || !secret) return false;
  let timestamp = null;
  const signatures = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === 't') timestamp = v;
    else if (k === 'v1') signatures.push(v);
  }
  if (!timestamp || !/^\d+$/.test(timestamp) || !signatures.length) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > toleranceSeconds) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`, 'utf8').digest('hex');
  const exp = Buffer.from(expected, 'utf8');
  return signatures.some((s) => {
    const got = Buffer.from(s, 'utf8');
    return got.length === exp.length && crypto.timingSafeEqual(got, exp);
  });
}

export const payUrl = (app) => `${SITE_URL}/api/pay?ref=${encodeURIComponent(app.reference_code)}&t=${encodeURIComponent(app.payment_token)}`;
export const kindFromRef = (ref) => (ref[3] === 'C' ? 'car' : 'vendor');
