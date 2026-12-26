-- Интерактив открывается только на своём месте видео (часть 2 ТЗ от 26.12.2026, раздел 4).
-- Правило одно для всех входов (список заданий, прямой запрос к таблице, отправка ответа):
--   ученик дошёл до момента интерактива И посмотрел не меньше половины фрагмента перед ним (от прошлого интерактива или начала).
-- Просмотр берём из video_watch_segments: их длину сервер сверяет с реальным временем, поэтому перемотка и прямые запросы не помогают.
-- Засчитанный интерактив открыт всегда. Размер и правила AP не менялись.

create or replace function public.interactive_gate(p_user uuid, p_version uuid, p_task uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c record; prev int; seen int; hit boolean; need int;
begin
  if exists (select 1 from ap_ledger where user_id = p_user and source = 'task' and source_id = p_task) then return '{"open": true}'; end if;
  select i.at_sec, i.lang into c from lesson_interactions i
    left join video_heartbeats h on h.user_id = p_user and h.lesson_version_id = p_version left join profiles p on p.id = p_user
   where i.lesson_version_id = p_version and i.task_id = p_task order by (i.lang = p.learning_lang) desc nulls last, (i.lang = h.lang) desc nulls last limit 1;
  if not found then return '{"open": false, "from": 0, "need": 0}'; end if;
  select coalesce(max(at_sec), 0) into prev from lesson_interactions where lesson_version_id = p_version and lang = c.lang and at_sec < c.at_sec;
  select coalesce(sum(upper(r) - lower(r)), 0) into seen from (select unnest(range_agg(int4range(greatest(start_sec, prev), least(end_sec, c.at_sec)))) r
    from video_watch_segments where user_id = p_user and lesson_version_id = p_version and end_sec > prev and start_sec < c.at_sec) x;
  -- 1 секунда — округление плеера; момент в самом начале видео (0–1 с) смотреть не требуется
  hit := c.at_sec <= 1 or exists (select 1 from video_watch_segments where user_id = p_user and lesson_version_id = p_version and start_sec < c.at_sec and end_sec >= c.at_sec - 1);
  need := greatest(0, ceil((c.at_sec - prev) / 2.0)::int - seen);
  if hit and (need = 0 or c.at_sec <= 1) then return '{"open": true}'; end if;
  return jsonb_build_object('open', false, 'at', c.at_sec, 'from', prev, 'need', need);
end $$;
revoke all on function public.interactive_gate(uuid, uuid, uuid) from public, anon, authenticated;

/** Для политики доступа к текстам заданий: вопросы будущих интерактивов не видны и прямым запросом. */
create or replace function public.can_read_task(p_task uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case when t.kind <> 'interactive' then true
              else coalesce((select (public.interactive_gate(auth.uid(), v.id, t.id) ->> 'open')::boolean from lesson_versions v where v.lesson_id = t.lesson_id and v.publication = 'published'), false) end
    from tasks t where t.id = p_task $$;
revoke all on function public.can_read_task(uuid) from public, anon; grant execute on function public.can_read_task(uuid) to authenticated;

/** Плеер дошёл до момента: проверяем просмотр и отдаём вопросы. */
create or replace function public.open_interactive(p_task uuid, p_version uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); t record; g jsonb; lng public.lang_code;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into t from tasks where id = p_task and kind = 'interactive'; if not found then raise exception 'INVALID_TASK'; end if;
  if not exists (select 1 from lesson_versions where id = p_version and lesson_id = t.lesson_id and publication = 'published') then raise exception 'NOT_FOUND'; end if;
  if not public.has_course_access(uid, public.lesson_course(t.lesson_id)) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  g := public.interactive_gate(uid, p_version, p_task); if not (g ->> 'open')::boolean then return g; end if;
  select learning_lang into lng from profiles where id = uid;
  return g || (select jsonb_build_object('title', title, 'questions', questions) from task_translations where task_id = p_task and lang = lng);
end $$;
revoke all on function public.open_interactive(uuid, uuid) from public, anon; grant execute on function public.open_interactive(uuid, uuid) to authenticated;

-- Список заданий урока: у закрытого интерактива виден только заголовок и место на шкале
create or replace function public.my_lesson(p_lesson uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lng public.lang_code; i record; v record; t record; h record; base jsonb; langs jsonb;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select learning_lang into lng from public.profiles where id = uid;
  select x.*, c.slug, (select title from course_translations where course_id = x.course_id and lang = lng) as course_name,
         (select title from module_translations where module_id = x.module_id and lang = lng) as module_title
    into i from public.lesson_index x join public.courses c on c.id = x.course_id where x.lesson_id = p_lesson and c.publication = 'published';
  if not found then raise exception 'NOT_FOUND'; end if;
  base := jsonb_build_object('id', i.lesson_id, 'n', i.n, 'title', public.lesson_title(p_lesson, lng), 'course', jsonb_build_object('id', i.slug, 'name', i.course_name), 'module', jsonb_build_object('n', i.module_no, 'title', i.module_title),
    'prev', (select public.lesson_brief(l.lesson_id, lng) from lesson_index l where l.course_id = i.course_id and l.ord = i.ord - 1),
    'next', (select public.lesson_brief(l.lesson_id, lng) || jsonb_build_object('ready', exists (select 1 from lesson_versions q where q.lesson_id = l.lesson_id and q.publication = 'published')) from lesson_index l where l.course_id = i.course_id and l.ord = i.ord + 1));
  if not public.has_course_access(uid, i.course_id) then return base || '{"state":"no_access"}'::jsonb; end if;
  select * into v from public.lesson_versions where lesson_id = p_lesson and publication = 'published';
  if not found then return base || '{"state":"not_ready"}'::jsonb; end if;
  select coalesce(jsonb_agg(lang), '[]'::jsonb) into langs from public.lesson_version_translations where lesson_version_id = v.id and video_ref is not null;
  select * into t from public.lesson_version_translations where lesson_version_id = v.id and lang = lng and video_ref is not null;
  if not found then return base || jsonb_build_object('state', 'lang_missing', 'langs', langs); end if;     -- язык не подменяем (LANG-A1)
  select * into h from public.video_heartbeats where user_id = uid and lesson_version_id = v.id;
  return base || jsonb_build_object('state', 'ok', 'version', v.id, 'lang', lng, 'langs', langs, 'title', t.title, 'goal', t.goal, 'body', t.body, 'video_ref', t.video_ref, 'subtitles_ref', t.subtitles_ref,
    'duration', coalesce(t.duration_sec, v.video_duration_sec), 'position', coalesce(h.position_sec, 0), 'position_at', h.last_received_at, 'watched', coalesce(h.watched_sec, 0), 'video_done', h.reached_50_at is not null,
    'done', exists (select 1 from lesson_completions where user_id = uid and lesson_id = p_lesson),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'kind', k.kind, 'ap', k.ap_value, 'required', k.is_required_for_completion, 'title', x.title, 'questions', case when g.open then x.questions end, 'locked', not g.open, 'pass', k.pass_percent,
          'at', (select at_sec from lesson_interactions where lesson_version_id = v.id and lang = lng and task_id = k.id),
          'got', exists (select 1 from ap_ledger where user_id = uid and source = 'task' and source_id = k.id),
          'skipped', exists (select 1 from task_skips where user_id = uid and task_id = k.id),
          'attempts', (select count(*) from task_attempts where user_id = uid and task_id = k.id),
          'best', (select max(score) from task_attempts where user_id = uid and task_id = k.id)) order by k.position), '[]'::jsonb)
        from tasks k left join task_translations x on x.task_id = k.id and x.lang = lng
          cross join lateral (select k.kind <> 'interactive' or (public.interactive_gate(uid, v.id, k.id) ->> 'open')::boolean as open) g where k.lesson_id = p_lesson));
end $$;

-- Ответ на задание: закрытый интерактив не принимается; после ошибки приходит верный ответ и объяснение
create or replace function public.submit_task(p_task uuid, p_version uuid, p_answers jsonb, p_seconds integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t record; k record; lng text; n int; got int := 0; r boolean; res jsonb := '[]'::jsonb; ok boolean; att int; fresh boolean := false; done boolean := false; news jsonb := '[]'::jsonb;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into t from public.tasks where id = p_task and kind <> 'video';
  if not found then raise exception 'INVALID_TASK'; end if;
  if not exists (select 1 from public.lesson_versions where id = p_version and lesson_id = t.lesson_id and publication = 'published') then raise exception 'NOT_FOUND'; end if;
  if not public.has_course_access(uid, public.lesson_course(t.lesson_id)) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  if t.kind = 'interactive' and not (public.interactive_gate(uid, p_version, p_task) ->> 'open')::boolean then raise exception 'INTERACTIVE_LOCKED'; end if;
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
  -- Разбор и верные ответы — сразу после попытки: ошибка не останавливает урок. AP — только за верно выполненное задание
  return jsonb_build_object('passed', ok, 'score', got, 'max', n, 'results', res, 'attempt', att, 'ap', case when fresh then t.ap_value else 0 end,
    'hint', case when not ok then k.hint ->> coalesce(lng, 'ru') end,
    'explanation', k.explanation ->> coalesce(lng, 'ru'), 'answers', case when not ok then (select jsonb_agg(case when e ->> 'type' in ('open', 'check') then null else e -> 'v' end order by o) from jsonb_array_elements(k.answers) with ordinality q(e, o)) end, 'lesson_completed', done, 'achievements', news);
end $$;

drop policy access_read on public.task_translations;
create policy access_read on public.task_translations for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and public.has_course_access(auth.uid(), public.lesson_course(t.lesson_id))) and public.can_read_task(task_id));
