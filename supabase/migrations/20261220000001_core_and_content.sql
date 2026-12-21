-- AKRA Academy · миграция 1: роли, настройки, аудит, каталог и контент
-- Источники: №02, №09, №19, №29, №40, решения ROLE-A1, LANG-A1, CNT-A1, CUR-A1, INF-A1.

-- ---------- Типы ----------
create type public.app_role as enum ('owner', 'student');                         -- ROLE-A1
create type public.lang_code as enum ('ru', 'kk', 'en');                          -- LANG-A1
create type public.production_status as enum ('draft', 'in_progress', 'ready');   -- CNT-A1, ось 1
create type public.quality_status as enum ('not_checked', 'in_review', 'changes_requested', 'approved'); -- ось 2
create type public.publication_status as enum ('hidden', 'published', 'archived'); -- ось 3

-- ---------- Пользователи и роли ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  interface_lang public.lang_code not null default 'ru',
  learning_lang public.lang_code not null default 'ru',   -- независим от языка интерфейса (LANG-A1)
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  primary key (user_id, role)
);

create or replace function public.is_owner(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = uid and role = 'owner')
$$;

-- ---------- Настройки платформы (номер Kaspi, лимиты, максимум скидки) ----------
-- Значения задаёт владелец в админке. В коде номера и лимитов нет (PAY-A2, INF-A1).
create table public.platform_settings (
  key text primary key check (key ~ '^[a-z0-9_.]+$'),
  value jsonb not null,
  is_public boolean not null default false,   -- например, реквизиты Kaspi показываются ученику
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

-- ---------- Аудит административных действий ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb))
$$;

-- ---------- Каталог: Course → Section → Module → Lesson (CUR-A1) ----------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  price_kzt numeric(12,2) check (price_kzt >= 0),          -- цену задаёт владелец (PRICE-A1)
  access_duration_months integer not null default 3 check (access_duration_months between 1 and 24), -- ACC-A1
  publication public.publication_status not null default 'hidden',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.course_translations (
  course_id uuid not null references public.courses(id) on delete cascade,
  lang public.lang_code not null,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  primary key (course_id, lang)
);

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete restrict,
  position integer not null check (position > 0),
  unique (course_id, position)
);
create table public.section_translations (
  section_id uuid not null references public.sections(id) on delete cascade,
  lang public.lang_code not null,
  title text not null check (char_length(title) between 1 and 200),
  primary key (section_id, lang)
);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections(id) on delete restrict,
  position integer not null check (position > 0),
  unique (section_id, position)
);
create table public.module_translations (
  module_id uuid not null references public.modules(id) on delete cascade,
  lang public.lang_code not null,
  title text not null check (char_length(title) between 1 and 200),
  goal text,
  primary key (module_id, lang)
);

-- Логический урок. Содержимое живёт в версиях (lesson_versions).
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete restrict,
  position integer not null check (position between 1 and 4),   -- 4 урока в модуле (CUR-A1)
  unique (module_id, position)
);

create table public.lesson_versions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete restrict,
  version_no integer not null check (version_no > 0),
  production public.production_status not null default 'draft',
  quality public.quality_status not null default 'not_checked',
  publication public.publication_status not null default 'hidden',
  video_duration_sec integer check (video_duration_sec > 0),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (lesson_id, version_no)
);
-- В каждый момент опубликована не более чем одна версия урока.
create unique index lesson_versions_one_published on public.lesson_versions(lesson_id) where publication = 'published';

create table public.lesson_version_translations (
  lesson_version_id uuid not null references public.lesson_versions(id) on delete cascade,
  lang public.lang_code not null,
  title text not null check (char_length(title) between 1 and 200),
  body text,
  video_ref text,           -- ссылка на видео в выбранном хостинге (VID-O1 открыт)
  subtitles_ref text,
  is_machine_translated boolean not null default false,  -- LANG-A2: AI-перевод разрешён, но помечается
  primary key (lesson_version_id, lang)
);

-- Публикация блокируется без всех трёх языков и без проверок (LANG-A1, CNT-A1).
create or replace function public.guard_lesson_publication()
returns trigger language plpgsql as $$
declare missing int;
begin
  if new.publication = 'published' and (tg_op = 'INSERT' or old.publication is distinct from 'published') then
    if new.production <> 'ready' then
      raise exception 'PUBLISH_BLOCKED: производство не завершено (production=%)', new.production using errcode = 'P0001';
    end if;
    if new.quality <> 'approved' then
      raise exception 'PUBLISH_BLOCKED: проверка качества не пройдена (quality=%)', new.quality using errcode = 'P0001';
    end if;
    select 3 - count(*) into missing
      from public.lesson_version_translations t
     where t.lesson_version_id = new.id and char_length(t.title) > 0 and t.video_ref is not null;
    if missing > 0 then
      raise exception 'PUBLISH_BLOCKED: нет % из 3 обязательных языковых версий (RU/KK/EN)', missing using errcode = 'P0001';
    end if;
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger lesson_versions_guard_publication
  before insert or update on public.lesson_versions
  for each row execute function public.guard_lesson_publication();

-- Курс публикуется только при всех трёх переводах названия.
create or replace function public.guard_course_publication()
returns trigger language plpgsql as $$
begin
  if new.publication = 'published' and (tg_op = 'INSERT' or old.publication is distinct from 'published') then
    if (select count(*) from public.course_translations where course_id = new.id) < 3 then
      raise exception 'PUBLISH_BLOCKED: у курса нет всех трёх языковых версий' using errcode = 'P0001';
    end if;
    if new.price_kzt is null then
      raise exception 'PUBLISH_BLOCKED: владелец не задал цену курса' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger courses_guard_publication
  before insert or update on public.courses
  for each row execute function public.guard_course_publication();
