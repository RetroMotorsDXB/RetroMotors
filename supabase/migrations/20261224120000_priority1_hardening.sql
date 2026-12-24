-- Priority 1: close the self-approval gap, add reference numbers,
-- richer event data, and server-side validated submission functions.

------------------------------------------------------------------
-- 1. Events: venue, map link, visibility, per-type registration
------------------------------------------------------------------
alter table public.events
  add column if not exists venue_en text,
  add column if not exists venue_ar text,
  add column if not exists city_en text,
  add column if not exists city_ar text,
  add column if not exists map_url text,
  add column if not exists is_published boolean not null default false,
  add column if not exists car_registration_open boolean not null default true,
  add column if not exists vendor_registration_open boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

drop policy if exists "Public can view events" on public.events;
drop policy if exists "Published events visible to everyone" on public.events;
drop policy if exists "Published events are public" on public.events;
drop policy if exists "Retro Moto admin reads all events" on public.events;
create policy "Published events are public" on public.events
  for select to anon, authenticated using (is_published = true);
create policy "Retro Moto admin reads all events" on public.events
  for select to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'retromoto.971@gmail.com');

------------------------------------------------------------------
-- 2. Applications: reference numbers and extra fields
------------------------------------------------------------------
alter table public.car_applications
  add column if not exists reference_code text,
  add column if not exists make text,
  add column if not exists model text,
  add column if not exists specification text,
  add column if not exists language text not null default 'en',
  add column if not exists updated_at timestamptz not null default now();

alter table public.vendor_applications
  add column if not exists reference_code text,
  add column if not exists additional_info text,
  add column if not exists language text not null default 'en',
  add column if not exists updated_at timestamptz not null default now();

alter table public.car_applications drop constraint if exists car_applications_language_check;
alter table public.car_applications add constraint car_applications_language_check check (language in ('en','ar'));
alter table public.vendor_applications drop constraint if exists vendor_applications_language_check;
alter table public.vendor_applications add constraint vendor_applications_language_check check (language in ('en','ar'));

create sequence if not exists public.car_application_ref_seq start 1001;
create sequence if not exists public.vendor_application_ref_seq start 1001;

-- The photo rules were added after the first test application (which has no
-- photos), so they are lifted for the backfill and restored exactly as before.
alter table public.car_applications drop constraint if exists car_applications_require_photos;
alter table public.vendor_applications drop constraint if exists vendor_applications_require_photos;
update public.car_applications
   set reference_code = 'RM-C-' || nextval('public.car_application_ref_seq')
 where reference_code is null;
update public.vendor_applications
   set reference_code = 'RM-V-' || nextval('public.vendor_application_ref_seq')
 where reference_code is null;
alter table public.car_applications add constraint car_applications_require_photos
  check (cardinality(photo_storage_paths) > 0) not valid;
alter table public.vendor_applications add constraint vendor_applications_require_photos
  check (cardinality(photo_storage_paths) > 0) not valid;

alter table public.car_applications alter column reference_code set not null;
alter table public.vendor_applications alter column reference_code set not null;
alter table public.car_applications drop constraint if exists car_applications_reference_code_key;
alter table public.car_applications add constraint car_applications_reference_code_key unique (reference_code);
alter table public.vendor_applications drop constraint if exists vendor_applications_reference_code_key;
alter table public.vendor_applications add constraint vendor_applications_reference_code_key unique (reference_code);

------------------------------------------------------------------
-- 3. Every new application starts as pending / unpaid, whatever the
--    browser sends, and gets its reference number from the server.
------------------------------------------------------------------
create or replace function public.prepare_new_application()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.status := 'pending';
  new.payment_status := 'unpaid';
  new.fee_amount := null;
  new.created_at := now();
  new.updated_at := now();
  new.terms_accepted_at := case when new.terms_accepted then now() else null end;
  if tg_table_name = 'car_applications' then
    new.reference_code := 'RM-C-' || nextval('public.car_application_ref_seq');
  else
    new.reference_code := 'RM-V-' || nextval('public.vendor_application_ref_seq');
  end if;
  return new;
end $$;

drop trigger if exists car_applications_prepare on public.car_applications;
create trigger car_applications_prepare before insert on public.car_applications
  for each row execute function public.prepare_new_application();
drop trigger if exists vendor_applications_prepare on public.vendor_applications;
create trigger vendor_applications_prepare before insert on public.vendor_applications
  for each row execute function public.prepare_new_application();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists car_applications_touch on public.car_applications;
create trigger car_applications_touch before update on public.car_applications
  for each row execute function public.touch_updated_at();
drop trigger if exists vendor_applications_touch on public.vendor_applications;
create trigger vendor_applications_touch before update on public.vendor_applications
  for each row execute function public.touch_updated_at();
drop trigger if exists events_touch on public.events;
create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();

------------------------------------------------------------------
-- 4. Validated submission functions (called by the website)
------------------------------------------------------------------
create or replace function public._rm_text(p jsonb, key text, min_len int, max_len int, err text)
returns text language plpgsql immutable set search_path = public as $$
declare v text := nullif(btrim(coalesce(p ->> key, '')), '');
begin
  if v is null then
    if min_len > 0 then raise exception '%', err; end if;
    return null;
  end if;
  if char_length(v) < min_len or char_length(v) > max_len then raise exception '%', err; end if;
  return v;
end $$;

create or replace function public._rm_common(p jsonb, kind text,
  out o_event_id uuid, out o_name text, out o_email text, out o_phone text, out o_language text)
language plpgsql stable security definer set search_path = public as $$
declare v_event public.events;
begin
  if coalesce(p ->> 'event_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'event_not_found';
  end if;
  select * into v_event from public.events where id = (p ->> 'event_id')::uuid and is_published;
  if not found then raise exception 'event_not_found'; end if;
  if not v_event.registration_open
     or (kind = 'car' and not v_event.car_registration_open)
     or (kind = 'vendor' and not v_event.vendor_registration_open) then
    raise exception 'registration_closed';
  end if;
  o_event_id := v_event.id;
  o_name := public._rm_text(p, 'name', 2, 100, 'invalid_name');
  o_email := lower(public._rm_text(p, 'email', 5, 254, 'invalid_email'));
  if o_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'invalid_email'; end if;
  o_phone := regexp_replace(coalesce(p ->> 'phone', ''), '[^0-9+]', '', 'g');
  if o_phone !~ '^\+?[0-9]{7,15}$' then raise exception 'invalid_phone'; end if;
  o_language := case when p ->> 'language' = 'ar' then 'ar' else 'en' end;
  if coalesce((p ->> 'terms_accepted')::boolean, false) is not true then raise exception 'terms_required'; end if;
end $$;

create or replace function public._rm_paths(p jsonb, key text, prefix text, min_n int, max_n int, err text)
returns text[] language plpgsql stable security definer set search_path = public, storage as $$
declare
  v text[];
  v_found int;
begin
  if jsonb_typeof(p -> key) is distinct from 'array' then raise exception '%', err; end if;
  select coalesce(array_agg(distinct x), '{}') into v
    from jsonb_array_elements_text(p -> key) as x where nullif(btrim(x), '') is not null;
  if cardinality(v) < min_n or cardinality(v) > max_n then raise exception '%', err; end if;
  if exists (select 1 from unnest(v) x where left(x, char_length(prefix)) <> prefix or x ~ '\.\.') then
    raise exception '%', err;
  end if;
  select count(*) into v_found from storage.objects o
   where o.bucket_id = 'vendor-licenses' and o.name = any(v);
  if v_found <> cardinality(v) then raise exception 'upload_missing'; end if;
  return v;
end $$;

create or replace function public.submit_car_application(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
  v_category text; v_make text; v_model text; v_color text; v_origin text; v_spec text; v_notes text;
  v_year int; v_photos text[]; v_ref text;
begin
  select * into c from public._rm_common(p, 'car');
  v_category := public._rm_text(p, 'category', 1, 60, 'invalid_category');
  v_make := public._rm_text(p, 'make', 1, 60, 'invalid_make');
  v_model := public._rm_text(p, 'model', 1, 80, 'invalid_model');
  v_color := public._rm_text(p, 'color', 1, 40, 'invalid_color');
  v_origin := public._rm_text(p, 'origin', 1, 60, 'invalid_origin');
  v_spec := public._rm_text(p, 'specification', 0, 60, 'invalid_specification');
  v_notes := public._rm_text(p, 'notes', 0, 2000, 'invalid_notes');
  begin
    v_year := (p ->> 'model_year')::int;
  exception when others then raise exception 'invalid_year';
  end;
  if v_year is null or v_year < 1900 or v_year > extract(year from now())::int + 1 then
    raise exception 'invalid_year';
  end if;
  v_photos := public._rm_paths(p, 'photos', 'vendor-licenses/car-photos/', 1, 5, 'invalid_photos');

  -- Double-click protection: same applicant, same car, last 2 minutes -> same reference
  select reference_code into v_ref from public.car_applications
   where lower(email) = c.o_email and event_id = c.o_event_id
     and make = v_make and model = v_model and model_year = v_year
     and created_at > now() - interval '2 minutes'
   order by created_at desc limit 1;
  if v_ref is not null then return jsonb_build_object('reference', v_ref, 'duplicate', true); end if;

  if (select count(*) from public.car_applications
       where lower(email) = c.o_email and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'too_many_requests';
  end if;

  insert into public.car_applications (
    event_id, category, make, model, make_model, model_year, color, vehicle_origin, specification,
    applicant_name, email, phone, notes, photo_storage_paths, terms_accepted, language)
  values (
    c.o_event_id, v_category, v_make, v_model, v_make || ' ' || v_model, v_year, v_color, v_origin, v_spec,
    c.o_name, c.o_email, c.o_phone, v_notes, v_photos, true, c.o_language)
  returning reference_code into v_ref;

  return jsonb_build_object('reference', v_ref);
end $$;

create or replace function public.submit_vendor_application(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
  v_business text; v_type text; v_description text; v_extra text;
  v_photos text[]; v_license text[]; v_ref text;
begin
  select * into c from public._rm_common(p, 'vendor');
  v_business := public._rm_text(p, 'business_name', 1, 120, 'invalid_business_name');
  v_type := public._rm_text(p, 'business_type', 1, 80, 'invalid_business_type');
  v_description := public._rm_text(p, 'description', 1, 2000, 'invalid_description');
  v_extra := public._rm_text(p, 'additional_info', 0, 2000, 'invalid_notes');
  v_photos := public._rm_paths(p, 'photos', 'vendor-licenses/vendor-photos/', 1, 5, 'invalid_photos');
  if nullif(btrim(coalesce(p ->> 'license', '')), '') is null then raise exception 'invalid_license'; end if;
  v_license := public._rm_paths(jsonb_build_object('l', jsonb_build_array(p ->> 'license')),
                                'l', 'vendor-licenses/licenses/', 1, 1, 'invalid_license');

  select reference_code into v_ref from public.vendor_applications
   where lower(email) = c.o_email and event_id = c.o_event_id
     and lower(business_name) = lower(v_business)
     and created_at > now() - interval '2 minutes'
   order by created_at desc limit 1;
  if v_ref is not null then return jsonb_build_object('reference', v_ref, 'duplicate', true); end if;

  if (select count(*) from public.vendor_applications
       where lower(email) = c.o_email and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'too_many_requests';
  end if;

  insert into public.vendor_applications (
    event_id, business_name, business_type, applicant_name, email, phone, description, additional_info,
    license_storage_path, photo_storage_paths, terms_accepted, language)
  values (
    c.o_event_id, v_business, v_type, c.o_name, c.o_email, c.o_phone, v_description, v_extra,
    v_license[1], v_photos, true, c.o_language)
  returning reference_code into v_ref;

  return jsonb_build_object('reference', v_ref);
end $$;

revoke all on function public.submit_car_application(jsonb) from public;
revoke all on function public.submit_vendor_application(jsonb) from public;
revoke all on function public._rm_common(jsonb, text) from public, anon, authenticated;
revoke all on function public._rm_paths(jsonb, text, text, int, int, text) from public, anon, authenticated;
revoke all on function public._rm_text(jsonb, text, int, int, text) from public, anon, authenticated;
revoke all on function public.prepare_new_application() from public, anon, authenticated;
grant execute on function public.submit_car_application(jsonb) to anon, authenticated;
grant execute on function public.submit_vendor_application(jsonb) to anon, authenticated;

------------------------------------------------------------------
-- 5. The upcoming event (editable later from the admin dashboard)
------------------------------------------------------------------
insert into public.events (
  title_en, title_ar, description_en, description_ar,
  location, venue_en, venue_ar, city_en, city_ar, map_url,
  starts_at, ends_at, registration_open, car_registration_open, vendor_registration_open, is_published)
select
  'Retro Moto at Al Safa Park', 'ريترو موتو في حديقة الصفا',
  'Classic and retro cars, food kiosks, cafés and local businesses, all in one day at Al Safa Park.',
  'سيارات كلاسيكية وريترو، وأكشاك طعام، ومقاهٍ، ومشاريع محلية، في يوم واحد في حديقة الصفا.',
  'Al Safa Park, Dubai, UAE', 'Al Safa Park', 'حديقة الصفا', 'Dubai', 'دبي',
  'https://www.google.com/maps/search/?api=1&query=Al+Safa+Park+Dubai',
  '2027-01-09 10:00:00+04', '2027-01-09 21:00:00+04', true, true, true, true
where not exists (select 1 from public.events where starts_at = '2027-01-09 10:00:00+04');
