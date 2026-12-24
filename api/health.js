// GET /api/health   Reports which server keys are set and whether they work. Never shows a key.
import { handler, json, SUPABASE_URL } from './_lib.js';

async function ok(promise) {
  try { const r = await promise; return r.ok; } catch { return false; }
}

export default handler(async () => {
  const sb = process.env.SUPABASE_SECRET_KEY;
  const st = process.env.STRIPE_SECRET_KEY;
  const wh = process.env.STRIPE_WEBHOOK_SECRET;
  const rs = process.env.RESEND_API_KEY;
  const [supabase, stripe] = await Promise.all([
    sb ? ok(fetch(`${SUPABASE_URL}/rest/v1/admin_users?select=email&limit=1`, { headers: { apikey: sb, Authorization: `Bearer ${sb}` } })) : false,
    st ? ok(fetch('https://api.stripe.com/v1/checkout/sessions?limit=1', { headers: { Authorization: `Bearer ${st}` } })) : false,
  ]);
  return json({
    supabase_secret_key: sb ? (supabase ? 'ok' : 'set but not working') : 'missing',
    resend_api_key: rs ? (rs.startsWith('re_') ? 'set' : 'set but looks wrong') : 'missing',
    stripe_secret_key: st ? (stripe ? `ok (${st.startsWith('sk_live_') || st.startsWith('rk_live_') ? 'live' : 'test'} mode)` : 'set but not working') : 'missing',
    stripe_webhook_secret: wh ? (wh.startsWith('whsec_') ? 'set' : 'set but looks wrong') : 'missing',
  });
});
