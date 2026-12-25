-- AKRA Academy · миграция 12: данные для админки владельца и полный список разрешённых функций
-- Источник: ТЗ владельца 25.12.2026, раздел 11. Каждая функция сама проверяет is_owner() (роль owner + MFA).

create or replace function public.require_owner() returns void
language plpgsql stable security definer set search_path = public as $$
begin if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if; end $$;

-- ---------- Сводка и аналитика ----------
create or replace function public.owner_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Almaty')::date;
begin
  perform public.require_owner();
  return jsonb_build_object('at', now(),
    'students', (select count(*) from profiles p where anonymized_at is null and not public.is_owner(p.id)),
    'students_7d', (select count(*) from profiles p where created_at > now() - interval '7 days' and not public.is_owner(p.id)),
    'active_today', (select count(distinct user_id) from learning_activity where local_day = today),
    'active_7d', (select count(distinct user_id) from learning_activity where local_day > today - 7),
    'orders_waiting', (select count(*) from orders where status = 'awaiting_confirmation'),
    'orders_open', (select count(*) from orders where status = 'pending_payment'),
    'projects_waiting', (select count(*) from final_project_submissions where status = 'submitted'),
    'sold', (select count(*) from payments where status <> 'refunded'),
    'revenue', (select coalesce(sum(amount_kzt), 0) from payments) - (select coalesce(sum(amount_kzt), 0) from refunds),
    'revenue_30d', (select coalesce(sum(amount_kzt), 0) from payments where confirmed_at > now() - interval '30 days') - (select coalesce(sum(amount_kzt), 0) from refunds where created_at > now() - interval '30 days'),
    'access_live', (select count(*) from course_access_entitlements where status = 'active' and starts_at <= now() and ends_at > now()),
    'access_ending', (select count(*) from course_access_entitlements where status = 'active' and ends_at between now() and now() + interval '14 days'),
    'lessons_completed', (select count(*) from lesson_completions),
    'avg_test', (select round(avg(b)) from (select max(score / max_score * 100) b from task_attempts a join tasks t on t.id = a.task_id where t.kind = 'recap' group by a.user_id, a.task_id) q),
    'avg_ap', (select round(avg(s)) from (select sum(amount) s from ap_ledger group by user_id) q),
    'lessons_ready', (select count(distinct lesson_id) from lesson_versions where publication = 'published'), 'lessons_total', (select count(*) from lessons),
    'courses', (select coalesce(jsonb_agg(jsonb_build_object('uid', c.id, 'id', c.slug, 'name', (select title from course_translations where course_id = c.id and lang = 'ru'), 'price', c.price_kzt, 'sales_open', c.sales_open, 'publication', c.publication,
        'sold', (select count(*) from payments p join orders o on o.id = p.order_id where o.course_id = c.id and p.status <> 'refunded'),
        'revenue', (select coalesce(sum(p.amount_kzt), 0) from payments p join orders o on o.id = p.order_id where o.course_id = c.id) - (select coalesce(sum(r.amount_kzt), 0) from refunds r join payments p on p.id = r.payment_id join orders o on o.id = p.order_id where o.course_id = c.id),
        'live', (select count(distinct user_id) from course_access_entitlements where course_id = c.id and status = 'active' and starts_at <= now() and ends_at > now()),
        'done', (select count(*) from lesson_completions lc join lesson_index i on i.lesson_id = lc.lesson_id where i.course_id = c.id),
        'ready', (select count(distinct v.lesson_id) from lesson_versions v join lesson_index i on i.lesson_id = v.lesson_id where i.course_id = c.id and v.publication = 'published'),
        'total', (select count(*) from lesson_index where course_id = c.id)) order by c.sort_order, c.slug), '[]'::jsonb) from courses c),
    'days', (select jsonb_agg(jsonb_build_object('d', d::date, 'users', (select count(distinct user_id) from learning_activity where local_day = d::date),
        'events', (select count(*) from learning_activity where local_day = d::date), 'signups', (select count(*) from profiles p where (p.created_at at time zone 'Asia/Almaty')::date = d::date and not public.is_owner(p.id)),
        'revenue', (select coalesce(sum(amount_kzt), 0) from payments where (confirmed_at at time zone 'Asia/Almaty')::date = d::date)) order by d) from generate_series(today - 29, today, interval '1 day') d));
end $$;

-- ---------- Заявки и платежи ----------
create or replace function public.owner_orders(p_status text default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_owner();
  return (select coalesce(jsonb_agg(x order by at desc), '[]'::jsonb) from (
    select o.created_at as at, jsonb_build_object('id', o.id, 'code', upper(left(o.id::text, 8)), 'user_id', o.user_id, 'user', pr.display_name, 'email', u.email, 'course', (select title from course_translations where course_id = o.course_id and lang = 'ru'),
      'at', o.created_at, 'marked_at', o.marked_paid_at, 'decided_at', o.decided_at, 'base', o.base_price_kzt, 'percent', o.discount_percent, 'final', o.final_price_kzt, 'status', o.status, 'reason', o.reject_reason,
      'promo', (select code from promo_codes where id = o.promo_id), 'payment_id', p.id, 'payment', p.status,
      'entitlement', (select jsonb_build_object('id', e.id, 'state', public.access_state(e.status, e.ends_at), 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'hours', floor(extract(epoch from now() - e.granted_at) / 3600)) from purchases q join course_access_entitlements e on e.purchase_id = q.id where q.order_id = o.id),
      'refunds', (select coalesce(jsonb_agg(jsonb_build_object('percent', percent, 'amount', amount_kzt, 'basis', policy_basis, 'reason', reason, 'note', needs_owner_decision, 'at', created_at)), '[]'::jsonb) from refunds where payment_id = p.id)) as x
    from orders o join auth.users u on u.id = o.user_id left join profiles pr on pr.id = o.user_id left join payments p on p.order_id = o.id
    where p_status is null or o.status::text = p_status order by o.created_at desc limit least(greatest(p_limit, 1), 500)) q);
end $$;

-- ---------- Ученики ----------
create or replace function public.owner_students(p_search text default '', p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s text := '%' || replace(replace(replace(coalesce(trim(p_search), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public.require_owner();
  return (with f as (select p.id, p.display_name, p.created_at, p.anonymized_at, u.email from profiles p join auth.users u on u.id = p.id
                      where not public.is_owner(p.id) and (coalesce(p.display_name, '') ilike s or u.email ilike s))
    select jsonb_build_object('total', (select count(*) from f), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.display_name, 'email', f.email, 'since', f.created_at, 'anonymized', f.anonymized_at is not null,
        'ap', (select coalesce(sum(amount), 0) from ap_ledger where user_id = f.id), 'done', (select count(*) from lesson_completions where user_id = f.id),
        'last', (select max(occurred_at) from learning_activity where user_id = f.id),
        'courses', (select coalesce(jsonb_agg(distinct c.slug), '[]'::jsonb) from course_access_entitlements e join courses c on c.id = e.course_id where e.user_id = f.id and e.status = 'active' and e.ends_at > now())) order by f.created_at desc), '[]'::jsonb)
      from (select * from f order by created_at desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) f)));
end $$;

create or replace function public.owner_student(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_owner();
  return (select jsonb_build_object('id', p.id, 'name', p.display_name, 'email', u.email, 'since', p.created_at, 'lang', p.learning_lang, 'anonymized', p.anonymized_at,
      'streak', public.current_streak(p.id), 'metrics', public.achievement_metrics(p.id),
      'courses', (select coalesce(jsonb_agg(public.course_summary(p.id, c.id, 'ru') order by c.sort_order), '[]'::jsonb) from courses c),
      'access', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'course', (select title from course_translations where course_id = e.course_id and lang = 'ru'), 'state', public.access_state(e.status, e.ends_at), 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'reason', e.status_reason, 'paid', e.purchase_id is not null) order by e.starts_at desc), '[]'::jsonb) from course_access_entitlements e where e.user_id = p.id),
      'ap', (select coalesce(jsonb_agg(x order by at desc), '[]'::jsonb) from (select a.created_at as at, jsonb_build_object('at', a.created_at, 'source', a.source, 'amount', a.amount, 'note', a.note, 'kind', t.kind, 'lesson', case when t.id is not null then public.lesson_brief(t.lesson_id, 'ru') end,
                'name', (select name from achievement_translations where achievement_id = a.source_id and lang = 'ru')) as x from ap_ledger a left join tasks t on a.source = 'task' and t.id = a.source_id where a.user_id = p.id order by a.created_at desc limit 60) q),
      'attempts', (select coalesce(jsonb_agg(x order by at desc), '[]'::jsonb) from (select a.created_at as at, jsonb_build_object('at', a.created_at, 'kind', t.kind, 'lesson', public.lesson_brief(t.lesson_id, 'ru'), 'score', a.score, 'max', a.max_score, 'passed', a.passed, 'no', a.attempt_no, 'sec', a.seconds_spent, 'answers', a.answers) as x
                from task_attempts a join tasks t on t.id = a.task_id where a.user_id = p.id order by a.created_at desc limit 40) q),
      'achievements', (select coalesce(jsonb_agg(jsonb_build_object('name', (select name from achievement_translations where achievement_id = d.id and lang = 'ru'), 'rarity', d.rarity, 'at', ua.earned_at) order by ua.earned_at desc), '[]'::jsonb) from user_achievements ua join achievement_definitions d on d.id = ua.achievement_id where ua.user_id = p.id),
      'discounts', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'percent', percent, 'at', earned_at, 'used', used_order_id is not null)), '[]'::jsonb) from earned_discounts where user_id = p.id),
      'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'course', (select title from course_translations where course_id = f.course_id and lang = 'ru'), 'course_uid', f.course_id, 'status', f.status, 'ref', f.content_ref, 'text', f.description, 'feedback', f.owner_feedback, 'at', f.submitted_at,
                'certificate', (select number from certificates where user_id = p.id and course_id = f.course_id))), '[]'::jsonb) from final_project_submissions f where f.user_id = p.id and f.status <> 'draft'))
    from profiles p join auth.users u on u.id = p.id where p.id = p_user);
end $$;

-- ---------- Реестр готовности уроков: только факты из базы, без ручных «галочек» ----------
create or replace function public.owner_readiness()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_owner();
  return jsonb_build_object('required', (select to_jsonb(public.required_langs())), 'lessons', (select coalesce(jsonb_agg(jsonb_build_object('id', i.lesson_id, 'course', c.slug, 'n', i.n, 'ord', i.ord, 'title', public.lesson_title(i.lesson_id, 'ru'),
      'version', v.id, 'version_no', v.version_no, 'production', v.production, 'quality', v.quality, 'publication', v.publication,
      'interactives', (select count(*) from tasks where lesson_id = i.lesson_id and kind = 'interactive'), 'practice', exists (select 1 from tasks where lesson_id = i.lesson_id and kind = 'practice'), 'recap', exists (select 1 from tasks where lesson_id = i.lesson_id and kind = 'recap'),
      'visuals', v.visuals_ref is not null,
      'langs', (select jsonb_object_agg(l, jsonb_build_object(
          'script', (select jsonb_array_length(scenes) from lesson_scripts where lesson_version_id = v.id and lang = l), 'script_sec', (select sum((s ->> 'sec')::int) from lesson_scripts x, jsonb_array_elements(x.scenes) s where x.lesson_version_id = v.id and x.lang = l),
          'voice', t.voice_ref is not null or t.video_ref is not null, 'video', t.video_ref is not null, 'sec', t.duration_sec,
          'tasks', (select count(*) from tasks k join task_translations tt on tt.task_id = k.id and tt.lang = l join task_keys kk on kk.task_id = k.id where k.lesson_id = i.lesson_id and k.kind <> 'video'),
          'cues', (select count(*) from lesson_interactions where lesson_version_id = v.id and lang = l)))
        from unnest(enum_range(null::public.lang_code)) l left join lesson_version_translations t on t.lesson_version_id = v.id and t.lang = l)) order by c.sort_order, i.ord), '[]'::jsonb)
    from lesson_index i join courses c on c.id = i.course_id left join lateral (select * from lesson_versions x where x.lesson_id = i.lesson_id order by (x.publication = 'published') desc, x.version_no desc limit 1) v on true));
end $$;

-- Всё об одном уроке для редактора
create or replace function public.owner_lesson(p_lesson uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v record;
begin
  perform public.require_owner();
  select * into v from public.lesson_versions x where x.lesson_id = p_lesson order by (x.publication = 'published') desc, x.version_no desc limit 1;
  return (select jsonb_build_object('id', i.lesson_id, 'n', i.n, 'course', c.slug, 'module_no', i.module_no, 'version', to_jsonb(v),
      'translations', (select coalesce(jsonb_object_agg(lang, to_jsonb(t)), '{}'::jsonb) from lesson_version_translations t where t.lesson_version_id = v.id),
      'scripts', (select coalesce(jsonb_object_agg(lang, scenes), '{}'::jsonb) from lesson_scripts where lesson_version_id = v.id),
      'cues', (select coalesce(jsonb_object_agg(lang, m), '{}'::jsonb) from (select lang, jsonb_object_agg(task_id, at_sec) m from lesson_interactions where lesson_version_id = v.id group by lang) q),
      'tasks', (select coalesce(jsonb_agg(to_jsonb(k) || jsonb_build_object('translations', (select coalesce(jsonb_object_agg(lang, jsonb_build_object('title', title, 'questions', questions)), '{}'::jsonb) from task_translations where task_id = k.id),
                 'key', (select to_jsonb(q) - 'task_id' from task_keys q where q.task_id = k.id)) order by k.position), '[]'::jsonb) from tasks k where k.lesson_id = p_lesson),
      'prev', (select lesson_id from lesson_index where course_id = i.course_id and ord = i.ord - 1), 'next', (select lesson_id from lesson_index where course_id = i.course_id and ord = i.ord + 1))
    from lesson_index i join courses c on c.id = i.course_id where i.lesson_id = p_lesson);
end $$;

-- ---------- Права: закрыть всё и открыть по списку ----------
-- Supabase по умолчанию открывает новые функции схемы public всем ролям API, поэтому список — исчерпывающий.
-- Тест 04 сверяет его с фактическими правами: лишняя открытая функция провалит проверку.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.catalog(), public.course_is_published(uuid), public.lesson_course(uuid) to anon, authenticated;
grant execute on function
  public.is_owner(uuid), public.current_aal(), public.has_course_access(uuid, uuid), public.current_streak(uuid), public.rarity_ap(public.rarity), public.watched_unique_seconds(uuid, uuid), public.access_end_for(timestamptz, integer),
  public.can_watch_object(text), public.can_open_material(text),
  public.my_dashboard(), public.my_course(text), public.my_lesson(uuid), public.my_achievements(), public.my_library(), public.my_history(timestamptz, integer), public.my_orders(),
  public.record_watch_segment(uuid, integer, integer, public.lang_code), public.submit_task(uuid, uuid, jsonb, integer), public.skip_task(uuid, uuid), public.complete_lesson(uuid), public.claim_mythic_reward(uuid),
  public.quote_order(uuid, text), public.create_order(uuid, text), public.mark_order_paid(uuid), public.cancel_order(uuid), public.save_final_project(uuid, text, text, boolean), public.anonymize_account(uuid),
  public.owner_dashboard(), public.owner_orders(text, integer), public.owner_students(text, integer, integer), public.owner_student(uuid), public.owner_readiness(), public.owner_lesson(uuid), public.owner_swap(text, uuid, uuid),
  public.owner_confirm_payment(uuid), public.owner_reject_payment(uuid, text), public.owner_refund(uuid, integer, text), public.owner_grant_access(uuid, uuid, integer, text), public.owner_update_access(uuid, public.access_status, integer, text),
  public.owner_adjust_ap(uuid, integer, text), public.owner_review_final_project(uuid, boolean, text), public.owner_issue_certificate(uuid, uuid)
  to authenticated;
grant execute on all functions in schema public to service_role;
