-- AKRA Academy · миграция 10: автоматическая проверка достижений, скидка за набор достижений, библиотека
-- Источник: ТЗ владельца 25.12.2026, разделы 6, 7, 9; ACHIEVEMENTS_CATALOG_REVIEW.
-- Условие достижения — данные, а не код: {"metric":"lessons_completed","gte":5}. Порог владелец меняет в админке.

-- ---------- 1. Поля каталога ----------
alter table public.achievement_definitions
  add column rule jsonb check (rule is null or (rule ? 'metric' and rule ? 'gte')),
  add column icon text not null default 'award' check (icon ~ '^[a-z0-9-]{2,40}$'),
  add column counts_for_discount boolean not null default false;          -- входит в набор для второй скидки 10%

-- Сколько раз проект возвращали на доработку (нужно для «принят с первой отправки»)
alter table public.final_project_submissions add column revisions integer not null default 0;

-- ---------- 2. Показатели ученика: один подсчёт для всех условий ----------
create or replace function public.achievement_metrics(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
with
  got as (select a.source_id as task_id, a.created_at from ap_ledger a where a.user_id = p_user and a.source = 'task'),
  best as (select task_id, bool_or(score = max_score) as perfect, min(attempt_no) filter (where passed) as pass_no from task_attempts where user_id = p_user group by task_id),
  tk as (select t.id, t.lesson_id, t.kind, t.ap_value, g.created_at as got_at, coalesce(b.perfect, false) as perfect, b.pass_no, b.task_id is not null as tried
           from tasks t left join got g on g.task_id = t.id left join best b on b.task_id = t.id),
  les as (select i.*, lc.completed_at, coalesce(k.all_ap, false) and lc.completed_at is not null as perfect, coalesce(k.tests_ok, false) as tests_ok, coalesce(k.any_ap, false) as any_ap
            from lesson_index i
            left join lesson_completions lc on lc.lesson_id = i.lesson_id and lc.user_id = p_user
            left join (select lesson_id, bool_and(got_at is not null) as all_ap, bool_or(got_at is not null) as any_ap,
                              coalesce(bool_and(perfect) filter (where kind = 'recap'), false) as tests_ok from tk group by lesson_id) k on k.lesson_id = i.lesson_id),
  md as (select course_id, section_id, module_id, bool_and(completed_at is not null) as done, bool_and(perfect) as perfect from les group by 1, 2, 3),
  sc as (select section_id, bool_and(done) as done from md group by 1),
  pr as (select course_id, bool_or(status = 'accepted') as ok, bool_or(status = 'accepted' and revisions = 0) as first_try from final_project_submissions where user_id = p_user group by 1),
  co as (select l.course_id, bool_and(l.completed_at is not null) and coalesce(bool_or(p.ok), false) as done, bool_and(l.perfect) as perfect, bool_and(l.tests_ok) as tests_ok,
                bool_or(l.any_ap) as started, count(l.completed_at) * 100.0 / count(*) as pct from les l left join pr p on p.course_id = l.course_id group by 1),
  days as (select distinct local_day as d from learning_activity where user_id = p_user),
  runs as (select count(*) as n from (select d, d - (row_number() over (order by d))::int as g from days) x group by g),
  lruns as (select count(*) as n from (select course_id, ord - (row_number() over (partition by course_id order by ord))::int as g from les where completed_at is not null) x group by course_id, g)
select jsonb_build_object(
  'videos_50', (select count(distinct v.lesson_id) from video_heartbeats h join lesson_versions v on v.id = h.lesson_version_id where h.user_id = p_user and h.reached_50_at is not null),
  'videos_100', (select count(distinct v.lesson_id) from video_heartbeats h join lesson_versions v on v.id = h.lesson_version_id where h.user_id = p_user and h.reached_100_at is not null),
  'active_days', (select count(*) from days),
  'max_streak', coalesce((select max(n) from runs), 0),
  'week_days', coalesce((select max(n) from (select count(*) as n from days group by date_trunc('week', d::timestamp)) w), 0),
  'interactives', (select count(*) from tk where kind = 'interactive' and got_at is not null),
  'practices', (select count(*) from tk where kind = 'practice' and got_at is not null),
  'tests', (select count(*) from tk where kind = 'recap' and got_at is not null),
  'recaps_done', (select count(*) from tk where kind = 'recap' and tried),
  'perfect_tests', (select count(*) from tk where kind = 'recap' and perfect),
  'recovered_tasks', (select count(*) from tk where pass_no > 1),
  'late_interactives', (select count(*) from tk join les l on l.lesson_id = tk.lesson_id join task_skips s on s.task_id = tk.id and s.user_id = p_user where tk.kind = 'interactive' and tk.got_at > l.completed_at),
  'lessons_completed', (select count(*) from les where completed_at is not null),
  'consecutive_lessons', coalesce((select max(n) from lruns), 0),
  'perfect_lessons', (select count(*) from les where perfect),
  'modules_completed', (select count(*) from md where done),
  'perfect_modules', (select count(*) from md where done and perfect),
  'sections_completed', (select count(*) from sc where done),
  'courses_started', (select count(*) from co where started),
  'courses_completed', (select count(*) from co where done),
  'perfect_courses', (select count(*) from co where perfect),
  'courses_tests_perfect', (select count(*) from co where tests_ok),
  'course_percent', coalesce((select floor(max(pct)) from co), 0),
  'projects_accepted', (select count(*) from pr where ok),
  'projects_first_try', (select count(*) from pr where first_try),
  'ap_total', coalesce((select sum(amount) from ap_ledger where user_id = p_user), 0))
$$;

-- ---------- 3. Выдача: скидка — за отмеченный набор достижений ----------
create or replace function public.grant_achievement(p_user uuid, p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare a record; fin record;
begin
  select * into a from public.achievement_definitions where code = p_code and is_active;
  if not found then raise exception 'ACHIEVEMENT_NOT_ACTIVE'; end if;
  if a.awarded_for_all_others then raise exception 'AUTO_ONLY: выдаётся автоматически после всех остальных'; end if;
  insert into public.user_achievements(user_id, achievement_id) values (p_user, a.id) on conflict do nothing;
  if not found then return false; end if;
  if public.rarity_ap(a.rarity) > 0 then
    insert into public.ap_ledger(user_id, source, source_id, amount) values (p_user, 'achievement', a.id, public.rarity_ap(a.rarity)) on conflict do nothing;
  end if;
  -- Финальное достижение — когда каталог полный (50) и получены все остальные
  select * into fin from public.achievement_definitions where is_active and awarded_for_all_others;
  if found and (select count(*) from public.achievement_definitions where is_active) = 50
     and not exists (select 1 from public.achievement_definitions d where d.is_active and not d.awarded_for_all_others
                      and not exists (select 1 from public.user_achievements u where u.user_id = p_user and u.achievement_id = d.id)) then
    insert into public.user_achievements(user_id, achievement_id) values (p_user, fin.id) on conflict do nothing;
    if public.rarity_ap(fin.rarity) > 0 then
      insert into public.ap_ledger(user_id, source, source_id, amount) values (p_user, 'achievement', fin.id, public.rarity_ap(fin.rarity)) on conflict do nothing;
    end if;
  end if;
  -- Вторая скидка: получены все достижения с отметкой counts_for_discount, и весь этот набор включён
  if exists (select 1 from public.achievement_definitions where counts_for_discount)
     and not exists (select 1 from public.achievement_definitions d where d.counts_for_discount
                      and (not d.is_active or not exists (select 1 from public.user_achievements u where u.user_id = p_user and u.achievement_id = d.id))) then
    insert into public.earned_discounts(user_id, kind, percent) values (p_user, 'all_achievements', public.setting_int('discounts.achievements_percent', 10)) on conflict do nothing;
  end if;
  return true;
end $$;

create or replace function public.check_achievements(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m jsonb; d record; news jsonb; granted boolean;
begin
  for pass in 1 .. 3 loop                                   -- AP за достижение может выполнить условие следующего
    granted := false; m := public.achievement_metrics(p_user);
    for d in select x.* from public.achievement_definitions x where x.is_active and x.rule is not null and not x.awarded_for_all_others
              and not exists (select 1 from public.user_achievements u where u.user_id = p_user and u.achievement_id = x.id) order by x.catalog_no loop
      if coalesce((m ->> (d.rule ->> 'metric'))::numeric, 0) >= (d.rule ->> 'gte')::numeric and public.grant_achievement(p_user, d.code) then granted := true; end if;
    end loop;
    exit when not granted;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'no', a.catalog_no, 'rarity', a.rarity, 'icon', a.icon, 'ap', public.rarity_ap(a.rarity),
           'name', (select t.name from public.achievement_translations t join public.profiles p on p.id = p_user where t.achievement_id = a.id and t.lang = p.learning_lang)) order by a.catalog_no), '[]'::jsonb)
    into news from public.user_achievements u join public.achievement_definitions a on a.id = u.achievement_id where u.user_id = p_user and u.earned_at = now();   -- выданные в этой же операции
  return news;
end $$;

-- Решение по итоговому проекту: считаем возвраты и сразу проверяем достижения
create or replace function public.owner_review_final_project(p_submission uuid, p_accept boolean, p_feedback text)
returns void language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  update public.final_project_submissions
     set status = case when p_accept then 'accepted'::public.project_status else 'changes_requested' end,
         owner_feedback = p_feedback, reviewed_by = auth.uid(), reviewed_at = now(), revisions = revisions + (not p_accept)::int
   where id = p_submission and status = 'submitted' returning user_id into u;
  if not found then raise exception 'WRONG_STATUS'; end if;
  perform public.write_audit('project.review', 'final_project_submissions', p_submission::text, jsonb_build_object('accepted', p_accept));
  if p_accept then perform public.check_achievements(u); end if;
end $$;

-- ---------- 4. Библиотека ----------
alter table public.mythic_rewards alter column resource_ref drop not null, add column body text,
  add constraint mythic_rewards_has_content check (resource_ref is not null or char_length(body) > 0);

create table public.library_items (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses(id) on delete cascade,            -- пусто: для всех, у кого есть доступ хотя бы к одному курсу
  kind text not null check (kind in ('cheatsheet', 'checklist', 'template', 'glossary', 'video', 'link')),
  position integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.library_item_translations (
  item_id uuid not null references public.library_items(id) on delete cascade,
  lang public.lang_code not null,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 600),
  body text,
  resource_ref text,
  primary key (item_id, lang),
  check (char_length(body) > 0 or resource_ref is not null)                  -- пустых карточек без материала не бывает
);
do $$ declare t text; begin
  foreach t in array array['library_items', 'library_item_translations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);   -- ученик читает библиотеку только через my_library()
    execute format('create trigger audit_changes after insert or update or delete on public.%I for each row execute function public.audit_row_change()', t);
  end loop;
end $$;

-- «Получить награду»: материал может быть текстом в базе или файлом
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
  return jsonb_build_object('kind', r.kind, 'title', r.title, 'resource_ref', r.resource_ref, 'body', r.body);
end $$;
create or replace function public.can_open_material(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.library_item_translations t join public.library_items i on i.id = t.item_id
                  where t.resource_ref = 'storage:materials/' || p_name and i.is_published
                    and case when i.course_id is null then exists (select 1 from public.course_access_entitlements e where e.user_id = auth.uid() and e.status = 'active' and e.starts_at <= now() and e.ends_at > now())
                             else public.has_course_access(auth.uid(), i.course_id) end)
      or exists (select 1 from public.mythic_rewards r join public.mythic_reward_claims c on c.achievement_id = r.achievement_id and c.user_id = auth.uid() where r.resource_ref = 'storage:materials/' || p_name)
$$;
create policy akra_material_read on storage.objects for select to authenticated using (bucket_id = 'materials' and public.can_open_material(name));
