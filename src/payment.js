// Payment result page. Shows what happened after the Stripe payment page; the real confirmation
// always comes from Stripe to the server, never from this page.
import { initShell } from './shell.js';
import { t, onLangChange } from './i18n.js';

const STATES = ['success', 'cancelled', 'paid', 'processing', 'unavailable', 'invalid', 'error'];
const ICONS = { success: '✓', paid: '✓', processing: '…', cancelled: '!', unavailable: '!', invalid: '!', error: '!' };
const params = new URLSearchParams(location.search);
const state = STATES.includes(params.get('state')) ? params.get('state') : 'invalid';
const ref = /^RM-[CV]-\d{4,8}$/.test(params.get('ref') || '') ? params.get('ref') : '';

function render() {
  document.getElementById('pay-icon').textContent = ICONS[state];
  document.getElementById('pay-icon').dataset.state = state;
  document.getElementById('pay-title').textContent = t(`payment.${state}.title`);
  document.getElementById('pay-text').textContent = t(`payment.${state}.text`);
  const refEl = document.getElementById('pay-ref');
  refEl.textContent = ref ? t('payment.ref', { ref }) : '';
  refEl.hidden = !ref;
}
initShell();
render();
onLangChange(render);
