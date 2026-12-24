// Shared page shell: fonts, styles, language switching and the mobile menu.
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/600.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import './styles.css';
import { setLang, lang } from './i18n.js';

export function initShell() {
  setLang(lang(), { persist: false });

  document.querySelectorAll('[data-lang-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => setLang(lang() === 'ar' ? 'en' : 'ar'));
  });

  const toggle = document.getElementById('menu-toggle');
  const menu = document.getElementById('site-menu');
  if (toggle && menu) {
    const close = () => {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.dataset.i18nAriaLabel = 'nav.open';
      document.body.classList.remove('menu-open');
      setLang(lang(), { persist: false });
    };
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      toggle.dataset.i18nAriaLabel = open ? 'nav.close' : 'nav.open';
      document.body.classList.toggle('menu-open', open);
      setLang(lang(), { persist: false });
    });
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { close(); toggle.focus(); } });
    window.matchMedia('(min-width: 901px)').addEventListener('change', (m) => { if (m.matches) close(); });
  }
}
