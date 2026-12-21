-- AKRA Academy · миграция 5: RLS, права, регистрация пользователя
-- Принцип (№09, ГЗ §8): RLS на всех таблицах; ученик читает только своё; все изменения
-- денег, доступа, AP и статусов — только через серверные функции; клиент не пишет в эти таблицы.

-- ---------- Новый пользователь → профиль и роль student ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id) values (new.id) on conflict do nothing;
  insert into public.user_roles(user_id, role) values (new.id, 'student') on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Включить RLS везде ----------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
  end loop;
end $$;

-- Журнал аудита: владелец только читает, писать могут только функции.
drop policy owner_all on public.audit_log;
create policy owner_read on public.audit_log for select to authenticated using (public.is_owner());
grant select on public.audit_log to authenticated;

-- ---------- Свои данные ученика: только чтение ----------
do $$ declare t text; begin
  foreach t in array array['ap_ledger','learning_activity','earned_discounts','lesson_completions','video_watch_segments',
                           'user_achievements','mythic_reward_claims','orders'] loop
    execute format('create policy own_read on public.%I for select to authenticated using (user_id = auth.uid())', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create policy own_read on public.profiles for select to authenticated using (id = auth.uid());
create policy own_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
grant select on public.profiles to authenticated;
grant update (display_name, interface_lang, learning_lang) on public.profiles to authenticated;   -- остальные поля менять нельзя

create policy own_read on public.user_roles for select to authenticated using (user_id = auth.uid());
grant select on public.user_roles to authenticated;

create policy own_read on public.order_discounts for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy own_read on public.payments for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy own_read on public.purchases for select to authenticated using (user_id = auth.uid());
create policy own_read on public.course_access_entitlements for select to authenticated using (user_id = auth.uid());
create policy own_read on public.refunds for select to authenticated
  using (exists (select 1 from public.payments p join public.orders o on o.id = p.order_id where p.id = payment_id and o.user_id = auth.uid()));
create policy own_read on public.final_project_submissions for select to authenticated using (user_id = auth.uid());
create policy own_read on public.certificates for select to authenticated using (user_id = auth.uid());
grant select on public.order_discounts, public.payments, public.purchases, public.course_access_entitlements,
               public.refunds, public.final_project_submissions, public.certificates to authenticated;

-- ---------- Публичный каталог: только опубликованное ----------
create or replace function public.course_is_published(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.courses where id = p_course and publication = 'published')
$$;
create or replace function public.lesson_course(p_lesson uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select s.course_id from public.lessons l join public.modules m on m.id = l.module_id join public.sections s on s.id = m.section_id where l.id = p_lesson
$$;

create policy public_read on public.courses for select to anon, authenticated using (publication = 'published');
create policy public_read on public.course_translations for select to anon, authenticated using (public.course_is_published(course_id));
create policy public_read on public.sections for select to anon, authenticated using (public.course_is_published(course_id));
create policy public_read on public.section_translations for select to anon, authenticated
  using (exists (select 1 from public.sections s where s.id = section_id and public.course_is_published(s.course_id)));
create policy public_read on public.modules for select to anon, authenticated
  using (exists (select 1 from public.sections s where s.id = section_id and public.course_is_published(s.course_id)));
create policy public_read on public.module_translations for select to anon, authenticated
  using (exists (select 1 from public.modules m join public.sections s on s.id = m.section_id where m.id = module_id and public.course_is_published(s.course_id)));
create policy public_read on public.lessons for select to anon, authenticated using (public.course_is_published(public.lesson_course(id)));
create policy public_read on public.lesson_versions for select to anon, authenticated
  using (publication = 'published' and public.course_is_published(public.lesson_course(lesson_id)));
grant select on public.courses, public.course_translations, public.sections, public.section_translations,
               public.modules, public.module_translations, public.lessons, public.lesson_versions to anon, authenticated;

-- Содержимое урока (видео, текст) — только при действующем доступе.
create policy access_read on public.lesson_version_translations for select to authenticated
  using (exists (select 1 from public.lesson_versions v where v.id = lesson_version_id and v.publication = 'published'
                   and public.has_course_access(auth.uid(), public.lesson_course(v.lesson_id))));
create policy access_read on public.tasks for select to authenticated
  using (public.has_course_access(auth.uid(), public.lesson_course(lesson_id)));
grant select on public.lesson_version_translations, public.tasks to authenticated;

-- Достижения: активные и не секретные — видны; секретные — только полученные.
create policy visible_read on public.achievement_definitions for select to authenticated
  using (is_active and (not is_secret or exists (select 1 from public.user_achievements ua where ua.achievement_id = id and ua.user_id = auth.uid())));
create policy visible_read on public.achievement_translations for select to authenticated
  using (exists (select 1 from public.achievement_definitions d where d.id = achievement_id and d.is_active
                   and (not d.is_secret or exists (select 1 from public.user_achievements ua where ua.achievement_id = d.id and ua.user_id = auth.uid()))));
grant select on public.achievement_definitions, public.achievement_translations to authenticated;
-- mythic_rewards: напрямую ученику не видны, только через claim_mythic_reward().

-- Публичные настройки (реквизиты Kaspi для страницы оплаты).
create policy public_read on public.platform_settings for select to anon, authenticated using (is_public);
grant select on public.platform_settings to anon, authenticated;

-- Владелец управляет контентом и настройками напрямую через CMS (политика owner_all).
grant insert, update, delete on public.courses, public.course_translations, public.sections, public.section_translations,
  public.modules, public.module_translations, public.lessons, public.lesson_versions, public.lesson_version_translations,
  public.tasks, public.achievement_definitions, public.achievement_translations, public.mythic_rewards,
  public.platform_settings to authenticated;   -- RLS пропускает только owner
grant select on all tables in schema public to authenticated;  -- строки всё равно фильтрует RLS

-- ---------- Функции ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_owner(uuid), public.has_course_access(uuid, uuid), public.current_streak(uuid),
  public.record_watch_segment(uuid, integer, integer), public.complete_lesson(uuid), public.claim_mythic_reward(uuid),
  public.create_order(uuid), public.mark_order_paid(uuid), public.save_final_project(uuid, text, text, boolean),
  public.owner_confirm_payment(uuid), public.owner_reject_payment(uuid, text), public.owner_refund(uuid, integer, text),
  public.owner_review_final_project(uuid, boolean, text), public.owner_issue_certificate(uuid, uuid),
  public.course_is_published(uuid), public.lesson_course(uuid), public.rarity_ap(public.rarity),
  public.watched_unique_seconds(uuid, uuid), public.access_end_for(timestamptz, integer) to authenticated;
grant execute on function public.course_is_published(uuid), public.lesson_course(uuid) to anon;
-- Только серверная логика (Edge Functions с service_role): проверка ответов, выдача достижений, проверка сертификата.
grant execute on function public.complete_task(uuid, uuid, uuid), public.grant_achievement(uuid, text),
  public.verify_certificate(text, text, public.lang_code) to service_role;
grant usage on all sequences in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
