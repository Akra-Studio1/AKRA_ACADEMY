-- AKRA Academy · тесты миграции 6: MFA владельца, журнал изменений, анонимизация, секреты в настройках,
-- баллы проверок, достижение «за все остальные».
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
\set own '00000000-0000-0000-0000-0000000000a1'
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

insert into auth.users(id, email) values (:'own','owner@test'), (:'s1','s1@test'), (:'s2','s2@test');
insert into public.user_roles values (:'own', 'owner');

-- ---------- MFA владельца (SA-03) ----------
select set_config('request.jwt.claim.sub', :'own', false);
select set_config('request.jwt.claim.aal', 'aal1', false);
set role authenticated;
select tst.ok('Владелец без MFA (aal1) не получает права owner', not public.is_owner());
select tst.err('Без MFA владелец не может менять курсы', $$insert into public.courses(slug, price_kzt) values ('x', 1)$$, 'row-level security');
select tst.ok('Без MFA журнал аудита не виден', (select count(*) from public.audit_log) = 0);
reset role;
select set_config('request.jwt.claim.aal', 'aal2', false);
set role authenticated;
select tst.ok('Владелец с MFA (aal2) получает права owner', public.is_owner());
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select set_config('request.jwt.claim.aal', '', false);
select tst.ok('aal читается и из request.jwt.claims (формат Supabase)', public.is_owner());
select set_config('request.jwt.claim.aal', 'aal2', false);

-- ---------- Журнал изменений контента и настроек (SA-06) ----------
insert into public.courses(id, slug, price_kzt) values ('10000000-0000-0000-0000-000000000001', 'finwise', 15000);
update public.courses set price_kzt = 17000 where slug = 'finwise';
update public.courses set price_kzt = 17000 where slug = 'finwise';   -- без изменений
insert into public.platform_settings(key, value, is_public) values ('payments.kaspi_phone', '"+7 707 272 7941"', true);
select tst.ok('Создание курса записано в журнал', exists (select 1 from public.audit_log where entity = 'courses' and action = 'insert'));
select tst.ok('Смена цены записана со старым и новым значением',
  exists (select 1 from public.audit_log where entity = 'courses' and action = 'update'
          and details -> 'price_kzt' ->> 'old' = '15000.00' and details -> 'price_kzt' ->> 'new' = '17000.00' and actor_id = :'own'));
select tst.ok('Пустое обновление не засоряет журнал', (select count(*) from public.audit_log where entity = 'courses' and action = 'update') = 1);
select tst.ok('Изменение настроек записано', exists (select 1 from public.audit_log where entity = 'platform_settings' and entity_id = 'payments.kaspi_phone'));
select tst.err('Секрет нельзя положить в настройки (SA-11)', $$insert into public.platform_settings(key, value) values ('ai.api_key', '"x"')$$, 'platform_settings_no_secrets');
select tst.err('Владелец не может стереть журнал аудита', $$delete from public.audit_log$$, 'permission denied');
reset role;
select tst.ok('Выдача роли тоже пишется в журнал', exists (select 1 from public.audit_log where entity = 'user_roles' and action = 'insert'));

-- ---------- Анонимизация (SA-09, CERT-A2) ----------
update public.profiles set display_name = 'Aru Student' where id = :'s1';
insert into public.certificates(number, verification_code, user_id, course_id, display_name)
  values ('AKRA-2026-0000AAAA', 'AAAA1111', :'s1', '10000000-0000-0000-0000-000000000001', 'Aru Student');
select set_config('request.jwt.claim.sub', :'s2', false); set role authenticated;
select tst.err('Ученик не может анонимизировать чужой аккаунт', format('select public.anonymize_account(%L)', :'s1'), 'FORBIDDEN');
select tst.err('Ученик не может анонимизировать владельца', format('select public.anonymize_account(%L)', :'own'), 'FORBIDDEN|OWNER_ACCOUNT');
reset role;
select set_config('request.jwt.claim.sub', :'s1', false); set role authenticated;
select (public.anonymize_account(:'s1') ->> 'certificates_anonymized')::int as anon_n \gset
select tst.ok('Ученик анонимизирует свой аккаунт, сертификат обезличен', :anon_n = 1);
select tst.err('Повторная анонимизация отклоняется', format('select public.anonymize_account(%L)', :'s1'), 'ALREADY_ANONYMIZED');
select tst.err('После анонимизации имя вернуть нельзя', $$update public.profiles set display_name = 'Снова' where id = auth.uid()$$, 'PROFILE_ANONYMIZED');
reset role;
select tst.ok('Имя в профиле стёрто', (select display_name is null and anonymized_at is not null from public.profiles where id = :'s1'));
set role service_role;
select tst.ok('Проверка сертификата: действителен, имя скрыто',
  (select r ->> 'status' = 'valid' and r -> 'holder' = 'null'::jsonb from (select public.verify_certificate('AKRA-2026-0000AAAA','AAAA1111') r) x));
reset role;
select tst.ok('Анонимизация записана (тип user_request)', exists (select 1 from public.account_anonymizations where user_id = :'s1' and reason = 'user_request'));
select set_config('request.jwt.claim.sub', :'own', false); set role authenticated;
select tst.err('Аккаунт владельца анонимизировать нельзя', format('select public.anonymize_account(%L)', :'own'), 'OWNER_ACCOUNT_CANNOT');
reset role;

-- ---------- Баллы проверок знаний ----------
insert into public.sections values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',1);
insert into public.modules values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1);
insert into public.lessons values ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',1);
insert into public.lesson_versions(id, lesson_id, version_no) values ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',1);
insert into public.tasks(id, lesson_id, kind, position, ap_value) values ('60000000-0000-0000-0000-000000000005','40000000-0000-0000-0000-000000000001','recap',1,20);
set role service_role;
select tst.ok('Попытка 1 записана', public.record_task_attempt(:'s2', '60000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000001', 7, 10) = 1);
select tst.ok('Попытка 2 получает номер 2', public.record_task_attempt(:'s2', '60000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000001', 10, 10) = 2);
select tst.err('Балл больше максимума отклоняется', $$select public.record_task_attempt('00000000-0000-0000-0000-0000000000b2', '60000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000001', 11, 10)$$, 'check constraint');
reset role;
select set_config('request.jwt.claim.sub', :'s2', false); set role authenticated;
select tst.err('Ученик не может записать себе балл', $$select public.record_task_attempt(auth.uid(), '60000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000001', 10, 10)$$, 'permission denied');
select tst.ok('Ученик видит свои попытки', (select count(*) from public.task_attempts) = 2);
reset role;

-- ---------- «За все остальные» и скидка за 50 ----------
insert into public.achievement_definitions(counts_for_discount, code, catalog_no, rarity, is_active, awarded_for_all_others)
  select true, 'ach_' || g, g, (case when g <= 10 then 'spawn' when g <= 25 then 'uncommon' when g <= 40 then 'epic' when g <= 45 then 'ascended' else 'mythic' end)::public.rarity,
         true, g = 50 from generate_series(1, 50) g;
select tst.err('Второе достижение «за все остальные» создать нельзя', $$update public.achievement_definitions set awarded_for_all_others = true where code = 'ach_49'$$, 'achievement_one_for_all_others');
set role service_role;
select tst.err('Финальное достижение нельзя выдать вручную', $$select public.grant_achievement('00000000-0000-0000-0000-0000000000b2', 'ach_50')$$, 'AUTO_ONLY');
select count(*) from (select public.grant_achievement(:'s2', 'ach_' || g) from generate_series(1, 48) g) x \gset
select tst.ok('48 из 49 — финального и скидки нет',
  not exists (select 1 from public.user_achievements ua join public.achievement_definitions d on d.id = ua.achievement_id where ua.user_id = :'s2' and d.code = 'ach_50')
  and not exists (select 1 from public.earned_discounts where user_id = :'s2'));
select public.grant_achievement(:'s2', 'ach_49');
select tst.ok('После 49-го выдано финальное (№50)', exists (select 1 from public.user_achievements ua join public.achievement_definitions d on d.id = ua.achievement_id where ua.user_id = :'s2' and d.code = 'ach_50'));
select tst.ok('Затем — скидка 10% за все 50, одна', (select count(*) from public.earned_discounts where user_id = :'s2' and kind = 'all_achievements') = 1);
select tst.ok('AP за достижения по-прежнему 525', (select sum(amount) from public.ap_ledger where user_id = :'s2' and source = 'achievement') = 525);
reset role;

\o
\pset tuples_only on
\pset format unaligned
select format('%s %s%s', case when ok then 'PASS' else 'FAIL' end, name, case when ok then '' else ' — ' || coalesce(detail,'') end) from tst.results order by n;
select format('ИТОГО: %s тестов, пройдено %s, провалено %s', count(*), count(*) filter (where ok), count(*) filter (where not ok)) from tst.results;
