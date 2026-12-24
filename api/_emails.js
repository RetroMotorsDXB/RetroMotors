// Email templates (English and Arabic). Each returns { subject, html, text }.
import { SITE_URL, REPLY_TO } from './_lib.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n, lang) => {
  const v = Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return lang === 'ar' ? `${v} درهم` : `AED ${v}`;
};
const when = (iso, lang) => (iso
  ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { timeZone: 'Asia/Dubai', dateStyle: 'full', timeStyle: 'short' }).format(new Date(iso))
  : '');
const pick = (obj, base, lang) => (obj ? obj[`${base}_${lang}`] || obj[`${base}_en`] || '' : '');

function subjectOf(app) {
  if (app.kind === 'vendor') return app.business_name || '';
  const name = [app.make, app.model].filter(Boolean).join(' ') || app.make_model || '';
  return app.model_year ? `${name} (${app.model_year})` : name;
}

const T = {
  en: {
    hi: (n) => `Hi ${n},`,
    ref: 'Reference', event: 'Event', date: 'Date', venue: 'Venue', vehicle: 'Car', business: 'Business', fee: 'Fee', paid: 'Amount paid',
    carApp: 'car registration', vendorApp: 'kiosk / business registration',
    footer: `Questions? Just reply to this email or write to ${REPLY_TO}.<br>Instagram: <a href="https://www.instagram.com/retromotors.ae/" style="color:#2a4429">@retromotors.ae</a> · <a href="${SITE_URL}" style="color:#2a4429">retromotors.ae</a>`,
    received: {
      subject: (r) => `We’ve received your Retro Moto application (${r})`,
      heading: 'Application received',
      body: (c) => [`Thank you for applying to ${c.eventName || 'Retro Moto'}. We’ve received your ${c.kindText} and our team will review it.`, 'We’ll email you as soon as it has been reviewed. Please keep your reference number.'],
    },
    approved: {
      subject: (r) => `Approved – please complete your payment (${r})`,
      heading: 'Your application is approved',
      body: (c) => [`Good news! Your ${c.kindText} for ${c.eventName || 'Retro Moto'} has been approved.`, `To secure your place, please pay the participation fee of ${c.fee}. You can pay by card or Apple Pay.`],
      button: (c) => `Pay ${c.fee}`,
      after: 'We’ll email you as soon as your payment is received.',
    },
    payment_failed: {
      subject: (r) => `Your payment didn’t go through (${r})`,
      heading: 'Payment not completed',
      body: (c) => [`Your payment for ${c.eventName || 'Retro Moto'} wasn’t completed, so no money was taken for this attempt.`, 'You can try again with the button below.'],
      button: (c) => `Pay ${c.fee}`,
    },
    payment_completed: {
      subject: (r) => `Payment received – thank you (${r})`,
      heading: 'Payment received',
      body: (c) => [`We’ve received your payment${c.paid ? ` of ${c.paid}` : ''} for ${c.eventName || 'Retro Moto'}. Thank you!`, 'We’ll send your final confirmation shortly.'],
    },
    confirmed: {
      subject: (r) => `You’re confirmed for ${'{event}'} (${r})`,
      heading: 'You’re confirmed',
      body: (c) => [`Your participation in ${c.eventName || 'Retro Moto'} is confirmed.${c.eventDate ? ` See you on ${c.eventDate}${c.venue ? ` at ${c.venue}` : ''}.` : ''}`, 'Please keep this email and your reference number.'],
    },
    rejected: {
      subject: (r) => `Update on your Retro Moto application (${r})`,
      heading: 'Application update',
      body: (c) => [`Thank you for your interest in ${c.eventName || 'Retro Moto'}. Unfortunately, we’re unable to accept your application this time.`, 'We hope to see you at a future gathering.'],
    },
    cancelled: {
      subject: (r) => `Your Retro Moto application has been cancelled (${r})`,
      heading: 'Application cancelled',
      body: (c) => [`Your application for ${c.eventName || 'Retro Moto'} has been cancelled.`, 'If you think this is a mistake, just reply to this email.'],
    },
  },
  ar: {
    hi: (n) => `مرحباً ${n}،`,
    ref: 'الرقم المرجعي', event: 'الفعالية', date: 'الموعد', venue: 'المكان', vehicle: 'السيارة', business: 'المشروع', fee: 'الرسوم', paid: 'المبلغ المدفوع',
    carApp: 'طلب تسجيل السيارة', vendorApp: 'طلب تسجيل الكشك / المشروع',
    footer: `لديك سؤال؟ يمكنك الرد على هذا البريد أو مراسلتنا على <span dir="ltr">${REPLY_TO}</span>.<br>إنستغرام: <a href="https://www.instagram.com/retromotors.ae/" dir="ltr" style="color:#2a4429">@retromotors.ae</a> · <a href="${SITE_URL}/?lang=ar" dir="ltr" style="color:#2a4429">retromotors.ae</a>`,
    received: {
      subject: (r) => `استلمنا طلبك في ريترو موتو (${r})`,
      heading: 'تم استلام طلبك',
      body: (c) => [`شكراً لتقديمك على ${c.eventName || 'ريترو موتو'}. استلمنا ${c.kindText} وسيقوم فريقنا بمراجعته.`, 'سنراسلك بالبريد الإلكتروني فور مراجعة الطلب. يرجى الاحتفاظ بالرقم المرجعي.'],
    },
    approved: {
      subject: (r) => `تمت الموافقة على طلبك – يرجى إتمام الدفع (${r})`,
      heading: 'تمت الموافقة على طلبك',
      body: (c) => [`أخبار سارة! تمت الموافقة على ${c.kindText} للمشاركة في ${c.eventName || 'ريترو موتو'}.`, `لتأكيد مكانك، يرجى دفع رسوم المشاركة البالغة ${c.fee}. يمكنك الدفع بالبطاقة أو Apple Pay.`],
      button: (c) => `ادفع ${c.fee}`,
      after: 'سنراسلك فور استلام الدفع.',
    },
    payment_failed: {
      subject: (r) => `لم تكتمل عملية الدفع (${r})`,
      heading: 'لم تكتمل عملية الدفع',
      body: (c) => [`لم تكتمل عملية دفع رسوم ${c.eventName || 'ريترو موتو'}، ولم يُخصم أي مبلغ في هذه المحاولة.`, 'يمكنك المحاولة مرة أخرى عبر الزر أدناه.'],
      button: (c) => `ادفع ${c.fee}`,
    },
    payment_completed: {
      subject: (r) => `تم استلام الدفع – شكراً لك (${r})`,
      heading: 'تم استلام الدفع',
      body: (c) => [`استلمنا دفعتك${c.paid ? ` البالغة ${c.paid}` : ''} لـ${c.eventName || 'ريترو موتو'}. شكراً لك!`, 'سنرسل لك التأكيد النهائي قريباً.'],
    },
    confirmed: {
      subject: (r) => `تم تأكيد مشاركتك في ${'{event}'} (${r})`,
      heading: 'تم تأكيد مشاركتك',
      body: (c) => [`تم تأكيد مشاركتك في ${c.eventName || 'ريترو موتو'}.${c.eventDate ? ` نراك في ${c.eventDate}${c.venue ? ` في ${c.venue}` : ''}.` : ''}`, 'يرجى الاحتفاظ بهذا البريد والرقم المرجعي.'],
    },
    rejected: {
      subject: (r) => `بخصوص طلبك في ريترو موتو (${r})`,
      heading: 'تحديث بشأن طلبك',
      body: (c) => [`شكراً لاهتمامك بـ${c.eventName || 'ريترو موتو'}. نعتذر، لم نتمكن من قبول طلبك هذه المرة.`, 'نأمل أن نراك في تجمعات قادمة.'],
    },
    cancelled: {
      subject: (r) => `تم إلغاء طلبك في ريترو موتو (${r})`,
      heading: 'تم إلغاء الطلب',
      body: (c) => [`تم إلغاء طلبك للمشاركة في ${c.eventName || 'ريترو موتو'}.`, 'إذا كنت تعتقد أن هذا خطأ، يمكنك الرد على هذا البريد.'],
    },
  },
};

function layout({ lang, heading, greeting, paragraphs, rows, button, after, footer }) {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const align = lang === 'ar' ? 'right' : 'left';
  const table = rows.length ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:18px 0;border-collapse:collapse;font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:8px 0;border-top:1px solid #e2dac7;color:#5f6458;width:38%;vertical-align:top">${esc(k)}</td><td style="padding:8px 0;border-top:1px solid #e2dac7;font-weight:bold;vertical-align:top">${esc(v)}</td></tr>`).join('')}</table>` : '';
  const btn = button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px"><tr><td style="background:#d0a63a;border-radius:999px"><a href="${esc(button.url)}" style="display:inline-block;padding:14px 28px;color:#142316;font-weight:bold;font-size:16px;text-decoration:none">${esc(button.label)}</a></td></tr></table>` : '';
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#f6f1e5;font-family:Arial,Helvetica,sans-serif;color:#1d211b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f1e5;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border:1px solid #e2dac7;border-radius:16px;overflow:hidden">
<tr><td dir="ltr" style="background:#1f3320;padding:16px 24px"><img src="${SITE_URL}/images/logo-192.png" width="44" height="44" alt="Retro Moto" style="vertical-align:middle;border-radius:50%;background:#ffffff"><span style="color:#ffffff;font-size:19px;font-weight:bold;letter-spacing:1px;vertical-align:middle;padding-left:10px">RETRO MOTO</span></td></tr>
<tr><td dir="${dir}" style="padding:28px 24px 12px;text-align:${align};font-size:16px;line-height:1.65">
<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#142316">${esc(heading)}</h1>
<p style="margin:0 0 12px">${esc(greeting)}</p>
${paragraphs.map((p) => `<p style="margin:0 0 12px">${esc(p)}</p>`).join('')}
${table}${btn}${after ? `<p style="margin:0 0 12px">${esc(after)}</p>` : ''}
</td></tr>
<tr><td dir="${dir}" style="padding:16px 24px;background:#f6ecd0;font-size:13px;line-height:1.6;color:#5f6458;text-align:${align}">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

function plain({ heading, greeting, paragraphs, rows, button, after, footerText }) {
  return [heading, '', greeting, ...paragraphs, '', ...rows.map(([k, v]) => `${k}: ${v}`), button ? `\n${button.label}: ${button.url}` : '', after || '', '', footerText].join('\n').replace(/\n{3,}/g, '\n\n');
}

// type: received | approved | payment_failed | payment_completed | confirmed | rejected | cancelled
export function applicantEmail(type, { app, event, payLink }) {
  const lang = app.language === 'ar' ? 'ar' : 'en';
  const L = T[lang];
  const tpl = L[type];
  if (!tpl) throw new Error(`No email template for ${type}`);
  const c = {
    eventName: pick(event, 'title', lang),
    eventDate: when(event?.starts_at, lang),
    venue: [pick(event, 'venue', lang), pick(event, 'city', lang)].filter(Boolean).join(lang === 'ar' ? '، ' : ', '),
    kindText: app.kind === 'car' ? L.carApp : L.vendorApp,
    fee: app.fee_amount != null ? money(app.fee_amount, lang) : '',
    paid: app.amount_paid != null ? money(app.amount_paid, lang) : '',
  };
  const rows = [[L.ref, app.reference_code]];
  if (c.eventName) rows.push([L.event, c.eventName]);
  if (c.eventDate) rows.push([L.date, c.eventDate]);
  if (c.venue) rows.push([L.venue, c.venue]);
  rows.push([app.kind === 'car' ? L.vehicle : L.business, subjectOf(app)]);
  if ((type === 'approved' || type === 'payment_failed') && c.fee) rows.push([L.fee, c.fee]);
  if (type === 'payment_completed' && c.paid) rows.push([L.paid, c.paid]);
  const button = tpl.button && payLink ? { label: tpl.button(c), url: payLink } : null;
  const parts = {
    lang, heading: tpl.heading, greeting: L.hi(app.applicant_name), paragraphs: tpl.body(c), rows, button, after: tpl.after,
    footer: L.footer, footerText: L.footer.replace(/<br>/g, '\n').replace(/<[^>]+>/g, ''),
  };
  return { subject: tpl.subject(app.reference_code).replace('{event}', c.eventName || 'Retro Moto'), html: layout(parts), text: plain(parts) };
}

// Notifications to the Retro Moto team (English, with Arabic names kept as typed).
export function adminEmail(type, { app, event }) {
  const what = app.kind === 'car' ? 'car' : 'kiosk / business';
  const title = subjectOf(app);
  const rows = [['Reference', app.reference_code], ['Type', what], [app.kind === 'car' ? 'Car' : 'Business', title], ['Name', app.applicant_name], ['Email', app.email], ['Mobile', app.phone]];
  if (event) rows.push(['Event', event.title_en || event.title_ar || '']);
  if (app.kind === 'car') {
    if (app.plate_source || app.plate_number) rows.push(['Plate', [app.plate_source, app.plate_code, app.plate_number].filter(Boolean).join(' · ')]);
  } else if (app.kiosk_length_m != null) {
    rows.push(['Kiosk size', `${app.kiosk_length_m} m × ${app.kiosk_width_m} m${app.kiosk_height_m != null ? ` × ${app.kiosk_height_m} m` : ''}`]);
  }
  let subject; let heading; let paragraphs;
  if (type === 'new') {
    subject = `New ${what} application: ${title} (${app.reference_code})`;
    heading = 'New application';
    paragraphs = [`A new ${what} application has arrived and is waiting for review.`];
  } else {
    subject = `Payment received: ${app.reference_code} – AED ${app.amount_paid ?? app.fee_amount ?? ''}`;
    heading = 'Payment received';
    paragraphs = [`Stripe confirmed the payment for ${app.reference_code}. The status is now “Payment completed”. Confirm the participation in the admin page when ready.`];
    rows.push(['Amount paid', `AED ${app.amount_paid ?? ''}`]);
  }
  const parts = {
    lang: 'en', heading, greeting: 'Hello Retro Moto team,', paragraphs, rows,
    button: { label: 'Open the admin page', url: `${SITE_URL}/admin` }, after: '',
    footer: 'Sent automatically by retromotors.ae.', footerText: 'Sent automatically by retromotors.ae.',
  };
  return { subject, html: layout(parts), text: plain(parts) };
}

export const STATUS_EMAIL = {
  approved: 'approved', payment_failed: 'payment_failed', payment_completed: 'payment_completed',
  confirmed: 'confirmed', rejected: 'rejected', cancelled: 'cancelled',
};
