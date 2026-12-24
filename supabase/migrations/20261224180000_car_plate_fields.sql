-- Car registration: vehicle plate details (required for new applications).
-- Existing applications keep empty plate fields.
alter table public.car_applications
  add column if not exists plate_full text,
  add column if not exists plate_source text,
  add column if not exists plate_code text,
  add column if not exists plate_number text;

create or replace function public.submit_car_application(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
  v_category text; v_make text; v_model text; v_color text; v_origin text; v_spec text; v_notes text;
  v_year int; v_photos text[]; v_ref text;
  v_plate_full text; v_plate_source text; v_plate_code text; v_plate_number text;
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
  v_plate_full := public._rm_text(p, 'plate_full', 1, 20, 'invalid_plate_full');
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
    plate_full, plate_source, plate_code, plate_number,
    applicant_name, email, phone, notes, photo_storage_paths, terms_accepted, language)
  values (
    c.o_event_id, v_category, v_make, v_model, v_make || ' ' || v_model, v_year, v_color, v_origin, v_spec,
    v_plate_full, v_plate_source, v_plate_code, v_plate_number,
    c.o_name, c.o_email, c.o_phone, v_notes, v_photos, true, c.o_language)
  returning reference_code into v_ref;

  return jsonb_build_object('reference', v_ref);
end $$;

revoke all on function public.submit_car_application(jsonb) from public;
grant execute on function public.submit_car_application(jsonb) to anon, authenticated;
