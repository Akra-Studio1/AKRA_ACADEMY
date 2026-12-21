-- AKRA Academy · миграция 6: журнал изменений контента и настроек, анонимизация аккаунта,
-- обязательная MFA владельца, защита настроек от секретов, баллы проверок знаний,
-- автоматическая выдача достижения «за все остальные» (Beyond Limits).
-- Закрывает: SA-03, SA-06, SA-09 (часть БД), SA-11. Бизнес-правил не добавляет.

-- ---------- 1. MFA владельца (INF-A1, SA-03) ----------
-- Права owner действуют только в сессии с MFA: aal2 в JWT Supabase.
create or replace function public.current_aal() returns text
language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal',
                  nullif(current_setting('request.jwt.claim.aal', true), ''))
$$;

create or replace function public.is_owner(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = uid and role = 'owner')
     and (uid is distinct from auth.uid() or public.current_aal() = 'aal2')
$$;
-- Примечание: при проверке другого пользователя (uid ≠ текущий) MFA не требуется —
-- это ответ «является ли X владельцем», а не выдача прав текущей сессии.

-- ---------- 2. Журнал изменений контента, цен и настроек (SA-06) ----------
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; diff jsonb; k text; rid text;
begin
  o := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  n := case when tg_op in ('UPDATE','INSERT') then to_jsonb(new) end;
  if tg_op = 'UPDATE' then
    diff := '{}'::jsonb;
    for k in select jsonb_object_keys(n) loop
      if (o -> k) is distinct from (n -> k) then
        diff := diff || jsonb_build_object(k, jsonb_build_object('old', o -> k, 'new', n -> k));
      end if;
    end loop;
    if diff = '{}'::jsonb then return new; end if;
  else
    diff := coalesce(n, o);
  end if;
  rid := coalesce(n ->> 'id', o ->> 'id', n ->> 'key', o ->> 'key',
                  concat_ws(':', coalesce(n, o) ->> 'course_id', coalesce(n, o) ->> 'lesson_version_id',
                                 coalesce(n, o) ->> 'achievement_id', coalesce(n, o) ->> 'lang'));
  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, rid, diff);
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['courses','course_translations','sections','section_translations','modules','module_translations',
                           'lessons','lesson_versions','lesson_version_translations','tasks',
                           'achievement_definitions','achievement_translations','mythic_rewards','platform_settings','user_roles'] loop
    execute format('create trigger audit_changes after insert or update or delete on public.%I
                    for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- ---------- 3. Настройки: секреты сюда не кладутся (SA-11) ----------
alter table public.platform_settings
  add constraint platform_settings_no_secrets
  check (key !~* '(secret|token|password|passwd|service_role|private|api_key|apikey)');

-- ---------- 4. Анонимизация аккаунта (№42, CERT-A2, SA-09) ----------
-- Финансовые записи и учебная история не удаляются: сроки хранения не утверждены (DATA-A1).
-- Снимаются идентифицирующие данные профиля и сертификатов. Удаление записи auth.users
-- выполняет Edge Function через Admin API Supabase уже ПОСЛЕ этой функции.
alter table public.profiles add column anonymized_at timestamptz;

create table public.account_anonymizations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  requested_by uuid,
  reason text not null check (reason in ('user_request', 'owner_action')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.account_anonymizations enable row level security;
alter table public.account_anonymizations force row level security;
revoke all on public.account_anonymizations from anon, authenticated;
create policy owner_read on public.account_anonymizations for select to authenticated using (public.is_owner());
grant select on public.account_anonymizations to authenticated;

create or replace function public.anonymize_account(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare caller uuid := auth.uid(); certs int; res jsonb;
begin
  if caller is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  if caller <> p_user and not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if exists (select 1 from public.user_roles where user_id = p_user and role = 'owner') then
    raise exception 'OWNER_ACCOUNT_CANNOT_BE_ANONYMIZED';     -- защита от потери управления платформой
  end if;
  if exists (select 1 from public.profiles where id = p_user and anonymized_at is not null) then
    raise exception 'ALREADY_ANONYMIZED';
  end if;
  update public.profiles set display_name = null, anonymized_at = now() where id = p_user;
  update public.certificates set display_name = null, anonymized_at = now()
   where user_id = p_user and anonymized_at is null;
  get diagnostics certs = row_count;
  res := jsonb_build_object('certificates_anonymized', certs,
                            'kept', jsonb_build_array('orders','payments','purchases','entitlements','refunds','ap_ledger','learning_activity'),
                            'kept_reason', 'DATA-A1: сроки хранения не утверждены');
  insert into public.account_anonymizations(user_id, requested_by, reason, details)
  values (p_user, caller, case when caller = p_user then 'user_request' else 'owner_action' end, res);
  perform public.write_audit('account.anonymize', 'profiles', p_user::text, res);
  return res;
end $$;

-- Анонимизированный профиль больше не принимает имя (иначе данные вернутся).
create or replace function public.guard_anonymized_profile()
returns trigger language plpgsql as $$
begin
  if old.anonymized_at is not null and new.display_name is not null then
    raise exception 'PROFILE_ANONYMIZED';
  end if;
  return new;
end $$;
create trigger profiles_guard_anonymized before update on public.profiles
  for each row execute function public.guard_anonymized_profile();

-- ---------- 5. Баллы проверок знаний (нужны для 5 достижений каталога) ----------
-- Хранятся факты: балл, максимум, номер попытки. Порог «успешно» здесь НЕ задаётся —
-- он определяется правилами урока (№14) и Edge Function, проверяющей ответы.
create table public.task_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete restrict,
  lesson_version_id uuid not null references public.lesson_versions(id),
  attempt_no integer not null check (attempt_no > 0),
  score numeric(6,2) not null check (score >= 0),
  max_score numeric(6,2) not null check (max_score > 0),
  created_at timestamptz not null default now(),
  check (score <= max_score),
  unique (user_id, task_id, attempt_no)
);
alter table public.task_attempts enable row level security;
alter table public.task_attempts force row level security;
revoke all on public.task_attempts from anon, authenticated;
create policy own_read on public.task_attempts for select to authenticated using (user_id = auth.uid());
create policy owner_all on public.task_attempts for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select on public.task_attempts to authenticated;
grant select, insert on public.task_attempts to service_role;

create or replace function public.record_task_attempt(p_user uuid, p_task uuid, p_version uuid, p_score numeric, p_max numeric)
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from public.tasks t join public.lesson_versions v on v.lesson_id = t.lesson_id
                  where t.id = p_task and v.id = p_version) then raise exception 'VERSION_MISMATCH'; end if;
  select coalesce(max(attempt_no), 0) + 1 into n from public.task_attempts where user_id = p_user and task_id = p_task;
  insert into public.task_attempts(user_id, task_id, lesson_version_id, attempt_no, score, max_score)
  values (p_user, p_task, p_version, n, p_score, p_max);
  return n;
end $$;
revoke execute on function public.record_task_attempt(uuid, uuid, uuid, numeric, numeric) from public, anon, authenticated;
grant execute on function public.record_task_attempt(uuid, uuid, uuid, numeric, numeric) to service_role;

-- ---------- 6. Достижение «за все остальные» (Beyond Limits, №50 — после утверждения каталога) ----------
alter table public.achievement_definitions add column awarded_for_all_others boolean not null default false;
create unique index achievement_one_for_all_others on public.achievement_definitions(awarded_for_all_others) where awarded_for_all_others;

create or replace function public.grant_achievement(p_user uuid, p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare a record; fin record; active_total int; got int;
begin
  select * into a from public.achievement_definitions where code = p_code and is_active;
  if not found then raise exception 'ACHIEVEMENT_NOT_ACTIVE'; end if;
  if a.awarded_for_all_others then raise exception 'AUTO_ONLY: выдаётся автоматически после всех остальных'; end if;
  insert into public.user_achievements(user_id, achievement_id) values (p_user, a.id) on conflict do nothing;
  if not found then return false; end if;
  if public.rarity_ap(a.rarity) > 0 then
    insert into public.ap_ledger(user_id, source, source_id, amount) values (p_user, 'achievement', a.id, public.rarity_ap(a.rarity))
    on conflict do nothing;
  end if;
  select count(*) into active_total from public.achievement_definitions where is_active;
  -- Финальное достижение выдаётся, когда получены все остальные активные
  select * into fin from public.achievement_definitions where is_active and awarded_for_all_others;
  if found then
    select count(*) into got from public.user_achievements ua join public.achievement_definitions d on d.id = ua.achievement_id
     where ua.user_id = p_user and d.is_active and not d.awarded_for_all_others;
    if got = active_total - 1 then
      insert into public.user_achievements(user_id, achievement_id) values (p_user, fin.id) on conflict do nothing;
      if public.rarity_ap(fin.rarity) > 0 then
        insert into public.ap_ledger(user_id, source, source_id, amount) values (p_user, 'achievement', fin.id, public.rarity_ap(fin.rarity))
        on conflict do nothing;
      end if;
    end if;
  end if;
  -- 10% «за все 50» — только после последнего недостающего и только при каталоге ровно из 50 (DISC-A1)
  select count(*) into got from public.user_achievements ua join public.achievement_definitions d on d.id = ua.achievement_id
   where ua.user_id = p_user and d.is_active;
  if active_total = 50 and got = 50 then
    insert into public.earned_discounts(user_id, kind) values (p_user, 'all_achievements') on conflict do nothing;
  end if;
  return true;
end $$;

-- Права на новые функции
revoke execute on function public.anonymize_account(uuid), public.current_aal(), public.audit_row_change(),
  public.guard_anonymized_profile() from public, anon;
grant execute on function public.anonymize_account(uuid), public.current_aal() to authenticated;
