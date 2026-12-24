import { initShell } from './shell.js';
import { onLangChange } from './i18n.js';

function showLang(l) {
  document.querySelectorAll('[data-terms-lang]').forEach((el) => { el.hidden = el.dataset.termsLang !== l; });
}
initShell();
showLang(document.documentElement.lang);
onLangChange(showLang);
