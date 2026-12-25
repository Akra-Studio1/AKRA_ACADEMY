-- AKRA Academy · миграция 9: цены, открытие продаж, промокоды, расчёт скидки, ручное управление доступом и AP
-- Источник: ТЗ владельца 25.12.2026, разделы 5, 7, 8, 11. Все расчёты — только на сервере.

-- ---------- 1. Продажи открывает владелец ----------
-- Курс может быть виден в каталоге с программой и ценой, но купить его нельзя, пока владелец не открыл продажи.
alter table public.courses add column sales_open boolean not null default false;

-- ---------- 2. Размеры заработанных скидок — из настроек ----------
alter table public.earned_discounts drop constraint earned_discounts_percent_check,
  add constraint earned_discounts_percent_check check (percent between 1 and 100);

create or replace function public.setting_int(p_key text, p_default integer)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from public.platform_settings where key = p_key and value #>> '{}' ~ '^\d{1,6}$'), p_default)
$$;

create or replace function public.after_activity_check_streak()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.streak_ending_on(new.user_id, new.local_day) >= public.setting_int('discounts.streak_days', 50) then
    insert into public.earned_discounts(user_id, kind, percent) values (new.user_id, 'streak_50', public.setting_int('discounts.streak_percent', 10))
    on conflict (user_id, kind) do nothing;
  end if;
  return null;
end $$;

-- ---------- 3. Промокоды ----------
create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{3,32}$'),
  percent integer not null check (percent between 1 and 100),
  course_id uuid references public.courses(id) on delete cascade,      -- пусто: для любого курса
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  max_uses integer check (max_uses > 0),                                -- пусто: без общего лимита
  per_user integer not null default 1 check (per_user > 0),
  is_active boolean not null default true,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
alter table public.orders
  add column promo_id uuid references public.promo_codes(id),
  add column promo_percent integer check (promo_percent between 1 and 100);

-- Использования считаются по заказам: отменённый заказ код освобождает.
create or replace function public.promo_uses(p_promo uuid, p_user uuid default null)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.orders where promo_id = p_promo and status <> 'cancelled' and (p_user is null or user_id = p_user)
$$;

-- ---------- 4. Единый расчёт цены: его видит ученик и по нему же создаётся заказ ----------
-- Промокод и заработанная скидка: применяется большая, заработанная при этом не тратится (DISC-O2, вариант Б).
-- Итог округляется вниз до целого тенге: такую сумму ученик и переводит в Kaspi.
-- Владелец может разрешить сложение настройкой discounts.promo_stacks = true. Общий максимум — discounts.max_total_percent.
create or replace function public.quote_order(p_course uuid, p_promo text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); c record; p record; pid uuid; ids uuid[]; e int; cap int; pr int := 0; perr text; stack boolean; pct int; use_e boolean; use_p boolean;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into c from public.courses where id = p_course and publication = 'published';
  if not found or c.price_kzt is null then raise exception 'COURSE_NOT_AVAILABLE'; end if;
  select coalesce(array_agg(d.id), '{}'), coalesce(sum(d.percent), 0) into ids, e from public.earned_discounts d
   where d.user_id = uid and d.used_order_id is null
     and not exists (select 1 from public.order_discounts od join public.orders o on o.id = od.order_id
                      where od.earned_discount_id = d.id and o.status in ('pending_payment', 'awaiting_confirmation', 'rejected'));
  if coalesce(trim(p_promo), '') <> '' then
    select * into p from public.promo_codes where code = upper(trim(p_promo));
    perr := case when not found or not p.is_active or p.starts_at > now() then 'PROMO_NOT_FOUND'
                 when p.ends_at is not null and p.ends_at <= now() then 'PROMO_EXPIRED'
                 when p.course_id is not null and p.course_id <> p_course then 'PROMO_OTHER_COURSE'
                 when p.max_uses is not null and public.promo_uses(p.id) >= p.max_uses then 'PROMO_LIMIT'
                 when public.promo_uses(p.id, uid) >= p.per_user then 'PROMO_ALREADY_USED' end;
    if perr is null then pr := p.percent; pid := p.id; end if;
  end if;
  select coalesce((value #>> '{}')::boolean, false) into stack from public.platform_settings where key = 'discounts.promo_stacks';
  cap := public.setting_int('discounts.max_total_percent', 100);
  use_p := pr > 0 and (coalesce(stack, false) or pr > e);
  use_e := e > 0 and (coalesce(stack, false) or not use_p);
  pct := least((case when use_e then e else 0 end) + (case when use_p then pr else 0 end), cap, 100);
  return jsonb_build_object('course_id', c.id, 'base', c.price_kzt, 'percent', pct, 'final', floor(c.price_kzt * (100 - pct) / 100.0), 'cap', cap,
    'earned', e, 'earned_used', use_e, 'earned_ids', case when use_e then to_jsonb(ids) else '[]'::jsonb end,
    'promo', pr, 'promo_used', use_p, 'promo_id', case when use_p then pid end, 'promo_error', perr,
    'months', c.access_duration_months, 'sales_open', c.sales_open);
end $$;

drop function public.create_order(uuid);
create function public.create_order(p_course uuid, p_promo text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); q jsonb; oid uuid;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended('order' || uid::text, 0));                                   -- заказы одного ученика — по очереди
  if coalesce(trim(p_promo), '') <> '' then perform 1 from public.promo_codes where code = upper(trim(p_promo)) for update; end if;  -- лимит кода не перебрать
  q := public.quote_order(p_course, p_promo);
  if not (q ->> 'sales_open')::boolean then raise exception 'SALES_CLOSED'; end if;
  if q ->> 'promo_error' is not null then raise exception '%', q ->> 'promo_error'; end if;
  insert into public.orders(user_id, course_id, base_price_kzt, discount_percent, final_price_kzt, promo_id, promo_percent)
  values (uid, p_course, (q ->> 'base')::numeric, (q ->> 'percent')::int, (q ->> 'final')::numeric, (q ->> 'promo_id')::uuid, case when (q ->> 'promo_used')::boolean then (q ->> 'promo')::int end)
  returning id into oid;
  insert into public.order_discounts(order_id, earned_discount_id, percent)
  select oid, e.id, e.percent from public.earned_discounts e where e.id in (select x::uuid from jsonb_array_elements_text(q -> 'earned_ids') x);
  return oid;
end $$;

-- ---------- 5. Состояние доступа из шести статусов ТЗ ----------
create or replace function public.access_state(p_status public.access_status, p_ends timestamptz)
returns text language sql stable set search_path = public as $$
  select case when p_status = 'active' and p_ends <= now() then 'expired' else p_status::text end
$$;

-- ---------- 6. Ручное управление владельца (каждое действие — с причиной и в журнал) ----------
create or replace function public.owner_grant_access(p_user uuid, p_course uuid, p_months integer, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare prev_end timestamptz; start_at timestamptz; ent uuid;
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  if p_months not between 1 and 24 then raise exception 'INVALID_MONTHS'; end if;
  select max(ends_at) into prev_end from public.course_access_entitlements where user_id = p_user and course_id = p_course and status = 'active' and ends_at > now();
  start_at := coalesce(prev_end + interval '1 second', now());
  insert into public.course_access_entitlements(user_id, course_id, status, starts_at, ends_at, status_reason)
  values (p_user, p_course, 'active', start_at, public.access_end_for(start_at, p_months), 'Выдано владельцем: ' || trim(p_reason)) returning id into ent;
  perform public.write_audit('access.grant', 'course_access_entitlements', ent::text, jsonb_build_object('user', p_user, 'course', p_course, 'months', p_months, 'reason', p_reason));
  return ent;
end $$;

-- p_status: revoked | cancelled закрывают доступ, active — возвращает закрытый; p_days продлевает или сокращает срок.
create or replace function public.owner_update_access(p_entitlement uuid, p_status public.access_status, p_days integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare e record;
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  if p_status not in ('active', 'revoked', 'cancelled') then raise exception 'INVALID_STATUS'; end if;
  select * into e from public.course_access_entitlements where id = p_entitlement for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if e.status = 'refunded' then raise exception 'REFUNDED_CANNOT_CHANGE'; end if;
  update public.course_access_entitlements set status = p_status, ends_at = greatest(e.ends_at + make_interval(days => coalesce(p_days, 0)), e.starts_at + interval '1 minute'), status_reason = trim(p_reason) where id = e.id;
  perform public.write_audit('access.update', 'course_access_entitlements', e.id::text,
    jsonb_build_object('user', e.user_id, 'status', jsonb_build_object('old', e.status, 'new', p_status), 'days', coalesce(p_days, 0), 'reason', p_reason));
end $$;

alter type public.ap_source add value if not exists 'manual';
alter table public.ap_ledger add column note text check (char_length(note) <= 300);
alter table public.ap_ledger drop constraint ap_ledger_amount_check,
  add constraint ap_ledger_amount_check check (amount >= 0 or source::text = 'manual');

create or replace function public.owner_adjust_ap(p_user uuid, p_amount integer, p_reason text)
returns integer language plpgsql security definer set search_path = public as $$
declare total int;
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  if p_amount = 0 or abs(p_amount) > 10000 then raise exception 'INVALID_AMOUNT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ap' || p_user::text, 0));
  select coalesce(sum(amount), 0) into total from public.ap_ledger where user_id = p_user;
  if total + p_amount < 0 then raise exception 'AP_BELOW_ZERO'; end if;
  insert into public.ap_ledger(user_id, source, source_id, amount, note) values (p_user, 'manual', gen_random_uuid(), p_amount, trim(p_reason));
  perform public.write_audit('ap.adjust', 'ap_ledger', p_user::text, jsonb_build_object('amount', p_amount, 'reason', p_reason, 'total', total + p_amount));
  return total + p_amount;
end $$;

-- ---------- 7. Защита ----------
alter table public.promo_codes enable row level security;
alter table public.promo_codes force row level security;
revoke all on public.promo_codes from anon, authenticated;
create policy owner_all on public.promo_codes for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update, delete on public.promo_codes to authenticated;           -- ученик таблицу кодов не видит: проверка только через quote_order
create trigger audit_changes after insert or update or delete on public.promo_codes for each row execute function public.audit_row_change();
