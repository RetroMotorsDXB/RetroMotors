// Sets the page language before it is drawn, so Arabic visitors never see a flash of English layout.
(function () {
  var lang = null;
  try {
    var q = new URLSearchParams(location.search).get('lang');
    if (q === 'ar' || q === 'en') lang = q;
    if (!lang) lang = localStorage.getItem('rm_lang');
  } catch (e) { /* ignore */ }
  if (lang !== 'ar' && lang !== 'en') {
    lang = (navigator.language || '').toLowerCase().indexOf('ar') === 0 ? 'ar' : 'en';
  }
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
})();
