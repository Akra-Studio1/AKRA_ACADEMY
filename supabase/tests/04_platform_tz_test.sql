-- AKRA Academy · тесты миграций 8–12 на настоящем наполнении (ТЗ владельца 25.12.2026).
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
\ir ../seed/01_catalog.sql
\ir ../seed/02_achievements.sql
\ir ../seed/03_settings.sql
\set own '00000000-0000-0000-0000-0000000000a1'
\set s1  '00000000-0000-0000-0000-0000000000b1'
\set s2  '00000000-0000-0000-0000-0000000000b2'
\set s3  '00000000-0000-0000-0000-0000000000b3'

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
-- Войти как ученик или владелец
create function tst.as_user(p uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', p::text, false) $$;
grant execute on all functions in schema tst to anon, authenticated, service_role;
select set_config('request.jwt.claim.aal', 'aal2', false);

-- ---------- Наполнение ----------
select tst.ok('3 курса, 29 модулей, 116 уроков', (select count(*) from public.courses) = 3 and (select count(*) from public.modules) = 29 and (select count(*) from public.lessons) = 116);
select tst.ok('Цены из ТЗ: 16 990 / 6 990 / 12 990', (select array_agg(price_kzt::int order by sort_order) from public.courses) = array[16990, 6990, 12990]);
select tst.ok('50 достижений: 10 / 15 / 15 / 5 / 5', (select array_agg(n order by r) from (select rarity r, count(*)::int n from public.achievement_definitions where is_active group by 1) q) = array[10, 15, 15, 5, 5]);
select tst.ok('У каждого достижения есть имя и описание на трёх языках', (select count(*) from public.achievement_translations where name <> '' and description <> '') = 150);
\ir ../seed/01_catalog.sql
select tst.ok('Повторный запуск наполнения ничего не дублирует', (select count(*) from public.lessons) = 116);

-- ---------- Регистрация ----------
insert into auth.users(id, email, raw_user_meta_data) values (:'own', 'owner@test', null), (:'s1', 's1@test', '{"display_name":"  Айдана  ","learning_lang":"ru","interface_lang":"kk","consent_version":"2026-12","role":"owner"}'), (:'s2', 's2@test', '{"learning_lang":"xx"}'), (:'s3', 's3@test', null);
insert into public.user_roles values (:'own', 'owner');
select tst.ok('Имя, язык и согласие из формы сохраняются', (select display_name = 'Айдана' and interface_lang = 'kk' and consent_version = '2026-12' and consent_at is not null from public.profiles where id = :'s1'));
select tst.ok('Роль из формы регистрации игнорируется', not exists (select 1 from public.user_roles where user_id = :'s1' and role = 'owner'));
select tst.ok('Неизвестный язык заменяется русским', (select learning_lang = 'ru' from public.profiles where id = :'s2'));

-- ---------- Права на функции: только список ----------
select tst.ok('Гостю открыты только функции каталога', (select array_agg(p.proname::text order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')) = array['catalog', 'course_is_published', 'lesson_course'],
  (select string_agg(p.proname, ', ') from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')));
select tst.ok('Внутренние функции закрыты для учеников', not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
  and p.proname in ('complete_task', 'grant_achievement', 'check_achievements', 'achievement_metrics', 'try_complete_lesson', 'write_audit', 'grade_answer', 'record_task_attempt', 'setting_int', 'promo_uses', 'course_summary', 'require_owner', 'handle_new_user', 'verify_certificate')));
select tst.ok('RLS включён и принудителен на всех таблицах', not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not (relrowsecurity and relforcerowsecurity)));

-- ---------- Каталог для гостя ----------
set role anon;
select tst.ok('Гость видит программу и цены', (select jsonb_array_length(public.catalog()) = 3 and public.catalog() -> 0 ->> 'id' = 'techlab' and (public.catalog() -> 0 ->> 'price')::numeric = 16990));
select tst.ok('Нумерация: 10-й модуль TechLab, урок 10.4, три языка', (select x ->> 'n' = '10.4' and x -> 'title' ?& array['ru', 'kk', 'en'] from (select public.catalog() -> 0 -> 'modules' -> 9 -> 'lessons' -> 3 as x) q));
select tst.ok('Черновики честно помечены как неготовые', (select bool_and(not (l ->> 'ready')::boolean) from jsonb_array_elements(public.catalog()) c, jsonb_array_elements(c -> 'modules') m, jsonb_array_elements(m -> 'lessons') l));
select tst.err('Гость не читает кабинет', 'select public.my_dashboard()', 'permission denied');
reset role;

-- ---------- Владелец готовит урок 1.1 ----------
select l.lesson_id as les, v.id as ver, c.id as crs from public.lesson_index l join public.lesson_versions v on v.lesson_id = l.lesson_id join public.courses c on c.id = l.course_id where c.slug = 'techlab' and l.n = '1.1' \gset
select tst.as_user(:'own'); set role authenticated;
begin;
insert into public.tasks(id, lesson_id, kind, position, ap_value, is_required_for_completion, pass_percent) values
  ('60000000-0000-0000-0000-000000000002', :'les', 'interactive', 2, 15, false, 100), ('60000000-0000-0000-0000-000000000003', :'les', 'interactive', 3, 15, false, 100),
  ('60000000-0000-0000-0000-000000000004', :'les', 'practice', 4, 30, true, 100), ('60000000-0000-0000-0000-000000000005', :'les', 'recap', 5, 20, false, 75);
commit;
insert into public.task_translations(task_id, lang, title, questions) select x.id::uuid, l, 'Задание', x.q::jsonb from unnest(enum_range(null::public.lang_code)) l, (values
  ('60000000-0000-0000-0000-000000000002', '[{"type":"single","q":"Что из этого — железо?","options":["Браузер","Процессор"]}]'),
  ('60000000-0000-0000-0000-000000000003', '[{"type":"multi","q":"Отметьте программы","options":["Мышь","Блокнот","Браузер"]}]'),
  ('60000000-0000-0000-0000-000000000004', '[{"type":"open","q":"Опишите свой компьютер"},{"type":"check","q":"Я проверил ответ"}]'),
  ('60000000-0000-0000-0000-000000000005', '[{"type":"single","q":"1","options":["а","б"]},{"type":"number","q":"2+2"},{"type":"text","q":"Как называется программа для сайтов?"},{"type":"order","q":"Порядок","options":["а","б","в"]}]')) x(id, q);
insert into public.task_keys(task_id, answers, hint, explanation) values
  ('60000000-0000-0000-0000-000000000002', '[{"type":"single","v":1}]', '{"ru":"Его можно потрогать"}', '{"ru":"Процессор — деталь"}'),
  ('60000000-0000-0000-0000-000000000003', '[{"type":"multi","v":[1,2]}]', '{}', '{}'),
  ('60000000-0000-0000-0000-000000000004', '[{"type":"open","min":10},{"type":"check"}]', '{}', '{}'),
  ('60000000-0000-0000-0000-000000000005', '[{"type":"single","v":0},{"type":"number","v":4,"tol":0.01},{"type":"text","v":["браузер","browser"]},{"type":"order","v":[2,0,1]}]', '{}', '{}');
update public.lesson_versions set production = 'ready', quality = 'approved', video_duration_sec = 100 where id = :'ver';
select tst.err('Без видео урок не публикуется', format($$update public.lesson_versions set publication = 'published' where id = %L$$, :'ver'), 'обязательных языковых версий');
update public.lesson_version_translations set video_ref = 'storage:lesson-videos/x/' || lang || '.mp4', duration_sec = case lang when 'kk' then 120 else 100 end where lesson_version_id = :'ver';
select tst.err('Без момента интерактива урок не публикуется', format($$update public.lesson_versions set publication = 'published' where id = %L$$, :'ver'), 'момент появления интерактива');
insert into public.lesson_interactions select :'ver', l, t.id, 10 * t.position from unnest(enum_range(null::public.lang_code)) l, public.tasks t where t.lesson_id = :'les' and t.kind = 'interactive';
delete from public.task_keys where task_id = '60000000-0000-0000-0000-000000000005';
select tst.err('Без правильных ответов урок не публикуется', format($$update public.lesson_versions set publication = 'published' where id = %L$$, :'ver'), 'вопросы или ответы');
insert into public.task_keys(task_id, answers) values ('60000000-0000-0000-0000-000000000005', '[{"type":"single","v":0},{"type":"number","v":4,"tol":0.01},{"type":"text","v":["браузер","browser"]},{"type":"order","v":[2,0,1]}]');
update public.lesson_versions set publication = 'published' where id = :'ver';
select tst.ok('Готовый урок публикуется', (select publication = 'published' from public.lesson_versions where id = :'ver'));
select tst.ok('Реестр готовности: 1 из 116 опубликован, по нему видно видео и задания', (select count(*) filter (where x ->> 'publication' = 'published') = 1 and count(*) = 116 and bool_or((x -> 'langs' -> 'ru' ->> 'video')::boolean and (x -> 'langs' -> 'ru' ->> 'cues')::int = 2) from jsonb_array_elements(public.owner_readiness() -> 'lessons') x));
reset role;

-- ---------- Продажи, расчёт цены, промокоды ----------
select tst.as_user(:'s1'); set role authenticated;
select tst.err('Пока владелец не открыл продажи, купить нельзя', format('select public.create_order(%L)', :'crs'), 'SALES_CLOSED');
reset role; select tst.as_user(:'own'); set role authenticated;
update public.courses set sales_open = true;
insert into public.promo_codes(code, percent, max_uses) values ('NEW25', 25, 1), ('BIG90', 90, null);
insert into public.promo_codes(code, percent, starts_at, ends_at) values ('OLD', 50, now() - interval '9 days', now() - interval '1 day');
insert into public.promo_codes(code, percent, is_active) values ('OFFED', 50, false);
insert into public.promo_codes(code, percent, course_id) select 'FINONLY', 30, id from public.courses where slug = 'finwise';
reset role;
insert into public.earned_discounts(user_id, kind) values (:'s1', 'streak_50');
select tst.as_user(:'s1'); set role authenticated;
select tst.ok('Ученик не видит список промокодов', (select count(*) from public.promo_codes) = 0);
select tst.ok('Расчёт без кода: заработанные 10%', (select (q ->> 'percent')::int = 10 and (q ->> 'final')::numeric = 15291 from (select public.quote_order(:'crs') q) x));
select tst.ok('Код 25% больше 10%: берётся код, заработанная скидка сохраняется', (select (q ->> 'percent')::int = 25 and not (q ->> 'earned_used')::boolean from (select public.quote_order(:'crs', ' new25 ') q) x));
select tst.ok('Код 90% ограничен максимумом владельца (40%)', (select (q ->> 'percent')::int = 40 from (select public.quote_order(:'crs', 'BIG90') q) x));
select tst.ok('Просроченный, выключенный и чужой коды отклоняются', public.quote_order(:'crs', 'OLD') ->> 'promo_error' = 'PROMO_EXPIRED' and public.quote_order(:'crs', 'OFFED') ->> 'promo_error' = 'PROMO_NOT_FOUND' and public.quote_order(:'crs', 'FINONLY') ->> 'promo_error' = 'PROMO_OTHER_COURSE');
select public.create_order(:'crs', 'NEW25') as o1 \gset
select tst.ok('Заказ по коду: 12 742 ₸ (целые тенге, вниз)', (select final_price_kzt = 12742 and discount_percent = 25 and promo_percent = 25 from public.orders where id = :'o1'));
reset role; select tst.as_user(:'s2'); set role authenticated;
select tst.err('Лимит кода исчерпан', format('select public.create_order(%L, %L)', :'crs', 'NEW25'), 'PROMO_LIMIT');
reset role; select tst.as_user(:'s1'); set role authenticated;
select public.cancel_order(:'o1');
select tst.ok('Отменённый заказ освобождает код', public.quote_order(:'crs', 'NEW25') ->> 'promo_error' is null);
select public.create_order(:'crs') as o2 \gset
select public.mark_order_paid(:'o2');
select tst.ok('Мои заказы: статус и код для комментария к переводу', (select x ->> 'status' = 'awaiting_confirmation' and length(x ->> 'code') = 8 from (select public.my_orders() -> 'orders' -> 0 x) q));
select tst.ok('Курс в кабинете: ожидает оплаты', (select x ->> 'state' = 'pending_payment' and not (x ->> 'open')::boolean from (select public.my_dashboard() -> 'courses' -> 0 x) q));
select tst.ok('До оплаты урок закрыт', public.my_lesson(:'les') ->> 'state' = 'no_access' and not public.my_lesson(:'les') ? 'video_ref');
select tst.err('Ученик не открывает админские данные', 'select public.owner_orders()', 'FORBIDDEN');
select tst.err('Ученик не выдаёт себе доступ', format('select public.owner_grant_access(%L, %L, 3, %L)', :'s1', :'crs', 'x'), 'FORBIDDEN');
select tst.err('Ученик не меняет себе AP', format('select public.owner_adjust_ap(%L, 100, %L)', :'s1', 'x'), 'FORBIDDEN');
reset role; select tst.as_user(:'own'); set role authenticated;
select tst.ok('Заявка видна владельцу с почтой и кодом', (select x ->> 'email' = 's1@test' and x ->> 'code' = upper(left(:'o2', 8)) from (select public.owner_orders('awaiting_confirmation') -> 0 x) q));
select public.owner_confirm_payment(:'o2') as e1 \gset
reset role;

-- ---------- Урок: ответы, AP, подсказки ----------
-- Миграция 14: интерактив открыт, когда просмотрен фрагмент перед ним. Просмотр подставляем напрямую и потом убираем
insert into public.video_watch_segments(user_id, lesson_version_id, start_sec, end_sec) values (:'s1', :'ver', 0, 31);
select tst.as_user(:'s1'); set role authenticated;
select tst.ok('После оплаты урок открыт, вопросы есть, ответов нет', (select x ->> 'state' = 'ok' and jsonb_array_length(x -> 'tasks') = 5 and x::text !~ 'explanation|"v":' from (select public.my_lesson(:'les') x) q));
select tst.ok('Таблица ответов ученику не видна', (select count(*) from public.task_keys) = 0);
select tst.ok('Сценарий диктора ученику не виден', (select count(*) from public.lesson_scripts) = 0);
select public.submit_task('60000000-0000-0000-0000-000000000002', :'ver', '[0]', 7) as r1 \gset
select tst.ok('Неверно: AP нет, есть подсказка, объяснение и верный ответ', (select not (r ->> 'passed')::boolean and (r ->> 'ap')::int = 0 and r ->> 'hint' = 'Его можно потрогать' and r ->> 'explanation' is not null and r -> 'answers' = '[1]'::jsonb from (select :'r1'::jsonb r) q));
select public.submit_task('60000000-0000-0000-0000-000000000002', :'ver', '[1]', 5) as r2 \gset
select tst.ok('Верно: 15 AP и разбор', (select (r ->> 'passed')::boolean and (r ->> 'ap')::int = 15 and r ->> 'explanation' = 'Процессор — деталь' and (r ->> 'attempt')::int = 2 from (select :'r2'::jsonb r) q));
select tst.ok('Повтор: верно, но AP больше нет', (select (r ->> 'passed')::boolean and (r ->> 'ap')::int = 0 from (select public.submit_task('60000000-0000-0000-0000-000000000002', :'ver', '[1]') r) q));
select tst.ok('Попытки, ответы и время сохранены', (select count(*) = 3 and max(seconds_spent) = 7 and count(*) filter (where passed) = 2 from public.task_attempts where task_id = '60000000-0000-0000-0000-000000000002'));
select public.skip_task('60000000-0000-0000-0000-000000000003', :'ver');
select tst.ok('Пропуск сохранён, AP не начислены', exists (select 1 from public.task_skips) and not exists (select 1 from public.ap_ledger where source_id = '60000000-0000-0000-0000-000000000003'));
select tst.ok('Закрепление 2 из 4 — не пройдено (порог 75%)', (select not (r ->> 'passed')::boolean and (r ->> 'score')::int = 2 from (select public.submit_task('60000000-0000-0000-0000-000000000005', :'ver', '[0, "4", "не знаю", [0,1,2]]') r) q));
select tst.ok('Закрепление 4 из 4: «4,0» и «  БРАУЗЕР » понимаются верно', (select (r ->> 'passed')::boolean and (r ->> 'score')::int = 4 and (r ->> 'ap')::int = 20 from (select public.submit_task('60000000-0000-0000-0000-000000000005', :'ver', '[0, "4,0", "  БРАУЗЕР ", [2,0,1]]') r) q));
select tst.ok('Короткий ответ в практике не засчитан', (select not (r ->> 'passed')::boolean from (select public.submit_task('60000000-0000-0000-0000-000000000004', :'ver', '["ок", true]') r) q));
select tst.err('Не массив — отказ', format('select public.submit_task(%L, %L, %L)', '60000000-0000-0000-0000-000000000004', :'ver', '{"a":1}'), 'INVALID_ANSWER');
select tst.err('Задание чужой версии не принимается', format('select public.submit_task(%L, %L, %L)', '60000000-0000-0000-0000-000000000004', (select id from public.lesson_versions limit 0), '[]'), 'NOT_FOUND');
select tst.err('Самому записать AP нельзя', $$insert into public.ap_ledger(user_id, source, source_id, amount) values (auth.uid(), 'task', gen_random_uuid(), 100)$$, 'permission denied');
select tst.ok('Практика сдана, урок ещё не завершён (видео не смотрел)', (select (r ->> 'ap')::int = 30 and not (r ->> 'lesson_completed')::boolean from (select public.submit_task('60000000-0000-0000-0000-000000000004', :'ver', '["Ноутбук с процессором и мышью", true]') r) q));
reset role; delete from public.video_watch_segments where user_id = :'s1'; select tst.as_user(:'s1'); set role authenticated;

-- ---------- Видео: позиция, скорость, язык ----------
select public.record_watch_segment(:'ver', 0, 18) as w1 \gset
select tst.ok('Первый отрезок до 18 с принят (скорость до 1,5×)', (:'w1'::jsonb ->> 'accepted')::boolean);
select tst.ok('Сразу следующий отрезок отклонён', not (public.record_watch_segment(:'ver', 18, 36) ->> 'accepted')::boolean);
reset role; update public.video_heartbeats set last_received_at = clock_timestamp() - interval '10 seconds'; set role authenticated;
select tst.ok('10 секунд на 1,5× — 15 секунд видео приняты', (public.record_watch_segment(:'ver', 18, 33) ->> 'accepted')::boolean);
select tst.ok('Позиция просмотра сохранена', (public.my_lesson(:'les') ->> 'position')::int = 33);
reset role; update public.video_heartbeats set last_received_at = clock_timestamp() - interval '60 seconds'; set role authenticated;
select tst.ok('Долгая пауза не даёт засчитать большой отрезок', not (public.record_watch_segment(:'ver', 33, 70) ->> 'accepted')::boolean);
reset role; update public.video_heartbeats set last_received_at = clock_timestamp() - interval '12 seconds'; set role authenticated;
select public.record_watch_segment(:'ver', 33, 51) as w2 \gset
select tst.ok('Половина видео: +20 AP и урок завершён сам', (select (r ->> 'ap')::int = 20 and (r ->> 'lesson_completed')::boolean from (select :'w2'::jsonb r) q));
select tst.ok('Новые достижения пришли вместе с ответом сервера', jsonb_array_length(:'w2'::jsonb -> 'achievements') > 0);
select tst.ok('Пройденный урок даёт прогресс 1 из 40', (select (x ->> 'done')::int = 1 and (x ->> 'percent')::int = 2 and x ->> 'next' is null from (select public.my_course('techlab') x) q));
select tst.ok('Кабинет: последний урок, серия 1, неделя из 7 дней', (select x -> 'last_lesson' ->> 'n' = '1.1' and (x ->> 'streak')::int = 1 and jsonb_array_length(x -> 'week') = 7 from (select public.my_dashboard() x) q));
update public.profiles set learning_lang = 'kk' where id = auth.uid();
select tst.ok('Смена языка не сбрасывает прогресс, длительность своя', (select (x ->> 'duration')::int = 120 and (x ->> 'watched')::int = 51 and x ->> 'lang' = 'kk' from (select public.my_lesson(:'les') x) q));
update public.profiles set learning_lang = 'ru' where id = auth.uid();

-- ---------- Достижения ----------
select tst.ok('Выданы сами: First Spawn, First Contact, First Steps, First Practice, First Knowledge, First Recap', (select count(*) from public.user_achievements u join public.achievement_definitions a on a.id = u.achievement_id where a.catalog_no in (1, 3, 20, 22, 23, 26)) = 6);
select tst.ok('Секретное достижение скрыто до получения', (select x ->> 'secret' = 'true' and not x ? 'name' from jsonb_array_elements(public.my_achievements()) x where (x ->> 'no')::int = 7));
select tst.ok('Пропущенный интерактив выполнен после урока: Hidden Path (№7) и No AFK (№4)', (select count(*) = 2 from jsonb_array_elements(public.submit_task('60000000-0000-0000-0000-000000000003', :'ver', '[[2,1]]') -> 'achievements') x where (x ->> 'no')::int in (4, 7)));
select tst.ok('За урок ровно 100 AP', (select (x -> 'modules' -> 0 -> 'lessons' -> 0 ->> 'ap')::int = 100 from (select public.my_course('techlab') x) q));
select tst.ok('Прогресс достижения: 1 из 5 уроков', (select (x ->> 'value')::int = 1 and (x ->> 'goal')::int = 5 from jsonb_array_elements(public.my_achievements()) x where (x ->> 'no')::int = 32));
select tst.ok('История начислений заполнена', jsonb_array_length(public.my_history() -> 'events') >= 10);
reset role;
select count(*) from (select public.grant_achievement(:'s2', code) from public.achievement_definitions where catalog_no between 1 and 18) x \gset
select tst.ok('18 из 19 первоначальных — второй скидки нет', not exists (select 1 from public.earned_discounts where user_id = :'s2'));
select count(*) from (select public.grant_achievement(:'s2', code) from public.achievement_definitions where catalog_no between 19 and 49) x \gset
select tst.ok('Все 19 первоначальных — вторая скидка 10%, одна', (select count(*) = 1 and min(percent) = 10 from public.earned_discounts where user_id = :'s2' and kind = 'all_achievements'));
insert into public.earned_discounts(user_id, kind) values (:'s2', 'streak_50');
select tst.as_user(:'s2'); set role authenticated;
select tst.ok('Обе скидки: 20%, 13 592 ₸', (select (q ->> 'percent')::int = 20 and (q ->> 'final')::numeric = 13592 from (select public.quote_order(:'crs') q) x));
select tst.err('MYTHIC без загруженного материала честно недоступен', $$select public.claim_mythic_reward((select id from public.achievement_definitions where catalog_no = 18))$$, 'REWARD_NOT_CONFIGURED');
reset role; select tst.as_user(:'own'); set role authenticated;
insert into public.mythic_rewards(achievement_id, lang, kind, title, body) select id, 'ru', 'cheatsheet', 'Шпаргалка', 'Текст материала' from public.achievement_definitions where catalog_no = 18;
reset role; select tst.as_user(:'s2'); set role authenticated;
select tst.ok('Get Reward открывает материал', public.claim_mythic_reward((select id from public.achievement_definitions where catalog_no = 18)) ->> 'body' = 'Текст материала');
select tst.ok('Получение записано и видно в библиотеке', jsonb_array_length(public.my_library() -> 'rewards') = 1 and (select count(*) from public.mythic_reward_claims) = 1);
reset role;

-- ---------- Владелец: доступ, AP, порядок уроков, файлы ----------
select tst.as_user(:'own'); set role authenticated;
select tst.err('Выдать доступ без причины нельзя', format('select public.owner_grant_access(%L, %L, 1, %L)', :'s3', :'crs', ' '), 'REASON_REQUIRED');
select public.owner_grant_access(:'s3', :'crs', 1, 'подарок') as e3 \gset
select tst.ok('Выданный доступ работает', (select x ->> 'open' = 'true' from jsonb_array_elements(public.owner_student(:'s3') -> 'courses') x where x ->> 'id' = 'techlab'));
select public.owner_update_access(:'e3', 'revoked', 0, 'нарушение правил');
select tst.ok('Отозванный доступ закрыт, статус revoked', (select x ->> 'open' = 'false' and x ->> 'state' = 'revoked' from jsonb_array_elements(public.owner_student(:'s3') -> 'courses') x where x ->> 'id' = 'techlab'));
select public.owner_update_access(:'e1', 'active', 10, 'продлено на 10 дней');
select tst.ok('Продление на 10 дней', (select ends_at = public.access_end_for(starts_at, 3) + interval '10 days' from public.course_access_entitlements where id = :'e1'));
select tst.ok('Правка AP: +50 с причиной', public.owner_adjust_ap(:'s3', 50, 'компенсация') = 50);
select tst.err('AP не уходят ниже нуля', format('select public.owner_adjust_ap(%L, -60, %L)', :'s3', 'ошибка'), 'AP_BELOW_ZERO');
select tst.ok('Каждое действие в журнале', (select count(*) from public.audit_log where action in ('access.grant', 'access.update', 'ap.adjust')) = 4);
reset role;
select a.lesson_id as la, b.lesson_id as lb from public.lesson_index a join public.lesson_index b on b.module_id = a.module_id and b.lesson_pos = 2 where a.course_id = :'crs' and a.n = '3.1' \gset
set role authenticated;
select public.owner_swap('lesson', :'la', :'lb');
reset role; select tst.ok('Уроки 3.1 и 3.2 поменялись местами', (select n from public.lesson_index where lesson_id = :'la') = '3.2' and (select n from public.lesson_index where lesson_id = :'lb') = '3.1'); set role authenticated;
select tst.err('Уроки разных модулей местами не меняются', format('select public.owner_swap(%L, %L, %L)', 'lesson', :'la', :'les'), 'SWAP_FAILED');
select tst.ok('Сводка: выручка, заявки, готовность', (select (d ->> 'sold')::int = 1 and (d ->> 'revenue')::numeric = 15291 and (d ->> 'lessons_ready')::int = 1 and jsonb_array_length(d -> 'days') = 30 from (select public.owner_dashboard() d) q));
select tst.ok('Поиск ученика по почте и по имени; «%» не раскрывает всех', (public.owner_students('s1@') ->> 'total')::int = 1 and (public.owner_students('айд') ->> 'total')::int = 1 and (public.owner_students('%') ->> 'total')::int = 0);
insert into storage.objects(bucket_id, name) values ('lesson-videos', :'ver' || '/ru.mp4'), ('materials', 'secret.pdf');
reset role; select tst.as_user(:'s1'); set role authenticated;
select tst.ok('Видео урока доступно оплатившему, чужой материал — нет', (select array_agg(name) = array[:'ver' || '/ru.mp4'] from storage.objects));
select tst.err('Ученик не загружает файлы', $$insert into storage.objects(bucket_id, name) values ('lesson-videos', 'x/ru.mp4')$$, 'row-level security');
reset role; select tst.as_user(:'s3'); set role authenticated;
select tst.ok('После отзыва доступа видео не отдаётся', (select count(*) from storage.objects) = 0);
select tst.err('После отзыва доступа ответы не принимаются', format('select public.submit_task(%L, %L, %L)', '60000000-0000-0000-0000-000000000002', :'ver', '[1]'), 'NO_ACCESS');
reset role;
-- ---------- Наставник: отвечает только по материалам ----------
select tst.as_user(:'own'); set role authenticated;
insert into public.lesson_faq(lesson_id, lang, position, question, answer, keywords) values
  (:'les', 'ru', 1, 'Чем оперативная память отличается от накопителя?', 'Память держит нужное сейчас, накопитель хранит постоянно.', 'разница ram ssd диск'),
  (:'les', 'ru', 2, 'Почему компьютер тормозит?', 'Закройте лишние программы и перезагрузите.', 'медленно зависает лагает вкладки'),
  (:'les', 'kk', 1, 'Компьютер неге баяу жұмыс істейді?', 'Артық бағдарламаларды жабыңыз.', 'баяу тежеледі');
update public.lesson_version_translations set body = E'## Ввод и вывод\nКлавиатура и микрофон передают сигналы внутрь.\n## Процессор\nПроцессор выполняет вычисления и команды.' where lesson_version_id = :'ver' and lang = 'ru';
reset role; select tst.as_user(:'s1'); set role authenticated;
select tst.ok('Наставник понимает другую формулировку: «комп лагает и медленно работает»', public.ask_mentor(:'les', 'комп лагает и медленно работает') ->> 'answer' like 'Закройте лишние%');
select tst.ok('Словоформы: «чем отличаются накопители и оперативная память»', public.ask_mentor(:'les', 'чем отличаются накопители и оперативная память') ->> 'answer' like 'Память держит%');
select tst.ok('Нет готового вопроса — ответ из конспекта', (select r ->> 'source' = 'notes' and r ->> 'answer' like '## Ввод%' from (select public.ask_mentor(:'les', 'что передаёт микрофон?') r) q));
select tst.ok('Вопрос не по теме: честное «не нашёл» и подсказки', (select not (r ->> 'found')::boolean and jsonb_array_length(r -> 'more') > 0 from (select public.ask_mentor(:'les', 'какой курс биткоина завтра') r) q));
select tst.err('Пустой вопрос не принимается', format('select public.ask_mentor(%L, %L)', :'les', '  '), 'EMPTY_QUESTION');
update public.profiles set learning_lang = 'kk' where id = auth.uid();
select tst.ok('На казахском ответ на казахском', public.ask_mentor(:'les', 'компьютерім баяу істейді') ->> 'answer' like 'Артық%');
update public.profiles set learning_lang = 'ru' where id = auth.uid();
select tst.ok('Чужие вопросы и таблица ответов ученику не видны', (select count(*) from public.mentor_questions) = 0 and (select count(*) from public.lesson_faq) = 0);
reset role; select tst.as_user(:'s3'); set role authenticated;
select tst.err('Без доступа к курсу наставник не отвечает', format('select public.ask_mentor(%L, %L)', :'les', 'почему тормозит'), 'NO_ACCESS');
reset role; select tst.ok('Владелец видит вопрос без ответа', (select count(*) from public.mentor_questions where not found) = 1);

select set_config('request.jwt.claim.aal', 'aal1', false); select tst.as_user(:'own'); set role authenticated;
select tst.err('Владелец без второго фактора админку не открывает', 'select public.owner_dashboard()', 'FORBIDDEN');
reset role;

\o
\pset tuples_only on
\pset format unaligned
select format('%s %s%s', case when ok then 'PASS' else 'FAIL' end, name, case when ok then '' else ' — ' || coalesce(detail,'') end) from tst.results order by n;
select format('ИТОГО: %s тестов, пройдено %s, провалено %s', count(*), count(*) filter (where ok), count(*) filter (where not ok)) from tst.results;
