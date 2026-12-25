-- AKRA Academy · тесты миграции 7 (исправления повторной проверки) и ранее непокрытых сценариев.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
\set own '00000000-0000-0000-0000-0000000000a1'
\set own2 '00000000-0000-0000-0000-0000000000a2'
\set s1  '00000000-0000-0000-0000-0000000000b1'
\set s2  '00000000-0000-0000-0000-0000000000b2'

create schema tst;
create table tst.results(n serial, name text, ok boolean, detail text);
grant usage on schema tst to anon, authenticated, service_role;
grant insert, select on tst.results to anon, authenticated, service_role;
grant usage on sequence tst.results_n_seq to anon, authenticated, service_role;
create function tst.ok(name text, cond boolean, detail text default null) returns void language sql as
  $$ insert into tst.results(name, ok, detail) values (name, coalesce(cond,false), detail) $$;
create function tst.err(name text, stmt text, pattern text) returns void language plpgsql as $$
begin execute stmt; perform tst.ok(name, false, 'ошибки не было');
exception when others then perform tst.ok(name, sqlerrm ~* pattern, sqlerrm); end $$;
grant execute on all functions in schema tst to anon, authenticated, service_role;

select set_config('request.jwt.claim.aal', 'aal2', false);
insert into auth.users(id, email) values (:'own','o@t'), (:'own2','o2@t'), (:'s1','s1@t'), (:'s2','s2@t');
insert into public.user_roles values (:'own', 'owner');
select tst.err('SA-15: второго владельца назначить нельзя', format($$insert into public.user_roles values (%L, 'owner')$$, :'own2'), 'user_roles_single_owner|duplicate key');

-- Курс и урок
select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
insert into public.courses(id, slug, price_kzt) values ('10000000-0000-0000-0000-000000000001', 'bizcore', 10000);
insert into public.course_translations select '10000000-0000-0000-0000-000000000001', l, 'BizCore', null from unnest(enum_range(null::public.lang_code)) l;
update public.courses set publication = 'published', sales_open = true;
insert into public.sections values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',1);
insert into public.modules values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1);
insert into public.lessons values ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',1);
insert into public.lesson_versions(id, lesson_id, version_no, production, quality, video_duration_sec)
  values ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',1,'ready','approved',100);
insert into public.lesson_version_translations(lesson_version_id, lang, title, video_ref)
  select '50000000-0000-0000-0000-000000000001', l, 'L1', 'v/' || l from unnest(enum_range(null::public.lang_code)) l;
update public.lesson_versions set publication = 'published';
insert into public.tasks(id, lesson_id, kind, position, ap_value) values ('60000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','interactive',1,30);

-- ---------- SA-14 ----------
select tst.err('SA-14: язык опубликованного урока нельзя удалить', $$delete from public.lesson_version_translations where lang = 'kk'$$, 'PUBLISHED_TRANSLATION_REQUIRED');
select tst.err('SA-14: видео опубликованного урока нельзя обнулить', $$update public.lesson_version_translations set video_ref = null where lang = 'en'$$, 'PUBLISHED_TRANSLATION_REQUIRED');
select tst.err('SA-14: язык опубликованного курса нельзя удалить', $$delete from public.course_translations where lang = 'en'$$, 'PUBLISHED_TRANSLATION_REQUIRED');
update public.lesson_version_translations set body = 'новый текст' where lang = 'ru';
select tst.ok('SA-14: обычная правка текста опубликованного урока разрешена', (select body = 'новый текст' from public.lesson_version_translations where lang = 'ru'));
reset role;

-- ---------- SA-16 ----------
set role service_role;
select tst.err('SA-16: задание без доступа к курсу не засчитывается', format('select public.complete_task(%L, %L, %L)', :'s1', '60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001'), 'NO_ACCESS');
reset role;

-- ---------- Отклонение оплаты (PAY-P1) и SA-13 ----------
insert into public.earned_discounts(user_id, kind) values (:'s2', 'streak_50');
select set_config('request.jwt.claim.sub', :'s2', false); set role authenticated;
select public.create_order('10000000-0000-0000-0000-000000000001') as a \gset
select tst.ok('Заказ А со скидкой 10%', (select discount_percent = 10 from public.orders where id = :'a'));
select public.mark_order_paid(:'a');
reset role; select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select tst.err('PAY-P1: отклонить без причины нельзя', format('select public.owner_reject_payment(%L, %L)', :'a', ' '), 'REASON_REQUIRED');
select public.owner_reject_payment(:'a', 'Платёж не найден');
reset role; select set_config('request.jwt.claim.sub', :'s2', false); set role authenticated;
select tst.ok('PAY-P1: ученик видит отказ и причину', (select status = 'rejected' and reject_reason = 'Платёж не найден' from public.orders where id = :'a'));
select tst.ok('PAY-P1: доступа нет', not public.has_course_access(auth.uid(), '10000000-0000-0000-0000-000000000001'));
select public.create_order('10000000-0000-0000-0000-000000000001') as b \gset
select tst.ok('SA-13: скидка отклонённого заказа не применяется ко второму', (select discount_percent = 0 from public.orders where id = :'b'));
select public.cancel_order(:'b');
select public.cancel_order(:'a');
select public.create_order('10000000-0000-0000-0000-000000000001') as c \gset
select tst.ok('SA-13: после отмены скидка снова доступна', (select discount_percent = 10 from public.orders where id = :'c'));
select public.mark_order_paid(:'c');
reset role; select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select public.owner_confirm_payment(:'c');
reset role;
-- Попытка «оживить» старый заказ А напрямую (как в найденной ошибке)
update public.orders set status = 'awaiting_confirmation' where id = :'a';
select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select tst.err('SA-13: та же скидка не может уйти во вторую покупку', format('select public.owner_confirm_payment(%L)', :'a'), 'DISCOUNT_ALREADY_USED');
reset role;
select tst.ok('SA-13: скидка использована ровно один раз', (select count(*) from public.orders where user_id = :'s2' and status = 'confirmed' and discount_percent > 0) = 1);

-- ---------- SA-17: два «одновременных» первых сигнала ----------
select set_config('request.jwt.claim.sub', :'s2', false); set role authenticated;
select (public.record_watch_segment('50000000-0000-0000-0000-000000000001', 0, 15) ->> 'accepted')::boolean as h1 \gset
select (public.record_watch_segment('50000000-0000-0000-0000-000000000001', 15, 30) ->> 'accepted')::boolean as h2 \gset
select tst.ok('SA-17: первый сигнал принят', :'h1'::boolean);
select tst.ok('SA-17: второй сигнал сразу же — отклонён (нельзя 30 с за 0 с)', not :'h2'::boolean);
reset role;

-- ---------- SA-18 ----------
select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select tst.ok('SA-18: ученик не может узнать о доступе другого ученика', not public.has_course_access('00000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-000000000001'));
reset role;

-- ---------- Ранее непокрытые сценарии ----------
select set_config('request.jwt.claim.sub', '', false);   -- проверки от имени сервера
select tst.ok('Доступ действует до окончания периода', public.has_course_access(:'s2', '10000000-0000-0000-0000-000000000001'));
update public.course_access_entitlements set starts_at = now() - interval '100 days', ends_at = now() - interval '1 second' where user_id = :'s2';
select tst.ok('После окончания срока доступа нет', not public.has_course_access(:'s2', '10000000-0000-0000-0000-000000000001'));
select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
insert into public.courses(id, slug) values ('10000000-0000-0000-0000-000000000002', 'noprice');
insert into public.course_translations select '10000000-0000-0000-0000-000000000002', l, 'X', null from unnest(enum_range(null::public.lang_code)) l;
select tst.err('Курс без цены не публикуется', $$update public.courses set publication = 'published' where slug = 'noprice'$$, 'не задал цену');
select tst.err('Пятый урок в модуле не создаётся (4 урока в модуле)', $$insert into public.lessons(module_id, position) values ('30000000-0000-0000-0000-000000000001', 5)$$, 'check constraint');
select tst.err('Бюджет AP практики > 30 запрещён', $$insert into public.tasks(lesson_id, kind, position, ap_value) values ('40000000-0000-0000-0000-000000000001','practice',2,31); set constraints all immediate$$, 'AP_BUDGET');
reset role;

\o
\pset tuples_only on
\pset format unaligned
select format('%s %s%s', case when ok then 'PASS' else 'FAIL' end, name, case when ok then '' else ' — ' || coalesce(detail,'') end) from tst.results order by n;
select format('ИТОГО: %s тестов, пройдено %s, провалено %s', count(*), count(*) filter (where ok), count(*) filter (where not ok)) from tst.results;
