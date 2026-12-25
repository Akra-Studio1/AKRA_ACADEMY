-- AKRA Academy · миграция 11: чтение данных для сайта и кабинета ученика
-- Источник: ТЗ владельца 25.12.2026, разделы 3, 4, 9. Каждая функция отдаёт готовый набор для одного экрана
-- и показывает только данные самого ученика (auth.uid()).

create or replace function public.lesson_title(p_lesson uuid, p_lang public.lang_code)
returns text language sql stable security definer set search_path = public as $$
  select t.title from public.lesson_versions v join public.lesson_version_translations t on t.lesson_version_id = v.id and t.lang = p_lang
   where v.lesson_id = p_lesson order by (v.publication = 'published') desc, v.version_no desc limit 1
$$;
create or replace function public.lesson_brief(p_lesson uuid, p_lang public.lang_code)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', i.lesson_id, 'n', i.n, 'title', public.lesson_title(i.lesson_id, p_lang), 'course', c.slug)
    from public.lesson_index i join public.courses c on c.id = i.course_id where i.lesson_id = p_lesson
$$;

-- ---------- Каталог: программа курсов, цены, готовность (видят все) ----------
create or replace function public.catalog()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'uid', c.id, 'id', c.slug, 'price', c.price_kzt, 'sales_open', c.sales_open, 'months', c.access_duration_months,
    'name', (select title from course_translations where course_id = c.id order by lang limit 1),
    'goal', (select jsonb_object_agg(lang, coalesce(description, '')) from course_translations where course_id = c.id),
    'sections', (select coalesce(jsonb_agg(jsonb_build_object('id', chr(64 + s.position), 'title', (select jsonb_object_agg(lang, title) from section_translations where section_id = s.id),
                   'modules', (select coalesce(jsonb_agg(module_no order by module_no), '[]'::jsonb) from module_index where section_id = s.id)) order by s.position), '[]'::jsonb) from sections s where s.course_id = c.id),
    'modules', (select coalesce(jsonb_agg(jsonb_build_object('n', m.module_no,
                   'title', (select jsonb_object_agg(lang, title) from module_translations where module_id = m.module_id),
                   'goal', (select jsonb_object_agg(lang, coalesce(goal, '')) from module_translations where module_id = m.module_id),
                   'lessons', (select coalesce(jsonb_agg(jsonb_build_object('id', l.lesson_id, 'n', l.n,
                                 'title', (select jsonb_object_agg(x, public.lesson_title(l.lesson_id, x)) from unnest(enum_range(null::public.lang_code)) x),
                                 'ready', exists (select 1 from lesson_versions v where v.lesson_id = l.lesson_id and v.publication = 'published')) order by l.lesson_pos), '[]'::jsonb)
                               from lesson_index l where l.module_id = m.module_id)) order by m.module_no), '[]'::jsonb) from module_index m where m.course_id = c.id)
  ) order by c.sort_order, c.slug), '[]'::jsonb)
  from public.courses c where c.publication = 'published'
$$;

-- ---------- Сводка по курсу для одного ученика ----------
create or replace function public.course_summary(p_user uuid, p_course uuid, p_lang public.lang_code)
returns jsonb language sql stable security definer set search_path = public as $$
  with e as (select status, starts_at, ends_at, public.access_state(status, ends_at) as st, starts_at <= now() and now() < ends_at and status = 'active' as live
               from course_access_entitlements where user_id = p_user and course_id = p_course),
  cur as (select * from e order by live desc, (st = 'active') desc, ends_at desc limit 1),
  ls as (select i.*, exists (select 1 from lesson_versions v where v.lesson_id = i.lesson_id and v.publication = 'published') as ready,
                exists (select 1 from lesson_completions lc where lc.user_id = p_user and lc.lesson_id = i.lesson_id) as done from lesson_index i where i.course_id = p_course)
  select jsonb_build_object('uid', c.id, 'id', c.slug, 'name', (select title from course_translations where course_id = c.id and lang = p_lang),
    'price', c.price_kzt, 'sales_open', c.sales_open, 'months', c.access_duration_months,
    'state', coalesce((select st from cur), (select 'pending_payment' from orders o where o.user_id = p_user and o.course_id = p_course and o.status in ('pending_payment', 'awaiting_confirmation', 'rejected') limit 1)),
    'open', coalesce((select live from cur), false), 'starts_at', (select starts_at from cur), 'ends_at', (select ends_at from cur),
    'renewed_until', (select max(ends_at) from e where st = 'active' and starts_at > now()),
    'total', (select count(*) from ls), 'ready', (select count(*) from ls where ready), 'done', (select count(*) from ls where done),
    'percent', (select coalesce(floor(count(*) filter (where done) * 100.0 / nullif(count(*), 0)), 0) from ls),
    'ap', (select coalesce(sum(a.amount), 0) from ap_ledger a join tasks t on t.id = a.source_id join ls on ls.lesson_id = t.lesson_id where a.user_id = p_user and a.source = 'task'),
    'next', (select public.lesson_brief(lesson_id, p_lang) from ls where ready and not done order by ord limit 1))
  from courses c where c.id = p_course
$$;

-- ---------- Главная кабинета ----------
create or replace function public.my_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); p record; today date := (now() at time zone 'Asia/Almaty')::date;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into p from public.profiles where id = uid;
  return jsonb_build_object('name', p.display_name, 'today', today,
    'ap', (select coalesce(sum(amount), 0) from ap_ledger where user_id = uid),
    'ap_today', (select coalesce(sum(amount), 0) from ap_ledger where user_id = uid and (created_at at time zone 'Asia/Almaty')::date = today),
    'streak', public.current_streak(uid),
    'best_streak', (select coalesce(max(n), 0) from (select count(*) n from (select d, d - (row_number() over (order by d))::int g from (select distinct local_day d from learning_activity where user_id = uid) q) r group by g) s),
    'week', (select jsonb_agg(jsonb_build_object('d', today - g, 'on', exists (select 1 from learning_activity where user_id = uid and local_day = today - g)) order by g desc) from generate_series(0, 6) g),
    'streak_goal', public.setting_int('discounts.streak_days', 50),
    'courses', (select coalesce(jsonb_agg(public.course_summary(uid, c.id, p.learning_lang) order by c.sort_order, c.slug), '[]'::jsonb) from courses c where c.publication = 'published'),
    'last_lesson', (select public.lesson_brief(v.lesson_id, p.learning_lang) || jsonb_build_object('at', h.last_received_at, 'position', h.position_sec, 'watched', h.watched_sec,
                       'duration', coalesce((select duration_sec from lesson_version_translations t where t.lesson_version_id = v.id and t.lang = h.lang), v.video_duration_sec))
                      from video_heartbeats h join lesson_versions v on v.id = h.lesson_version_id where h.user_id = uid order by h.last_received_at desc limit 1),
    'achievements', jsonb_build_object('count', (select count(*) from user_achievements where user_id = uid), 'total', (select count(*) from achievement_definitions where is_active),
      'last', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select jsonb_build_object('id', a.id, 'rarity', a.rarity, 'icon', a.icon, 'at', u.earned_at,
                 'name', (select name from achievement_translations where achievement_id = a.id and lang = p.learning_lang)) x
                 from user_achievements u join achievement_definitions a on a.id = u.achievement_id where u.user_id = uid order by u.earned_at desc, a.catalog_no desc limit 3) q)),
    'discounts', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'percent', percent, 'earned_at', earned_at, 'used', used_order_id is not null) order by earned_at), '[]'::jsonb) from earned_discounts where user_id = uid));
end $$;

-- ---------- Курс: разделы, модули, уроки и прогресс ----------
create or replace function public.my_course(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lng public.lang_code; cid uuid;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select learning_lang into lng from public.profiles where id = uid;
  select id into cid from public.courses where slug = p_slug and publication = 'published';
  if cid is null then raise exception 'NOT_FOUND'; end if;
  return public.course_summary(uid, cid, lng) || jsonb_build_object(
    'goal', (select description from course_translations where course_id = cid and lang = lng),
    'modules', (select coalesce(jsonb_agg(jsonb_build_object('n', m.module_no, 'section', (select title from section_translations where section_id = m.section_id and lang = lng), 'section_no', m.section_pos,
        'title', t.title, 'goal', t.goal,
        'lessons', (select coalesce(jsonb_agg(jsonb_build_object('id', l.lesson_id, 'n', l.n, 'title', public.lesson_title(l.lesson_id, lng), 'ready', v.id is not null, 'minutes', ceil(v.video_duration_sec / 60.0),
              'done', exists (select 1 from lesson_completions where user_id = uid and lesson_id = l.lesson_id),
              'watched', coalesce((select least(100, floor(h.watched_sec * 100.0 / nullif(v.video_duration_sec, 0))) from video_heartbeats h where h.user_id = uid and h.lesson_version_id = v.id), 0),
              'ap', (select coalesce(sum(a.amount), 0) from ap_ledger a join tasks k on k.id = a.source_id where a.user_id = uid and a.source = 'task' and k.lesson_id = l.lesson_id)) order by l.lesson_pos), '[]'::jsonb)
            from lesson_index l left join lesson_versions v on v.lesson_id = l.lesson_id and v.publication = 'published' where l.module_id = m.module_id)) order by m.module_no), '[]'::jsonb)
      from module_index m left join module_translations t on t.module_id = m.module_id and t.lang = lng where m.course_id = cid),
    'project', (select jsonb_build_object('id', id, 'status', status, 'content_ref', content_ref, 'description', description, 'feedback', owner_feedback, 'submitted_at', submitted_at, 'reviewed_at', reviewed_at)
                  from final_project_submissions where user_id = uid and course_id = cid and status <> 'archived'),
    'certificate', (select jsonb_build_object('number', number, 'code', verification_code, 'issued_at', issued_at) from certificates where user_id = uid and course_id = cid and revoked_at is null));
end $$;

-- ---------- Урок: видео, задания без ответов, прогресс ----------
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
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'kind', k.kind, 'ap', k.ap_value, 'required', k.is_required_for_completion, 'title', x.title, 'questions', x.questions, 'pass', k.pass_percent,
          'at', (select at_sec from lesson_interactions where lesson_version_id = v.id and lang = lng and task_id = k.id),
          'got', exists (select 1 from ap_ledger where user_id = uid and source = 'task' and source_id = k.id),
          'skipped', exists (select 1 from task_skips where user_id = uid and task_id = k.id),
          'attempts', (select count(*) from task_attempts where user_id = uid and task_id = k.id),
          'best', (select max(score) from task_attempts where user_id = uid and task_id = k.id)) order by k.position), '[]'::jsonb)
        from tasks k left join task_translations x on x.task_id = k.id and x.lang = lng where k.lesson_id = p_lesson));
end $$;

-- ---------- Достижения с прогрессом ----------
create or replace function public.my_achievements()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lng public.lang_code; m jsonb;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select learning_lang into lng from public.profiles where id = uid;
  m := public.achievement_metrics(uid) || jsonb_build_object('achievements', (select count(*) from user_achievements where user_id = uid));
  return (select coalesce(jsonb_agg(case when a.is_secret and u.earned_at is null then jsonb_build_object('no', a.catalog_no, 'rarity', a.rarity, 'secret', true, 'ap', public.rarity_ap(a.rarity), 'for_discount', a.counts_for_discount)
    else jsonb_build_object('id', a.id, 'no', a.catalog_no, 'rarity', a.rarity, 'icon', a.icon, 'ap', public.rarity_ap(a.rarity), 'name', t.name, 'text', t.description, 'at', u.earned_at,
      'three_courses', a.requires_all_courses, 'for_discount', a.counts_for_discount,
      'goal', case when a.awarded_for_all_others then (select count(*) - 1 from achievement_definitions where is_active) else (a.rule ->> 'gte')::numeric end,
      'value', case when a.awarded_for_all_others then (m ->> 'achievements')::numeric else least((m ->> (a.rule ->> 'metric'))::numeric, (a.rule ->> 'gte')::numeric) end,
      'claimed', case when a.rarity = 'mythic' then exists (select 1 from mythic_reward_claims where user_id = uid and achievement_id = a.id) end,
      'reward_ready', case when a.rarity = 'mythic' then exists (select 1 from mythic_rewards where achievement_id = a.id and lang = lng) end) end order by a.catalog_no), '[]'::jsonb)
    from achievement_definitions a left join achievement_translations t on t.achievement_id = a.id and t.lang = lng left join user_achievements u on u.achievement_id = a.id and u.user_id = uid where a.is_active);
end $$;

-- ---------- Библиотека: материалы курсов и полученные награды MYTHIC ----------
create or replace function public.my_library()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lng public.lang_code; any_open boolean;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select learning_lang into lng from public.profiles where id = uid;
  select exists (select 1 from course_access_entitlements where user_id = uid and status = 'active' and starts_at <= now() and ends_at > now()) into any_open;
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'course', c.slug, 'title', t.title, 'description', t.description, 'open', o.open,
                'body', case when o.open then t.body end, 'resource_ref', case when o.open then t.resource_ref end) order by c.sort_order nulls first, i.position), '[]'::jsonb)
              from library_items i join library_item_translations t on t.item_id = i.id and t.lang = lng left join courses c on c.id = i.course_id
              cross join lateral (select case when i.course_id is null then any_open else public.has_course_access(uid, i.course_id) end as open) o where i.is_published),
    'rewards', (select coalesce(jsonb_agg(jsonb_build_object('id', r.achievement_id, 'kind', r.kind, 'title', r.title, 'body', r.body, 'resource_ref', r.resource_ref, 'at', k.claimed_at) order by k.claimed_at desc), '[]'::jsonb)
                from mythic_reward_claims k join mythic_rewards r on r.achievement_id = k.achievement_id and r.lang = lng where k.user_id = uid));
end $$;

-- ---------- История: начисления AP и учебные дни ----------
create or replace function public.my_history(p_before timestamptz default null, p_limit integer default 40)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lng public.lang_code; today date := (now() at time zone 'Asia/Almaty')::date;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select learning_lang into lng from public.profiles where id = uid;
  return jsonb_build_object(
    'days', (select coalesce(jsonb_object_agg(d, n), '{}'::jsonb) from (select local_day d, count(*) n from learning_activity where user_id = uid and local_day > today - 84 group by 1) q),
    'events', (select coalesce(jsonb_agg(x order by at desc), '[]'::jsonb) from (
       select a.created_at as at, jsonb_build_object('at', a.created_at, 'source', a.source, 'amount', a.amount, 'note', a.note, 'kind', t.kind,
                'lesson', case when t.id is not null then public.lesson_brief(t.lesson_id, lng) end,
                'name', (select name from achievement_translations where achievement_id = a.source_id and lang = lng)) as x
         from ap_ledger a left join tasks t on a.source = 'task' and t.id = a.source_id
        where a.user_id = uid and (p_before is null or a.created_at < p_before) order by a.created_at desc limit least(greatest(p_limit, 1), 100)) q));
end $$;

-- ---------- Мои заказы и реквизиты Kaspi (реквизиты видит только вошедший ученик) ----------
create or replace function public.my_orders()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lng public.lang_code;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select interface_lang into lng from public.profiles where id = uid;
  return jsonb_build_object('pay', (select jsonb_object_agg(replace(key, 'payments.kaspi_', ''), value) from platform_settings where key in ('payments.kaspi_phone', 'payments.kaspi_name', 'payments.kaspi_note')),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'code', upper(left(o.id::text, 8)), 'course', c.slug, 'name', (select title from course_translations where course_id = c.id and lang = lng), 'at', o.created_at,
      'base', o.base_price_kzt, 'percent', o.discount_percent, 'promo', o.promo_percent, 'final', o.final_price_kzt, 'status', o.status, 'reason', o.reject_reason,
      'access', (select jsonb_build_object('state', public.access_state(e.status, e.ends_at), 'starts_at', e.starts_at, 'ends_at', e.ends_at) from purchases p join course_access_entitlements e on e.purchase_id = p.id where p.order_id = o.id),
      'refund', (select jsonb_build_object('percent', r.percent, 'amount', r.amount_kzt, 'at', r.created_at) from refunds r join payments p on p.id = r.payment_id where p.order_id = o.id order by r.created_at desc limit 1)) order by o.created_at desc), '[]'::jsonb)
    from orders o join courses c on c.id = o.course_id where o.user_id = uid));
end $$;
