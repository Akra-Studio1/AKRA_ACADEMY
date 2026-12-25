"""Собирает начальное наполнение базы: курсы, модули, 116 уроков, цены, 50 достижений, настройки.
Источники: web/src/content/courses.json (названия RU/KK/EN), docs/audits/COURSE_CURRICULUM_MAP.md (цели уроков),
docs/audits/ACHIEVEMENTS_CATALOG_REVIEW.md (каталог достижений), ТЗ владельца 25.12.2026 (цены).
Идентификаторы постоянные, повторный запуск ничего не перезаписывает: правки владельца в админке не затираются.
Запуск: python3 supabase/seed/build_seed.py"""
import json, pathlib, re, uuid
ROOT = pathlib.Path(__file__).resolve().parents[2]
NS = uuid.UUID("6f0c1d2e-0000-4000-8000-00616b726121")
uid = lambda *p: str(uuid.uuid5(NS, "/".join(map(str, p))))
q = lambda v: "null" if v is None else "'" + str(v).replace("'", "''") + "'"
PRICES = {"techlab": 16990, "finwise": 6990, "bizcore": 12990}
LANGS = ("ru", "kk", "en")

def rows(table, cols, data):
    key = "id" if "id" in cols else "key" if "key" in cols else f"{cols[0]}, {cols[1]}"          # первичный ключ таблицы
    return f"insert into public.{table}({', '.join(cols)}) values\n  " + ",\n  ".join("(" + ", ".join(r) + ")" for r in data) + f"\non conflict ({key}) do nothing;\n"

# ---------- Каталог ----------
courses = json.loads((ROOT / "web/src/content/courses.json").read_text())
plan = {}
cur = None
for line in (ROOT / "docs/audits/COURSE_CURRICULUM_MAP.md").read_text().splitlines():
    if m := re.match(r"^## (TechLab|FinWise|BizCore)", line): cur = m[1].lower()
    if (m := re.match(r"^\| (\d+\.\d) \| (.+?) \| (.+?) \| (.+?) \| (.+?) \|", line)) and cur: plan[cur, m[1]] = m[3]
C, CT, S, ST, M, MT, L, V, VT, T = ([] for _ in range(10))
for order, c in enumerate(courses, 1):
    cid = uid(c["id"])
    C.append([q(cid), q(c["id"]), str(PRICES[c["id"]]), str(order)])
    CT += [[q(cid), q(l), q(c["name"]), q(c["goal"][l])] for l in LANGS]
    mods = {m["n"]: m for m in c["modules"]}
    for sp, s in enumerate(c["sections"], 1):
        sid = uid(c["id"], "s", s["id"])
        S.append([q(sid), q(cid), str(sp)]); ST += [[q(sid), q(l), q(s["title"][l])] for l in LANGS]
        for mp, n in enumerate(s["modules"], 1):
            m, mid = mods[n], uid(c["id"], "m", n)
            M.append([q(mid), q(sid), str(mp)]); MT += [[q(mid), q(l), q(m["title"][l]), q(m["goal"][l])] for l in LANGS]
            for lp, le in enumerate(m["lessons"], 1):
                lid, vid = uid(c["id"], "l", le["n"]), uid(c["id"], "l", le["n"], "v1")
                L.append([q(lid), q(mid), str(lp)]); V.append([q(vid), q(lid), "1"])
                VT += [[q(vid), q(l), q(le["title"][l]), q(plan[c["id"], le["n"]] if l == "ru" else None), "false" if l == "ru" else "true"] for l in LANGS]
                T.append([q(uid(c["id"], "l", le["n"], "video")), q(lid), "'video'", "1", "20"])
assert (len(M), len(L)) == (29, 116), "Должно быть 29 модулей и 116 уроков"
sql = ["-- СОБРАНО АВТОМАТИЧЕСКИ: supabase/seed/build_seed.py. Руками не править.\n-- Курсы видны в каталоге, продажи закрыты (sales_open = false), уроки — черновики.\nbegin;\n",
       rows("courses", ["id", "slug", "price_kzt", "sort_order"], C), rows("course_translations", ["course_id", "lang", "title", "description"], CT),
       rows("sections", ["id", "course_id", "position"], S), rows("section_translations", ["section_id", "lang", "title"], ST),
       rows("modules", ["id", "section_id", "position"], M), rows("module_translations", ["module_id", "lang", "title", "goal"], MT),
       rows("lessons", ["id", "module_id", "position"], L), rows("lesson_versions", ["id", "lesson_id", "version_no"], V),
       rows("lesson_version_translations", ["lesson_version_id", "lang", "title", "goal", "is_machine_translated"], VT),
       rows("tasks", ["id", "lesson_id", "kind", "position", "ap_value"], T),
       "update public.courses set publication = 'published' where publication = 'hidden' and slug in ('techlab', 'finwise', 'bizcore');\ncommit;\n"]
(ROOT / "supabase/seed/01_catalog.sql").write_text("\n".join(sql))

# ---------- Достижения: номер → (код, показатель, порог, иконка) ----------
RULES = {1: ("videos_50", 1, "play"), 2: ("active_days", 2, "save"), 3: ("interactives", 1, "mouse-pointer-click"), 4: ("perfect_lessons", 1, "zap"), 5: ("max_streak", 3, "flame"),
  6: ("ap_total", 100, "crosshair"), 7: ("late_interactives", 1, "footprints"), 8: ("videos_100", 5, "waves"), 9: ("perfect_modules", 1, "badge-check"), 10: ("projects_accepted", 1, "swords"),
  11: ("modules_completed", 10, "library"), 12: ("perfect_tests", 25, "brain"), 13: ("projects_first_try", 1, "file-check"), 14: ("lessons_completed", 50, "compass"), 15: ("active_days", 60, "infinity"),
  16: ("max_streak", 100, "hourglass"), 17: ("perfect_courses", 1, "feather"), 18: ("perfect_courses", 3, "crown"), 19: ("courses_tests_perfect", 3, "eye"), 20: ("lessons_completed", 1, "flag"),
  21: ("modules_completed", 1, "box"), 22: ("practices", 1, "pencil"), 23: ("tests", 1, "lightbulb"), 24: ("consecutive_lessons", 3, "list-ordered"), 25: ("sections_completed", 1, "map"),
  26: ("recaps_done", 1, "repeat"), 27: ("week_days", 3, "calendar-check"), 28: ("max_streak", 7, "calendar-days"), 29: ("modules_completed", 3, "boxes"), 30: ("practices", 10, "wrench"),
  31: ("tests", 5, "book-open-check"), 32: ("lessons_completed", 5, "timer"), 33: ("perfect_tests", 3, "check-check"), 34: ("interactives", 10, "activity"), 35: ("active_days", 14, "music"),
  36: ("course_percent", 50, "contrast"), 37: ("modules_completed", 5, "layers"), 38: ("practices", 25, "hammer"), 39: ("perfect_tests", 10, "target"), 40: ("max_streak", 30, "shield"),
  41: ("courses_started", 3, "telescope"), 42: ("ap_total", 250, "coins"), 43: ("interactives", 30, "puzzle"), 44: ("courses_completed", 1, "graduation-cap"), 45: ("max_streak", 50, "flame-kindling"),
  46: ("courses_completed", 2, "medal"), 47: ("courses_tests_perfect", 1, "gem"), 48: ("courses_completed", 3, "landmark"), 49: ("projects_first_try", 3, "rocket"), 50: (None, None, "sparkles")}
D, DT = [], []
for line in (ROOT / "docs/audits/ACHIEVEMENTS_CATALOG_REVIEW.md").read_text().splitlines():
    cells = [x.strip() for x in line.strip().strip("|").split(" | ")]
    if not (cells and cells[0].isdigit() and len(cells) >= 11): continue
    no, name, rarity, txt = int(cells[0]), cells[1], cells[2].lower(), dict(zip(LANGS, cells[6:9]))
    if no == 19:   # свободное место MYTHIC: вариант А «Omniscient» (проверка баллов теперь есть)
        name = "Omniscient"; txt = {"ru": "Получить максимальный результат во всех проверках знаний всех трёх курсов", "kk": "Үш курстың барлық білім тексеруінде ең жоғары нәтиже алу", "en": "Get the maximum score in every knowledge check of all three courses"}
    if no == 49: txt = {"ru": "Все три итоговых проекта приняты с первой отправки", "kk": "Үш қорытынды жоба да бірінші жіберілгеннен қабылданды", "en": "Have all three final projects accepted on the first submission"}
    if no == 7: txt = {l: re.sub(r"\s*\((секретное|құпия|secret)\)$", "", t) for l, t in txt.items()}
    metric, gte, icon = RULES[no]; aid = uid("ach", no)
    D.append([q(aid), q(re.sub(r"[^a-z0-9]+", "_", name.lower())), str(no), q(rarity), q(json.dumps({"metric": metric, "gte": gte})) if metric else "null", q(icon),
              str(no in (18, 19, 41, 48, 49, 50)).lower(), str(no == 7).lower(), str(no <= 18 or no == 50).lower(), str(no == 50).lower(), "true"])
    DT += [[q(aid), q(l), q(name), q(txt[l])] for l in LANGS]
assert len(D) == 50, f"Достижений {len(D)}, а должно быть 50"
count = lambda r: sum(d[3] == q(r) for d in D)
assert [count(r) for r in ("spawn", "uncommon", "epic", "ascended", "mythic")] == [10, 15, 15, 5, 5]
(ROOT / "supabase/seed/02_achievements.sql").write_text("-- СОБРАНО АВТОМАТИЧЕСКИ: supabase/seed/build_seed.py. Условия и пороги владелец меняет в админке.\n-- counts_for_discount: 19 первоначальных достижений владельца (№1–18 и №50) — вторая скидка 10% (ТЗ, раздел 7).\nbegin;\n"
  + rows("achievement_definitions", ["id", "code", "catalog_no", "rarity", "rule", "icon", "requires_all_courses", "is_secret", "counts_for_discount", "awarded_for_all_others", "is_active"], D)
  + rows("achievement_translations", ["achievement_id", "lang", "name", "description"], DT) + "commit;\n")

# ---------- Настройки: реквизитов Kaspi здесь нет, их вводит владелец в админке ----------
SET = [("content.required_langs", ["ru", "kk", "en"], False), ("discounts.max_total_percent", 40, False), ("discounts.streak_days", 50, False), ("discounts.streak_percent", 10, False),
       ("discounts.achievements_percent", 10, False), ("discounts.promo_stacks", False, False), ("holiday.mode", "auto", True), ("holiday.founder_visibility", "all", True)]
(ROOT / "supabase/seed/03_settings.sql").write_text("-- СОБРАНО АВТОМАТИЧЕСКИ: supabase/seed/build_seed.py\n" + rows("platform_settings", ["key", "value", "is_public"], [[q(k), q(json.dumps(v)), str(p).lower()] for k, v, p in SET]))
print(f"Курсов {len(C)}, модулей {len(M)}, уроков {len(L)}, достижений {len(D)}, настроек {len(SET)}")
