<!-- AKRA-DOC-HEADER v1 (решение DOC-A2) -->
| AKRA Academy | Документ №02 |
|---|---|
| Файл | docs/specifications/02_DATABASE_SCHEMA.md |
| Владелец | Founder / Owner |
| Статус | Проект технической архитектуры |
| Версия | 1.0 |
| Обновлено | 20.12.2026 — внесены решения владельца (docs/audits/OPEN_DECISIONS.md) |
<!-- /AKRA-DOC-HEADER -->

AKRA ACADEMY

DATABASE_SCHEMA.md

Архитектура базы данных и серверной логики

Основная база данных: PostgreSQL
Платформа: Supabase
Главный владелец: Founder / Owner

---

1. ОБЩИЕ ТРЕБОВАНИЯ

Создать масштабируемую реляционную базу данных для AKRA Academy.

База должна поддерживать:

- три образовательных курса;
- большие тематические разделы;
- модули по четыре урока;
- образовательные видео;
- интерактивные задания;
- тесты;
- практические задания;
- прогресс учеников;
- AKRA Points;
- достижения;
- Bonus Library;
- AI-наставников;
- практические проекты;
- оплату;
- сроки доступа;
- сертификаты;
- три языка обучения;
- административную CMS;
- мониторинг активности учеников.

Использовать PostgreSQL через Supabase.

Все таблицы должны иметь понятные названия, ограничения, индексы и связи.

Для основных сущностей использовать UUID в качестве первичных идентификаторов.

Для временных полей использовать timestamptz.

Предусмотреть created_at и updated_at там, где они необходимы.

Не хранить критически важные бизнес-правила исключительно во frontend.

---

2. ПОЛЬЗОВАТЕЛИ

2.1 profiles

Дополнительная информация о пользователях.

Поля:

- id — UUID, связь с auth.users.
- display_name — отображаемое имя.
- avatar_url — ссылка на аватар.
- interface_language — язык интерфейса.
- course_language — выбранный язык обучения по умолчанию.
- timezone — часовой пояс.
- created_at.
- updated_at.

Пароли не хранить в этой таблице. Использовать Supabase Auth.

2.2 user_roles

> **РЕШЕНИЕ ВЛАДЕЛЬЦА (ROLE-A1) — внесено 20.12.2026.** На первом этапе роли только owner и student.

Роли пользователей.

Поля:

- id.
- user_id.
- role.
- created_at.

Начальные роли:

- owner;
- student.

На старте существует только один owner.

Предусмотреть архитектурную возможность будущих ограниченных ролей, но не создавать дополнительных владельцев.

Проверять права на сервере и через RLS.

Нельзя позволять пользователю самостоятельно назначать себе роль owner.

---

3. ОБРАЗОВАТЕЛЬНАЯ СТРУКТУРА

3.1 courses

Поля:

- id.
- slug.
- title.
- description.
- cover_image.
- price.
- currency.
- access_duration_days.

> **РЕШЕНИЕ ВЛАДЕЛЬЦА (ACC-A1) — внесено 20.12.2026.** Срок считается в календарных месяцах, а не в днях. Поле "access_duration_days" заменяется на "access_duration_months" (значение 3); расчёт даты окончания — по правилу ACC-A1 на сервере.
- status.
- sort_order.
- created_at.
- updated_at.

Начальные курсы:

- techlab;
- finwise;
- bizcore.

Цена и длительность доступа должны редактироваться владельцем.

3.2 course_translations

Переводы информации о курсах.

Поля:

- id.
- course_id.
- language_code.
- title.
- description.

Языки:

- ru;
- kk;
- en.

3.3 course_sections

Большие тематические разделы курса.

Поля:

- id.
- course_id.
- title.
- description.
- sort_order.
- status.
- created_at.
- updated_at.

3.4 modules

Модули внутри тематических разделов.

Поля:

- id.
- section_id.
- title.
- description.
- sort_order.
- status.
- created_at.
- updated_at.

Правило: стандартный модуль содержит четыре урока.

При публикации проверять наличие четырёх уроков. Если модуль находится в черновике, разрешать неполное заполнение.

3.5 lessons

Уроки внутри модулей.

Поля:

- id.
- module_id.
- title.
- description.
- learning_objective.
- duration_seconds.
- sort_order.
- completion_required_watch_percent.
- completion_requires_key_action.
- status.
- created_at.
- updated_at.

Урок должен иметь одну основную образовательную цель.

Следующий урок открывается после завершения предыдущего.

Не использовать AP как обязательное условие открытия.

---

4. ВЕРСИИ ОБРАЗОВАТЕЛЬНЫХ МАТЕРИАЛОВ

4.1 lesson_versions

Хранить версии опубликованных уроков.

Поля:

- id.
- lesson_id.
- version_number.
- status.
- change_summary.
- created_by.
- published_at.
- created_at.

Статусы:

- draft;
- scheduled;
- published;
- archived.

У опубликованного урока должна быть конкретная версия.

Изменение опубликованного видео не должно незаметно менять таймкоды интерактивов у учеников.

4.2 lesson_contents

Содержимое конкретной версии урока.

Поля:

- id.
- lesson_version_id.
- language_code.
- video_url.
- subtitle_url.
- transcript.
- lesson_notes.
- duration_seconds.
- created_at.

Для одного урока допускаются отдельные языковые версии.

4.3 content_publications

Публикации и расписание.

Поля:

- id.
- content_type.
- content_id.
- status.
- scheduled_at.
- published_at.
- created_by.
- created_at.

Владелец может:

- сохранять черновики;
- назначать дату публикации;
- публиковать вручную;
- снимать материал с публикации.

Автоматическую публикацию реализовать через серверный планировщик.

---

5. ИНТЕРАКТИВНЫЕ ЗАДАНИЯ

5.1 interactions

Поля:

- id.
- lesson_version_id.
- interaction_type.
- title.
- description.
- start_time_seconds.
- end_time_seconds.
- sort_order.
- is_skippable.
- is_required_key_action.
- awards_ap.
- configuration_json.
- created_at.
- updated_at.

Типы:

- multiple_choice;
- code_editor;
- error_correction;
- simulation;
- slider;
- branching_scenario;
- matching;
- drag_and_drop.

В одном стандартном уроке планируется 2–3 интерактивных момента.

5.2 interaction_translations

Поля:

- id.
- interaction_id.
- language_code.
- title.
- description;
- instructions.

5.3 interaction_attempts

Поля:

- id.
- user_id.
- interaction_id.
- lesson_version_id.
- answer_json.
- is_correct.
- is_completed.
- is_skipped.
- attempt_number.
- earned_ap.
- started_at.
- completed_at.

Сохранять попытки ученика.

Повторное выполнение не должно создавать повторное начисление за одно и то же первое eligible completion.

5.4 interaction_completion

Поля:

- id.
- user_id.
- interaction_id.
- first_completed_at.
- first_result;
- ap_transaction_id.

Использовать уникальное ограничение на user_id + interaction_id + версию, если награда привязана к версии.

> **РЕШЕНИЕ ВЛАДЕЛЬЦА (AP-A2) — внесено 20.12.2026.** Награда к версии **не привязывается**: AP за одно задание начисляются один раз, даже если урок обновлён. Уникальность — по пользователю и логическому идентификатору задания, сохраняющемуся между версиями урока.

Повторные попытки сохранять отдельно от факта первого завершения.

---

6. ТЕСТЫ И ПРАКТИЧЕСКИЕ ЗАДАНИЯ

6.1 lesson_quizzes

Поля:

- id.
- lesson_id.
- title.
- description.
- is_required_for_completion.
- created_at.

Тесты используются для самопроверки.

Нельзя автоматически блокировать следующий урок из-за неправильных ответов, если тест не обозначен как ключевое практическое действие.

6.2 quiz_questions

Поля:

- id.
- quiz_id.
- question_type.
- question_text.
- options_json.
- correct_answer_json.
- explanation.
- sort_order.

Правильные ответы не должны передаваться клиенту до необходимости проверки.

Проверку ответов выполнять сервером.

6.3 practice_tasks

Поля:

- id.
- lesson_id.
- title.
- description.
- task_type.
- instructions.
- is_key_action.
- max_ap.
- created_at.
- updated_at.

6.4 practice_submissions

Поля:

- id.
- task_id.
- user_id.
- answer_text.
- answer_json.
- attachment_url.
- status.
- earned_ap.
- submitted_at.
- reviewed_at.

---

7. ПРОГРЕСС ОБУЧЕНИЯ

7.1 lesson_progress

Поля:

- id.
- user_id.
- lesson_id.
- lesson_version_id.
- watched_seconds.
- watched_percent.
- last_position_seconds.
- started_at.
- last_activity_at.
- completed_at.
- status.

Статусы:

- not_started;
- in_progress;
- completed.

7.2 module_progress

Поля:

- id.
- user_id.
- module_id.
- completed_lessons_count.
- total_lessons_count.
- progress_percent.
- started_at.
- completed_at.

7.3 course_progress

Поля:

- id.
- user_id.
- course_id.
- completed_lessons_count.
- total_lessons_count.
- progress_percent.
- started_at.
- completed_at.

Процент курса рассчитывать по опубликованным учебным элементам, а не по количеству случайных действий.

7.4 learning_events

История важных учебных действий.

Поля:

- id.
- user_id.
- event_type.
- entity_type.
- entity_id.
- metadata_json.
- created_at.

Примеры:

- lesson_started;
- lesson_completed;
- interaction_completed;
- interaction_skipped;
- quiz_completed;
- achievement_unlocked;
- project_submitted;
- bonus_opened.

Не сохранять лишние чувствительные данные.

---

8. AKRA POINTS

8.1 ap_transactions

История всех начислений и списаний AP.

Поля:

- id.
- user_id.
- amount.
- transaction_type.
- source_type.
- source_id.
- description.
- idempotency_key.
- created_at.

Все изменения AP должны записываться отдельными транзакциями.

Не разрешать клиенту напрямую изменять баланс.

8.2 ap_balances

Поля:

- user_id.
- balance.
- updated_at.

Баланс должен обновляться только серверной бизнес-логикой.

Проверять согласованность баланса с историей транзакций.

8.3 Правила

Максимум за урок — 100 AP.

Предварительное распределение:

- просмотр — 20;
- интерактивы — 30;
- практика — 30;
- закрепление — 20.

Точное распределение требует отдельного утверждения.

Не допускать двойного начисления при повторном просмотре или отправке одинаковых запросов.

---

9. ДОСТИЖЕНИЯ

9.1 achievements

Поля:

- id.
- code.
- name.
- description.
- rarity.
- ap_reward.
- icon_url.
- is_secret.
- unlock_condition_json.
- created_at.

9.2 user_achievements

Поля:

- id.
- user_id.
- achievement_id.
- unlocked_at.
- ap_transaction_id.

Ограничение: одно достижение нельзя получить дважды на одном аккаунте, если оно не обозначено как повторяемое.

9.3 rarity

SPAWN: 5 AP (ранее Common).

UNCOMMON: 10 AP (ранее Rare).

EPIC: 15 AP.

ASCENDED: 20 AP (ранее Legendary).

MYTHIC: 0 AP и открытие специального образовательного контента.

> **РЕШЕНИЕ ВЛАДЕЛЬЦА (ACH-A1…A5) — внесено 20.12.2026.** Редкости переименованы: SPAWN (5 AP, 10 шт.), UNCOMMON (10 AP, 15), EPIC (15 AP, 15), ASCENDED (20 AP, 5), MYTHIC (материалы вместо AP, 5) — всего 50 достижений. Список названий ниже (19 старых названий) **не используется**: каталог = 19 примеров владельца + 31 новое, утверждается отдельно (ACHIEVEMENTS_CATALOG_REVIEW). Часть достижений требует покупки всех трёх курсов. №50 — Beyond Limits (вопрос ACH-O1). MYTHIC-награда выдаётся сразу: кнопка «Получить награду» раскрывает карточку с реальным материалом.

Названия утверждённых достижений должны сохраняться без самовольного переименования:

Common (не используется):

- Spawn Point
- First Lesson
- Page Turner
- Warm Up

Rare (не используется):

- No Excuses
- Checkpoint
- Deep Focus
- Knowledge Seeker

Epic (не используется):

- Iron Mind
- Midnight Scholar
- Perfect Run
- Golden Streak

Legendary (не используется):

- The Architect
- Limit Breaker
- Master of Progress
- Legacy Builder

Mythic (не используется):

- Beyond the Horizon
- The Unbreakable
- AKRA Legend

---

10. BONUS LIBRARY

10.1 bonus_items

Поля:

- id.
- course_id.
- title.
- description.
- category.
- content_type.
- content_url.
- unlock_condition_json.
- status.
- created_at.
- updated_at.

Категории:

- Quick Guide;
- Pro Pack;
- Practice Pack;
- Project Pack;
- Expert Case.

10.2 bonus_translations

Поля:

- id.
- bonus_id.
- language_code.
- title.
- description.
- content_url.

10.3 user_bonus_access

Поля:

- id.
- user_id.
- bonus_id.
- unlocked_at.
- expires_at.
- unlock_reason.

Доступ к материалам должен соответствовать доступу к курсу.

---

11. ПРАКТИЧЕСКИЕ ПРОЕКТЫ

11.1 projects

Поля:

- id.
- course_id.
- title.
- description.
- project_type.
- instructions.
- rubric_json.
- max_score.
- status.
- created_at.
- updated_at.

11.2 project_submissions

Поля:

- id.
- project_id.
- user_id.
- submission_text.
- external_url.
- attachment_url.
- status.
- submitted_at.
- updated_at.

11.3 project_reviews

Поля:

- id.
- submission_id.
- reviewer_id.
- score.
- feedback.
- review_status.
- created_at.

Статусы:

- submitted;
- in_review;
- revision_required;
- approved.

Владелец может проверять работы, оставлять комментарии и запрашивать исправления.

Сохранять историю отправок и проверок.

---

12. AI-НАСТАВНИКИ

12.1 ai_conversations

Поля:

- id.
- user_id.
- course_id.
- language_code.
- created_at.
- updated_at.

12.2 ai_messages

Поля:

- id.
- conversation_id.
- role.
- content.
- token_usage.
- created_at.

12.3 ai_usage

Поля:

- id.
- user_id.
- course_id.
- request_type.
- input_tokens.
- output_tokens.
- estimated_cost.
- created_at.

Предусмотреть ограничения расходов и количества запросов.

AI-наставник должен быть ограничен содержанием конкретного курса.

Не передавать секретные ключи в frontend.

---

13. ПОКУПКИ И ДОСТУПЫ

13.1 purchases

Поля:

- id.
- user_id.
- course_id.
- amount.
- currency.
- payment_provider.
- provider_transaction_id.
- payment_status.
- created_at;
- paid_at.

13.2 course_access

Поля:

- id.
- user_id.
- course_id.
- purchase_id.
- starts_at.
- expires_at.
- access_status.
- created_at.

Стандартный срок доступа — три месяца.

> **РЕШЕНИЕ ВЛАДЕЛЬЦА (ACC-A1, ACC-A2, ACC-A3) — внесено 20.12.2026.** Доступ — 3 календарных месяца с момента подтверждения оплаты владельцем: прибавить 3 месяца; если такого числа нет — последний день месяца; окончание 23:59:59 Asia/Almaty. Повторная покупка при действующем доступе: новый период начинается после окончания текущего. Статусы доступа (№36): pending_payment, active, expired, cancelled, refunded, revoked. «90 дней» не используется.

> **РЕШЕНИЕ ВЛАДЕЛЬЦА (PAY-A1, PAY-A2, PAY-A3) — внесено 20.12.2026.** Цепочка orders → payments → purchases → course_access_entitlements. На старте — ручной Kaspi: ученик видит реквизиты из настроек, кнопку копирования номера и «Я оплатил»; квитанция не требуется; «Я оплатил» не подтверждает оплату — владелец проверяет поступление и подтверждает вручную; доступ только после подтверждения. Номер хранится в настройках админки, не в коде. Kaspi deep links не придумывать. Другие провайдеры и "kaspi_pay_link" — только архитектурно, без подключения.

> **PROPOSED (ACC-P1) — предложение Claude, 20.12.2026, не утверждено владельцем.** Продление, купленное при действующем доступе, хранится отдельной записью со статусом "active" и "starts_at" в будущем; доступ даётся только если starts_at ≤ сейчас < expires_at. Список статусов №36 не меняется.

13.3 discounts

Поля:

- id.
- discount_type.
- percentage.
- user_id.
- course_id.
- valid_from.
- valid_until.
- is_used.
- created_at.

Правила:

- 30% на другие курсы после 50 активных учебных дней;
- 30% на повторную покупку после завершения доступа;
- скидки не суммируются.

> **РЕШЕНИЕ ВЛАДЕЛЬЦА (DISC-A1…A4, DISC-A3) — внесено 20.12.2026.** Скидки 30% (за 50 активных дней и при повторной покупке) **отменены владельцем**; текст выше сохранён как история. Действуют: 10% за 50 дней подряд реальной учебной активности и 10% за все 50 достижений; скидки складываются (текущий максимум комбинации 20%); каждая выдаётся один раз; действует на одну следующую покупку любого курса, включая продление; срока нет. Максимальный общий процент и промокоды настраиваются в админке. Расчёт — только на сервере. Открытые вопросы: DISC-O1, DISC-O2.

Активные учебные дни должны рассчитываться по реальным учебным событиям.

13.4 payment_events

Сохранять события от платёжного провайдера.

Проверять подписи webhook.

Повторные webhook-запросы не должны создавать повторные покупки или повторный доступ.

---

14. СЕРТИФИКАТЫ

14.1 certificates

Поля:

- id.
- user_id.
- course_id.
- certificate_number.
- issued_at.
- verification_code.
- file_url.
- status.

Сертификат выдаётся после выполнения условий успешного завершения курса.

Сертификат остаётся доступным бессрочно.

Предусмотреть публичную проверку подлинности по verification_code без раскрытия лишней информации об ученике.

---

15. ПОЛЬЗОВАТЕЛЬСКИЕ СЕССИИ И МОНИТОРИНГ

15.1 user_sessions

Поля:

- id.
- user_id.
- session_started_at.
- last_heartbeat_at.
- session_ended_at.
- device_type.
- status.

Онлайн-статус вычисляется по актуальности heartbeat.

Не считать пользователя онлайн бесконечно после закрытия приложения.

Не хранить лишние технические данные устройства.

15.2 owner_dashboard_stats

Необязательно хранить статистику в отдельной таблице.

Предпочтительно использовать защищённые SQL views или серверные запросы для отображения:

- всего учеников;
- активных учеников;
- текущих сессий;
- завершённых уроков;
- активности за день;
- отправленных проектов.

Все административные статистические запросы должны быть недоступны обычным ученикам.

---

16. ЛОКАЛИЗАЦИЯ

Поддерживать:

- ru;
- kk;
- en.

Для локализуемого контента использовать отдельные таблицы переводов.

Не создавать три независимые копии курсов.

Все языковые версии должны ссылаться на единую основную сущность.

Прогресс должен быть общим независимо от выбранного языка.

---

17. АДМИНИСТРАТИВНЫЙ ЖУРНАЛ

17.1 audit_logs

Поля:

- id.
- actor_user_id.
- action_type.
- entity_type.
- entity_id.
- old_data_json.
- new_data_json.
- created_at.

Записывать:

- создание и удаление материалов;
- публикации;
- изменение цен;
- изменение доступа;
- ручные изменения AP;
- проверку проектов;
- изменения настроек;
- действия с аккаунтами.

Не записывать пароли, секретные ключи или содержимое приватных данных без необходимости.

---

18. ROW LEVEL SECURITY

Включить RLS для всех таблиц с пользовательскими или коммерческими данными.

Базовые правила:

OWNER:

- полный административный доступ;
- управление всеми курсами;
- управление контентом;
- управление пользователями;
- просмотр учебной статистики;
- проверка проектов;
- управление оплатами и доступами;
- управление AP и достижениями.

STUDENT:

- чтение опубликованных доступных материалов;
- чтение собственного профиля;
- изменение разрешённых полей собственного профиля;
- просмотр собственного прогресса;
- создание собственных ответов и отправок;
- просмотр собственных достижений;
- использование доступных бонусов;
- использование доступного AI-наставника.

STUDENT НЕ МОЖЕТ:

- изменять чужой прогресс;
- начислять себе AP;
- назначать роли;
- редактировать опубликованные курсы;
- просматривать чужие покупки;
- просматривать чужие проекты;
- читать административные журналы;
- получать доступ к неоплаченным курсам.

Проверять права на уровне сервера и RLS.

Для привилегированных операций использовать защищённые server-side функции.

---

19. ИНДЕКСЫ И ПРОИЗВОДИТЕЛЬНОСТЬ

Предусмотреть индексы для:

- user_id;
- course_id;
- lesson_id;
- module_id;
- achievement_id;
- created_at;
- payment_status;
- access_status;
- session_started_at;
- last_heartbeat_at.

Использовать составные индексы для часто используемых сочетаний полей.

Не загружать весь журнал событий при открытии профиля ученика.

Использовать пагинацию.

Для статистики использовать агрегированные запросы и при необходимости материализованные представления.

---

20. РЕЗЕРВНОЕ КОПИРОВАНИЕ

Предусмотреть:

- регулярные резервные копии;
- возможность восстановления;
- проверку целостности;
- резервное хранение критически важных данных;
- документированную процедуру восстановления.

Не считать GitHub резервной копией пользовательской базы данных.

---

21. ПРАВИЛА РАЗРАБОТКИ

Claude Code должен:

1. Сначала изучить текущую структуру проекта.
2. Проверить существующие Supabase-проекты и конфигурацию.
3. Не удалять существующие данные без разрешения владельца.
4. Подготовить SQL migrations.
5. Создать ER-диаграмму.
6. Реализовать RLS policies.
7. Создать тестовые данные отдельно от production.
8. Проверить все основные связи.
9. Проверить защиту от доступа между учениками.
10. Проверить невозможность самостоятельного начисления AP.
11. Проверить сохранение прогресса.
12. Документировать каждую миграцию.

Нельзя считать базу данных готовой только после успешного выполнения SQL.

Необходимо провести тестирование доступа, целостности данных и основных сценариев.

---

22. КРИТЕРИИ ГОТОВНОСТИ

База данных считается готовой, если:

- владелец может управлять курсами;
- ученик может зарегистрироваться;
- ученик может получить доступ к купленному курсу;
- уроки открываются последовательно;
- прогресс сохраняется;
- интерактивы сохраняют результаты;
- AP начисляются безопасно;
- достижения выдаются по условиям;
- Bonus Library учитывает права доступа;
- проекты сохраняют отправки и проверки;
- онлайн-статус работает;
- ученик не может получить доступ к чужим данным;
- владелец имеет полноценный административный доступ;
- изменения контента можно отслеживать;
- резервное восстановление предусмотрено.

Главный принцип: база данных должна быть готова к развитию AKRA Academy, а не только к демонстрации первых нескольких экранов.
