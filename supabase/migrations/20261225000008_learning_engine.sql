-- AKRA Academy · миграция 8: учебный движок (ТЗ владельца 25.12.2026, разделы 4, 5, 9, 13)
-- Вопросы заданий на трёх языках, проверка ответов на сервере, таймкоды интерактивов, пропуски,
-- позиция просмотра, скорость 1–1,5×, автоматическое завершение урока, сценарии, хранилище видео.
-- Правильные ответы лежат в task_keys: ученику эта таблица недоступна ни напрямую, ни через функции.

-- ---------- 1. Профиль берёт данные из формы регистрации ----------
alter table public.profiles
  add column consent_version text check (char_length(consent_version) <= 40),
  add column consent_at timestamptz;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles(id, display_name, interface_lang, learning_lang, consent_version, consent_at)
  values (new.id, nullif(left(trim(m ->> 'display_name'), 80), ''),
          (case when m ->> 'interface_lang' in ('ru','kk','en') then m ->> 'interface_lang' else 'ru' end)::public.lang_code,
          (case when m ->> 'learning_lang' in ('ru','kk','en') then m ->> 'learning_lang' else 'ru' end)::public.lang_code,
          left(m ->> 'consent_version', 40), case when coalesce(m ->> 'consent_version', '') <> '' then now() end)
  on conflict do nothing;
  insert into public.user_roles(user_id, role) values (new.id, 'student') on conflict do nothing;   -- роль из формы не берётся никогда
  return new;
end $$;

-- ---------- 2. Содержание заданий ----------
alter table public.tasks add column pass_percent integer not null default 100 check (pass_percent between 1 and 100);

-- questions: [{"type":"single|multi|order|match|number|text|check|open","q":"…","options":["…"],"code":"…"}]
create table public.task_translations (
  task_id uuid not null references public.tasks(id) on delete cascade,
  lang public.lang_code not null,
  title text not null check (char_length(title) between 1 and 200),
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 20),
  is_machine_translated boolean not null default false,
  primary key (task_id, lang)
);
-- answers: [{"type":"single","v":1}, {"type":"number","v":12.5,"tol":0.1}, {"type":"open","min":20} …]; подсказки и разбор — по языкам
create table public.task_keys (
  task_id uuid primary key references public.tasks(id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) between 1 and 20),
  hint jsonb not null default '{}'::jsonb,
  explanation jsonb not null default '{}'::jsonb
);

-- ---------- 3. Урок: длительность и озвучка по языкам, таймкоды, сценарий ----------
alter table public.lesson_version_translations
  add column goal text check (char_length(goal) <= 600),
  add column duration_sec integer check (duration_sec > 0),
  add column voice_ref text;
alter table public.lesson_versions add column visuals_ref text;

create table public.lesson_interactions (
  lesson_version_id uuid not null,
  lang public.lang_code not null,
  task_id uuid not null references public.tasks(id) on delete cascade,
  at_sec integer not null check (at_sec >= 0),
  primary key (lesson_version_id, lang, task_id),
  foreign key (lesson_version_id, lang) references public.lesson_version_translations(lesson_version_id, lang) on delete cascade
);

-- scenes: [{"t":"hook|explain|demo|interactive|practice|recap","title":"…","say":"текст диктора","show":"что на экране","sec":40}]
create table public.lesson_scripts (
  lesson_version_id uuid not null references public.lesson_versions(id) on delete cascade,
  lang public.lang_code not null,
  scenes jsonb not null check (jsonb_typeof(scenes) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (lesson_version_id, lang)
);

-- Какие языки обязательны для публикации. По решению LANG-A1 — все три; список меняет владелец в админке.
create or replace function public.required_langs() returns public.lang_code[]
language sql stable security definer set search_path = public as $$
  select coalesce((select array(select jsonb_array_elements_text(value)::public.lang_code) from public.platform_settings
                    where key = 'content.required_langs' and jsonb_typeof(value) = 'array' and jsonb_array_length(value) > 0),
                  enum_range(null::public.lang_code))
$$;

create or replace function public.guard_lesson_publication()
returns trigger language plpgsql security definer set search_path = public as $$
declare need public.lang_code[] := public.required_langs(); missing int; bad int;
begin
  if new.publication = 'published' and (tg_op = 'INSERT' or old.publication is distinct from 'published') then
    if new.production <> 'ready' then
      raise exception 'PUBLISH_BLOCKED: производство не завершено (production=%)', new.production using errcode = 'P0001';
    end if;
    if new.quality <> 'approved' then
      raise exception 'PUBLISH_BLOCKED: проверка качества не пройдена (quality=%)', new.quality using errcode = 'P0001';
    end if;
    select cardinality(need) - count(*) into missing from public.lesson_version_translations t
     where t.lesson_version_id = new.id and t.lang = any(need) and char_length(t.title) > 0 and t.video_ref is not null;
    if missing > 0 then
      raise exception 'PUBLISH_BLOCKED: нет % из % обязательных языковых версий', missing, cardinality(need) using errcode = 'P0001';
    end if;
    -- Задания без ответов или без перевода ученик выполнить не сможет
    select count(*) into bad from public.tasks t cross join unnest(need) l
     where t.lesson_id = new.lesson_id and t.kind <> 'video'
       and not exists (select 1 from public.task_translations x join public.task_keys k on k.task_id = x.task_id
                        where x.task_id = t.id and x.lang = l and jsonb_array_length(x.questions) = jsonb_array_length(k.answers));
    if bad > 0 then raise exception 'PUBLISH_BLOCKED: у заданий урока не заполнены вопросы или ответы (%)', bad using errcode = 'P0001'; end if;
    -- У каждого интерактива должен быть момент появления внутри видео
    select count(*) into bad from public.tasks t cross join unnest(need) l
     where t.lesson_id = new.lesson_id and t.kind = 'interactive'
       and not exists (select 1 from public.lesson_interactions i join public.lesson_version_translations x on x.lesson_version_id = i.lesson_version_id and x.lang = i.lang
                        where i.lesson_version_id = new.id and i.task_id = t.id and i.lang = l and i.at_sec < coalesce(x.duration_sec, new.video_duration_sec));
    if bad > 0 then raise exception 'PUBLISH_BLOCKED: не указан момент появления интерактива в видео (%)', bad using errcode = 'P0001'; end if;
    new.published_at := now();
  end if;
  return new;
end $$;

-- ---------- 4. Прогресс просмотра и попытки ----------
alter table public.video_heartbeats
  add column position_sec integer not null default 0 check (position_sec >= 0),
  add column watched_sec integer not null default 0 check (watched_sec >= 0),
  add column lang public.lang_code not null default 'ru',
  add column reached_50_at timestamptz,
  add column reached_100_at timestamptz;

alter table public.task_attempts
  add column answers jsonb,
  add column passed boolean not null default false,
  add column seconds_spent integer check (seconds_spent between 0 and 86400);

create table public.task_skips (
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  lesson_version_id uuid not null references public.lesson_versions(id) on delete cascade,
  skipped_at timestamptz not null default now(),
  primary key (user_id, task_id)
);

-- ---------- 5. Проверка одного ответа ----------
create or replace function public.grade_answer(k jsonb, a jsonb)
returns boolean language plpgsql immutable set search_path = public as $$
begin
  if a is null or a = 'null'::jsonb then return false; end if;
  case k ->> 'type'
    when 'single' then return a = k -> 'v';
    when 'multi' then return jsonb_typeof(a) = 'array'
      and (select array_agg(distinct x order by x) from jsonb_array_elements_text(a) x)
        = (select array_agg(distinct x order by x) from jsonb_array_elements_text(k -> 'v') x);
    when 'order', 'match' then return a = k -> 'v';
    when 'number' then return abs(replace(replace(replace(a #>> '{}', ' ', ''), ' ', ''), ',', '.')::numeric - (k ->> 'v')::numeric) <= coalesce((k ->> 'tol')::numeric, 0);
    when 'text' then return exists (select 1 from jsonb_array_elements_text(k -> 'v') x
                                     where lower(regexp_replace(trim(x), '\s+', ' ', 'g')) = lower(regexp_replace(trim(a #>> '{}'), '\s+', ' ', 'g')));
    when 'check' then return a = 'true'::jsonb;                                       -- пункт чек-листа самопроверки
    when 'open' then return char_length(trim(a #>> '{}')) >= coalesce((k ->> 'min')::int, 1); -- развёрнутый ответ: засчитывается отправка
    else return false;
  end case;
exception when invalid_text_representation or numeric_value_out_of_range then return false;   -- вместо числа прислали текст
end $$;

-- Проверка условий достижений вызывается после каждого учебного события. Правила — в миграции 10.
create function public.check_achievements(p_user uuid) returns jsonb
language sql stable set search_path = public as $$ select '[]'::jsonb $$;

-- ---------- 6. Завершение урока ----------
create or replace function public.try_complete_lesson(p_user uuid, p_version uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare lid uuid;
begin
  select lesson_id into lid from public.lesson_versions where id = p_version;
  if lid is null then return false; end if;
  if exists (select 1 from public.lesson_completions where user_id = p_user and lesson_id = lid) then return true; end if;
  if not exists (select 1 from public.video_heartbeats where user_id = p_user and lesson_version_id = p_version and reached_50_at is not null) then return false; end if;
  if exists (select 1 from public.tasks t where t.lesson_id = lid and t.is_required_for_completion and t.kind <> 'video'
             and not exists (select 1 from public.ap_ledger a where a.user_id = p_user and a.source = 'task' and a.source_id = t.id)) then return false; end if;
  insert into public.lesson_completions(user_id, lesson_id, lesson_version_id) values (p_user, lid, p_version) on conflict do nothing;
  if found then insert into public.learning_activity(user_id, kind, ref_id) values (p_user, 'lesson_completed', lid); end if;
  return true;
end $$;

create or replace function public.complete_lesson(p_version uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v record;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v from public.lesson_versions where id = p_version and publication = 'published';
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.has_course_access(uid, public.lesson_course(v.lesson_id)) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  if not exists (select 1 from public.video_heartbeats where user_id = uid and lesson_version_id = p_version and reached_50_at is not null) then
    raise exception 'VIDEO_NOT_WATCHED'; end if;
  if not public.try_complete_lesson(uid, p_version) then raise exception 'REQUIRED_TASK_MISSING'; end if;
  return true;
end $$;

-- ---------- 7. Сигнал плеера: просмотренный отрезок, позиция, скорость до 1,5× ----------
drop function public.record_watch_segment(uuid, integer, integer);
create function public.record_watch_segment(p_version uuid, p_start integer, p_end integer, p_lang public.lang_code default 'ru')
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v record; hb record; dur int; allowed numeric; watched int; vtask record; ap int := 0; done boolean; news jsonb := '[]'::jsonb;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select lv.id, lv.lesson_id, coalesce(t.duration_sec, lv.video_duration_sec) as dur into v
    from public.lesson_versions lv left join public.lesson_version_translations t on t.lesson_version_id = lv.id and t.lang = p_lang
   where lv.id = p_version and lv.publication = 'published';
  if not found or v.dur is null then raise exception 'NOT_FOUND'; end if;
  dur := v.dur;
  if not public.has_course_access(uid, public.lesson_course(v.lesson_id)) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  if p_start < 0 or p_end <= p_start or p_end > dur then raise exception 'INVALID_SEGMENT'; end if;
  -- Первый сигнал: запас 10 секунд (при 1,5× и допуске 3 с — отрезок до 18 секунд), затем только реальное время
  insert into public.video_heartbeats(user_id, lesson_version_id, last_received_at) values (uid, p_version, clock_timestamp() - interval '10 seconds')
    on conflict (user_id, lesson_version_id) do nothing;
  select * into hb from public.video_heartbeats where user_id = uid and lesson_version_id = p_version for update;
  allowed := least(extract(epoch from (clock_timestamp() - hb.last_received_at)) * 1.5 + 3, 26);
  if (p_end - p_start) > allowed then
    update public.video_heartbeats set last_received_at = clock_timestamp() where user_id = uid and lesson_version_id = p_version;
    return jsonb_build_object('accepted', false, 'reason', 'SEGMENT_LONGER_THAN_ELAPSED_TIME');
  end if;
  insert into public.video_watch_segments(user_id, lesson_version_id, start_sec, end_sec) values (uid, p_version, p_start, p_end);
  watched := public.watched_unique_seconds(uid, p_version);
  update public.video_heartbeats set last_received_at = clock_timestamp(), position_sec = p_end, watched_sec = watched, lang = p_lang,
         reached_50_at = coalesce(reached_50_at, case when watched * 2 >= dur then now() end),
         reached_100_at = coalesce(reached_100_at, case when watched >= dur - 2 then now() end)       -- 2 секунды — округление плеера
   where user_id = uid and lesson_version_id = p_version;
  if watched * 2 >= dur and hb.reached_50_at is null then
    select * into vtask from public.tasks where lesson_id = v.lesson_id and kind = 'video';
    if found then
      insert into public.ap_ledger(user_id, source, source_id, lesson_version_id, amount) values (uid, 'task', vtask.id, p_version, vtask.ap_value) on conflict do nothing;
      if found then ap := vtask.ap_value; insert into public.learning_activity(user_id, kind, ref_id) values (uid, 'video_50', p_version); end if;
    end if;
  end if;
  done := case when watched * 2 >= dur then public.try_complete_lesson(uid, p_version) else false end;
  if (watched * 2 >= dur and hb.reached_50_at is null) or (watched >= dur - 2 and hb.reached_100_at is null) then news := public.check_achievements(uid); end if;
  return jsonb_build_object('accepted', true, 'watched_seconds', watched, 'duration', dur, 'confirmed_50', watched * 2 >= dur, 'ap', ap, 'lesson_completed', done, 'achievements', news);
end $$;

-- ---------- 8. Ответ ученика: проверяет сервер, AP — один раз ----------
create or replace function public.submit_task(p_task uuid, p_version uuid, p_answers jsonb, p_seconds integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t record; k record; lng text; n int; got int := 0; r boolean; res jsonb := '[]'::jsonb; ok boolean; att int; fresh boolean := false; done boolean := false; news jsonb := '[]'::jsonb;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into t from public.tasks where id = p_task and kind <> 'video';
  if not found then raise exception 'INVALID_TASK'; end if;
  if not exists (select 1 from public.lesson_versions where id = p_version and lesson_id = t.lesson_id and publication = 'published') then raise exception 'NOT_FOUND'; end if;
  if not public.has_course_access(uid, public.lesson_course(t.lesson_id)) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text || p_task::text, 0));                      -- два одновременных ответа идут по очереди
  if (select count(*) from public.task_attempts where user_id = uid and created_at > now() - interval '1 minute') >= 30 then raise exception 'TOO_MANY_ATTEMPTS'; end if;
  select * into k from public.task_keys where task_id = p_task;
  if not found then raise exception 'TASK_NOT_READY'; end if;
  if jsonb_typeof(p_answers) is distinct from 'array' or pg_column_size(p_answers) > 20000 then raise exception 'INVALID_ANSWER'; end if;
  n := jsonb_array_length(k.answers);
  for i in 0 .. n - 1 loop
    r := public.grade_answer(k.answers -> i, p_answers -> i);
    got := got + r::int; res := res || to_jsonb(r);
  end loop;
  ok := got * 100 >= n * t.pass_percent;
  select coalesce(max(attempt_no), 0) + 1 into att from public.task_attempts where user_id = uid and task_id = p_task;
  insert into public.task_attempts(user_id, task_id, lesson_version_id, attempt_no, score, max_score, answers, passed, seconds_spent)
  values (uid, p_task, p_version, att, got, n, p_answers, ok, least(greatest(coalesce(p_seconds, 0), 0), 86400));
  if ok then
    fresh := public.complete_task(uid, p_task, p_version);
    -- Повторение пройденного — тоже учебный день (DAY-A1; DAY-O2, вариант Б): не больше одной записи на задание в сутки, без AP
    if not fresh then
      insert into public.learning_activity(user_id, kind, ref_id)
      select uid, (case t.kind when 'interactive' then 'interactive_completed' when 'practice' then 'practice_submitted' else 'test_passed' end)::public.activity_kind, p_task
       where not exists (select 1 from public.learning_activity where user_id = uid and ref_id = p_task and local_day = (now() at time zone 'Asia/Almaty')::date);
    end if;
    done := public.try_complete_lesson(uid, p_version);
  end if;
  news := public.check_achievements(uid);
  select learning_lang::text into lng from public.profiles where id = uid;
  -- Разбор — после верного ответа или со второй ошибки; после первой ошибки — только подсказка (№14 §5)
  return jsonb_build_object('passed', ok, 'score', got, 'max', n, 'results', res, 'attempt', att, 'ap', case when fresh then t.ap_value else 0 end,
    'hint', case when not ok then k.hint ->> coalesce(lng, 'ru') end,
    'explanation', case when ok or att >= 2 then k.explanation ->> coalesce(lng, 'ru') end, 'lesson_completed', done, 'achievements', news);
end $$;

create or replace function public.skip_task(p_task uuid, p_version uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t record;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into t from public.tasks where id = p_task and kind = 'interactive';
  if not found then raise exception 'INVALID_TASK'; end if;
  if not exists (select 1 from public.lesson_versions where id = p_version and lesson_id = t.lesson_id and publication = 'published') then raise exception 'NOT_FOUND'; end if;
  if not public.has_course_access(uid, public.lesson_course(t.lesson_id)) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  if not exists (select 1 from public.ap_ledger where user_id = uid and source = 'task' and source_id = p_task) then
    insert into public.task_skips(user_id, task_id, lesson_version_id) values (uid, p_task, p_version) on conflict do nothing;
  end if;
end $$;

-- ---------- 9. Порядок модулей и уроков можно менять ----------
alter table public.modules drop constraint modules_section_id_position_key,
  add constraint modules_section_id_position_key unique (section_id, position) deferrable initially immediate;
alter table public.lessons drop constraint lessons_module_id_position_key,
  add constraint lessons_module_id_position_key unique (module_id, position) deferrable initially immediate;
alter table public.sections drop constraint sections_course_id_position_key,
  add constraint sections_course_id_position_key unique (course_id, position) deferrable initially immediate;

create or replace function public.owner_swap(p_kind text, p_a uuid, p_b uuid)
returns void language plpgsql security definer set search_path = public as $$
declare tbl text; parent text; n int;
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select x.t, x.p into tbl, parent from (values ('module', 'modules', 'section_id'), ('lesson', 'lessons', 'module_id'), ('section', 'sections', 'course_id')) x(k, t, p) where x.k = p_kind;
  if tbl is null then raise exception 'INVALID_KIND'; end if;
  execute format('update public.%1$I x set position = y.position from public.%1$I y where x.id in ($1, $2) and y.id in ($1, $2) and x.id <> y.id and x.%2$I = y.%2$I', tbl, parent) using p_a, p_b;
  get diagnostics n = row_count;
  if n <> 2 then raise exception 'SWAP_FAILED: менять местами можно только соседей одного раздела или модуля'; end if;
end $$;

-- ---------- 10. Нумерация: модули сквозные по курсу, урок = «модуль.позиция» ----------
create view public.module_index as
select m.id as module_id, s.id as section_id, s.course_id, s.position as section_pos,
       row_number() over (partition by s.course_id order by s.position, m.position)::int as module_no
  from public.modules m join public.sections s on s.id = m.section_id;
create view public.lesson_index as
select l.id as lesson_id, i.module_id, i.section_id, i.course_id, i.section_pos, i.module_no, l.position as lesson_pos,
       i.module_no || '.' || l.position as n, row_number() over (partition by i.course_id order by i.module_no, l.position)::int as ord
  from public.lessons l join public.module_index i on i.module_id = l.module_id;

-- ---------- 11. Хранилище видео (Supabase Storage, закрытое) ----------
-- Путь файла: <id версии урока>/<язык>.mp4. Файл отдаётся только по временной ссылке тому, у кого есть доступ к курсу.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-videos', 'lesson-videos', false, 52428800, array['video/mp4', 'video/webm']),
       ('materials', 'materials', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'audio/mpeg', 'text/plain', 'text/vtt'])
on conflict (id) do nothing;

create or replace function public.can_watch_object(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return exists (select 1 from public.lesson_versions v where v.id = split_part(p_name, '/', 1)::uuid and v.publication = 'published'
                   and public.has_course_access(auth.uid(), public.lesson_course(v.lesson_id)));
exception when invalid_text_representation then return false;
end $$;
create policy akra_owner_files on storage.objects for all to authenticated
  using (bucket_id in ('lesson-videos', 'materials') and public.is_owner()) with check (bucket_id in ('lesson-videos', 'materials') and public.is_owner());
create policy akra_lesson_video_read on storage.objects for select to authenticated
  using (bucket_id = 'lesson-videos' and public.can_watch_object(name));

-- ---------- 12. Защита новых таблиц ----------
do $$ declare t text; begin
  foreach t in array array['task_translations', 'task_keys', 'lesson_interactions', 'lesson_scripts', 'task_skips'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);          -- строки фильтрует RLS: только владелец
    execute format('create trigger audit_changes after insert or update or delete on public.%I for each row execute function public.audit_row_change()', t);
  end loop;
end $$;
drop trigger audit_changes on public.task_skips;                                                     -- действия ученика в журнал владельца не пишутся
revoke insert, update, delete on public.task_skips from authenticated;
create policy own_read on public.task_skips for select to authenticated using (user_id = auth.uid());
create policy own_read on public.video_heartbeats for select to authenticated using (user_id = auth.uid());
create policy access_read on public.task_translations for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and public.has_course_access(auth.uid(), public.lesson_course(t.lesson_id))));
create policy access_read on public.lesson_interactions for select to authenticated
  using (exists (select 1 from public.lesson_versions v where v.id = lesson_version_id and v.publication = 'published'
                   and public.has_course_access(auth.uid(), public.lesson_course(v.lesson_id))));
-- task_keys и lesson_scripts: политики для ученика нет — видит только владелец.
revoke all on public.module_index, public.lesson_index from anon, authenticated;
