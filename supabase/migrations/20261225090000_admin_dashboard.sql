-- Admin dashboard: admin list, the seven application statuses, an activity log
-- (status / fee / payment changes, internal notes, deletions), event editing and
-- deleting uploaded files. Additive: the previous admin page keeps working.

------------------------------------------------------------------
-- 1. Who is an admin
------------------------------------------------------------------
create table if not exists public.admin_users (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;
insert into public.admin_users (email) values ('retromoto.971@gmail.com') on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users
                  where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

------------------------------------------------------------------
-- 2. Statuses
--   pending            Pending review
--   approved           Approved, awaiting payment
--   payment_completed  Payment completed
--   confirmed          Confirmed
--   rejected           Rejected
--   payment_failed     Payment failed
--   cancelled          Cancelled
--   needs_info         Old value from the previous admin page (kept so it still works)
------------------------------------------------------------------
alter table public.car_applications drop constraint if exists car_applications_status_check;
alter table public.car_applications add constraint car_applications_status_check
  check (status in ('pending','approved','payment_completed','confirmed','rejected','payment_failed','cancelled','needs_info'));
alter table public.vendor_applications drop constraint if exists vendor_applications_status_check;
alter table public.vendor_applications add constraint vendor_applications_status_check
  check (status in ('pending','approved','payment_completed','confirmed','rejected','payment_failed','cancelled','needs_info'));

------------------------------------------------------------------
-- 3. Activity log (also holds internal notes)
------------------------------------------------------------------
create table if not exists public.application_activity (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('car','vendor')),
  application_id uuid not null,
  reference_code text,
  action text not null check (action in ('submitted','status','fee','payment','note','deleted')),
  from_value text,
  to_value text,
  note text check (note is null or char_length(note) <= 2000),
  actor text not null default 'system',
  created_at timestamptz not null default now()
);
create index if not exists application_activity_app_idx on public.application_activity (application_id, created_at);
create index if not exists application_activity_time_idx on public.application_activity (created_at desc);
alter table public.application_activity enable row level security;
revoke all on public.application_activity from anon, authenticated;
grant select on public.application_activity to authenticated;
drop policy if exists "Admins read activity" on public.application_activity;
create policy "Admins read activity" on public.application_activity
  for select to authenticated using (public.is_admin());

create or replace function public._rm_actor() returns text
language sql stable set search_path = public as $$
  select coalesce(nullif(auth.jwt() ->> 'email', ''),
                  case when auth.jwt() ->> 'role' = 'service_role' then 'system' else 'applicant' end);
$$;

create or replace function public._rm_log_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  k text := case when tg_table_name = 'car_applications' then 'car' else 'vendor' end;
  a text := public._rm_actor();
begin
  if tg_op = 'INSERT' then
    insert into public.application_activity (kind, application_id, reference_code, action, to_value, actor)
    values (k, new.id, new.reference_code, 'submitted', new.status, a);
    return new;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      insert into public.application_activity (kind, application_id, reference_code, action, from_value, to_value, actor)
      values (k, new.id, new.reference_code, 'status', old.status, new.status, a);
    end if;
    if new.fee_amount is distinct from old.fee_amount then
      insert into public.application_activity (kind, application_id, reference_code, action, from_value, to_value, actor)
      values (k, new.id, new.reference_code, 'fee', old.fee_amount::text, new.fee_amount::text, a);
    end if;
    if new.payment_status is distinct from old.payment_status then
      insert into public.application_activity (kind, application_id, reference_code, action, from_value, to_value, actor)
      values (k, new.id, new.reference_code, 'payment', old.payment_status, new.payment_status, a);
    end if;
    return new;
  else
    -- Deleted: keep only the reference and who did it, not the applicant's details.
    insert into public.application_activity (kind, application_id, reference_code, action, from_value, actor)
    values (k, old.id, old.reference_code, 'deleted', old.status, a);
    return old;
  end if;
end $$;
revoke all on function public._rm_log_application() from public, anon, authenticated;

drop trigger if exists car_applications_activity on public.car_applications;
create trigger car_applications_activity after insert or update or delete on public.car_applications
  for each row execute function public._rm_log_application();
drop trigger if exists vendor_applications_activity on public.vendor_applications;
create trigger vendor_applications_activity after insert or update or delete on public.vendor_applications
  for each row execute function public._rm_log_application();

-- Existing applications get a "submitted" entry so their history starts at the right time.
insert into public.application_activity (kind, application_id, reference_code, action, to_value, actor, created_at)
select 'car', c.id, c.reference_code, 'submitted', 'pending', 'applicant', c.created_at
  from public.car_applications c
 where not exists (select 1 from public.application_activity x where x.application_id = c.id);
insert into public.application_activity (kind, application_id, reference_code, action, to_value, actor, created_at)
select 'vendor', v.id, v.reference_code, 'submitted', 'pending', 'applicant', v.created_at
  from public.vendor_applications v
 where not exists (select 1 from public.application_activity x where x.application_id = v.id);

------------------------------------------------------------------
-- 4. Admin actions
------------------------------------------------------------------
create or replace function public.admin_update_application(p_kind text, p_id uuid, p_status text default null, p_fee numeric default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  cur_status text; cur_fee numeric; cur_pay text;
  v_status text; v_fee numeric; v_pay text; allowed text[];
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_kind = 'car' then
    select status, fee_amount, payment_status into cur_status, cur_fee, cur_pay
      from public.car_applications where id = p_id for update;
  elsif p_kind = 'vendor' then
    select status, fee_amount, payment_status into cur_status, cur_fee, cur_pay
      from public.vendor_applications where id = p_id for update;
  else
    raise exception 'invalid_kind';
  end if;
  if not found then raise exception 'not_found'; end if;

  if p_fee is not null and (p_fee < 0 or p_fee > 100000 or scale(p_fee) > 2) then raise exception 'invalid_fee'; end if;
  if p_fee is not null and p_fee is distinct from cur_fee and cur_pay = 'paid' then raise exception 'fee_locked'; end if;
  v_fee := coalesce(p_fee, cur_fee);
  v_status := coalesce(nullif(p_status, ''), cur_status);

  if v_status <> cur_status then
    allowed := case cur_status
      when 'pending'           then array['approved','rejected','cancelled']
      when 'needs_info'        then array['pending','approved','rejected','cancelled']
      when 'approved'          then array['pending','payment_completed','payment_failed','rejected','cancelled']
      when 'payment_failed'    then array['approved','payment_completed','cancelled']
      when 'payment_completed' then array['confirmed','cancelled']
      when 'confirmed'         then array['payment_completed','cancelled']
      when 'rejected'          then array['pending']
      when 'cancelled'         then array['pending']
      else array[]::text[] end;
    if not (v_status = any (allowed)) then raise exception 'invalid_transition'; end if;
    if v_status = 'approved' and coalesce(v_fee, 0) <= 0 then raise exception 'fee_required'; end if;
  end if;

  v_pay := case
    when v_status in ('payment_completed','confirmed') then 'paid'
    when v_status = 'payment_failed' then 'failed'
    when v_status in ('pending','approved') and cur_pay = 'failed' then 'unpaid'
    else cur_pay end;

  if p_kind = 'car' then
    update public.car_applications set status = v_status, fee_amount = v_fee, payment_status = v_pay where id = p_id;
  else
    update public.vendor_applications set status = v_status, fee_amount = v_fee, payment_status = v_pay where id = p_id;
  end if;
  return jsonb_build_object('status', v_status, 'fee_amount', v_fee, 'payment_status', v_pay);
end $$;

create or replace function public.admin_add_note(p_kind text, p_id uuid, p_note text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_ref text; v_note text := btrim(coalesce(p_note, ''));
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if char_length(v_note) < 1 or char_length(v_note) > 2000 then raise exception 'invalid_note'; end if;
  if p_kind = 'car' then select reference_code into v_ref from public.car_applications where id = p_id;
  elsif p_kind = 'vendor' then select reference_code into v_ref from public.vendor_applications where id = p_id;
  else raise exception 'invalid_kind'; end if;
  if not found then raise exception 'not_found'; end if;
  insert into public.application_activity (kind, application_id, reference_code, action, note, actor)
  values (p_kind, p_id, v_ref, 'note', v_note, public._rm_actor());
  return jsonb_build_object('ok', true);
end $$;

-- Files are removed by the admin page (Storage API) before this is called.
create or replace function public.admin_delete_application(p_kind text, p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_ref text;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_kind = 'car' then delete from public.car_applications where id = p_id returning reference_code into v_ref;
  elsif p_kind = 'vendor' then delete from public.vendor_applications where id = p_id returning reference_code into v_ref;
  else raise exception 'invalid_kind'; end if;
  if v_ref is null then raise exception 'not_found'; end if;
  return jsonb_build_object('reference', v_ref);
end $$;

revoke all on function public.admin_update_application(text, uuid, text, numeric) from public, anon;
revoke all on function public.admin_add_note(text, uuid, text) from public, anon;
revoke all on function public.admin_delete_application(text, uuid) from public, anon;
grant execute on function public.admin_update_application(text, uuid, text, numeric) to authenticated;
grant execute on function public.admin_add_note(text, uuid, text) to authenticated;
grant execute on function public.admin_delete_application(text, uuid) to authenticated;
revoke all on function public._rm_actor() from public, anon, authenticated;

------------------------------------------------------------------
-- 5. Admin access rules (same admin as before, now from admin_users)
------------------------------------------------------------------
drop policy if exists "Retro Moto admin reads car applications" on public.car_applications;
drop policy if exists "Retro Moto admin updates car applications" on public.car_applications;
drop policy if exists "Retro Moto admin reads vendor applications" on public.vendor_applications;
drop policy if exists "Retro Moto admin updates vendor applications" on public.vendor_applications;
drop policy if exists "Admins read car applications" on public.car_applications;
drop policy if exists "Admins update car applications" on public.car_applications;
drop policy if exists "Admins read vendor applications" on public.vendor_applications;
drop policy if exists "Admins update vendor applications" on public.vendor_applications;
create policy "Admins read car applications" on public.car_applications
  for select to authenticated using (public.is_admin());
create policy "Admins update car applications" on public.car_applications
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins read vendor applications" on public.vendor_applications
  for select to authenticated using (public.is_admin());
create policy "Admins update vendor applications" on public.vendor_applications
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Retro Moto admin reads all events" on public.events;
drop policy if exists "Admins read all events" on public.events;
drop policy if exists "Admins add events" on public.events;
drop policy if exists "Admins edit events" on public.events;
create policy "Admins read all events" on public.events
  for select to authenticated using (public.is_admin());
create policy "Admins add events" on public.events
  for insert to authenticated with check (public.is_admin());
create policy "Admins edit events" on public.events
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
alter table public.events drop constraint if exists events_end_after_start;
alter table public.events add constraint events_end_after_start
  check (ends_at is null or starts_at is null or ends_at >= starts_at) not valid;

drop policy if exists "Retro Moto admin reads vendor licenses" on storage.objects;
drop policy if exists "Admins read uploads" on storage.objects;
drop policy if exists "Admins delete uploads" on storage.objects;
create policy "Admins read uploads" on storage.objects
  for select to authenticated using (bucket_id = 'vendor-licenses' and public.is_admin());
create policy "Admins delete uploads" on storage.objects
  for delete to authenticated using (bucket_id = 'vendor-licenses' and public.is_admin());
