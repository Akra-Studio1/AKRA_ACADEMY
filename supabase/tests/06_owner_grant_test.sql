-- AKRA Academy · владелец сам открывает незавершённый курс выбранному ученику; остальным курс закрыт.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
\set own '00000000-0000-0000-0000-0000000000c0'
\set s1 '00000000-0000-0000-0000-0000000000c1'
\set s2 '00000000-0000-0000-0000-0000000000c2'
create schema tst;
create table tst.results(n serial, name text, ok boolean, detail text);
grant usage on schema tst to anon, authenticated; grant insert, select on tst.results to anon, authenticated; grant usage on sequence tst.results_n_seq to anon, authenticated;
create function tst.ok(name text, cond boolean, detail text default null) returns void language sql as $$ insert into tst.results(name, ok, detail) values (name, coalesce(cond,false), detail) $$;
create function tst.err(name text, stmt text, pattern text) returns void language plpgsql as $$ begin execute stmt; perform tst.ok(name, false, 'ошибки не было'); exception when others then perform tst.ok(name, sqlerrm ~* pattern, sqlerrm); end $$;
grant execute on all functions in schema tst to anon, authenticated;
-- Курс не завершён: из двух уроков готов один, продажи закрыты
set session_replication_role = replica;
insert into auth.users(id, email) values (:'own','own@t'), (:'s1','s1@t'), (:'s2','s2@t');
insert into public.profiles(id, learning_lang, interface_lang) values (:'own','ru','ru'), (:'s1','ru','ru'), (:'s2','ru','ru') on conflict do nothing;
insert into public.user_roles(user_id, role) values (:'own','owner');
insert into public.courses(id, slug, price_kzt, publication, sales_open) values ('10000000-0000-0000-0000-000000000001','techlab',1000,'published',false);
insert into public.course_translations(course_id, lang, title) values ('10000000-0000-0000-0000-000000000001','ru','T');
insert into public.sections(id, course_id, position) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',1);
insert into public.modules(id, section_id, position) values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1);
insert into public.lessons(id, module_id, position) values ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',1), ('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001',2);
insert into public.lesson_versions(id, lesson_id, version_no, video_duration_sec, publication) values ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',1,300,'published'), ('50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000002',1,null,'hidden');
insert into public.lesson_version_translations(lesson_version_id, lang, title, video_ref, duration_sec) values ('50000000-0000-0000-0000-000000000001','ru','L','v',300);
set session_replication_role = default;
grant select on public.course_access_entitlements to authenticated;

select set_config('request.jwt.claim.aal', 'aal2', false), set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select tst.ok('до выдачи урок закрыт', public.my_lesson('40000000-0000-0000-0000-000000000001') ->> 'state' = 'no_access');
select tst.err('ученик не может открыть курс сам себе', $$select public.owner_grant_access('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-000000000001',3,'хочу')$$, 'FORBIDDEN');
select set_config('request.jwt.claim.aal', 'aal1', false), set_config('request.jwt.claim.sub', :'own', false);
select tst.err('владелец без второго фактора выдать курс не может', $$select public.owner_grant_access('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-000000000001',3,'решение владельца')$$, 'FORBIDDEN');
select set_config('request.jwt.claim.aal', 'aal2', false);
select tst.ok('владелец находит ученика по почте', public.owner_students('s1@t', 200, 0) #>> '{rows,0,id}' = :'s1');
select tst.ok('владелец открывает курс, продажи которого закрыты', public.owner_grant_access(:'s1','10000000-0000-0000-0000-000000000001',3,'решение владельца') is not null);
select tst.ok('в списке учеников курс виден как открытый', public.owner_students('s1@t', 200, 0) #> '{rows,0,courses}' @> '["techlab"]');
select set_config('request.jwt.claim.sub', :'s1', false);
select tst.ok('выбранный ученик открывает готовый урок', coalesce(public.my_lesson('40000000-0000-0000-0000-000000000001') ->> 'state', 'open') not in ('no_access', 'not_ready'));
select tst.ok('неготовый урок остаётся «скоро»', public.my_lesson('40000000-0000-0000-0000-000000000002') ->> 'state' = 'not_ready');
select set_config('request.jwt.claim.sub', :'s2', false);
select tst.ok('другому ученику курс закрыт', public.my_lesson('40000000-0000-0000-0000-000000000001') ->> 'state' = 'no_access');
select set_config('request.jwt.claim.sub', :'own', false);
reset role; select public.owner_update_access(id, 'revoked', 0, 'проверка') from public.course_access_entitlements where user_id = :'s1' and status = 'active';
select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select tst.ok('владелец закрыл доступ: урок снова закрыт', public.my_lesson('40000000-0000-0000-0000-000000000001') ->> 'state' = 'no_access');
reset role;
\o
\t on
select case when ok then 'PASS ' else 'FAIL ' end || name || case when ok then '' else ' — ' || coalesce(detail, '') end from tst.results order by n;
select 'ИТОГО: ' || count(*) || ', провалено ' || count(*) filter (where not ok) from tst.results;
