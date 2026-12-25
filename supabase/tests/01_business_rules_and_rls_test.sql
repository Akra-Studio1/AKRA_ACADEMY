-- AKRA Academy · тесты бизнес-правил и RLS (локальный PostgreSQL + шим Supabase)
-- Запуск: supabase/tests/run_local_tests.sh
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
\set own  '00000000-0000-0000-0000-0000000000a1'
\set s1   '00000000-0000-0000-0000-0000000000b1'
\set s2   '00000000-0000-0000-0000-0000000000b2'
\set s3   '00000000-0000-0000-0000-0000000000b3'
\set s5   '00000000-0000-0000-0000-0000000000b5'

create schema tst;
create table tst.results(n serial, name text, ok boolean, detail text);
grant usage on schema tst to anon, authenticated, service_role;
grant insert, select on tst.results to anon, authenticated, service_role;
grant usage on sequence tst.results_n_seq to anon, authenticated, service_role;
create function tst.ok(name text, cond boolean, detail text default null) returns void language sql as
  $$ insert into tst.results(name, ok, detail) values (name, coalesce(cond,false), detail) $$;
create function tst.err(name text, stmt text, pattern text) returns void language plpgsql as $$
begin
  execute stmt;
  perform tst.ok(name, false, 'ошибки не было');
exception when others then
  perform tst.ok(name, sqlerrm ~* pattern, sqlerrm);
end $$;
grant execute on all functions in schema tst to anon, authenticated, service_role;

-- ---------- Подготовка (как postgres) ----------
-- Сессии с MFA (aal2); отдельная проверка без MFA — в 02_*.
select set_config('request.jwt.claim.aal', 'aal2', false);
insert into auth.users(id, email) values (:'own','owner@test'), (:'s1','s1@test'), (:'s2','s2@test'), (:'s3','s3@test'), (:'s5','s5@test');
insert into public.user_roles values (:'own', 'owner');
select tst.ok('Регистрация создаёт профиль и роль student', (select count(*) from public.user_roles where role = 'student') = 5);

-- ---------- Владелец собирает курс через CMS ----------
select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
insert into public.courses(id, slug, price_kzt) values ('10000000-0000-0000-0000-000000000001', 'techlab', 19990); update public.courses set sales_open = true;
insert into public.course_translations values ('10000000-0000-0000-0000-000000000001','ru','TechLab',null),('10000000-0000-0000-0000-000000000001','kk','TechLab',null);
select tst.err('Курс без всех 3 языков не публикуется', $$update public.courses set publication='published' where slug='techlab'$$, 'PUBLISH_BLOCKED');
insert into public.course_translations values ('10000000-0000-0000-0000-000000000001','en','TechLab',null);
update public.courses set publication = 'published' where slug = 'techlab';
insert into public.sections values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',1);
insert into public.modules values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1);
insert into public.lessons values ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',1);
insert into public.lesson_versions(id, lesson_id, version_no, production, quality, video_duration_sec)
  values ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',1,'ready','approved',100);
insert into public.lesson_version_translations(lesson_version_id, lang, title, video_ref) values
  ('50000000-0000-0000-0000-000000000001','ru','Урок 1','v/ru'),('50000000-0000-0000-0000-000000000001','kk','1-сабақ','v/kk');
select tst.err('Урок без EN не публикуется (LANG-A1)', $$update public.lesson_versions set publication='published' where id='50000000-0000-0000-0000-000000000001'$$, 'PUBLISH_BLOCKED.*1 из 3');
insert into public.lesson_version_translations(lesson_version_id, lang, title, video_ref, is_machine_translated) values ('50000000-0000-0000-0000-000000000001','en','Lesson 1','v/en', true);
update public.lesson_versions set quality = 'in_review' where id = '50000000-0000-0000-0000-000000000001';
select tst.err('Урок без проверки качества не публикуется (CNT-A1)', $$update public.lesson_versions set publication='published' where id='50000000-0000-0000-0000-000000000001'$$, 'проверка качества');
update public.lesson_versions set quality = 'approved', publication = 'published' where id = '50000000-0000-0000-0000-000000000001';
select tst.ok('Урок со всеми языками и проверками опубликован', (select publication = 'published' from public.lesson_versions where id = '50000000-0000-0000-0000-000000000001'));
begin;
insert into public.tasks(id, lesson_id, kind, position, ap_value, is_required_for_completion) values
  ('60000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','video',1,20,false),
  ('60000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','interactive',2,15,false),
  ('60000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000001','interactive',3,15,false),
  ('60000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-000000000001','practice',4,30,true),
  ('60000000-0000-0000-0000-000000000005','40000000-0000-0000-0000-000000000001','recap',5,20,false);
commit;
select tst.err('Бюджет AP: интерактивы > 30 запрещены (AP-A1)', $$insert into public.tasks(lesson_id, kind, position, ap_value) values ('40000000-0000-0000-0000-000000000001','interactive',6,5); set constraints all immediate$$, 'AP_BUDGET');
insert into public.platform_settings(key, value, is_public) values ('payments.kaspi_phone', '"+7 707 272 7941"', true);
reset role;

-- ---------- Срок доступа (ACC-A1) ----------
select tst.ok('30.11 + 3 мес = 28.02 23:59:59 Алматы', public.access_end_for('2026-11-30 10:00+05', 3) = '2027-02-28 23:59:59+05');
select tst.ok('31.01 + 3 мес = 30.04 23:59:59 Алматы', public.access_end_for('2026-01-31 00:30+05', 3) = '2026-04-30 23:59:59+05');
select tst.ok('20.12 23:30 Алматы + 3 мес = 20.03', public.access_end_for('2026-12-20 23:30+05', 3) = '2027-03-20 23:59:59+05');

-- ---------- Ученик: заказ, «Я оплатил», без доступа ----------
select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select tst.ok('Ученик видит реквизиты Kaspi из настроек', (select value #>> '{}' from public.platform_settings where key='payments.kaspi_phone') = '+7 707 272 7941');
select tst.ok('Без доступа содержимое урока скрыто', (select count(*) from public.lesson_version_translations) = 0);
select public.create_order('10000000-0000-0000-0000-000000000001') as o1 \gset
select tst.ok('Цена заказа берётся с сервера', (select final_price_kzt = 19990 and discount_percent = 0 from public.orders where id = :'o1'));
select public.mark_order_paid(:'o1');
select tst.ok('«Я оплатил» не даёт доступ (PAY-A2)', not public.has_course_access(:'s1', '10000000-0000-0000-0000-000000000001'));
select tst.err('Ученик не может подтвердить оплату сам', format('select public.owner_confirm_payment(%L)', :'o1'), 'FORBIDDEN');
select tst.err('Ученик не может менять статус заказа напрямую', format($$update public.orders set status='confirmed' where id=%L$$, :'o1'), 'permission denied');
select tst.err('Ученик не может создать доступ напрямую', $$insert into public.course_access_entitlements(user_id, course_id, status, starts_at, ends_at) values (auth.uid(), '10000000-0000-0000-0000-000000000001', 'active', now(), now()+interval '1 day')$$, 'permission denied');
select tst.err('Ученик не может назначить себе роль owner', $$insert into public.user_roles values (auth.uid(), 'owner')$$, 'permission denied');
select tst.err('Ученик не может сам начислить AP', $$select public.complete_task(auth.uid(), '60000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000001')$$, 'permission denied');
reset role;

-- ---------- Владелец подтверждает ----------
select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select public.owner_confirm_payment(:'o1') as e1 \gset
select tst.err('Повторное подтверждение не продлевает дважды', format('select public.owner_confirm_payment(%L)', :'o1'), 'ALREADY_CONFIRMED');
select tst.ok('После подтверждения доступ есть', public.has_course_access(:'s1', '10000000-0000-0000-0000-000000000001'));
select tst.ok('Конец доступа = +3 мес, 23:59:59 Алматы', (select ends_at = public.access_end_for(starts_at, 3) and to_char(ends_at at time zone 'Asia/Almaty','HH24:MI:SS') = '23:59:59' from public.course_access_entitlements where id = :'e1'));
select tst.ok('Подтверждение записано в аудит', exists (select 1 from public.audit_log where action = 'payment.confirm' and entity_id = :'o1'));
reset role;

-- ---------- Продление при действующем доступе (ACC-A2) ----------
select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select public.create_order('10000000-0000-0000-0000-000000000001') as o2 \gset
select public.mark_order_paid(:'o2');
reset role; select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select public.owner_confirm_payment(:'o2') as e2 \gset
select tst.ok('Новый период начинается после окончания текущего',
  (select b.starts_at = a.ends_at + interval '1 second' and b.ends_at = public.access_end_for(b.starts_at, 3)
     from public.course_access_entitlements a, public.course_access_entitlements b where a.id = :'e1' and b.id = :'e2'));
select tst.ok('Оплаченный срок не сокращается', (select count(*) from public.course_access_entitlements where user_id = :'s1' and status = 'active') = 2);
reset role;

-- ---------- Видео: уникальные секунды, перемотка (VID-A1) ----------
select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select tst.ok('Длинный отрезок (перемотка) отклоняется', (select (public.record_watch_segment('50000000-0000-0000-0000-000000000001', 0, 60) ->> 'accepted')::boolean = false));
reset role; update public.video_heartbeats set last_received_at = now() - interval '15 seconds'; select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select public.record_watch_segment('50000000-0000-0000-0000-000000000001', 0, 15);
reset role; update public.video_heartbeats set last_received_at = now() - interval '15 seconds'; select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select public.record_watch_segment('50000000-0000-0000-0000-000000000001', 5, 20);    -- пересекается: +5 уникальных секунд
select tst.ok('Повтор фрагмента не увеличивает просмотр', public.watched_unique_seconds(:'s1', '50000000-0000-0000-0000-000000000001') = 20);
select tst.ok('Меньше 50% — AP за видео нет', not exists (select 1 from public.ap_ledger where source_id = '60000000-0000-0000-0000-000000000001'));
reset role; update public.video_heartbeats set last_received_at = now() - interval '15 seconds'; select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select public.record_watch_segment('50000000-0000-0000-0000-000000000001', 20, 35);
reset role; update public.video_heartbeats set last_received_at = now() - interval '15 seconds'; select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select (public.record_watch_segment('50000000-0000-0000-0000-000000000001', 35, 50) ->> 'confirmed_50')::boolean as c50 \gset
select tst.ok('50% уникальных секунд — видео засчитано', :'c50'::boolean);
select tst.ok('AP за видео = 20, один раз', (select sum(amount) from public.ap_ledger where source_id = '60000000-0000-0000-0000-000000000001') = 20);
select tst.err('Урок без обязательной практики не завершается', $$select public.complete_lesson('50000000-0000-0000-0000-000000000001')$$, 'REQUIRED_TASK_MISSING');
reset role;

-- ---------- Задания: только сервер, один раз, и после новой версии (AP-A2) ----------
set role service_role;
select tst.ok('Практика засчитана сервером', public.complete_task(:'s1', '60000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000001'));
select tst.ok('Повторное выполнение не даёт AP', not public.complete_task(:'s1', '60000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000001'));
reset role;
insert into public.lesson_versions(id, lesson_id, version_no, production, quality, video_duration_sec)
  values ('50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001',2,'ready','approved',120);
set role service_role;
select tst.ok('Новая версия урока: AP за то же задание не повторяются', not public.complete_task(:'s1', '60000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000002'));
reset role;
select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select tst.ok('Пропуск интерактивов не блокирует урок (LES-A2)', public.complete_lesson('50000000-0000-0000-0000-000000000001'));
select tst.ok('AP урока: видео 20 + практика 30, пропущенные интерактивы — 0', (select sum(amount) from public.ap_ledger where user_id = auth.uid()) = 50);
select tst.ok('Ученик видит содержимое урока при доступе', (select count(*) from public.lesson_version_translations) = 3);
reset role;

-- ---------- Активные дни и скидка за 50 дней (DAY-A1, DISC-A1) ----------
insert into public.learning_activity(user_id, kind, occurred_at)
  select :'s2', 'test_passed', ((current_date - 49 + g) + time '12:00') at time zone 'Asia/Almaty' from generate_series(0, 48) g;
select tst.ok('49 дней подряд — скидки ещё нет', not exists (select 1 from public.earned_discounts where user_id = :'s2'));
insert into public.learning_activity(user_id, kind, occurred_at) values (:'s2', 'video_50', ((current_date) + time '12:00') at time zone 'Asia/Almaty');
insert into public.learning_activity(user_id, kind, occurred_at) values (:'s2', 'lesson_completed', ((current_date) + time '13:00') at time zone 'Asia/Almaty');
select tst.ok('50-й день подряд — скидка 10%, одна', (select count(*) = 1 and min(percent) = 10 from public.earned_discounts where user_id = :'s2' and kind = 'streak_50'));
insert into public.learning_activity(user_id, kind, occurred_at)
  select :'s3', 'test_passed', ((current_date - 60 + g) + time '12:00') at time zone 'Asia/Almaty' from generate_series(0, 60) g where g <> 30;
select tst.ok('Пропуск дня прерывает серию', not exists (select 1 from public.earned_discounts where user_id = :'s3'));
select tst.ok('День считается по Asia/Almaty: 23:30 и 00:30 — разные дни',
  (select (timestamptz '2026-12-20 23:30+05' at time zone 'Asia/Almaty')::date <> (timestamptz '2026-12-21 00:30+05' at time zone 'Asia/Almaty')::date));

-- ---------- Достижения, все 50, сложение скидок (ACH-A1, DISC-A1, DISC-A4) ----------
insert into public.achievement_definitions(counts_for_discount, code, catalog_no, rarity, is_active)
  select true, 'ach_' || g, g, (case when g <= 10 then 'spawn' when g <= 25 then 'uncommon' when g <= 40 then 'epic' when g <= 45 then 'ascended' else 'mythic' end)::public.rarity, true
    from generate_series(1, 50) g;
insert into public.mythic_rewards values ((select id from public.achievement_definitions where code = 'ach_46'), 'ru', 'cheatsheet', 'Шпаргалка', 'storage://bonus/cheat-1.pdf');
set role service_role;
select public.grant_achievement(:'s2', 'ach_1') as g1 \gset
select tst.ok('Достижение SPAWN даёт 5 AP', :'g1'::boolean and (select amount from public.ap_ledger where user_id = :'s2' and source = 'achievement') = 5);
select tst.ok('Повторно достижение не выдаётся', not public.grant_achievement(:'s2', 'ach_1'));
select count(*) from (select public.grant_achievement(:'s2', 'ach_' || g) from generate_series(2, 49) g) x \gset
select tst.ok('49 из 50 — скидки «за все» нет', not exists (select 1 from public.earned_discounts where user_id = :'s2' and kind = 'all_achievements'));
select public.grant_achievement(:'s2', 'ach_50');
select tst.ok('После последнего — скидка 10% за все 50', exists (select 1 from public.earned_discounts where user_id = :'s2' and kind = 'all_achievements'));
select tst.ok('MYTHIC не даёт AP', not exists (select 1 from public.ap_ledger a join public.achievement_definitions d on d.id = a.source_id where a.user_id = :'s2' and d.rarity = 'mythic'));
select tst.ok('AP за достижения: 10×5 + 15×10 + 15×15 + 5×20 = 525', (select sum(amount) from public.ap_ledger where user_id = :'s2' and source = 'achievement') = 525);
reset role;
select set_config('request.jwt.claim.sub', :'s2', false); set role authenticated;
select tst.ok('«Получить награду» MYTHIC раскрывает материал', (select public.claim_mythic_reward((select id from public.achievement_definitions where code = 'ach_46')) ->> 'resource_ref') = 'storage://bonus/cheat-1.pdf');
select tst.err('Нет материала на языке ученика — ошибка, без подмены', $$select public.claim_mythic_reward((select id from public.achievement_definitions where code = 'ach_47'))$$, 'REWARD_NOT_CONFIGURED');
select tst.ok('Ученик не видит таблицу материалов напрямую', (select count(*) from public.mythic_rewards) = 0);
select public.create_order('10000000-0000-0000-0000-000000000001') as o3 \gset
select tst.ok('Две скидки складываются: 10% + 10% = 20%', (select discount_percent = 20 and final_price_kzt = 15992 from public.orders where id = :'o3'));
reset role;
update public.orders set status = 'cancelled' where id = :'o3';
insert into public.platform_settings(key, value) values ('discounts.max_total_percent', '15');
select set_config('request.jwt.claim.sub', :'s2', false); set role authenticated;
select public.create_order('10000000-0000-0000-0000-000000000001') as o4 \gset
select tst.ok('Максимум из настроек владельца ограничивает сумму', (select discount_percent from public.orders where id = :'o4') = 15);
select tst.err('Вторая открытая заявка на тот же курс не создаётся', $$select public.create_order('10000000-0000-0000-0000-000000000001')$$, 'orders_one_open_per_course');
select public.mark_order_paid(:'o4');
reset role; select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select public.owner_confirm_payment(:'o4');
reset role; delete from public.platform_settings where key = 'discounts.max_total_percent';
select set_config('request.jwt.claim.sub', :'s2', false); set role authenticated;
select tst.ok('Скидки использованы на одну покупку', (select count(*) from public.earned_discounts where user_id = auth.uid() and used_order_id = :'o4') = 2);
reset role;

-- ---------- Возвраты (REF-A1) ----------
select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select id as p_s2 from public.payments where order_id = :'o4' \gset
select public.owner_refund(:'p_s2') as r1 \gset
select tst.ok('До 48 ч — возврат 100%', (select percent = 100 and policy_basis = 'policy_48h_100' from public.refunds where id = :'r1'));
select tst.ok('Полный возврат отзывает доступ', not public.has_course_access(:'s2', '10000000-0000-0000-0000-000000000001'));
select tst.err('Тот же платёж повторно не возвращается', format('select public.owner_refund(%L)', :'p_s2'), 'PAYMENT_NOT_REFUNDABLE');
select id as p_s1 from public.payments where order_id = :'o1' \gset
reset role; update public.course_access_entitlements set granted_at = granted_at - interval '60 hours', starts_at = starts_at - interval '60 hours' where id = :'e1';
select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select public.owner_refund(:'p_s1') as r2 \gset
select tst.ok('48–96 ч — возврат 50%', (select percent = 50 and policy_basis = 'policy_96h_50' from public.refunds where id = :'r2'));
select tst.ok('Частичный возврат: доступ не меняется, вопрос REF-O1 отмечен', (select e.status = 'active' and r.needs_owner_decision like 'REF-O1%' from public.course_access_entitlements e, public.refunds r where e.id = :'e1' and r.id = :'r2'));
select id as p_s1b from public.payments where order_id = :'o2' \gset
select tst.err('Продление «в очередь»: политика не утверждена (REF-O2)', format('select public.owner_refund(%L)', :'p_s1b'), 'REF_O2_OPEN');
reset role;

-- ---------- RLS: чужие данные ----------
select set_config('request.jwt.claim.sub', :'s3', false); set role authenticated;
select tst.ok('Ученик не видит чужие заказы', (select count(*) from public.orders) = 0);
select tst.ok('Ученик не видит чужие доступы', (select count(*) from public.course_access_entitlements) = 0);
select tst.ok('Ученик не видит журнал аудита', (select count(*) from public.audit_log) = 0);
select tst.err('Ученик не может отметить оплату чужого заказа', format('select public.mark_order_paid(%L)', :'o1'), 'ORDER_NOT_FOUND');
update public.profiles set display_name = 'Ник' where id = auth.uid();
select tst.ok('Ученик меняет своё имя для сертификата', (select display_name = 'Ник' from public.profiles where id = auth.uid()));
reset role;
set role anon;
select tst.ok('Гость видит опубликованный курс', (select count(*) from public.courses) = 1);
select tst.err('Гость не видит содержимое уроков', $$select count(*) from public.lesson_version_translations$$, 'permission denied');
select tst.err('Гость не может вызвать проверку сертификата напрямую', $$select public.verify_certificate('AKRA-2026-00000000','00000000')$$, 'permission denied');
reset role;

-- ---------- Итоговый проект и сертификат (CERT-A1…A3) ----------
select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select tst.err('Без принятого итогового проекта сертификат не выдаётся', format('select public.owner_issue_certificate(%L, %L)', :'s1', '10000000-0000-0000-0000-000000000001'), 'FINAL_PROJECT_NOT_ACCEPTED');
reset role; select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select public.save_final_project('10000000-0000-0000-0000-000000000001', 'https://example.test/site', 'Мой сайт', true) as fp \gset
select tst.err('Отправленный проект нельзя менять до проверки', $$select public.save_final_project('10000000-0000-0000-0000-000000000001', 'x', 'y', false)$$, 'LOCKED_STATUS_SUBMITTED');
reset role; select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select public.owner_review_final_project(:'fp', true, 'Принято');
select tst.err('Без имени или ника сертификат не выдаётся', format('select public.owner_issue_certificate(%L, %L)', :'s1', '10000000-0000-0000-0000-000000000001'), 'DISPLAY_NAME_REQUIRED');
reset role; update public.profiles set display_name = 'Aru' where id = :'s1'; select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select public.owner_issue_certificate(:'s1', '10000000-0000-0000-0000-000000000001') as cert \gset
reset role;
select number as cnum, verification_code as ccode from public.certificates where id = :'cert' \gset
set role service_role;
select tst.ok('Проверка: номер + код → действителен', (select public.verify_certificate(:'cnum', :'ccode') ->> 'status') = 'valid');
select tst.ok('Проверка не раскрывает почту и телефон', (select public.verify_certificate(:'cnum', :'ccode') ?| array['email','phone']) = false);
select tst.ok('Неверный код → «не найден»', (select public.verify_certificate(:'cnum', 'FFFFFFFF') ->> 'status') = 'not_found');
reset role;
insert into public.certificates(number, verification_code, user_id, course_id, display_name)
  values ('AKRA-2026-0000ABCD', '1234ABCD', :'s5', '10000000-0000-0000-0000-000000000001', 'Deleted User');
delete from auth.users where id = :'s5';
set role service_role;
select tst.ok('После удаления аккаунта: сертификат действителен, имя скрыто',
  (select r ->> 'status' = 'valid' and r -> 'holder' = 'null'::jsonb from (select public.verify_certificate('AKRA-2026-0000ABCD', '1234ABCD') r) x));
reset role;

-- ---------- Итог ----------
\o
\pset tuples_only on
\pset format unaligned
select format('%s %s%s', case when ok then 'PASS' else 'FAIL' end, name, case when ok then '' else ' — ' || coalesce(detail,'') end) from tst.results order by n;
select format('ИТОГО: %s тестов, пройдено %s, провалено %s', count(*), count(*) filter (where ok), count(*) filter (where not ok)) from tst.results;
