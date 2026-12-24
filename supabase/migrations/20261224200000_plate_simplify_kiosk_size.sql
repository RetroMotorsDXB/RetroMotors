-- 1) Car registration: "Plate number (full)" is no longer collected.
--    Plate source, plate code and plate number (digits) stay required.
--    The plate_full column is kept so older rows are not lost.
-- 2) Kiosk / business registration: requested kiosk size in metres,
--    as the kiosk terms require (length and width required, height where applicable).

alter table public.vendor_applications
  add column if not exists kiosk_length_m numeric(4,2),
  add column if not exists kiosk_width_m numeric(4,2),
  add column if not exists kiosk_height_m numeric(4,2);

-- Reads a size in metres (accepts Arabic digits and "٫" or "," as decimal separator).
create or replace function public._rm_metres(p jsonb, key text, required boolean, max_m numeric, err text)
returns numeric language plpgsql immutable set search_path = public as $$
declare v text := translate(coalesce(btrim(p ->> key), ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹٫,', '01234567890123456789..');
  n numeric;
begin
  if v = '' then
    if required then raise exception '%', err; end if;
    return null;
  end if;
  if v !~ '^[0-9]{1,2}(\.[0-9]{1,2})?$' then raise exception '%', err; end if;
  n := v::numeric;
  if n < 0.5 or n > max_m then raise exception '%', err; end if;
  return n;
end $$;

create or replace function public.submit_car_application(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
  v_category text; v_make text; v_model text; v_color text; v_origin text; v_spec text; v_notes text;
  v_year int; v_photos text[]; v_ref text;
  v_plate_source text; v_plate_code text; v_plate_number text;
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
  v_plate_source := public._rm_text(p, 'plate_source', 1, 40, 'invalid_plate_source');
  if v_plate_source <> all (array['Abu Dhabi','Dubai','Sharjah','Ajman','Umm Al Quwain','Ras Al Khaimah','Fujairah',
                                  'Saudi Arabia','Oman','Kuwait','Bahrain','Qatar','Other country']) then
    raise exception 'invalid_plate_source';
  end if;
  v_plate_code := public._rm_text(p, 'plate_code', 1, 10, 'invalid_plate_code');
  v_plate_number := translate(coalesce(btrim(p ->> 'plate_number'), ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  if v_plate_number !~ '^[0-9]{1,8}$' then raise exception 'invalid_plate_number'; end if;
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
    plate_source, plate_code, plate_number,
    applicant_name, email, phone, notes, photo_storage_paths, terms_accepted, language)
  values (
    c.o_event_id, v_category, v_make, v_model, v_make || ' ' || v_model, v_year, v_color, v_origin, v_spec,
    v_plate_source, v_plate_code, v_plate_number,
    c.o_name, c.o_email, c.o_phone, v_notes, v_photos, true, c.o_language)
  returning reference_code into v_ref;

  return jsonb_build_object('reference', v_ref);
end $$;

create or replace function public.submit_vendor_application(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
  v_business text; v_type text; v_description text; v_extra text;
  v_length numeric; v_width numeric; v_height numeric;
  v_photos text[]; v_license text[]; v_ref text;
begin
  select * into c from public._rm_common(p, 'vendor');
  v_business := public._rm_text(p, 'business_name', 1, 120, 'invalid_business_name');
  v_type := public._rm_text(p, 'business_type', 1, 80, 'invalid_business_type');
  v_length := public._rm_metres(p, 'kiosk_length', true, 50, 'invalid_kiosk_length');
  v_width := public._rm_metres(p, 'kiosk_width', true, 50, 'invalid_kiosk_width');
  v_height := public._rm_metres(p, 'kiosk_height', false, 10, 'invalid_kiosk_height');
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
    kiosk_length_m, kiosk_width_m, kiosk_height_m,
    license_storage_path, photo_storage_paths, terms_accepted, language)
  values (
    c.o_event_id, v_business, v_type, c.o_name, c.o_email, c.o_phone, v_description, v_extra,
    v_length, v_width, v_height,
    v_license[1], v_photos, true, c.o_language)
  returning reference_code into v_ref;

  return jsonb_build_object('reference', v_ref);
end $$;

revoke all on function public._rm_metres(jsonb, text, boolean, numeric, text) from public, anon, authenticated;
revoke all on function public.submit_car_application(jsonb) from public;
revoke all on function public.submit_vendor_application(jsonb) from public;
grant execute on function public.submit_car_application(jsonb) to anon, authenticated;
grant execute on function public.submit_vendor_application(jsonb) to anon, authenticated;
