-- AKRA Academy · миграция 2: задания, AP, просмотр видео, активные дни, достижения, заработанные скидки
-- Источники: №01 §5–8, №11, №13, решения AP-A1, AP-A2, LES-A2, VID-A1, DAY-A1, ACH-A1…A5, DISC-A1, DISC-A2.

create type public.task_kind as enum ('video', 'interactive', 'practice', 'recap');
create type public.ap_source as enum ('task', 'achievement');
create type public.activity_kind as enum ('lesson_completed', 'interactive_completed', 'practice_submitted', 'test_passed', 'video_50');  -- DAY-A1
create type public.rarity as enum ('spawn', 'uncommon', 'epic', 'ascended', 'mythic');   -- ACH-A1
create type public.earned_discount_kind as enum ('streak_50', 'all_achievements');      -- DISC-A1

-- ---------- Задания урока ----------
-- Задание привязано к логическому уроку, а не к версии: AP за задание выдаются один раз
-- даже после обновления урока (AP-A2).
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete restrict,
  kind public.task_kind not null,
  position integer not null check (position > 0),
  ap_value integer not null check (ap_value between 0 and 100),
  is_required_for_completion boolean not null default false,
  unique (lesson_id, position)
);
create unique index tasks_one_video_per_lesson on public.tasks(lesson_id) where kind = 'video';

-- Сумма AP за урок не больше 100; по типам — не больше 20/30/30/20 (AP-A1).
create or replace function public.guard_lesson_ap_budget()
returns trigger language plpgsql as $$
declare total int; by_kind int; cap int;
begin
  select coalesce(sum(ap_value),0) into total from public.tasks where lesson_id = new.lesson_id;
  if total > 100 then raise exception 'AP_BUDGET: сумма AP урока % > 100', total using errcode = 'P0001'; end if;
  cap := case new.kind when 'video' then 20 when 'interactive' then 30 when 'practice' then 30 when 'recap' then 20 end;
  select coalesce(sum(ap_value),0) into by_kind from public.tasks where lesson_id = new.lesson_id and kind = new.kind;
  if by_kind > cap then raise exception 'AP_BUDGET: AP типа % = % > %', new.kind, by_kind, cap using errcode = 'P0001'; end if;
  return null;
end $$;
create constraint trigger tasks_ap_budget after insert or update on public.tasks
  deferrable initially deferred for each row execute function public.guard_lesson_ap_budget();

-- ---------- Журнал AP: одна запись на источник ----------
create table public.ap_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  source public.ap_source not null,
  source_id uuid not null,
  lesson_version_id uuid references public.lesson_versions(id),   -- для истории: на какой версии получено
  amount integer not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, source, source_id)                              -- защита от повторной выдачи
);

-- ---------- Активные учебные дни (DAY-A1) ----------
create table public.learning_activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind public.activity_kind not null,
  ref_id uuid,
  occurred_at timestamptz not null default now(),
  local_day date not null    -- день по Asia/Almaty, вычисляется триггером
);
create index learning_activity_user_day on public.learning_activity(user_id, local_day);

create or replace function public.set_activity_local_day()
returns trigger language plpgsql as $$
begin
  new.local_day := (new.occurred_at at time zone 'Asia/Almaty')::date;
  return new;
end $$;
create trigger learning_activity_local_day before insert on public.learning_activity
  for each row execute function public.set_activity_local_day();

-- Длина серии подряд идущих активных дней, заканчивающейся днём p_day.
create or replace function public.streak_ending_on(p_user uuid, p_day date)
returns integer language plpgsql stable as $$
declare d date := p_day; n int := 0;
begin
  while exists (select 1 from public.learning_activity where user_id = p_user and local_day = d) loop
    n := n + 1; d := d - 1;
  end loop;
  return n;
end $$;

-- Текущая серия: активность сегодня или вчера по Asia/Almaty, иначе 0.
create or replace function public.current_streak(p_user uuid default auth.uid())
returns integer language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Almaty')::date; s int;
begin
  if p_user is distinct from auth.uid() and not public.is_owner() then raise exception 'FORBIDDEN'; end if;
  s := public.streak_ending_on(p_user, today);
  if s = 0 then s := public.streak_ending_on(p_user, today - 1); end if;
  return s;
end $$;

-- ---------- Заработанные скидки: каждая выдаётся один раз (DISC-A1, DISC-A2) ----------
create table public.earned_discounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind public.earned_discount_kind not null,
  percent integer not null default 10 check (percent = 10),
  earned_at timestamptz not null default now(),
  used_order_id uuid,          -- заполняется при использовании; срока нет (DISC-A2)
  unique (user_id, kind)
);

create or replace function public.after_activity_check_streak()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.streak_ending_on(new.user_id, new.local_day) >= 50 then
    insert into public.earned_discounts(user_id, kind) values (new.user_id, 'streak_50')
    on conflict (user_id, kind) do nothing;
  end if;
  return null;
end $$;
create trigger learning_activity_streak after insert on public.learning_activity
  for each row execute function public.after_activity_check_streak();

-- ---------- Просмотр видео по уникальным секундам (VID-A1) ----------
create table public.video_heartbeats (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_version_id uuid not null references public.lesson_versions(id) on delete cascade,
  last_received_at timestamptz not null,
  primary key (user_id, lesson_version_id)
);
create table public.video_watch_segments (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_version_id uuid not null references public.lesson_versions(id) on delete cascade,
  start_sec integer not null check (start_sec >= 0),
  end_sec integer not null,
  received_at timestamptz not null default now(),
  check (end_sec > start_sec)
);
create index video_watch_segments_user_version on public.video_watch_segments(user_id, lesson_version_id);

-- Объединение отрезков: сколько уникальных секунд реально просмотрено.
create or replace function public.watched_unique_seconds(p_user uuid, p_version uuid)
returns integer language sql stable as $$
  with s as (
    select start_sec, end_sec,
           max(end_sec) over (order by start_sec, end_sec rows between unbounded preceding and 1 preceding) as prev_max
      from public.video_watch_segments where user_id = p_user and lesson_version_id = p_version
  ), g as (
    select start_sec, end_sec, sum(case when prev_max is null or start_sec > prev_max then 1 else 0 end)
           over (order by start_sec, end_sec) as grp from s
  )
  select coalesce(sum(e - b), 0)::int from (select min(start_sec) b, max(end_sec) e from g group by grp) x
$$;

-- Плеер присылает просмотренный отрезок раз в ≤15 секунд. Перемотка вперёд не засчитывается:
-- отрезок не может быть длиннее реального времени с прошлого сигнала (+3 с допуска).
create or replace function public.record_watch_segment(p_version uuid, p_start integer, p_end integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v record; hb timestamptz; allowed numeric; watched int; vtask record; course uuid;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select lv.*, l.id as lid into v from public.lesson_versions lv join public.lessons l on l.id = lv.lesson_id where lv.id = p_version;
  if not found or v.publication <> 'published' then raise exception 'NOT_FOUND'; end if;
  select s.course_id into course from public.lessons l join public.modules m on m.id = l.module_id join public.sections s on s.id = m.section_id where l.id = v.lid;
  if not public.has_course_access(uid, course) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  if p_start < 0 or p_end <= p_start or p_end > v.video_duration_sec then raise exception 'INVALID_SEGMENT'; end if;
  select last_received_at into hb from public.video_heartbeats where user_id = uid and lesson_version_id = p_version for update;
  allowed := case when hb is null then 15 else extract(epoch from (now() - hb)) + 3 end;
  if (p_end - p_start) > least(allowed, 18) then
    insert into public.video_heartbeats values (uid, p_version, now())
      on conflict (user_id, lesson_version_id) do update set last_received_at = excluded.last_received_at;
    return jsonb_build_object('accepted', false, 'reason', 'SEGMENT_LONGER_THAN_ELAPSED_TIME');
  end if;
  insert into public.video_watch_segments(user_id, lesson_version_id, start_sec, end_sec) values (uid, p_version, p_start, p_end);
  insert into public.video_heartbeats values (uid, p_version, now())
    on conflict (user_id, lesson_version_id) do update set last_received_at = excluded.last_received_at;
  watched := public.watched_unique_seconds(uid, p_version);
  if watched * 2 >= v.video_duration_sec then
    select * into vtask from public.tasks where lesson_id = v.lid and kind = 'video';
    if found then
      insert into public.ap_ledger(user_id, source, source_id, lesson_version_id, amount)
      values (uid, 'task', vtask.id, p_version, vtask.ap_value) on conflict do nothing;
      if found then
        insert into public.learning_activity(user_id, kind, ref_id) values (uid, 'video_50', p_version);
      end if;
    end if;
  end if;
  return jsonb_build_object('accepted', true, 'watched_seconds', watched, 'duration', v.video_duration_sec,
                            'confirmed_50', watched * 2 >= v.video_duration_sec);
end $$;

-- Завершение интерактива, практики, закрепления. Ответы проверяет Edge Function,
-- поэтому вызов разрешён только service_role (клиент не может «засчитать» себе задание).
create or replace function public.complete_task(p_user uuid, p_task uuid, p_version uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare t record; ok boolean;
begin
  select * into t from public.tasks where id = p_task;
  if not found or t.kind = 'video' then raise exception 'INVALID_TASK'; end if;
  if not exists (select 1 from public.lesson_versions where id = p_version and lesson_id = t.lesson_id) then
    raise exception 'VERSION_MISMATCH';
  end if;
  insert into public.ap_ledger(user_id, source, source_id, lesson_version_id, amount)
  values (p_user, 'task', p_task, p_version, t.ap_value) on conflict do nothing;
  ok := found;
  if ok then
    insert into public.learning_activity(user_id, kind, ref_id)
    values (p_user, case t.kind when 'interactive' then 'interactive_completed'::public.activity_kind
                                when 'practice' then 'practice_submitted' else 'test_passed' end, p_task);
  end if;
  return ok;   -- false: задание уже засчитано, AP повторно не начислены
end $$;

-- Завершение урока: видео ≥50% и все обязательные задания. Пропуск интерактива не блокирует (LES-A2).
create table public.lesson_completions (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  lesson_version_id uuid not null references public.lesson_versions(id),
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create or replace function public.complete_lesson(p_version uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v record;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v from public.lesson_versions where id = p_version and publication = 'published';
  if not found then raise exception 'NOT_FOUND'; end if;
  if public.watched_unique_seconds(uid, p_version) * 2 < v.video_duration_sec then raise exception 'VIDEO_NOT_WATCHED'; end if;
  if exists (select 1 from public.tasks t where t.lesson_id = v.lesson_id and t.is_required_for_completion and t.kind <> 'video'
             and not exists (select 1 from public.ap_ledger a where a.user_id = uid and a.source = 'task' and a.source_id = t.id)) then
    raise exception 'REQUIRED_TASK_MISSING';
  end if;
  insert into public.lesson_completions(user_id, lesson_id, lesson_version_id) values (uid, v.lesson_id, p_version)
  on conflict do nothing;
  if found then insert into public.learning_activity(user_id, kind, ref_id) values (uid, 'lesson_completed', v.lesson_id); end if;
  return true;
end $$;

-- ---------- Достижения (ACH-A1…A5) ----------
create or replace function public.rarity_ap(r public.rarity) returns integer language sql immutable as $$
  select case r when 'spawn' then 5 when 'uncommon' then 10 when 'epic' then 15 when 'ascended' then 20 else 0 end
$$;

create table public.achievement_definitions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  catalog_no integer unique check (catalog_no between 1 and 50),
  rarity public.rarity not null,
  requires_all_courses boolean not null default false,   -- ACH-A2
  is_secret boolean not null default false,
  is_active boolean not null default false               -- активируется после утверждения каталога
);
create table public.achievement_translations (
  achievement_id uuid not null references public.achievement_definitions(id) on delete cascade,
  lang public.lang_code not null,
  name text not null,
  description text not null,
  primary key (achievement_id, lang)
);
create table public.user_achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id uuid not null references public.achievement_definitions(id),
  earned_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);
-- MYTHIC: реальный материал, открывается сразу (ACH-A4).
create table public.mythic_rewards (
  achievement_id uuid not null references public.achievement_definitions(id) on delete cascade,
  lang public.lang_code not null,
  kind text not null check (kind in ('video_lesson', 'cheatsheet', 'resource', 'bonus')),
  title text not null,
  resource_ref text not null,
  primary key (achievement_id, lang)
);
create table public.mythic_reward_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id uuid not null references public.achievement_definitions(id),
  claimed_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- Выдача достижения (вызывает серверная логика проверки условий).
create or replace function public.grant_achievement(p_user uuid, p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare a record; active_total int; got int;
begin
  select * into a from public.achievement_definitions where code = p_code and is_active;
  if not found then raise exception 'ACHIEVEMENT_NOT_ACTIVE'; end if;
  insert into public.user_achievements(user_id, achievement_id) values (p_user, a.id) on conflict do nothing;
  if not found then return false; end if;
  if public.rarity_ap(a.rarity) > 0 then
    insert into public.ap_ledger(user_id, source, source_id, amount) values (p_user, 'achievement', a.id, public.rarity_ap(a.rarity))
    on conflict do nothing;
  end if;
  -- 10% за все 50: только после последнего недостающего, и только при полном каталоге из 50
  select count(*) into active_total from public.achievement_definitions where is_active;
  select count(*) into got from public.user_achievements ua join public.achievement_definitions d on d.id = ua.achievement_id
   where ua.user_id = p_user and d.is_active;
  if active_total = 50 and got = 50 then
    insert into public.earned_discounts(user_id, kind) values (p_user, 'all_achievements') on conflict do nothing;
  end if;
  return true;
end $$;

-- «Получить награду»: раскрывает материал на языке обучения ученика.
create or replace function public.claim_mythic_reward(p_achievement uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); lng public.lang_code; r record;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  if not exists (select 1 from public.user_achievements ua join public.achievement_definitions d on d.id = ua.achievement_id
                 where ua.user_id = uid and ua.achievement_id = p_achievement and d.rarity = 'mythic') then
    raise exception 'NOT_EARNED' using errcode = '42501';
  end if;
  select learning_lang into lng from public.profiles where id = uid;
  select * into r from public.mythic_rewards where achievement_id = p_achievement and lang = coalesce(lng, 'ru');
  if not found then raise exception 'REWARD_NOT_CONFIGURED'; end if;   -- без подмены языка (LANG-A1)
  insert into public.mythic_reward_claims(user_id, achievement_id) values (uid, p_achievement) on conflict do nothing;
  return jsonb_build_object('kind', r.kind, 'title', r.title, 'resource_ref', r.resource_ref);
end $$;
