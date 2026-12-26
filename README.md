# AKRA Academy

Образовательная платформа: курсы TechLab, FinWise, BizCore. Языки: RU, KK, EN.

**Статус (26.12.2026):** предварительный показ. База в Supabase, сайт на Cloudflare (ветка `development` → `web/`), первые уроки. К продажам платформа **ещё не готова**. Подробности — в `docs/audits/MASTER_PROGRESS_REPORT.md` и `docs/architecture/RELEASE_READINESS_CHECKLIST.md`.

## Структура

| Папка | Что внутри |
|---|---|
| `docs/specifications/` | 47 спецификаций (№27, №43, №49 отсутствуют); `_archive/` — оригиналы до изменений |
| `docs/audits/` | аудиты, `OPEN_DECISIONS.md` (решения владельца), прогресс, карта курсов (DRAFT), каталог достижений |
| `docs/architecture/` | архитектура, схема БД, аудит безопасности, план, отчёт о тестах, развёртывание, дизайн-система |
| `supabase/migrations/` | SQL-миграции PostgreSQL / Supabase (7 шт.) |
| `supabase/tests/` | тесты БД и скрипт запуска |
| `tools/` | проверки: реестр решений, контраст цветов, поиск секретов |

## Запуск тестов базы данных локально

Нужно: PostgreSQL 16 (`psql` в PATH) и bash. На Windows bash есть в Git Bash или WSL.

```bash
# PGHOST — каталог сокета или хост; PGUSER — пользователь с правом создавать базы
PGHOST=localhost PGUSER=postgres supabase/tests/run_local_tests.sh
```

Скрипт создаёт временную базу `akra_test`, применяет `00_local_supabase_shim.sql` (имитация ролей Supabase — **только для тестов**), все миграции и наборы тестов. Ожидаемый итог: 128 из 128.

## Проверки перед коммитом

```bash
python3 tools/secret_scan.py .           # секреты: должно быть 0 находок
python3 tools/check_open_decisions.py    # реестр решений без расхождений
```

## Правила

- Репозиторий **публичный**: тексты уроков, ответы и ключи сюда не выкладываются.
- Секреты не коммитятся: `.env*`, `.dev.vars`, ключи `service_role` и `sb_secret_`. Для браузера допустимы только `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` — и то через переменные окружения, не в коде.
- Миграции не применяются к Supabase без отдельного согласия владельца (`docs/architecture/DEPLOYMENT_GUIDE.md`).
- Бизнес-правила меняются только через `docs/audits/OPEN_DECISIONS.md`.

## Лицензия

Проприетарный проект Akra Studio. Все права защищены. Использование без разрешения владельца не допускается.

## Веб-приложение (`web/`)

React 19 + TypeScript + Vite + Tailwind CSS v4, Motion, Anime.js, lucide-react, компоненты Kokonut UI (только бесплатные, MIT).

```bash
cd web
npm install
cp .env.example .env.local   # вписать VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY (только публичные значения)
npm run dev                  # локально
npm test                     # тесты: каталог, языки, праздничные темы
npm run build                # сборка в web/dist
```

- Каталог курсов собирается из утверждённой карты: `python3 scripts/build-catalog.py` (сборка падает, если нет перевода на KK или EN).
- Предпросмотр праздничной темы: добавить `?holiday=newyear` (`march8`, `may7`, `dec16`, `aug13`) к адресу.
