-- AKRA Academy · миграция 13: наставник по материалам урока (без платных сервисов)
-- Источник: ТЗ владельца 25.12.2026, раздел 10; спецификация №12.
-- Наставник ищет ответ в подготовленных вопросах и конспекте текущего урока и курса. Чего там нет — честно говорит
-- и записывает вопрос владельцу. Внешняя модель подключается позже отдельным решением (AI-O1), интерфейс не меняется.
create extension if not exists pg_trgm with schema extensions;

create table public.lesson_faq (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  lang public.lang_code not null,
  position integer not null default 0,
  question text not null check (char_length(question) between 3 and 300),
  answer text not null check (char_length(answer) between 3 and 4000),
  keywords text not null default '' check (char_length(keywords) <= 500)
);
create index lesson_faq_lesson on public.lesson_faq(lesson_id, lang, position);

create table public.mentor_questions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid references public.lessons(id) on delete set null,
  lang public.lang_code not null,
  question text not null check (char_length(question) <= 500),
  found boolean not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index mentor_questions_open on public.mentor_questions(created_at desc) where not found and not resolved;

create or replace function public.mentor_words(p_text text, p_lang public.lang_code)
returns text[] language sql stable set search_path = public as $$
  -- Русский и английский — со словоформами; для казахского готового словаря в PostgreSQL нет, сравниваем начала слов
  select coalesce(array_agg(distinct w), '{}') from (
    select case when p_lang = 'kk' then left(l, 5) else l end as w
      from unnest(tsvector_to_array(to_tsvector((case p_lang when 'ru' then 'russian' when 'en' then 'english' else 'simple' end)::regconfig, replace(lower(p_text), 'ё', 'е')))) l
     where char_length(l) > 1) q
$$;

create or replace function public.ask_mentor(p_lesson uuid, p_question text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := auth.uid(); lng public.lang_code; cid uuid; ask text := left(trim(regexp_replace(coalesce(p_question, ''), '\s+', ' ', 'g')), 500); words text[]; hits jsonb; best jsonb; more jsonb; extra record;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  cid := public.lesson_course(p_lesson);
  if cid is null then raise exception 'NOT_FOUND'; end if;
  if not public.has_course_access(uid, cid) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  if char_length(ask) < 3 then raise exception 'EMPTY_QUESTION'; end if;
  if (select count(*) from public.mentor_questions where user_id = uid and created_at > now() - interval '1 minute') >= 12 then raise exception 'TOO_MANY_ATTEMPTS'; end if;
  select learning_lang into lng from public.profiles where id = uid;
  words := public.mentor_words(ask, lng);
  -- Вес: совпавшие слова вопроса + похожесть формулировки; свой урок важнее остальных уроков курса
  select coalesce(jsonb_agg(to_jsonb(q) order by q.score desc), '[]'::jsonb) into hits from (
    select f.id, f.lesson_id, f.question, f.answer,
           (cardinality(array(select unnest(words) intersect select unnest(public.mentor_words(f.question || ' ' || f.keywords, lng))))::numeric / greatest(cardinality(words), 1)) * 0.7
           + (cardinality(array(select unnest(words) intersect select unnest(public.mentor_words(f.answer, lng))))::numeric / greatest(cardinality(words), 1)) * 0.2
           + similarity(lower(f.question), lower(ask))::numeric * 0.4 + case when f.lesson_id = p_lesson then 0.12 else 0 end as score
      from public.lesson_faq f join public.lesson_versions v on v.lesson_id = f.lesson_id and v.publication = 'published'
     where f.lang = lng and public.lesson_course(f.lesson_id) = cid order by score desc limit 8) q;
  if (hits -> 0 ->> 'score')::numeric >= 0.42 then best := hits -> 0; end if;
  -- Нет готового ответа — ищем подходящий кусок конспекта этого урока
  if best is null then
    select p.txt, cardinality(array(select unnest(words) intersect select unnest(public.mentor_words(p.txt, lng))))::numeric / greatest(cardinality(words), 1) as score into extra
      from public.lesson_versions v join public.lesson_version_translations t on t.lesson_version_id = v.id and t.lang = lng cross join lateral regexp_split_to_table(coalesce(t.body, ''), E'\n(?=## )') as p(txt)
     where v.lesson_id = p_lesson and v.publication = 'published' and char_length(p.txt) > 20 order by 2 desc limit 1;
  end if;
  select coalesce(jsonb_agg(question), '[]'::jsonb) into more from (select h ->> 'question' as question from jsonb_array_elements(hits) h
    where h ->> 'id' is distinct from best ->> 'id' and ((h ->> 'score')::numeric >= 0.25 or (h ->> 'lesson_id')::uuid = p_lesson) order by (h ->> 'score')::numeric desc limit 3) q;
  if best is not null then
    insert into public.mentor_questions(user_id, lesson_id, lang, question, found) values (uid, p_lesson, lng, ask, true);
    return jsonb_build_object('found', true, 'source', 'faq', 'answer', best ->> 'answer', 'lesson', case when (best ->> 'lesson_id')::uuid <> p_lesson then public.lesson_brief((best ->> 'lesson_id')::uuid, lng) end, 'more', more);
  elsif extra.score >= 0.5 then
    insert into public.mentor_questions(user_id, lesson_id, lang, question, found) values (uid, p_lesson, lng, ask, true);
    return jsonb_build_object('found', true, 'source', 'notes', 'answer', extra.txt, 'more', more);
  end if;
  insert into public.mentor_questions(user_id, lesson_id, lang, question, found) values (uid, p_lesson, lng, ask, false);
  return jsonb_build_object('found', false, 'more', more);
end $$;

-- С чего начать разговор: вопросы урока и задания, в которых ученик ошибся и ещё не справился
create or replace function public.mentor_start(p_lesson uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lng public.lang_code;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  if not public.has_course_access(uid, public.lesson_course(p_lesson)) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  select learning_lang into lng from public.profiles where id = uid;
  return jsonb_build_object(
    'questions', (select coalesce(jsonb_agg(question order by position), '[]'::jsonb) from (select question, position from public.lesson_faq f where f.lesson_id = p_lesson and f.lang = lng
                    and exists (select 1 from public.lesson_versions v where v.lesson_id = p_lesson and v.publication = 'published') order by position limit 6) q),
    'mistakes', (select coalesce(jsonb_agg(jsonb_build_object('title', x.title, 'attempts', a.n, 'hint', k.hint ->> lng::text, 'explanation', case when a.n >= 2 then k.explanation ->> lng::text end)), '[]'::jsonb)
                   from public.tasks t join (select task_id, count(*) n from public.task_attempts where user_id = uid group by task_id having not bool_or(passed)) a on a.task_id = t.id
                   join public.task_translations x on x.task_id = t.id and x.lang = lng join public.task_keys k on k.task_id = t.id where t.lesson_id = p_lesson));
end $$;

do $$ declare t text; begin
  foreach t in array array['lesson_faq', 'mentor_questions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
create trigger audit_changes after insert or update or delete on public.lesson_faq for each row execute function public.audit_row_change();
revoke execute on function public.mentor_words(text, public.lang_code), public.ask_mentor(uuid, text), public.mentor_start(uuid) from public, anon, authenticated;
grant execute on function public.ask_mentor(uuid, text), public.mentor_start(uuid) to authenticated;
