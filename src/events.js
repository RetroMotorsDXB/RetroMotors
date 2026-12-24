import { supabase } from './supabase.js';
import { t, lang, onLangChange } from './i18n.js';

const TZ = 'Asia/Dubai';
let events = [];
let state = 'loading';
const subscribers = new Set();

export function getEvents() {
  return events;
}

export function onEvents(fn) {
  subscribers.add(fn);
  if (state !== 'loading') fn(events, state);
}

function locale() {
  return lang() === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB';
}

export function formatDate(iso) {
  return new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }).format(new Date(iso));
}

export function formatTime(iso) {
  return new Intl.DateTimeFormat(lang() === 'ar' ? 'ar-AE-u-nu-latn' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(new Date(iso));
}

export function eventTitle(ev) {
  return lang() === 'ar' ? ev.title_ar || ev.title_en : ev.title_en || ev.title_ar;
}

function field(ev, base) {
  return lang() === 'ar' ? ev[`${base}_ar`] || ev[`${base}_en`] : ev[`${base}_en`] || ev[`${base}_ar`];
}

export function venueLine(ev) {
  const venue = field(ev, 'venue') || ev.location || '';
  const city = field(ev, 'city');
  return city ? `${venue}${lang() === 'ar' ? '، ' : ', '}${city}` : venue;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (v !== undefined && v !== null) node.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined) node.append(c);
  return node;
}

function badge(open, openKey, closedKey) {
  return el('span', { class: `badge ${open ? 'badge-open' : 'badge-closed'}` }, t(open ? openKey : closedKey));
}

function renderList() {
  const box = document.getElementById('event-list');
  if (!box) return;
  box.innerHTML = '';
  box.setAttribute('aria-busy', state === 'loading' ? 'true' : 'false');
  if (state === 'loading') { box.append(el('p', { class: 'muted' }, t('events.loading'))); return; }
  if (state === 'error') { box.append(el('p', { class: 'notice' }, t('events.error'))); return; }
  if (!events.length) { box.append(el('p', { class: 'notice' }, t('events.empty'))); return; }

  for (const ev of events) {
    const carOpen = ev.registration_open && ev.car_registration_open;
    const vendorOpen = ev.registration_open && ev.vendor_registration_open;
    const desc = field(ev, 'description');
    const meta = el('dl', { class: 'event-meta' },
      el('div', {}, el('dt', {}, t('events.date')), el('dd', {}, formatDate(ev.starts_at))),
      el('div', {}, el('dt', {}, t('events.time')), el('dd', {}, el('bdi', {}, formatTime(ev.starts_at)), ev.ends_at ? ' – ' : '', ev.ends_at ? el('bdi', {}, formatTime(ev.ends_at)) : null)),
      el('div', {}, el('dt', {}, t('events.venue')), el('dd', {}, venueLine(ev))),
    );
    const actions = el('div', { class: 'actions' });
    if (carOpen) actions.append(el('a', { class: 'btn', href: '#register-car' }, t('events.registerCar')));
    if (vendorOpen) actions.append(el('a', { class: 'btn btn-gold', href: '#register-vendor' }, t('events.registerVendor')));
    if (ev.map_url) actions.append(el('a', { class: 'btn btn-ghost', href: ev.map_url, target: '_blank', rel: 'noopener' }, t('events.map')));
    box.append(el('article', { class: 'event-card' },
      el('div', { class: 'event-date-block', 'aria-hidden': 'true' },
        el('span', { class: 'event-day' }, new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: TZ }).format(new Date(ev.starts_at))),
        el('span', { class: 'event-month' }, new Intl.DateTimeFormat(locale(), { month: 'short', timeZone: TZ }).format(new Date(ev.starts_at)))),
      el('div', { class: 'event-body' },
        el('div', { class: 'badges' }, badge(carOpen, 'events.carOpen', 'events.carClosed'), badge(vendorOpen, 'events.vendorOpen', 'events.vendorClosed')),
        el('h3', {}, eventTitle(ev)),
        desc ? el('p', { class: 'muted' }, desc) : null,
        meta,
        actions)));
  }
}

function renderHeroCard() {
  const card = document.getElementById('hero-next');
  if (!card) return;
  const ev = events[0];
  card.hidden = !ev;
  if (!ev) return;
  card.querySelector('[data-slot=date]').textContent = formatDate(ev.starts_at);
  card.querySelector('[data-slot=venue]').textContent = venueLine(ev);
}

function renderStructuredData() {
  const old = document.getElementById('event-jsonld');
  if (old) old.remove();
  if (!events.length) return;
  const data = events.map((ev) => ({
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: ev.title_en,
    startDate: ev.starts_at,
    endDate: ev.ends_at || undefined,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    description: ev.description_en || undefined,
    location: { '@type': 'Place', name: ev.venue_en || ev.location, address: { '@type': 'PostalAddress', addressLocality: ev.city_en || 'Dubai', addressCountry: 'AE' } },
    organizer: { '@type': 'Organization', name: 'Retro Moto', url: 'https://www.retromotors.ae/' },
    image: ['https://www.retromotors.ae/images/og-image.jpg'],
  }));
  const s = document.createElement('script');
  s.type = 'application/ld+json';
  s.id = 'event-jsonld';
  s.textContent = JSON.stringify(data.length === 1 ? data[0] : data);
  document.head.append(s);
}

function renderAll() {
  renderList();
  renderHeroCard();
}

export async function loadEvents() {
  renderAll();
  onLangChange(renderAll);
  try {
    const { data, error } = await supabase
      .from('events')
      .select('id,title_en,title_ar,description_en,description_ar,location,venue_en,venue_ar,city_en,city_ar,map_url,starts_at,ends_at,registration_open,car_registration_open,vendor_registration_open')
      .gte('ends_at', new Date().toISOString())
      .order('starts_at', { ascending: true });
    if (error) throw error;
    events = data || [];
    state = 'ready';
  } catch (e) {
    console.warn('Could not load events', e);
    events = [];
    state = 'error';
  }
  renderAll();
  renderStructuredData();
  subscribers.forEach((fn) => fn(events, state));
}
