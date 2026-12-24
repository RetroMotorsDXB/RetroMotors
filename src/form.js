import { supabase } from './supabase.js';
import { t, lang, onLangChange } from './i18n.js';
import { onEvents, eventTitle, formatDate } from './events.js';
import { PhotoPicker, LicensePicker, preparePhoto, extensionFor } from './uploads.js';
import { listFor, modelsFor, originFor } from './data/vehicles.js';
import { COUNTRIES } from './data/countries.js';
import { CAR_CATEGORIES, SPECIFICATIONS, BUSINESS_GROUPS, PLATE_SOURCES } from './data/categories.js';
import { UPLOAD_BUCKET } from './config.js';

const $ = (sel, root = document) => root.querySelector(sel);
const MAX_YEAR = new Date().getFullYear() + 1;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
const PLATE_TEXT_RE = /^[\p{L}\p{N}][\p{L}\p{N} -]*$/u;

// Arabic-Indic and Persian digits typed on Arabic keyboards become 0-9.
export function metres(v) { return latinDigits(v).replace(/[٫,]/g, '.').replace(/\s+/g, ''); }
export function latinDigits(v) {
  return String(v || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

let kind = 'car';
let openEvents = { car: [], vendor: [] };
let photoPickers = {};
let licensePicker;
let busy = false;

export function normalizePhone(raw) {
  let p = String(raw || '').replace(/[\s\-().]/g, '');
  if (p.startsWith('00')) p = '+' + p.slice(2);
  if (/^05\d{8}$/.test(p)) p = '+971' + p.slice(1);
  else if (/^5\d{8}$/.test(p)) p = '+971' + p;
  else if (/^971\d{8,9}$/.test(p)) p = '+' + p;
  return p;
}

function fillSelect(select, items, { placeholder = true } = {}) {
  const value = select.value;
  select.innerHTML = '';
  if (placeholder) {
    const o = document.createElement('option');
    o.value = '';
    o.textContent = t('reg.select');
    select.append(o);
  }
  for (const item of items) {
    if (item.items) {
      const g = document.createElement('optgroup');
      g.label = item[lang()];
      for (const sub of item.items) g.append(option(sub));
      select.append(g);
    } else {
      select.append(option(item));
    }
  }
  select.value = value;
}

function option(item) {
  const o = document.createElement('option');
  o.value = item.en;
  o.textContent = item[lang()];
  return o;
}

function fillOptions() {
  fillSelect($('#car-category'), CAR_CATEGORIES);
  fillSelect($('#car-origin'), COUNTRIES);
  fillSelect($('#car-spec'), SPECIFICATIONS);
  fillSelect($('#car-plate-source'), PLATE_SOURCES);
  fillSelect($('#vendor-type'), BUSINESS_GROUPS);
  fillMakes();
}

function fillMakes() {
  const isMoto = $('#car-category').value === 'Motorcycle';
  const list = $('#make-list');
  list.innerHTML = '';
  for (const name of Object.keys(listFor(isMoto ? 'motorcycle' : 'car')).sort((a, b) => a.localeCompare(b))) {
    const o = document.createElement('option');
    o.value = name;
    list.append(o);
  }
}

function fillModels() {
  const list = $('#model-list');
  list.innerHTML = '';
  for (const m of modelsFor($('#car-make').value.trim())) {
    const o = document.createElement('option');
    o.value = m;
    list.append(o);
  }
}

function autoOrigin() {
  const code = originFor($('#car-make').value.trim());
  const origin = $('#car-origin');
  if (!code) return;
  const country = COUNTRIES.find((c) => c.code === code);
  if (country && (!origin.value || origin.dataset.auto === '1')) {
    origin.value = country.en;
    origin.dataset.auto = '1';
    clearError(origin);
  }
}

// ---------- tabs ----------
function setKind(next, { focus = false } = {}) {
  kind = next;
  document.querySelectorAll('[role=tab][data-kind]').forEach((tab) => {
    const active = tab.dataset.kind === kind;
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  });
  // Disabled fieldsets are skipped by the browser's validation and by submission,
  // so the hidden form never blocks the visible one.
  document.querySelectorAll('fieldset[data-kind]').forEach((fs) => {
    const active = fs.dataset.kind === kind;
    fs.hidden = !active;
    fs.disabled = !active;
  });
  $('#name-label').textContent = t(kind === 'car' ? 'reg.name' : 'reg.ownerName');
  const terms = $('#terms-text');
  terms.dataset.i18nHtml = kind === 'car' ? 'reg.terms' : 'reg.termsVendor';
  terms.innerHTML = t(terms.dataset.i18nHtml);
  renderEventChoice();
  clearAllErrors();
}

function bindTabs() {
  const tabs = Array.from(document.querySelectorAll('[role=tab][data-kind]'));
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => setKind(tab.dataset.kind));
    tab.addEventListener('keydown', (e) => {
      const dir = document.documentElement.dir === 'rtl' ? -1 : 1;
      let j = null;
      if (e.key === 'ArrowRight') j = i + dir;
      if (e.key === 'ArrowLeft') j = i - dir;
      if (e.key === 'Home') j = 0;
      if (e.key === 'End') j = tabs.length - 1;
      if (j === null) return;
      e.preventDefault();
      const target = tabs[(j + tabs.length) % tabs.length];
      setKind(target.dataset.kind, { focus: true });
    });
  });
}

// Links like #register-car / #register-vendor pick the tab and scroll to the form.
function handleHash() {
  const h = location.hash;
  if (h === '#register-car' || h === '#register-vendor') {
    setKind(h === '#register-car' ? 'car' : 'vendor');
    document.getElementById('register').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ---------- events ----------
function renderEventChoice() {
  const list = openEvents[kind];
  const wrap = $('#event-choice');
  const select = $('#event-id');
  const single = $('#event-single');
  const closed = $('#reg-closed');
  const form = $('#reg-form');
  const value = select.value;
  select.innerHTML = '';
  for (const ev of list) {
    const o = document.createElement('option');
    o.value = ev.id;
    o.textContent = `${eventTitle(ev)} · ${formatDate(ev.starts_at)}`;
    select.append(o);
  }
  if (list.some((ev) => ev.id === value)) select.value = value;
  wrap.hidden = list.length === 0;
  select.hidden = list.length < 2;
  single.hidden = list.length !== 1;
  if (list.length === 1) single.textContent = `${eventTitle(list[0])} · ${formatDate(list[0].starts_at)}`;
  closed.hidden = list.length > 0 || !eventsLoaded;
  closed.textContent = eventsState === 'error' ? t('events.error') : eventsCount ? t('reg.closed') : t('reg.noEvent');
  form.querySelector('[type=submit]').disabled = list.length === 0 || busy;
}

let eventsLoaded = false;
let eventsCount = 0;
let eventsState = 'loading';

// ---------- validation ----------
function errorEl(input) {
  return document.getElementById(`${input.id}-error`);
}

function setError(input, msg) {
  const e = errorEl(input);
  if (e) e.textContent = msg;
  input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  input.closest('.field')?.classList.toggle('has-error', !!msg);
}

function clearError(input) {
  setError(input, '');
}

function clearAllErrors() {
  document.querySelectorAll('#reg-form [aria-invalid=true]').forEach((i) => clearError(i));
  Object.values(photoPickers).forEach((p) => p.setError(''));
  licensePicker?.setError('');
  const s = $('#form-error');
  s.hidden = true;
  s.textContent = '';
}

function checkField(input) {
  const v = input.value.trim();
  const rule = input.dataset.rule;
  if (input.type === 'checkbox') return input.checked ? '' : t('err.terms');
  if (input.required && !v) return t('err.required');
  if (!v) return '';
  if (rule === 'name' && v.length < 2) return t('err.name');
  if (rule === 'email' && !EMAIL_RE.test(v)) return t('err.email');
  if (rule === 'phone' && !/^\+?\d{7,15}$/.test(normalizePhone(v))) return t('err.phone');
  if (rule === 'plate_code' && (v.length > 10 || !PLATE_TEXT_RE.test(v))) return t('err.plateCode');
  if (rule === 'plate_number' && !/^\d{1,8}$/.test(latinDigits(v))) return t('err.plateNumber');
  if (rule === 'metres') {
    const max = Number(input.dataset.max || 50);
    const m = metres(v);
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(m) || Number(m) < 0.5 || Number(m) > max) return t('err.metres', { max });
  }
  if (rule === 'year') {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1900 || n > MAX_YEAR) return t('err.year', { max: MAX_YEAR });
  }
  return '';
}

function activeInputs() {
  return Array.from(document.querySelectorAll('#reg-form input, #reg-form select, #reg-form textarea'))
    .filter((i) => !i.disabled && !i.closest('fieldset[disabled]') && i.type !== 'file' && i.type !== 'hidden' && !i.hidden && i.id);
}

function validateAll() {
  let first = null;
  for (const input of activeInputs()) {
    const msg = checkField(input);
    setError(input, msg);
    if (msg && !first) first = input;
  }
  const picker = photoPickers[kind];
  const pmsg = picker.validate();
  picker.setError(pmsg);
  if (pmsg && !first) first = picker.addBtn;
  if (kind === 'vendor') {
    const lmsg = licensePicker.validate();
    licensePicker.setError(lmsg);
    if (lmsg && !first) first = licensePicker.btn;
  }
  return first;
}

function showFormError(msg) {
  const s = $('#form-error');
  s.textContent = msg;
  s.hidden = !msg;
  if (msg) s.focus();
}

// ---------- submission ----------
async function upload(file, folder, progress) {
  const path = `${UPLOAD_BUCKET}/${folder}/${crypto.randomUUID()}.${extensionFor(file)}`;
  const { error } = await supabase.storage.from(UPLOAD_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw Object.assign(new Error('upload'), { code: 'upload', cause: error });
  progress();
  return path;
}

function messageFor(err) {
  const raw = String(err?.message || err?.code || '');
  const known = ['event_not_found', 'registration_closed', 'upload_missing', 'too_many_requests'];
  const hit = known.find((k) => raw.includes(k));
  if (hit) return t(`err.${hit}`);
  if (err?.code === 'upload') return t('err.upload');
  if (err instanceof TypeError || /fetch|network/i.test(raw)) return t('err.network');
  return t('err.generic');
}

function setBusy(on, label) {
  busy = on;
  const btn = $('#reg-form [type=submit]');
  btn.disabled = on || openEvents[kind].length === 0;
  btn.classList.toggle('is-busy', on);
  btn.querySelector('.btn-label').textContent = label || t('reg.submit');
  $('#reg-form').setAttribute('aria-busy', on ? 'true' : 'false');
}

// Asks the server to send the "application received" emails. Never blocks or fails the form.
function notifySubmitted(k, reference) {
  try {
    fetch('/api/notify-submitted', {
      method: 'POST', keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: k, reference }),
    }).catch(() => {});
  } catch { /* ignore */ }
}

async function onSubmit(e) {
  e.preventDefault();
  if (busy) return;
  showFormError('');
  const first = validateAll();
  if (first) {
    showFormError(t('err.summary'));
    first.focus({ preventScroll: false });
    return;
  }
  const f = new FormData($('#reg-form'));
  const picker = photoPickers[kind];
  const files = picker.files.map((x) => x.file);
  const total = files.length + (kind === 'vendor' ? 1 : 0);
  let done = 0;
  const progress = () => { done += 1; setBusy(true, t('reg.uploading', { n: Math.min(done + 1, total), total })); };

  try {
    setBusy(true, t('reg.uploading', { n: 1, total }));
    const photoPaths = [];
    for (const file of files) {
      const ready = await preparePhoto(file);
      photoPaths.push(await upload(ready, kind === 'car' ? 'car-photos' : 'vendor-photos', progress));
    }
    let licensePath = null;
    if (kind === 'vendor') licensePath = await upload(licensePicker.file, 'licenses', progress);

    setBusy(true, t('reg.sending'));
    const eventId = openEvents[kind].length > 1 ? f.get('event_id') : openEvents[kind][0]?.id;
    const common = {
      event_id: eventId,
      name: String(f.get('name') || '').trim(),
      email: String(f.get('email') || '').trim(),
      phone: normalizePhone(f.get('phone')),
      terms_accepted: f.get('terms') === 'on',
      language: lang(),
      photos: photoPaths,
    };
    const payload = kind === 'car'
      ? { ...common, category: f.get('category'), make: String(f.get('make')).trim(), model: String(f.get('model')).trim(), model_year: f.get('model_year'), color: String(f.get('color')).trim(), origin: f.get('origin'), specification: f.get('specification') || '', plate_source: f.get('plate_source'), plate_code: String(f.get('plate_code')).trim(), plate_number: latinDigits(f.get('plate_number')).trim(), notes: String(f.get('car_notes') || '').trim() }
      : { ...common, business_name: String(f.get('business_name')).trim(), business_type: f.get('business_type'), description: String(f.get('description')).trim(), kiosk_length: metres(f.get('kiosk_length')), kiosk_width: metres(f.get('kiosk_width')), kiosk_height: metres(f.get('kiosk_height') || ''), additional_info: String(f.get('additional_info') || '').trim(), license: licensePath };

    const { data, error } = await supabase.rpc(kind === 'car' ? 'submit_car_application' : 'submit_vendor_application', { p: payload });
    if (error) throw error;
    showSuccess(data?.reference);
    if (data?.reference && !data.duplicate) notifySubmitted(kind, data.reference);
  } catch (err) {
    console.error('Submission failed', err);
    showFormError(messageFor(err));
  } finally {
    setBusy(false);
  }
}

function showSuccess(reference) {
  $('#reg-form').hidden = true;
  $('#reg-tabs').hidden = true;
  const box = $('#reg-success');
  box.hidden = false;
  $('#success-ref').textContent = reference || '—';
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  box.focus({ preventScroll: true });
}

function resetForm() {
  const form = $('#reg-form');
  form.reset();
  delete $('#car-origin').dataset.auto;
  Object.values(photoPickers).forEach((p) => p.reset());
  licensePicker.reset();
  clearAllErrors();
  $('#reg-success').hidden = true;
  form.hidden = false;
  $('#reg-tabs').hidden = false;
  setKind(kind);
  $('#reg-tabs [aria-selected=true]').focus();
}

export function initForm() {
  photoPickers = {
    car: new PhotoPicker($('#car-photos')),
    vendor: new PhotoPicker($('#vendor-photos')),
  };
  licensePicker = new LicensePicker($('#vendor-license'));
  fillOptions();
  bindTabs();
  setKind('car');

  const form = $('#reg-form');
  form.addEventListener('submit', onSubmit);
  form.addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid') === 'true') setError(e.target, checkField(e.target)); });
  form.addEventListener('focusout', (e) => { if (e.target.value && e.target.id) setError(e.target, checkField(e.target)); });
  form.addEventListener('photos-changed', () => photoPickers[kind].setError(''));
  $('#f-phone').addEventListener('blur', (e) => { if (e.target.value.trim()) e.target.value = normalizePhone(e.target.value); });
  $('#car-plate-number').addEventListener('blur', (e) => { e.target.value = latinDigits(e.target.value).trim(); });
  ['#vendor-length', '#vendor-width', '#vendor-height'].forEach((s) => $(s).addEventListener('blur', (e) => { e.target.value = metres(e.target.value); }));
  $('#car-category').addEventListener('change', fillMakes);
  $('#car-make').addEventListener('input', () => { fillModels(); autoOrigin(); });
  $('#car-origin').addEventListener('change', (e) => { delete e.target.dataset.auto; });
  $('#reg-another').addEventListener('click', resetForm);
  $('#car-year').max = String(MAX_YEAR);

  onLangChange(() => {
    fillOptions();
    $('#name-label').textContent = t(kind === 'car' ? 'reg.name' : 'reg.ownerName');
    renderEventChoice();
    // Re-show any visible errors in the new language.
    document.querySelectorAll('#reg-form [aria-invalid=true]').forEach((i) => setError(i, checkField(i)));
    if (!$('#form-error').hidden) $('#form-error').textContent = t('err.summary');
    if (!busy) setBusy(false);
  });

  onEvents((events, state) => {
    eventsLoaded = true;
    eventsState = state;
    eventsCount = events.length;
    openEvents = {
      car: events.filter((ev) => ev.registration_open && ev.car_registration_open),
      vendor: events.filter((ev) => ev.registration_open && ev.vendor_registration_open),
    };
    renderEventChoice();
  });

  window.addEventListener('hashchange', handleHash);
  handleHash();
}
