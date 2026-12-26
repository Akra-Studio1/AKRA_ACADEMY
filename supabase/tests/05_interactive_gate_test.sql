-- AKRA Academy · тесты миграции 14: интерактив открывается только на своём месте видео.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
\set s1 '00000000-0000-0000-0000-0000000000b1'
\set s2 '00000000-0000-0000-0000-0000000000b2'
create schema tst;
create table tst.results(n serial, name text, ok boolean, detail text);
grant usage on schema tst to anon, authenticated; grant insert, select on tst.results to anon, authenticated; grant usage on sequence tst.results_n_seq to anon, authenticated;
create function tst.ok(name text, cond boolean, detail text default null) returns void language sql as $$ insert into tst.results(name, ok, detail) values (name, coalesce(cond,false), detail) $$;
create function tst.err(name text, stmt text, pattern text) returns void language plpgsql as $$ begin execute stmt; perform tst.ok(name, false, 'ошибки не было'); exception when others then perform tst.ok(name, sqlerrm ~* pattern, sqlerrm); end $$;
grant execute on all functions in schema tst to anon, authenticated;
-- Наполнение: первый урок TechLab с видео 300 с и интерактивами на 60 и 200 с; ограничения публикации проверяют другие тесты
set session_replication_role = replica;
insert into auth.users(id, email) values (:'s1','s1@t'), (:'s2','s2@t');
insert into public.profiles(id, learning_lang, interface_lang) values (:'s1','ru','ru'), (:'s2','ru','ru') on conflict do nothing;
insert into public.courses(id, slug, price_kzt, publication) values ('10000000-0000-0000-0000-000000000001','techlab',1000,'published');
insert into public.course_translations(course_id, lang, title) values ('10000000-0000-0000-0000-000000000001','ru','T');
insert into public.sections(id, course_id, position) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',1);
insert into public.modules(id, section_id, position) values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1);
insert into public.lessons(id, module_id, position) values ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',1);
insert into public.lesson_versions(id, lesson_id, version_no, video_duration_sec, publication) values ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',1,300,'published');
insert into public.lesson_version_translations(lesson_version_id, lang, title, video_ref, duration_sec) values ('50000000-0000-0000-0000-000000000001','ru','L','v',300);
insert into public.tasks(id, lesson_id, kind, position, ap_value, is_required_for_completion) values
  ('60000000-0000-0000-0000-000000000000','40000000-0000-0000-0000-000000000001','video',1,20,true), ('60000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','interactive',2,15,false),
  ('60000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','interactive',3,15,false), ('60000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000001','practice',4,30,true);
insert into public.task_translations(task_id, lang, title, questions) select id, 'ru', 'Z', '[{"type":"single","q":"Q","options":["a","b"]}]' from public.tasks where kind <> 'video';
insert into public.task_keys(task_id, answers, explanation) select id, '[{"type":"single","v":1}]', '{"ru":"Потому что b"}' from public.tasks where kind <> 'video';
insert into public.lesson_interactions(lesson_version_id, lang, task_id, at_sec) values ('50000000-0000-0000-0000-000000000001','ru','60000000-0000-0000-0000-000000000001',60), ('50000000-0000-0000-0000-000000000001','ru','60000000-0000-0000-0000-000000000002',200);
insert into public.course_access_entitlements(user_id, course_id, status, starts_at, ends_at) select u, '10000000-0000-0000-0000-000000000001','active', now() - interval '1 day', now() + interval '30 days' from unnest(array[:'s1',:'s2']::uuid[]) u;
set session_replication_role = default;
create function tst.q(t int) returns jsonb language sql as $$ select e -> 'questions' from jsonb_array_elements(public.my_lesson('40000000-0000-0000-0000-000000000001') -> 'tasks') e where e ->> 'id' = '60000000-0000-0000-0000-00000000000' || t $$;
create function tst.sub(t int, v int) returns jsonb language sql as $$ select public.submit_task(('60000000-0000-0000-0000-00000000000' || t)::uuid, '50000000-0000-0000-0000-000000000001', jsonb_build_array(v), 5) $$;
create function tst.see(u uuid, a int, b int) returns void language sql security definer as $$ insert into public.video_heartbeats(user_id, lesson_version_id, lang, last_received_at) values (u, '50000000-0000-0000-0000-000000000001', 'ru', now()) on conflict do nothing; insert into public.video_watch_segments(user_id, lesson_version_id, start_sec, end_sec) values (u, '50000000-0000-0000-0000-000000000001', a, b) $$;
grant execute on all functions in schema tst to authenticated;

select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select tst.ok('без просмотра вопросы интерактива не приходят', jsonb_typeof(tst.q(1)) = 'null' and jsonb_typeof(tst.q(3)) = 'array');
select tst.ok('прямой запрос к таблице вопросов их тоже не показывает', (select count(*) from public.task_translations where task_id::text like '%1' or task_id::text like '%2') = 0 and (select count(*) from public.task_translations) = 1);
select tst.err('прямой ответ на закрытый интерактив отклонён', $$select tst.sub(1, 1)$$, 'INTERACTIVE_LOCKED');
select tst.ok('open_interactive говорит, сколько досмотреть', public.open_interactive('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001') @> '{"open":false,"from":0,"need":30}');
select tst.see(:'s1', 55, 62);
select tst.ok('перемотка к моменту не открывает: просмотрено 5 из 60 секунд', (public.open_interactive('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001') ->> 'need')::int = 25);
select tst.see(:'s1', 0, 40);
select tst.ok('фрагмент просмотрен: интерактив открыт', public.open_interactive('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001') -> 'questions' is not null and jsonb_typeof(tst.q(1)) = 'array');
select tst.ok('следующий интерактив остаётся закрытым', jsonb_typeof(tst.q(2)) = 'null');
create temp table r as select tst.sub(1, 0) as v; select tst.ok('ошибка: верный ответ и объяснение сразу, AP нет', v @> '{"passed":false,"ap":0,"answers":[1],"explanation":"Потому что b"}') from r; drop table r;
select tst.ok('верный ответ: +15 AP', tst.sub(1, 1) @> '{"passed":true,"ap":15}');
select tst.ok('повторно AP не начисляются', tst.sub(1, 1) @> '{"passed":true,"ap":0}');
select tst.see(:'s1', 195, 205);
select tst.ok('просмотр вторую половину пропустил: интерактив 2 закрыт', (public.open_interactive('60000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001') ->> 'open') = 'false');
select tst.see(:'s1', 60, 130);
select tst.ok('фрагмент досмотрен: интерактив 2 открыт', (public.open_interactive('60000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001') ->> 'open') = 'true');
reset role; select set_config('request.jwt.claim.sub', :'s2', false); set role authenticated;
select tst.see(:'s2', 0, 58);
select tst.ok('смотрел, но до момента не дошёл: закрыт', (public.open_interactive('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001') ->> 'open') = 'false');
select tst.err('внутреннюю проверку ученик вызвать не может', $$select public.interactive_gate(auth.uid(), '50000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001')$$, 'permission denied');
reset role;
\o
\t on
select case when ok then 'PASS ' else 'FAIL ' end || name || case when ok then '' else ' — ' || coalesce(detail, '') end from tst.results order by n;
select 'ИТОГО: ' || count(*) || ', провалено ' || count(*) filter (where not ok) from tst.results;
