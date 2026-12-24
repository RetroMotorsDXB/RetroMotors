// Retro Moto admin dashboard.
import '@fontsource/oswald/500.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import './admin.css';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, UPLOAD_BUCKET } from '../config.js';
import { STRINGS } from './strings.js';
import { CAR_CATEGORIES, SPECIFICATIONS, BUSINESS_GROUPS, PLATE_SOURCES } from '../data/categories.js';
import { COUNTRIES } from '../data/countries.js';

const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'rm-admin-auth' },
});

const STATUS_ORDER = ['pending', 'approved', 'payment_completed', 'confirmed', 'payment_failed', 'rejected', 'cancelled', 'needs_info'];
const NEXT = {
  pending: ['approved', 'rejected', 'cancelled'],
  needs_info: ['approved', 'pending', 'rejected', 'cancelled'],
  approved: ['payment_completed', 'payment_failed', 'pending', 'rejected', 'cancelled'],
  payment_failed: ['approved', 'payment_completed', 'cancelled'],
  payment_completed: ['confirmed', 'cancelled'],
  confirmed: ['payment_completed', 'cancelled'],
  rejected: ['pending'],
  cancelled: ['pending'],
};
const ERR_CODES = ['not_admin', 'invalid_transition', 'fee_required', 'invalid_fee', 'fee_locked', 'invalid_note', 'not_found'];
const VIEWS = ['applications', 'events', 'activity'];
const MAIL_FOR_STATUS = { approved: 'approved', payment_failed: 'payment_failed', payment_completed: 'payment_completed', confirmed: 'confirmed', rejected: 'rejected', cancelled: 'cancelled' };

const S = {
  lang: 'en', user: null, cars: [], vendors: [], events: [], activity: [],
  filter: { status: 'all', kind: 'all', event: 'all', q: '' },
  view: 'applications', current: null, editingEvent: null, loadedAt: null,
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- text ---------- */
function t(key, vars) {
  let s = STRINGS[S.lang][key] ?? STRINGS.en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
function applyStrings() {
  const html = document.documentElement;
  html.lang = S.lang;
  html.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('title');
  $$('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  $$('[data-t-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.tPlaceholder); });
  $$('[data-t-aria-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.tAriaLabel)); });
  $('#lang-btn').lang = S.lang === 'ar' ? 'en' : 'ar';
}
const flat = (groups) => groups.flatMap((g) => (g.items ? g.items : [g]));
const LISTS = { category: CAR_CATEGORIES, spec: SPECIFICATIONS, business: flat(BUSINESS_GROUPS), plate: flat(PLATE_SOURCES), country: COUNTRIES };
function label(list, value) {
  if (!value) return '';
  const hit = LISTS[list].find((x) => x.en === value);
  return hit ? hit[S.lang] : value;
}
const locale = () => (S.lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB');
function fmtDate(iso, opts = { dateStyle: 'medium', timeStyle: 'short' }) {
  if (!iso) return '';
  return new Intl.DateTimeFormat(locale(), { timeZone: 'Asia/Dubai', ...opts }).format(new Date(iso));
}
const fmtNum = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const fmtFee = (n) => (n == null || n === '' ? '' : `AED ${fmtNum(n)}`);
const statusLabel = (s) => t(`status.${s}`);
const payLabel = (p) => t(`pay.${p || 'unpaid'}`);
function errMsg(e) {
  const m = String(e?.message || e?.error_description || e || '');
  const code = ERR_CODES.find((c) => m.includes(c));
  if (code) return t(`err.${code}`);
  if (/fetch|network|load failed/i.test(m)) return t('err.network');
  return t('err.generic');
}
let toastTimer;
function toast(msg, isError = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('is-error', isError);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, isError ? 6000 : 3000);
}

/* ---------- views and sign-in ---------- */
function show(id) {
  ['loading', 'login', 'denied', ...VIEWS].forEach((v) => { $(`#view-${v}`).hidden = v !== id; });
}
function showView(view) {
  S.view = VIEWS.includes(view) ? view : 'applications';
  show(S.view);
  $$('#tabs button').forEach((b) => b.setAttribute('aria-current', b.dataset.view === S.view ? 'page' : 'false'));
  if (location.hash !== `#${S.view}`) history.replaceState(null, '', `/admin#${S.view}`);
  if (S.view === 'activity') loadActivity();
}

let routedFor;
async function route(session) {
  const key = session?.user?.id || null;
  if (key === routedFor) return;
  routedFor = key;
  if (!session) {
    S.user = null;
    $('#tabs').hidden = true;
    $('#signout').hidden = true;
    show('login');
    return;
  }
  S.user = session.user;
  $('#signout').hidden = false;
  const { data: isAdmin, error } = await db.rpc('is_admin');
  if (error || isAdmin !== true) {
    $('#denied-text').textContent = t('denied.text', { email: S.user.email });
    show('denied');
    return;
  }
  $('#tabs').hidden = false;
  $('#who').textContent = t('signedInAs', { email: S.user.email });
  const wanted = location.hash.replace('#', '');
  showView(wanted);
  await loadAll();
}

async function onLogin(e) {
  e.preventDefault();
  const input = $('#login-email');
  const email = input.value.trim().toLowerCase();
  const msg = $('#login-msg');
  msg.className = 'a-msg';
  if (!input.checkValidity() || !email) { input.focus(); msg.textContent = t('login.error'); msg.classList.add('is-error'); return; }
  const btn = $('#login-btn');
  btn.disabled = true;
  btn.textContent = t('login.sending');
  const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/admin`, shouldCreateUser: false } });
  btn.disabled = false;
  btn.textContent = t('login.send');
  if (error) { msg.textContent = t('login.error'); msg.classList.add('is-error'); return; }
  msg.textContent = t('login.sent', { email });
  msg.classList.add('is-ok');
}

/* ---------- data ---------- */
async function loadAll() {
  const [c, v, e] = await Promise.all([
    db.from('car_applications').select('*').order('created_at', { ascending: false }),
    db.from('vendor_applications').select('*').order('created_at', { ascending: false }),
    db.from('events').select('*').order('starts_at', { ascending: false }),
  ]);
  if (c.error || v.error || e.error) { toast(t('err.load'), true); return; }
  S.cars = c.data.map((x) => ({ ...x, kind: 'car' }));
  S.vendors = v.data.map((x) => ({ ...x, kind: 'vendor' }));
  S.events = e.data;
  S.loadedAt = new Date();
  renderApplications();
  renderEvents();
}
const allApps = () => [...S.cars, ...S.vendors].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
const findApp = (kind, id) => (kind === 'car' ? S.cars : S.vendors).find((x) => x.id === id);
const eventTitle = (id) => { const ev = S.events.find((x) => x.id === id); return ev ? ev[`title_${S.lang}`] || ev.title_en : ''; };
function appTitle(a) {
  if (a.kind === 'vendor') return a.business_name || '';
  const name = [a.make, a.model].filter(Boolean).join(' ') || a.make_model || '';
  return a.model_year ? `${name} (${a.model_year})` : name;
}

async function refreshApp(kind, id) {
  const table = kind === 'car' ? 'car_applications' : 'vendor_applications';
  const { data, error } = await db.from(table).select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  const list = kind === 'car' ? S.cars : S.vendors;
  const i = list.findIndex((x) => x.id === id);
  if (!data) { if (i >= 0) list.splice(i, 1); return null; }
  const row = { ...data, kind };
  if (i >= 0) list[i] = row; else list.unshift(row);
  return row;
}

/* ---------- applications list ---------- */
function matchesBase(a) {
  const f = S.filter;
  if (f.kind !== 'all' && a.kind !== f.kind) return false;
  if (f.event === 'none' && a.event_id) return false;
  if (f.event !== 'all' && f.event !== 'none' && a.event_id !== f.event) return false;
  if (f.q) {
    const hay = [a.reference_code, a.applicant_name, a.email, a.phone, a.make, a.model, a.make_model, a.business_name, a.business_type, a.plate_number, a.plate_code, a.plate_full]
      .filter(Boolean).join(' ').toLowerCase();
    if (!f.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}
function filtered() {
  return allApps().filter((a) => matchesBase(a) && (S.filter.status === 'all' || a.status === S.filter.status));
}

function renderFilters() {
  const kind = $('#f-kind');
  kind.innerHTML = [['all', 'apps.allTypes'], ['car', 'apps.cars'], ['vendor', 'apps.vendors']]
    .map(([v, k]) => `<option value="${v}">${esc(t(k))}</option>`).join('');
  kind.value = S.filter.kind;
  const ev = $('#f-event');
  const opts = [`<option value="all">${esc(t('apps.allEvents'))}</option>`]
    .concat(S.events.map((e) => `<option value="${esc(e.id)}">${esc(e[`title_${S.lang}`] || e.title_en)} · ${esc(fmtDate(e.starts_at, { dateStyle: 'medium' }))}</option>`));
  if (allApps().some((a) => !a.event_id)) opts.push(`<option value="none">${esc(t('apps.noEvent'))}</option>`);
  ev.innerHTML = opts.join('');
  ev.value = [...ev.options].some((o) => o.value === S.filter.event) ? S.filter.event : 'all';
}

function renderApplications() {
  renderFilters();
  const base = allApps().filter(matchesBase);
  const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, base.filter((a) => a.status === s).length]));
  const chips = [['all', t('apps.all'), base.length]]
    .concat(STATUS_ORDER.filter((s) => s !== 'needs_info' || counts[s] > 0).map((s) => [s, statusLabel(s), counts[s]]));
  $('#status-chips').innerHTML = chips
    .map(([v, txt, n]) => `<button type="button" class="a-chip" data-status="${v}" aria-pressed="${S.filter.status === v}">${esc(txt)} <b>${n}</b></button>`).join('');

  const rows = filtered();
  $('#apps-count').textContent = `${t('apps.count', { n: rows.length })}${S.loadedAt ? ` · ${t('apps.updated', { time: fmtDate(S.loadedAt.toISOString(), { timeStyle: 'short' }) })}` : ''}`;
  $('#apps-list').innerHTML = rows.length
    ? rows.map((a) => `
      <button type="button" class="a-row" data-kind="${a.kind}" data-id="${esc(a.id)}">
        <span class="a-kind${a.kind === 'vendor' ? ' is-vendor' : ''}" aria-hidden="true">${a.kind === 'car' ? '🚗' : '🏪'}</span>
        <span class="a-row-title">${esc(appTitle(a)) || '—'}</span>
        <span class="a-row-side">
          <span class="a-badge st-${esc(a.status)}">${esc(statusLabel(a.status))}</span>
          ${a.fee_amount != null ? `<span class="a-fee">${esc(fmtFee(a.fee_amount))}</span>` : ''}
        </span>
        <span class="a-row-sub"><span class="a-ref">${esc(a.reference_code)}</span> · ${esc(a.applicant_name)} · ${esc(t(a.kind === 'car' ? 'apps.car' : 'apps.vendor'))} · ${esc(fmtDate(a.created_at))}</span>
      </button>`).join('')
    : `<p class="a-empty">${esc(t('apps.none'))}</p>`;
}

/* ---------- application details ---------- */
const dl = (pairs) => `<dl class="a-dl">${pairs.filter(([, v]) => v !== null && v !== undefined && v !== '')
  .map(([k, v, raw]) => `<dt>${esc(t(k))}</dt><dd>${raw ? v : esc(v)}</dd>`).join('')}</dl>`;

function actionButton(a, to) {
  let key = `act.${to}`;
  if (to === 'approved' && a.status === 'payment_failed') key = 'act.approvedRetry';
  if (to === 'payment_completed' && a.status === 'confirmed') key = 'act.unconfirm';
  const cls = { approved: 'a-btn-gold', payment_completed: '', confirmed: '', rejected: 'a-btn-danger', cancelled: 'a-btn-danger' }[to];
  const style = to === 'payment_completed' && a.status === 'confirmed' ? 'a-btn-ghost' : (cls ?? 'a-btn-ghost');
  return `<button type="button" class="a-btn ${style}" data-action="${to}">${esc(t(key))}</button>`;
}

function renderDetails(a) {
  const dlg = $('#app-dialog');
  $('#app-dialog-ref').textContent = a.reference_code;
  $('#app-dialog-title').textContent = appTitle(a) || a.applicant_name;
  const paid = a.payment_status === 'paid';
  const phoneDigits = String(a.phone || '').replace(/[^0-9]/g, '');
  const applicant = dl([
    ['d.name', a.applicant_name],
    ['d.email', a.email ? `<a class="a-ltr" href="mailto:${esc(a.email)}">${esc(a.email)}</a>` : '', true],
    ['d.phone', a.phone ? `<a class="a-ltr" href="tel:${esc(a.phone)}">${esc(a.phone)}</a> · <a href="https://wa.me/${esc(phoneDigits)}" target="_blank" rel="noopener">${esc(t('d.whatsapp'))}</a>` : '', true],
    ['d.language', a.language === 'ar' ? t('d.langAr') : t('d.langEn')],
    ['d.event', eventTitle(a.event_id) || t('apps.noEvent')],
    ['d.submitted', fmtDate(a.created_at)],
    ['d.terms', a.terms_accepted_at ? fmtDate(a.terms_accepted_at) : ''],
  ]);
  let details;
  if (a.kind === 'car') {
    details = `<h3>${esc(t('d.vehicle'))}</h3>${dl([
      ['d.category', label('category', a.category)],
      ['d.make', a.make || a.make_model],
      ['d.model', a.model],
      ['d.year', a.model_year],
      ['d.color', a.color],
      ['d.origin', label('country', a.vehicle_origin)],
      ['d.spec', label('spec', a.specification)],
      ['d.plateSource', label('plate', a.plate_source)],
      ['d.plateCode', a.plate_code ? `<span class="a-ltr">${esc(a.plate_code)}</span>` : '', true],
      ['d.plateNumber', a.plate_number ? `<span class="a-ltr">${esc(a.plate_number)}</span>` : '', true],
      ['d.plateFull', a.plate_full],
      ['d.notes', a.notes],
    ])}`;
  } else {
    const size = a.kiosk_length_m != null
      ? t(a.kiosk_height_m != null ? 'd.kioskSizeValueH' : 'd.kioskSizeValue', { l: fmtNum(a.kiosk_length_m), w: fmtNum(a.kiosk_width_m), h: a.kiosk_height_m != null ? fmtNum(a.kiosk_height_m) : '' })
      : '';
    details = `<h3>${esc(t('d.business'))}</h3>${dl([
      ['d.businessName', a.business_name],
      ['d.businessType', label('business', a.business_type)],
      ['d.kioskSize', size],
      ['d.description', a.description],
      ['d.extra', a.additional_info],
    ])}`;
  }
  const steps = NEXT[a.status] || [];
  $('#app-dialog-body').innerHTML = `
    <section class="a-section">
      <h3>${esc(t('d.decision'))}</h3>
      <div class="a-status-line">
        <span class="a-badge st-${esc(a.status)}">${esc(statusLabel(a.status))}</span>
        <span class="a-muted a-small">${esc(t('d.payment'))}: ${esc(payLabel(a.payment_status))}</span>
      </div>
      <div class="a-fee-row">
        <label class="a-field"><span>${esc(t('d.fee'))}</span>
          <input id="fee-input" type="number" inputmode="decimal" min="0" max="100000" step="0.01" dir="ltr" value="${a.fee_amount ?? ''}" ${paid ? 'disabled' : ''}>
        </label>
        <button type="button" class="a-btn a-btn-ghost" id="fee-save" ${paid ? 'disabled' : ''}>${esc(t('d.saveFee'))}</button>
      </div>
      <p class="a-muted a-small">${esc(t('d.feeHint'))}</p>
      ${paid ? dl([
        ['paid.amount', fmtFee(a.amount_paid ?? a.fee_amount)],
        ['paid.at', a.paid_at ? fmtDate(a.paid_at) : ''],
        ['paid.stripe', a.stripe_payment_intent ? `<span class="a-ltr">${esc(a.stripe_payment_intent)}</span>` : '', true],
      ]) : ''}
      <p class="a-small" style="font-weight:600;margin:12px 0 6px">${esc(t('d.nextSteps'))}</p>
      <div class="a-actions">${steps.length ? steps.map((s) => actionButton(a, s)).join('') : `<span class="a-muted">${esc(t('d.noSteps'))}</span>`}</div>
      ${(a.status === 'approved' || a.status === 'payment_failed') && Number(a.fee_amount) > 0 && !paid ? `
        <p class="a-small" style="font-weight:600;margin:14px 0 6px">${esc(t('paylink.label'))}</p>
        <div class="a-actions"><button type="button" class="a-btn a-btn-ghost a-btn-sm" id="pay-copy">${esc(t('paylink.copy'))}</button></div>
        <p class="a-muted a-small" style="margin:6px 0 0">${esc(t('paylink.hint'))}</p>` : ''}
      ${MAIL_FOR_STATUS[a.status] ? `<div class="a-actions" style="margin-top:12px"><button type="button" class="a-btn a-btn-ghost a-btn-sm" id="mail-resend">${esc(t('mail.resend'))}</button></div>` : ''}
    </section>
    <section class="a-section"><h3>${esc(t('d.applicant'))}</h3>${applicant}</section>
    <section class="a-section">${details}</section>
    <section class="a-section">
      <h3>${esc(t('d.photos'))}</h3>
      <div id="photo-grid" class="a-photos">${(a.photo_storage_paths || []).length ? `<span class="a-muted">${esc(t('loading'))}</span>` : `<span class="a-muted">${esc(t('d.noPhotos'))}</span>`}</div>
      ${a.license_storage_path ? `<h3>${esc(t('d.license'))}</h3><p id="license-link" class="a-muted">${esc(t('loading'))}</p>` : ''}
    </section>
    <section class="a-section">
      <h3>${esc(t('d.history'))}</h3>
      <ol id="app-timeline" class="a-timeline"><li><span></span><span class="a-muted">${esc(t('loading'))}</span></li></ol>
      <form id="note-form" class="a-note-form">
        <textarea id="note-text" class="a-input" rows="2" maxlength="2000" placeholder="${esc(t('d.notePh'))}" dir="auto"></textarea>
        <div><button type="submit" class="a-btn a-btn-ghost">${esc(t('d.addNote'))}</button></div>
      </form>
    </section>
    <section class="a-section a-danger">
      <h3>${esc(t('d.danger'))}</h3>
      <p class="a-muted a-small">${esc(t('d.deleteText'))}</p>
      <button type="button" class="a-btn a-btn-danger" id="app-delete">${esc(t('d.delete'))}</button>
    </section>`;
  if (!dlg.open) dlg.showModal();
  loadFiles(a);
  loadTimeline(a);
}

async function openApp(kind, id) {
  const a = findApp(kind, id);
  if (!a) { toast(t('err.not_found'), true); return; }
  S.current = { kind, id };
  renderDetails(a);
}

async function loadFiles(a) {
  const paths = a.photo_storage_paths || [];
  const store = db.storage.from(UPLOAD_BUCKET);
  if (paths.length) {
    const { data, error } = await store.createSignedUrls(paths, 1800);
    const grid = $('#photo-grid');
    if (!grid || S.current?.id !== a.id) return;
    if (error) { grid.innerHTML = `<span class="a-muted">${esc(errMsg(error))}</span>`; }
    else {
      grid.innerHTML = data.map((d, i) => (d.signedUrl
        ? `<a href="${esc(d.signedUrl)}" target="_blank" rel="noopener"><img src="${esc(d.signedUrl)}" alt="${esc(t('d.photoAlt', { n: i + 1, ref: a.reference_code }))}" loading="lazy"></a>`
        : '')).join('') || `<span class="a-muted">${esc(t('d.noPhotos'))}</span>`;
    }
  }
  if (a.license_storage_path) {
    const { data, error } = await store.createSignedUrl(a.license_storage_path, 1800);
    const el = $('#license-link');
    if (!el || S.current?.id !== a.id) return;
    el.innerHTML = error || !data?.signedUrl
      ? esc(errMsg(error))
      : `<a class="a-btn a-btn-ghost a-btn-sm" href="${esc(data.signedUrl)}" target="_blank" rel="noopener">${esc(t('d.openLicense'))}</a>`;
  }
}

function logText(r) {
  const from = r.action === 'status' ? statusLabel(r.from_value) : r.action === 'payment' ? payLabel(r.from_value) : (r.from_value != null ? fmtFee(r.from_value) : t('d.none'));
  const to = r.action === 'status' ? statusLabel(r.to_value) : r.action === 'payment' ? payLabel(r.to_value) : (r.to_value != null ? fmtFee(r.to_value) : t('d.none'));
  if (r.action === 'submitted') return t('log.submitted');
  if (r.action === 'deleted') return t('log.deleted');
  if (r.action === 'note') return t('log.note');
  if (r.action === 'email') return t('log.email', { what: t(`mailType.${r.to_value}`) });
  return t(`log.${r.action}`, { from, to });
}
const actorText = (a) => (a === 'applicant' ? t('log.applicant') : a === 'system' ? t('log.system') : a === 'stripe' ? t('log.stripe') : a);
function timelineItem(r, withRef = false) {
  const ref = withRef && r.reference_code
    ? (findApp(r.kind, r.application_id)
      ? `<button type="button" class="a-tl-ref a-ltr" data-open="${r.kind}:${esc(r.application_id)}">${esc(r.reference_code)}</button> · `
      : `<span class="a-ltr">${esc(r.reference_code)}</span> · `)
    : '';
  return `<li class="is-${esc(r.action)}"><span class="a-tl-text">${ref}${esc(logText(r))}${r.note ? `<div class="a-tl-note" dir="auto">${esc(r.note)}</div>` : ''}
    <div class="a-tl-meta">${esc(fmtDate(r.created_at))} · <span class="a-ltr">${esc(actorText(r.actor))}</span></div></span></li>`;
}

async function loadTimeline(a) {
  const { data, error } = await db.from('application_activity').select('*').eq('application_id', a.id).order('created_at', { ascending: true }).order('id', { ascending: true });
  const el = $('#app-timeline');
  if (!el || S.current?.id !== a.id) return;
  if (error) { el.innerHTML = `<li><span></span><span class="a-muted">${esc(errMsg(error))}</span></li>`; return; }
  el.innerHTML = data.length ? data.map((r) => timelineItem(r)).join('') : `<li><span></span><span class="a-muted">${esc(t('log.empty'))}</span></li>`;
}

function readFee() {
  const input = $('#fee-input');
  if (!input || input.disabled) return { ok: true, value: null };
  const raw = input.value.trim();
  if (raw === '') return { ok: true, value: null };
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 100000 || !/^\d+(\.\d{1,2})?$/.test(raw)) return { ok: false };
  return { ok: true, value: n };
}

async function runAction(to) {
  const { kind, id } = S.current;
  const a = findApp(kind, id);
  if (!a) return;
  const confirmKey = { rejected: 'act.confirmReject', cancelled: 'act.confirmCancel', payment_completed: a.status === 'confirmed' ? null : 'act.confirmPaid' }[to];
  if (confirmKey && !window.confirm(t(confirmKey, { ref: a.reference_code }))) return;
  const fee = readFee();
  if (!fee.ok) { toast(t('err.invalid_fee'), true); return; }
  const changedFee = fee.value !== null && Number(fee.value) !== Number(a.fee_amount);
  setBusy(true);
  try {
    const { error } = await db.rpc('admin_update_application', { p_kind: kind, p_id: id, p_status: to, p_fee: changedFee ? fee.value : null });
    if (error) throw error;
    const mail = await notifyStatus(kind, id);
    const row = await refreshApp(kind, id);
    const done = t('act.done', { ref: a.reference_code, status: statusLabel(to) });
    if (mail === 'sent') toast(`${done} ${t('mail.sent')}`);
    else if (mail === 'not_set_up') toast(`${done} ${t('mail.notSetUp')}`);
    else if (mail === 'failed') toast(`${done} ${t('mail.failed')}`, true);
    else toast(done);
    renderApplications();
    if (row) renderDetails(row);
  } catch (e) {
    toast(errMsg(e), true);
  } finally { setBusy(false); }
}

// Asks the server to email the applicant about their current status.
async function notifyStatus(kind, id, force = false) {
  try {
    const { data } = await db.auth.getSession();
    const r = await fetch('/api/notify-status', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: `Bearer ${data?.session?.access_token || ''}` },
      body: JSON.stringify({ kind, id, force }),
    });
    const body = await r.json().catch(() => ({}));
    if (r.ok) return body.sent ? 'sent' : (body.reason || 'skipped');
    if (r.status === 503) return 'not_set_up';
    return 'failed';
  } catch { return 'failed'; }
}

async function resendEmail() {
  const { kind, id } = S.current;
  const a = findApp(kind, id);
  const type = a && MAIL_FOR_STATUS[a.status];
  if (!type || !window.confirm(t('mail.confirmResend', { what: t(`mailType.${type}`), email: a.email }))) return;
  setBusy(true);
  try {
    const mail = await notifyStatus(kind, id, true);
    if (mail === 'sent') toast(t('mail.sent'));
    else if (mail === 'not_set_up') toast(t('mail.notSetUp'), true);
    else toast(t('mail.failed'), true);
    await refreshApp(kind, id);
    await loadTimeline(findApp(kind, id));
  } finally { setBusy(false); }
}

async function copyPayLink() {
  const a = findApp(S.current.kind, S.current.id);
  if (!a?.payment_token) return;
  const url = `${location.origin}/api/pay?ref=${encodeURIComponent(a.reference_code)}&t=${encodeURIComponent(a.payment_token)}`;
  try { await navigator.clipboard.writeText(url); toast(t('paylink.copied')); }
  catch { window.prompt(t('paylink.label'), url); }
}

async function saveFee() {
  const { kind, id } = S.current;
  const fee = readFee();
  if (!fee.ok || fee.value === null) { toast(t('err.invalid_fee'), true); return; }
  setBusy(true);
  try {
    const { error } = await db.rpc('admin_update_application', { p_kind: kind, p_id: id, p_status: null, p_fee: fee.value });
    if (error) throw error;
    const row = await refreshApp(kind, id);
    toast(t('d.feeSaved'));
    renderApplications();
    if (row) renderDetails(row);
  } catch (e) { toast(errMsg(e), true); } finally { setBusy(false); }
}

async function addNote(e) {
  e.preventDefault();
  const { kind, id } = S.current;
  const text = $('#note-text').value.trim();
  if (!text) { $('#note-text').focus(); return; }
  setBusy(true);
  try {
    const { error } = await db.rpc('admin_add_note', { p_kind: kind, p_id: id, p_note: text });
    if (error) throw error;
    $('#note-text').value = '';
    toast(t('d.noteSaved'));
    await loadTimeline(findApp(kind, id));
  } catch (err) { toast(errMsg(err), true); } finally { setBusy(false); }
}

async function removeFiles(paths) {
  if (!paths.length) return true;
  const store = db.storage.from(UPLOAD_BUCKET);
  const { data, error } = await store.remove(paths);
  if (error) return false;
  if ((data || []).length >= paths.length) return true;
  // Some files weren't removed: fine only if they no longer exist.
  const { data: left } = await store.createSignedUrls(paths, 60);
  return (left || []).every((x) => x.error || !x.signedUrl);
}

async function deleteApp() {
  const { kind, id } = S.current;
  const a = findApp(kind, id);
  if (!a || !window.confirm(t('d.confirmDelete', { ref: a.reference_code }))) return;
  setBusy(true);
  try {
    const paths = [...(a.photo_storage_paths || []), ...(a.license_storage_path ? [a.license_storage_path] : [])];
    if (!(await removeFiles(paths))) { toast(t('err.files'), true); return; }
    const { error } = await db.rpc('admin_delete_application', { p_kind: kind, p_id: id });
    if (error) throw error;
    const list = kind === 'car' ? S.cars : S.vendors;
    list.splice(list.findIndex((x) => x.id === id), 1);
    $('#app-dialog').close();
    renderApplications();
    toast(t('d.deleted', { ref: a.reference_code }));
  } catch (e) { toast(errMsg(e), true); } finally { setBusy(false); }
}

let busy = false;
function setBusy(on) {
  busy = on;
  $$('#app-dialog button, #app-dialog input, #app-dialog textarea').forEach((el) => {
    if (on) { el.dataset.wasDisabled = el.disabled ? '1' : '0'; el.disabled = true; }
    else if (el.dataset.wasDisabled !== undefined) { el.disabled = el.dataset.wasDisabled === '1'; delete el.dataset.wasDisabled; }
  });
}

/* ---------- events ---------- */
const DUBAI_OFFSET = 4 * 3600 * 1000;
const toLocalInput = (iso) => (iso ? new Date(new Date(iso).getTime() + DUBAI_OFFSET).toISOString().slice(0, 16) : '');
const fromLocalInput = (v) => (v ? new Date(`${v}:00+04:00`).toISOString() : null);

function renderEvents() {
  const now = Date.now();
  const list = $('#events-list');
  list.innerHTML = S.events.length ? S.events.map((e) => {
    const cars = S.cars.filter((a) => a.event_id === e.id).length;
    const vendors = S.vendors.filter((a) => a.event_id === e.id).length;
    const past = e.ends_at && new Date(e.ends_at).getTime() < now;
    const regOpen = (flag) => e.registration_open && flag;
    const where = [e[`venue_${S.lang}`] || e.venue_en, e[`city_${S.lang}`] || e.city_en].filter(Boolean).join(', ') || e.location || '';
    return `<article class="a-card a-event">
      <div>
        <h2>${esc(e[`title_${S.lang}`] || e.title_en)}</h2>
        <p class="a-muted a-small" style="margin:2px 0 8px">${esc(fmtDate(e.starts_at, { dateStyle: 'full', timeStyle: 'short' }))}${e.ends_at ? ` – ${esc(fmtDate(e.ends_at, { timeStyle: 'short' }))}` : ''}${where ? ` · ${esc(where)}` : ''}</p>
        <div class="a-event-meta">
          ${past ? `<span class="a-pill">${esc(t('ev.past'))}</span>` : ''}
          <span class="a-pill ${e.is_published ? 'is-pub' : ''}">${esc(t(e.is_published ? 'ev.published' : 'ev.hidden'))}</span>
          <span class="a-pill ${regOpen(e.car_registration_open) ? 'is-on' : ''}">${esc(t(regOpen(e.car_registration_open) ? 'ev.carOpen' : 'ev.carClosed'))}</span>
          <span class="a-pill ${regOpen(e.vendor_registration_open) ? 'is-on' : ''}">${esc(t(regOpen(e.vendor_registration_open) ? 'ev.vendorOpen' : 'ev.vendorClosed'))}</span>
          <span class="a-pill">${esc(t('ev.apps', { cars, vendors }))}</span>
        </div>
      </div>
      <button type="button" class="a-btn a-btn-ghost" data-edit-event="${esc(e.id)}">${esc(t('ev.edit'))}</button>
    </article>`;
  }).join('') : `<p class="a-empty">${esc(t('ev.none'))}</p>`;
}

function openEventForm(id) {
  const e = id ? S.events.find((x) => x.id === id) : null;
  S.editingEvent = e ? e.id : null;
  const f = $('#event-form');
  f.reset();
  $('#event-dialog-title').textContent = t(e ? 'ev.formEdit' : 'ev.formNew');
  for (const k of ['title_en', 'title_ar', 'description_en', 'description_ar', 'venue_en', 'venue_ar', 'city_en', 'city_ar', 'location', 'map_url']) f.elements[k].value = e?.[k] ?? '';
  f.elements.starts_at.value = toLocalInput(e?.starts_at);
  f.elements.ends_at.value = toLocalInput(e?.ends_at);
  f.elements.is_published.checked = e ? !!e.is_published : false;
  f.elements.car_registration_open.checked = e ? !!(e.registration_open && e.car_registration_open) : true;
  f.elements.vendor_registration_open.checked = e ? !!(e.registration_open && e.vendor_registration_open) : true;
  $('#event-msg').textContent = '';
  $('#event-dialog').showModal();
}

async function saveEvent(ev) {
  ev.preventDefault();
  const f = $('#event-form');
  const msg = $('#event-msg');
  msg.className = 'a-msg is-error';
  const val = (k) => f.elements[k].value.trim();
  if (!val('title_en') || !val('title_ar') || !val('starts_at') || !val('ends_at')) { msg.textContent = t('ev.errRequired'); return; }
  const starts = fromLocalInput(val('starts_at'));
  const ends = fromLocalInput(val('ends_at'));
  if (new Date(ends) <= new Date(starts)) { msg.textContent = t('ev.errOrder'); return; }
  if (val('map_url') && !/^https:\/\//i.test(val('map_url'))) { msg.textContent = t('ev.errMap'); return; }
  const car = f.elements.car_registration_open.checked;
  const vendor = f.elements.vendor_registration_open.checked;
  const payload = {
    title_en: val('title_en'), title_ar: val('title_ar'),
    description_en: val('description_en') || null, description_ar: val('description_ar') || null,
    venue_en: val('venue_en') || null, venue_ar: val('venue_ar') || null,
    city_en: val('city_en') || null, city_ar: val('city_ar') || null,
    location: val('location') || null, map_url: val('map_url') || null,
    starts_at: starts, ends_at: ends,
    is_published: f.elements.is_published.checked,
    car_registration_open: car, vendor_registration_open: vendor, registration_open: car || vendor,
  };
  const btn = $('#event-save');
  btn.disabled = true;
  const q = S.editingEvent
    ? db.from('events').update(payload).eq('id', S.editingEvent).select().single()
    : db.from('events').insert(payload).select().single();
  const { data, error } = await q;
  btn.disabled = false;
  if (error) { msg.textContent = errMsg(error); return; }
  const i = S.events.findIndex((x) => x.id === data.id);
  if (i >= 0) S.events[i] = data; else S.events.unshift(data);
  S.events.sort((a, b) => String(b.starts_at).localeCompare(String(a.starts_at)));
  $('#event-dialog').close();
  renderEvents();
  renderFilters();
  toast(t('ev.saved'));
}

/* ---------- change log ---------- */
async function loadActivity() {
  const el = $('#activity-list');
  el.innerHTML = `<li><span></span><span class="a-muted">${esc(t('loading'))}</span></li>`;
  const { data, error } = await db.from('application_activity').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(200);
  if (error) { el.innerHTML = `<li><span></span><span class="a-muted">${esc(errMsg(error))}</span></li>`; return; }
  S.activity = data;
  renderActivity();
}
function renderActivity() {
  const el = $('#activity-list');
  el.innerHTML = S.activity.length ? S.activity.map((r) => timelineItem(r, true)).join('') : `<li><span></span><span class="a-muted">${esc(t('log.empty'))}</span></li>`;
}

/* ---------- CSV ---------- */
function exportCsv() {
  const rows = filtered();
  const cols = [
    [t('csv.reference'), (a) => a.reference_code],
    [t('csv.type'), (a) => t(a.kind === 'car' ? 'apps.car' : 'apps.vendor')],
    [t('csv.status'), (a) => statusLabel(a.status)],
    [t('csv.payment'), (a) => payLabel(a.payment_status)],
    [t('csv.fee'), (a) => a.fee_amount ?? ''],
    [t('csv.submitted'), (a) => fmtDate(a.created_at)],
    [t('csv.event'), (a) => eventTitle(a.event_id)],
    [t('d.name'), (a) => a.applicant_name], [t('d.email'), (a) => a.email], [t('d.phone'), (a) => a.phone],
    [t('d.language'), (a) => a.language],
    [t('d.category'), (a) => a.category], [t('d.make'), (a) => a.make || (a.kind === 'car' ? a.make_model : '')], [t('d.model'), (a) => a.model],
    [t('d.year'), (a) => a.model_year], [t('d.color'), (a) => a.color], [t('d.origin'), (a) => a.vehicle_origin], [t('d.spec'), (a) => a.specification],
    [t('d.plateSource'), (a) => a.plate_source], [t('d.plateCode'), (a) => a.plate_code], [t('d.plateNumber'), (a) => a.plate_number],
    [t('d.businessName'), (a) => a.business_name], [t('d.businessType'), (a) => a.business_type],
    [`${t('d.kioskSize')} L`, (a) => a.kiosk_length_m], [`${t('d.kioskSize')} W`, (a) => a.kiosk_width_m], [`${t('d.kioskSize')} H`, (a) => a.kiosk_height_m],
    [t('d.description'), (a) => a.description], [t('d.notes'), (a) => a.notes || a.additional_info],
    [t('d.photos'), (a) => (a.photo_storage_paths || []).length],
  ];
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // keep spreadsheets from treating text as a formula
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [cols.map(([h]) => cell(h)).join(','), ...rows.map((a) => cols.map(([, f]) => cell(f(a))).join(','))].join('\r\n');
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `retro-moto-applications-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

/* ---------- wiring ---------- */
function setLang(next) {
  S.lang = next;
  $('#toast').hidden = true;
  try { localStorage.setItem('rm_admin_lang', next); } catch { /* private mode */ }
  applyStrings();
  if (S.user) {
    $('#who').textContent = t('signedInAs', { email: S.user.email });
    renderApplications();
    renderEvents();
    if (S.view === 'activity') renderActivity();
    if ($('#app-dialog').open && S.current) { const a = findApp(S.current.kind, S.current.id); if (a) renderDetails(a); }
  }
  if (!$('#view-denied').hidden && S.user) $('#denied-text').textContent = t('denied.text', { email: S.user.email });
}

function bind() {
  $('#lang-btn').addEventListener('click', () => setLang(S.lang === 'ar' ? 'en' : 'ar'));
  $('#login-form').addEventListener('submit', onLogin);
  const signOut = async () => { await db.auth.signOut(); };
  $('#signout').addEventListener('click', signOut);
  $('#denied-signout').addEventListener('click', signOut);
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) showView(b.dataset.view); });
  $('#status-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-status]'); if (b) { S.filter.status = b.dataset.status; renderApplications(); } });
  $('#f-kind').addEventListener('change', (e) => { S.filter.kind = e.target.value; renderApplications(); });
  $('#f-event').addEventListener('change', (e) => { S.filter.event = e.target.value; renderApplications(); });
  let searchTimer;
  $('#f-search').addEventListener('input', (e) => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { S.filter.q = e.target.value.trim(); renderApplications(); }, 150); });
  $('#btn-refresh').addEventListener('click', loadAll);
  $('#btn-export').addEventListener('click', exportCsv);
  $('#apps-list').addEventListener('click', (e) => { const r = e.target.closest('.a-row'); if (r) openApp(r.dataset.kind, r.dataset.id); });
  $('#activity-list').addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) { const [k, id] = b.dataset.open.split(':'); openApp(k, id); } });
  $('#btn-add-event').addEventListener('click', () => openEventForm(null));
  $('#events-list').addEventListener('click', (e) => { const b = e.target.closest('[data-edit-event]'); if (b) openEventForm(b.dataset.editEvent); });
  $('#event-form').addEventListener('submit', saveEvent);

  const appDlg = $('#app-dialog');
  appDlg.addEventListener('click', (e) => {
    if (e.target === appDlg || e.target.closest('[data-close]')) { appDlg.close(); return; }
    if (busy) return;
    const act = e.target.closest('[data-action]');
    if (act) runAction(act.dataset.action);
    else if (e.target.closest('#fee-save')) saveFee();
    else if (e.target.closest('#app-delete')) deleteApp();
    else if (e.target.closest('#mail-resend')) resendEmail();
    else if (e.target.closest('#pay-copy')) copyPayLink();
  });
  appDlg.addEventListener('submit', (e) => { if (e.target.id === 'note-form') addNote(e); });
  appDlg.addEventListener('close', () => { S.current = null; });
  const evDlg = $('#event-dialog');
  evDlg.addEventListener('click', (e) => { if (e.target === evDlg || e.target.closest('[data-close]')) evDlg.close(); });
}

function init() {
  let saved = null;
  try { saved = localStorage.getItem('rm_admin_lang'); } catch { /* private mode */ }
  S.lang = saved === 'ar' || saved === 'en' ? saved : (navigator.language || '').toLowerCase().startsWith('ar') ? 'ar' : 'en';
  applyStrings();
  bind();
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('error_description') || hash.get('error_code')) {
    $('#login-link-error').hidden = false;
    history.replaceState(null, '', '/admin');
  }
  db.auth.onAuthStateChange((_event, session) => { setTimeout(() => route(session), 0); });
}

init();
