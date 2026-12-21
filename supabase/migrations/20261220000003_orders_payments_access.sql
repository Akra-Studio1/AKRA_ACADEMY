-- AKRA Academy · миграция 3: заказы, ручной Kaspi, покупки, права доступа, возвраты
-- Источники: №10, №36, №46, решения PAY-A1…A3, ACC-A1…A3, ACC-P1, PAY-P1, DISC-A1…A4, REF-A1, PRICE-A1.
-- Открытые вопросы, которые здесь НЕ решены: DISC-O1, DISC-O2 (промокоды), REF-O1, REF-O2, REF-O3.

create type public.order_status as enum ('pending_payment', 'awaiting_confirmation', 'confirmed', 'rejected', 'cancelled');
create type public.payment_status as enum ('confirmed', 'refunded', 'partially_refunded');
create type public.access_status as enum ('pending_payment', 'active', 'expired', 'cancelled', 'refunded', 'revoked');  -- ACC-A3 (№36)

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  course_id uuid not null references public.courses(id) on delete restrict,
  base_price_kzt numeric(12,2) not null check (base_price_kzt >= 0),   -- снимок цены (PRICE-A1)
  discount_percent integer not null default 0 check (discount_percent between 0 and 100),
  final_price_kzt numeric(12,2) not null check (final_price_kzt >= 0),
  status public.order_status not null default 'pending_payment',
  payment_method text not null default 'kaspi_manual' check (payment_method in ('kaspi_manual', 'kaspi_pay_link')), -- PAY-A3
  marked_paid_at timestamptz,
  decided_at timestamptz,
  decided_by uuid references auth.users(id),
  reject_reason text,
  created_at timestamptz not null default now()
);
-- Одна незавершённая заявка на курс у ученика.
create unique index orders_one_open_per_course on public.orders(user_id, course_id)
  where status in ('pending_payment', 'awaiting_confirmation');

create table public.order_discounts (
  order_id uuid not null references public.orders(id) on delete cascade,
  earned_discount_id uuid not null references public.earned_discounts(id),
  percent integer not null,
  primary key (order_id, earned_discount_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  amount_kzt numeric(12,2) not null check (amount_kzt >= 0),
  method text not null,
  status public.payment_status not null default 'confirmed',
  confirmed_by uuid not null references auth.users(id),
  confirmed_at timestamptz not null default now()
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id),
  payment_id uuid not null unique references public.payments(id),
  user_id uuid not null references auth.users(id) on delete restrict,
  course_id uuid not null references public.courses(id),
  price_paid_kzt numeric(12,2) not null,
  created_at timestamptz not null default now()
);

create table public.course_access_entitlements (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid unique references public.purchases(id),
  user_id uuid not null references auth.users(id) on delete restrict,
  course_id uuid not null references public.courses(id),
  status public.access_status not null,
  granted_at timestamptz not null default now(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status_reason text,
  check (ends_at > starts_at)
);
create index entitlements_user_course on public.course_access_entitlements(user_id, course_id);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id),
  percent integer not null check (percent between 1 and 100),
  amount_kzt numeric(12,2) not null check (amount_kzt > 0),
  policy_basis text not null check (policy_basis in ('policy_48h_100', 'policy_96h_50', 'separate_case')),
  reason text not null,
  needs_owner_decision text,   -- например REF-O1, если правило не утверждено
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

-- ---------- Срок доступа: +3 календарных месяца, конец 23:59:59 Asia/Almaty (ACC-A1) ----------
create or replace function public.access_end_for(p_start timestamptz, p_months integer)
returns timestamptz language sql immutable as $$
  -- date + interval 'N months' в PostgreSQL сам переносит на последний день месяца (30.11 + 3 мес = 28.02)
  select ((((p_start at time zone 'Asia/Almaty')::date + make_interval(months => p_months))::date
           + time '23:59:59') at time zone 'Asia/Almaty')
$$;

create or replace function public.has_course_access(p_user uuid, p_course uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.course_access_entitlements
                  where user_id = p_user and course_id = p_course and status = 'active'
                    and starts_at <= now() and now() < ends_at)
$$;

-- ---------- Ученик: создать заказ (цена и скидка — только на сервере) ----------
create or replace function public.create_order(p_course uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c record; disc int; cap int; oid uuid;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into c from public.courses where id = p_course and publication = 'published';
  if not found or c.price_kzt is null then raise exception 'COURSE_NOT_AVAILABLE'; end if;
  -- Заработанные и неиспользованные скидки складываются (DISC-A1). Промокоды не применяются до DISC-O2.
  select coalesce(sum(percent),0) into disc from public.earned_discounts
   where user_id = uid and used_order_id is null
     and not exists (select 1 from public.order_discounts od join public.orders o on o.id = od.order_id
                      where od.earned_discount_id = earned_discounts.id and o.status in ('pending_payment','awaiting_confirmation'));
  -- Максимум из настроек владельца (DISC-A4). Если не задан — ограничения сверх суммы нет (значение по умолчанию: DISC-O1).
  select (value #>> '{}')::int into cap from public.platform_settings where key = 'discounts.max_total_percent';
  if cap is not null then disc := least(disc, cap); end if;
  insert into public.orders(user_id, course_id, base_price_kzt, discount_percent, final_price_kzt)
  values (uid, p_course, c.price_kzt, disc, round(c.price_kzt * (100 - disc) / 100.0, 2))
  returning id into oid;
  insert into public.order_discounts(order_id, earned_discount_id, percent)
  select oid, e.id, e.percent from public.earned_discounts e
   where e.user_id = uid and e.used_order_id is null and disc > 0
     and not exists (select 1 from public.order_discounts od join public.orders o on o.id = od.order_id
                      where od.earned_discount_id = e.id and o.id <> oid and o.status in ('pending_payment','awaiting_confirmation'));
  return oid;
end $$;

-- «Я оплатил» — только отметка. Доступ не выдаётся (PAY-A2).
create or replace function public.mark_order_paid(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.orders set status = 'awaiting_confirmation', marked_paid_at = now()
   where id = p_order and user_id = auth.uid() and status in ('pending_payment', 'rejected');
  if not found then raise exception 'ORDER_NOT_FOUND_OR_WRONG_STATUS'; end if;
end $$;

-- Владелец подтверждает поступление → платёж, покупка, право доступа (PAY-A1, ACC-A1, ACC-A2, ACC-P1).
create or replace function public.owner_confirm_payment(p_order uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare o record; c record; pid uuid; pur uuid; ent uuid; start_at timestamptz; prev_end timestamptz;
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.status = 'confirmed' then raise exception 'ALREADY_CONFIRMED'; end if;     -- повторная обработка не продлевает дважды
  if o.status not in ('awaiting_confirmation', 'pending_payment') then raise exception 'WRONG_STATUS'; end if;
  select * into c from public.courses where id = o.course_id;
  insert into public.payments(order_id, amount_kzt, method, confirmed_by) values (o.id, o.final_price_kzt, o.payment_method, auth.uid())
    returning id into pid;
  insert into public.purchases(order_id, payment_id, user_id, course_id, price_paid_kzt) values (o.id, pid, o.user_id, o.course_id, o.final_price_kzt)
    returning id into pur;
  -- Новый период — после окончания действующего или уже запланированного (ACC-A2).
  select max(ends_at) into prev_end from public.course_access_entitlements
   where user_id = o.user_id and course_id = o.course_id and status = 'active' and ends_at > now();
  start_at := coalesce(prev_end + interval '1 second', now());
  insert into public.course_access_entitlements(purchase_id, user_id, course_id, status, starts_at, ends_at)
  values (pur, o.user_id, o.course_id, 'active', start_at, public.access_end_for(start_at, c.access_duration_months))
  returning id into ent;
  update public.orders set status = 'confirmed', decided_at = now(), decided_by = auth.uid() where id = o.id;
  update public.earned_discounts e set used_order_id = o.id
    from public.order_discounts od where od.order_id = o.id and od.earned_discount_id = e.id and e.used_order_id is null;
  perform public.write_audit('payment.confirm', 'orders', o.id::text, jsonb_build_object('entitlement', ent, 'amount', o.final_price_kzt));
  return ent;
end $$;

-- Платёж не найден → «отклонён» с причиной; ученик может отметить оплату снова (PAY-P1).
create or replace function public.owner_reject_payment(p_order uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  update public.orders set status = 'rejected', reject_reason = p_reason, decided_at = now(), decided_by = auth.uid()
   where id = p_order and status = 'awaiting_confirmation';
  if not found then raise exception 'WRONG_STATUS'; end if;
  perform public.write_audit('payment.reject', 'orders', p_order::text, jsonb_build_object('reason', p_reason));
end $$;

-- ---------- Возврат по политике REF-A1 ----------
-- ≤48 ч — 100%, ≤96 ч — 50%, позже — только отдельный случай (закон, техпроблема, спор) с причиной.
-- Отсчёт — с предоставления доступа. Для продления «в очередь» правило не утверждено (REF-O2) — только separate_case.
create or replace function public.owner_refund(p_payment uuid, p_separate_case_percent integer default null, p_reason text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare p record; e record; hrs numeric; pct int; basis text; rid uuid; note text;
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into p from public.payments where id = p_payment for update;
  if not found or p.status <> 'confirmed' then raise exception 'PAYMENT_NOT_REFUNDABLE'; end if;
  select en.* into e from public.course_access_entitlements en join public.purchases pu on pu.id = en.purchase_id where pu.payment_id = p.id;
  if p_separate_case_percent is not null then
    if coalesce(trim(p_reason),'') = '' then raise exception 'REASON_REQUIRED'; end if;
    pct := p_separate_case_percent; basis := 'separate_case';
  else
    if e.starts_at > e.granted_at + interval '1 minute' then raise exception 'REF_O2_OPEN: правило для продления в очередь не утверждено'; end if;
    hrs := extract(epoch from (now() - e.granted_at)) / 3600;
    if hrs <= 48 then pct := 100; basis := 'policy_48h_100';
    elsif hrs <= 96 then pct := 50; basis := 'policy_96h_50';
    else raise exception 'REFUND_WINDOW_PASSED: прошло больше 96 часов'; end if;
  end if;
  if pct = 100 then
    update public.course_access_entitlements set status = 'refunded', status_reason = basis where id = e.id;  -- полный возврат отзывает доступ
    update public.payments set status = 'refunded' where id = p.id;
  else
    update public.payments set status = 'partially_refunded' where id = p.id;
    note := 'REF-O1: доступ при частичном возврате не определён владельцем — статус доступа не изменён';
  end if;
  insert into public.refunds(payment_id, percent, amount_kzt, policy_basis, reason, needs_owner_decision, created_by)
  values (p.id, pct, round(p.amount_kzt * pct / 100.0, 2), basis, coalesce(p_reason, basis), note, auth.uid())
  returning id into rid;
  -- Возвращать ли использованную скидку — открытый вопрос REF-O3: здесь не меняется.
  perform public.write_audit('payment.refund', 'payments', p.id::text, jsonb_build_object('percent', pct, 'basis', basis));
  return rid;
end $$;
