-- AKRA Academy · миграция 4: итоговые проекты и сертификаты
-- Источники: №15, №16, №48, решения CERT-A1…A3, E-029 (статусы проекта Draft/Archived).

create type public.project_status as enum ('draft', 'submitted', 'changes_requested', 'accepted', 'archived');

create table public.final_project_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id),
  status public.project_status not null default 'draft',
  content_ref text check (char_length(content_ref) <= 2000),   -- ссылка на работу или файл в приватном хранилище
  description text check (char_length(description) <= 10000),
  owner_feedback text,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index final_project_one_active on public.final_project_submissions(user_id, course_id) where status <> 'archived';

create or replace function public.save_final_project(p_course uuid, p_content_ref text, p_description text, p_submit boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s record;
begin
  if uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  if not public.has_course_access(uid, p_course) then raise exception 'NO_ACCESS' using errcode = '42501'; end if;
  select * into s from public.final_project_submissions where user_id = uid and course_id = p_course and status <> 'archived' for update;
  if found and s.status in ('submitted', 'accepted') then raise exception 'LOCKED_STATUS_%', upper(s.status::text); end if;
  if not found then
    insert into public.final_project_submissions(user_id, course_id, content_ref, description)
    values (uid, p_course, p_content_ref, p_description) returning * into s;
  else
    update public.final_project_submissions set content_ref = p_content_ref, description = p_description where id = s.id;
  end if;
  if p_submit then
    update public.final_project_submissions set status = 'submitted', submitted_at = now() where id = s.id;
  end if;
  return s.id;
end $$;

-- Ручная проверка владельцем (CERT-A3).
create or replace function public.owner_review_final_project(p_submission uuid, p_accept boolean, p_feedback text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  update public.final_project_submissions
     set status = case when p_accept then 'accepted'::public.project_status else 'changes_requested' end,
         owner_feedback = p_feedback, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_submission and status = 'submitted';
  if not found then raise exception 'WRONG_STATUS'; end if;
  perform public.write_audit('project.review', 'final_project_submissions', p_submission::text, jsonb_build_object('accepted', p_accept));
end $$;

-- ---------- Сертификаты ----------
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  number text not null unique check (number ~ '^AKRA-[0-9]{4}-[0-9A-F]{8}$'),
  verification_code text not null check (verification_code ~ '^[0-9A-F]{8}$'),   -- короткий проверочный код (CERT-A1)
  user_id uuid references auth.users(id) on delete set null,
  course_id uuid not null references public.courses(id),
  display_name text check (char_length(display_name) between 1 and 80),          -- имя или ник от ученика (CERT-A2)
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoke_reason text,
  anonymized_at timestamptz,
  unique (user_id, course_id)
);

create or replace function public.owner_issue_certificate(p_user uuid, p_course uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid; name text; missing int;
begin
  if not public.is_owner() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.final_project_submissions where user_id = p_user and course_id = p_course and status = 'accepted') then
    raise exception 'FINAL_PROJECT_NOT_ACCEPTED';     -- итоговый проект обязателен (CERT-A3)
  end if;
  select count(*) into missing
    from public.lessons l join public.modules m on m.id = l.module_id join public.sections s on s.id = m.section_id
   where s.course_id = p_course
     and exists (select 1 from public.lesson_versions v where v.lesson_id = l.id and v.publication = 'published')
     and not exists (select 1 from public.lesson_completions lc where lc.user_id = p_user and lc.lesson_id = l.id);
  if missing > 0 then raise exception 'LESSONS_NOT_COMPLETED: %', missing; end if;
  select display_name into name from public.profiles where id = p_user;
  if name is null then raise exception 'DISPLAY_NAME_REQUIRED: ученик должен указать имя или ник'; end if;
  insert into public.certificates(number, verification_code, user_id, course_id, display_name)
  values ('AKRA-' || to_char(now() at time zone 'Asia/Almaty', 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
          upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)), p_user, p_course, name)
  returning id into cid;
  perform public.write_audit('certificate.issue', 'certificates', cid::text, '{}'::jsonb);
  return cid;
end $$;

-- Публичная проверка: номер + код. Неверный код = «не найден» (не раскрываем существование номера).
-- Вызывается только Edge Function с ограничением частоты запросов (service_role).
create or replace function public.verify_certificate(p_number text, p_code text, p_lang public.lang_code default 'ru')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c record; title text;
begin
  select * into c from public.certificates where number = upper(trim(p_number)) and verification_code = upper(trim(p_code));
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  select ct.title into title from public.course_translations ct where ct.course_id = c.course_id and ct.lang = p_lang;
  return jsonb_build_object(
    'status', case when c.revoked_at is null then 'valid' else 'revoked' end,
    'number', c.number,
    'course_title', title,
    'holder', case when c.anonymized_at is null then c.display_name else null end,   -- после удаления аккаунта имя скрыто
    'issued_at', to_char(c.issued_at at time zone 'Asia/Almaty', 'YYYY-MM-DD'),
    'platform', 'AKRA Academy');
end $$;

-- При удалении аккаунта: скрыть идентифицирующие сведения, оставить факт действительности (CERT-A2).
create or replace function public.anonymize_certificates_on_user_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.certificates set display_name = null, anonymized_at = now() where user_id = old.id;
  return old;
end $$;
create trigger auth_users_anonymize_certificates before delete on auth.users
  for each row execute function public.anonymize_certificates_on_user_delete();
