# ARCHITECTURE OVERVIEW — AKRA Academy

Дата: 20.12.2026 · Статус: **PROPOSED**. Архитектура предложена Claude на основе спецификаций и решений владельца (OPEN_DECISIONS.md).

## 1. Стек (INF-A1)

| Слой | Технология | Примечание |
|---|---|---|
| Клиент | React + TypeScript + Vite, React Router, TanStack Query, Zod | из №07 §3 |
| Стили | Tailwind CSS + Kokonut UI | решение INF-A1 (ранее «CSS Modules или другое») |
| Анимации | лёгкие, отключаются при `prefers-reduced-motion` | №28 |
| БД | Supabase PostgreSQL | бесплатный тариф на разработке |
| Авторизация | Supabase Auth; для owner обязательна MFA (TOTP) | INF-A1 |
| Права | Row Level Security на всех таблицах + серверные функции | ГЗ §8 |
| Серверная логика | Postgres-функции (деньги, доступ, AP) + Supabase Edge Functions (проверка ответов, проверка сертификата с лимитом, AI) | |
| Хостинг клиента | Cloudflare Pages / Workers, поддомен workers.dev | INF-A1 |
| Код | GitHub, приватный репозиторий | ГЗ §10 |

## 2. Схема

```
Браузер (React)
  ├─ чтение каталога, своих данных → Supabase (PostgREST) под RLS
  ├─ действия ученика → RPC-функции БД: create_order, mark_order_paid, record_watch_segment, complete_lesson, claim_mythic_reward, save_final_project
  └─ ответы на интерактивы и тесты → Edge Function "check-answer" → complete_task() [service_role]

Админка (тот же клиент, роль owner + MFA)
  ├─ контент, цены, настройки → таблицы под RLS owner_all
  └─ деньги и сертификаты → owner_confirm_payment, owner_reject_payment, owner_refund, owner_review_final_project, owner_issue_certificate

Публичная проверка сертификата
  └─ страница /verify → Edge Function "verify-certificate" (лимит частоты по IP) → verify_certificate() [service_role]
```

## 3. Ключевые правила и где они обеспечены

| Правило | Где | Как |
|---|---|---|
| «Я оплатил» не даёт доступ | `mark_order_paid` | только меняет статус заказа |
| Доступ после подтверждения владельцем | `owner_confirm_payment` | платёж → покупка → право доступа в одной транзакции |
| 3 календарных месяца, 23:59:59 Алматы | `access_end_for` | прибавление месяцев PostgreSQL с переносом на последний день |
| Продление после окончания текущего | `owner_confirm_payment` | старт = конец последнего действующего права + 1 с |
| AP один раз, в том числе после новой версии урока | `ap_ledger` unique(user, source, source_id) | задание привязано к логическому уроку |
| 100 AP: 20/30/30/20 | триггер `guard_lesson_ap_budget` | |
| 50% по уникальным секундам, без перемотки | `record_watch_segment` | объединение отрезков; отрезок не длиннее реально прошедшего времени |
| Активный день по Asia/Almaty | `learning_activity.local_day` | вычисляется триггером |
| Скидки 10% + 10%, один раз, на одну покупку, максимум из настроек | `earned_discounts`, `create_order` | |
| Публикация только с RU/KK/EN и проверками | триггеры `guard_*_publication` | |
| Проверка сертификата: номер + код | `verify_certificate` | неверный код = «не найден» |
| Имя скрывается после удаления аккаунта | триггер на `auth.users` | |

## 4. Структура репозитория (предложение)

```
akra-academy/
├─ docs/specifications/          47 спецификаций (+ _archive)
├─ docs/audits/                  аудиты, решения, отчёты
├─ docs/architecture/            этот документ, DATABASE_SCHEMA, SECURITY_AUDIT
├─ supabase/migrations/          SQL-миграции (5 шт., проверены локально)
├─ supabase/functions/           Edge Functions (план: check-answer, verify-certificate, ai-mentor)
├─ supabase/tests/               тесты БД, run_local_tests.sh
└─ web/                          React + Vite + Tailwind (каркас — фаза 3)
   ├─ src/app/                   маршруты, провайдеры
   ├─ src/features/              catalog, lesson-player, achievements, checkout, admin, certificates
   ├─ src/shared/                ui (Kokonut UI), i18n (ru/kk/en), api, lib
   └─ tests/
```

## 5. Мультиязычность

- Переводы хранятся в таблицах `*_translations` с ключом `(id, lang)`.
- Публикация требует все три языка.
- Отсутствующий перевод **не подменяется** другим языком: интерфейс показывает «материал недоступен на выбранном языке».
- Строки интерфейса лежат в файлах `ru.json`, `kk.json`, `en.json`. Тест сборки падает, если в одном из файлов нет ключа.

## 6. Что не решено и влияет на архитектуру

| ID | Вопрос | Что зависит |
|---|---|---|
| VID-O1 | видеохостинг | `video_ref`, плеер, политики Storage |
| AI-O1 | AI-провайдер и бюджет | Edge Function `ai-mentor`, лимиты |
| EMAIL-O1 | email | уведомления |
| DISC-O1, DISC-O2 | максимум скидки по умолчанию, промокоды | `create_order` (промокоды не применяются) |
| REF-O1…O3 | частичный возврат, продление, возврат скидки | `owner_refund` (такие случаи заблокированы или отмечены) |
| SUP-O1, SUP-O2 | статусы и категории поддержки | миграция поддержки (фаза 6) |
