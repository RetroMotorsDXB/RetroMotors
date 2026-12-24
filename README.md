# Retro Moto website

Source for https://www.retromotors.ae — Vite site hosted on Vercel (project `retro_moto_website`),
with Supabase for the database, file storage and admin sign-in.

## Structure
- `index.html`, `terms.html` — pages (English and Arabic; text lives in `src/i18n.js`)
- `src/` — scripts and styles (`form.js` registration, `events.js` event loading, `uploads.js` photo/licence pickers)
- `src/data/` — manufacturers/models, countries, categories and business types
- `public/` — static files (logo, icons, `admin.html`, robots/sitemap)
- `supabase/migrations/` — database changes, in order
- `supabase/after-go-live/` — database changes to apply once the new site is in production

## Commands
```
npm install
npm run dev      # local development
npm run build    # production build into dist/
```

## History
The first commit after the original upload imports the site exactly as it was deployed on Vercel on
23 Dec 2026 (deployment `dpl_44BVqbt2ENzkjgmkLT7XNNJpttRc`). The earlier prototype ZIP is in `archive/`.
