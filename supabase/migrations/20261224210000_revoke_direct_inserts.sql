-- Apply only AFTER the new website is live in production.
-- The old site inserted rows directly; the new site uses the validated
-- submit_* functions, so direct inserts from the public can be switched off.
drop policy if exists "Public can submit car applications" on public.car_applications;
drop policy if exists "Public can submit vendor applications" on public.vendor_applications;
revoke insert on public.car_applications from anon;
revoke insert on public.vendor_applications from anon;
