-- Payments (Stripe Checkout) and emails (Resend).
-- Each application gets a private payment-link token. Stripe confirms payments to the
-- server, which records them here; the status then changes automatically.

alter table public.car_applications
  add column if not exists payment_token text,
  add column if not exists stripe_session_id text,
  add column if not exists stripe_payment_intent text,
  add column if not exists amount_paid numeric(10,2),
  add column if not exists paid_at timestamptz,
  add column if not exists submitted_email_at timestamptz,
  add column if not exists notified_status text;
alter table public.vendor_applications
  add column if not exists payment_token text,
  add column if not exists stripe_session_id text,
  add column if not exists stripe_payment_intent text,
  add column if not exists amount_paid numeric(10,2),
  add column if not exists paid_at timestamptz,
  add column if not exists submitted_email_at timestamptz,
  add column if not exists notified_status text;

update public.car_applications
   set payment_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
 where payment_token is null;
update public.vendor_applications
   set payment_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
 where payment_token is null;
alter table public.car_applications
  alter column payment_token set default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  alter column payment_token set not null;
alter table public.vendor_applications
  alter column payment_token set default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  alter column payment_token set not null;
create unique index if not exists car_applications_payment_token_key on public.car_applications (payment_token);
create unique index if not exists vendor_applications_payment_token_key on public.vendor_applications (payment_token);
create index if not exists car_applications_stripe_session_idx on public.car_applications (stripe_session_id);
create index if not exists vendor_applications_stripe_session_idx on public.vendor_applications (stripe_session_id);

-- Emails sent are shown in each application's history.
alter table public.application_activity drop constraint if exists application_activity_action_check;
alter table public.application_activity add constraint application_activity_action_check
  check (action in ('submitted','status','fee','payment','note','deleted','email'));

-- Who made a change: Stripe (set inside payment_record), the signed-in admin, the server, or the applicant.
create or replace function public._rm_actor() returns text
language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('rm.actor', true), ''),
                  nullif(auth.jwt() ->> 'email', ''),
                  case when auth.jwt() ->> 'role' = 'service_role' then 'system' else 'applicant' end);
$$;
revoke all on function public._rm_actor() from public, anon, authenticated;

-- Called only by the server after Stripe confirms (or fails) a payment. Safe to call twice.
create or replace function public.payment_record(p_kind text, p_id uuid, p_result text, p_session text,
                                                 p_intent text, p_amount numeric, p_currency text default 'aed')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  cur_status text; cur_pay text; cur_fee numeric; v_ref text;
  new_status text; new_pay text; v_note text;
begin
  perform set_config('rm.actor', 'stripe', true);
  if p_kind = 'car' then
    select status, payment_status, fee_amount, reference_code into cur_status, cur_pay, cur_fee, v_ref
      from public.car_applications where id = p_id for update;
  elsif p_kind = 'vendor' then
    select status, payment_status, fee_amount, reference_code into cur_status, cur_pay, cur_fee, v_ref
      from public.vendor_applications where id = p_id for update;
  else
    raise exception 'invalid_kind';
  end if;
  if not found then raise exception 'not_found'; end if;
  if cur_pay = 'paid' then
    return jsonb_build_object('already', true, 'status', cur_status, 'payment_status', cur_pay);
  end if;

  if p_result = 'paid' then
    new_pay := 'paid';
    new_status := case when cur_status in ('pending','needs_info','approved','payment_failed') then 'payment_completed' else cur_status end;
    if new_status = cur_status and cur_status not in ('payment_completed','confirmed') then
      v_note := format('Payment received while the status was "%s". Check whether a refund is needed.', cur_status);
    end if;
    if lower(coalesce(p_currency, '')) <> 'aed' or p_amount is distinct from cur_fee then
      v_note := concat_ws(' ', v_note, format('Amount paid (%s %s) differs from the fee (AED %s).', upper(coalesce(p_currency, '?')), p_amount, coalesce(cur_fee::text, 'not set')));
    end if;
  elsif p_result = 'failed' then
    new_pay := 'failed';
    new_status := case when cur_status = 'approved' then 'payment_failed' else cur_status end;
  else
    raise exception 'invalid_result';
  end if;

  if p_kind = 'car' then
    update public.car_applications
       set status = new_status, payment_status = new_pay,
           stripe_session_id = coalesce(p_session, stripe_session_id),
           stripe_payment_intent = coalesce(p_intent, stripe_payment_intent),
           amount_paid = case when new_pay = 'paid' then p_amount else amount_paid end,
           paid_at = case when new_pay = 'paid' then now() else paid_at end
     where id = p_id;
  else
    update public.vendor_applications
       set status = new_status, payment_status = new_pay,
           stripe_session_id = coalesce(p_session, stripe_session_id),
           stripe_payment_intent = coalesce(p_intent, stripe_payment_intent),
           amount_paid = case when new_pay = 'paid' then p_amount else amount_paid end,
           paid_at = case when new_pay = 'paid' then now() else paid_at end
     where id = p_id;
  end if;
  if v_note is not null then
    insert into public.application_activity (kind, application_id, reference_code, action, note, actor)
    values (p_kind, p_id, v_ref, 'note', v_note, 'stripe');
  end if;
  return jsonb_build_object('already', false, 'status', new_status, 'payment_status', new_pay);
end $$;
revoke all on function public.payment_record(text, uuid, text, text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.payment_record(text, uuid, text, text, text, numeric, text) to service_role;
