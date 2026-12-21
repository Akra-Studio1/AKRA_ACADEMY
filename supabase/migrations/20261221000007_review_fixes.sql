-- AKRA Academy · миграция 7: исправления по повторной проверке миграций 1–6 (21.12.2026)
-- SA-13 (HIGH)  одна скидка могла уйти в две покупки через повторно оплаченный отклонённый заказ
-- SA-14 (MED)   у опубликованного урока или курса можно было удалить обязательный перевод
-- SA-15 (MED)   можно было назначить второго владельца, а №20: «административная роль принадлежит только одному владельцу»
-- SA-16 (LOW)   complete_task / complete_lesson не проверяли действующий доступ
-- SA-17 (LOW)   два одновременных первых сигнала плеера могли засчитать 30 с за 0 с
-- Бизнес-правил не добавляет.

-- ---------- SA-13: скидка резервируется и отклонёнными заказами; при подтверждении проверяется ----------
create or replace function public.create_order(p_course uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c record; disc int; cap int; oid uuid; free_ids uuid[];
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into c from public.courses where id = p_course and publication = 'published';
  if not found or c.price_kzt is null then raise exception 'COURSE_NOT_AVAILABLE'; end if;
  -- Свободные скидки: не использованы и не закреплены за незавершённым заказом (включая отклонённый —
  -- его ученик может оплатить повторно). Отменённый заказ скидку освобождает.
  select coalesce(array_agg(e.id), '{}'), coalesce(sum(e.percent), 0) into free_ids, disc
    from public.earned_discounts e
   where e.user_id = uid and e.used_order_id is null
     and not exists (select 1 from public.order_discounts od join public.orders o on o.id = od.order_id
                      where od.earned_discount_id = e.id and o.status in ('pending_payment','awaiting_confirmation','rejected'));
  select (value #>> '{}')::int into cap from public.platform_settings where key = 'discounts.max_total_percent';
  if cap is not null then disc := least(disc, cap); end if;
  insert into public.orders(user_id, course_id, base_price_kzt, discount_percent, final_price_kzt)
  values (uid, p_course, c.price_kzt, disc, round(c.price_kzt * (100 - disc) / 100.0, 2))
  returning id into oid;
  if disc > 0 then
    insert into public.order_discounts(order_id, earned_discount_id, percent) select oid, e.id, e.percent from public.earned_discounts e where e.id = any(free_ids);
  end if;
  return oid;
end $$;

-- Ученик может отменить свой неоплаченный или отклонённый заказ — скидка освобождается.
create or replace function public.cancel_order(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.orders set status = 'cancelled', decided_at = now()
   where id = p_order and user_id = auth.uid() and status in ('pending_payment', 'rejected');
  if not found then raise exception 'ORDER_NOT_FOUND_OR_WRONG_STATUS'; end if;
end $$;
revoke execute on function public.cancel_order(uuid) from public, anon;
grant execute on function public.cancel_order(uuid) to authenticated;

-- Подтверждение: если хотя бы одна скидка заказа уже использована — отказ, заказ надо пересоздать.
create or replace function public.guard_order_discounts_unused()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'confirmed' and old.status is distinct from 'confirmed' then
    if exists (select 1 from public.order_discounts od join public.earned_discounts e on e.id = od.earned_discount_id
                where od.order_id = new.id and e.used_order_id is not null and e.used_order_id <> new.id) then
      raise exception 'DISCOUNT_ALREADY_USED: скидка этого заказа уже применена к другой покупке; ученику нужно создать новый заказ';
    end if;
  end if;
  return new;
end $$;
create trigger orders_guard_discounts before update on public.orders
  for each row execute function public.guard_order_discounts_unused();

-- ---------- SA-14: обязательные переводы опубликованного нельзя удалить или опустошить ----------
create or replace function public.guard_published_translation()
returns trigger language plpgsql as $$
declare pub boolean;
begin
  if tg_table_name = 'lesson_version_translations' then
    select publication = 'published' into pub from public.lesson_versions where id = old.lesson_version_id;
    if pub and (tg_op = 'DELETE' or new.video_ref is null or char_length(coalesce(new.title,'')) = 0 or new.lang <> old.lang) then
      raise exception 'PUBLISHED_TRANSLATION_REQUIRED: снимите версию с публикации, прежде чем удалять язык' using errcode = 'P0001';
    end if;
  else
    select publication = 'published' into pub from public.courses where id = old.course_id;
    if pub and (tg_op = 'DELETE' or new.lang <> old.lang) then
      raise exception 'PUBLISHED_TRANSLATION_REQUIRED: снимите курс с публикации, прежде чем удалять язык' using errcode = 'P0001';
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger lesson_translations_guard before update or delete on public.lesson_version_translations
  for each row execute function public.guard_published_translation();
create trigger course_translations_guard before update or delete on public.course_translations
  for each row execute function public.guard_published_translation();

-- ---------- SA-15: один владелец (№20) ----------
create unique index user_roles_single_owner on public.user_roles(role) where role = 'owner';

-- ---------- SA-16: задания и завершение урока — только при действующем доступе ----------
create or replace function public.complete_task(p_user uuid, p_task uuid, p_version uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare t record; ok boolean;
begin
  select * into t from public.tasks where id = p_task;
  if not found or t.kind = 'video' then raise exception 'INVALID_TASK'; end if;
  if not exists (select 1 from public.lesson_versions where id = p_version and lesson_id = t.lesson_id) then
    raise exception 'VERSION_MISMATCH';
  end if;
  if not public.has_course_access(p_user, public.lesson_course(t.lesson_id)) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  insert into public.ap_ledger(user_id, source, source_id, lesson_version_id, amount)
  values (p_user, 'task', p_task, p_version, t.ap_value) on conflict do nothing;
  ok := found;
  if ok then
    insert into public.learning_activity(user_id, kind, ref_id)
    values (p_user, case t.kind when 'interactive' then 'interactive_completed'::public.activity_kind
                                when 'practice' then 'practice_submitted' else 'test_passed' end, p_task);
  end if;
  return ok;
end $$;

create or replace function public.complete_lesson(p_version uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v record;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v from public.lesson_versions where id = p_version and publication = 'published';
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.has_course_access(uid, public.lesson_course(v.lesson_id)) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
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

-- ---------- SA-17: первый сигнал плеера под блокировкой ----------
-- Строка сигнала создаётся заранее с «запасом» 15 с, затем берётся блокировка: параллельный
-- второй запрос ждёт и видит уже обновлённое время.
create or replace function public.record_watch_segment(p_version uuid, p_start integer, p_end integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v record; hb timestamptz; allowed numeric; watched int; vtask record; course uuid;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select lv.*, l.id as lid into v from public.lesson_versions lv join public.lessons l on l.id = lv.lesson_id where lv.id = p_version;
  if not found or v.publication <> 'published' then raise exception 'NOT_FOUND'; end if;
  course := public.lesson_course(v.lid);
  if not public.has_course_access(uid, course) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  if p_start < 0 or p_end <= p_start or p_end > v.video_duration_sec then raise exception 'INVALID_SEGMENT'; end if;
  insert into public.video_heartbeats values (uid, p_version, now() - interval '15 seconds')
    on conflict (user_id, lesson_version_id) do nothing;
  select last_received_at into hb from public.video_heartbeats where user_id = uid and lesson_version_id = p_version for update;
  allowed := extract(epoch from (clock_timestamp() - hb)) + 3;
  update public.video_heartbeats set last_received_at = clock_timestamp() where user_id = uid and lesson_version_id = p_version;
  if (p_end - p_start) > least(allowed, 18) then
    return jsonb_build_object('accepted', false, 'reason', 'SEGMENT_LONGER_THAN_ELAPSED_TIME');
  end if;
  insert into public.video_watch_segments(user_id, lesson_version_id, start_sec, end_sec) values (uid, p_version, p_start, p_end);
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

-- ---------- SA-18 (LOW): права на функции ----------
-- Проверка чужого доступа: ученик может спросить только про себя; владелец и серверная логика — про любого.
create or replace function public.has_course_access(p_user uuid, p_course uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or p_user = auth.uid() or public.is_owner())
     and exists (select 1 from public.course_access_entitlements
                  where user_id = p_user and course_id = p_course and status = 'active'
                    and starts_at <= now() and now() < ends_at)
$$;
-- Триггерные функции не должны быть доступны для вызова клиентам.
revoke execute on function public.guard_order_discounts_unused(), public.guard_published_translation() from public, anon, authenticated;
-- Новые функции в схеме public по умолчанию закрыты; права выдаются явно.
alter default privileges in schema public revoke execute on functions from public;
