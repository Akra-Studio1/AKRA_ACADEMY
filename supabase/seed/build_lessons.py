"""Превращает подготовленные уроки в SQL: сценарий, конспект, задания с ответами, ответы наставника.
Сами уроки — платный материал с правильными ответами, поэтому лежат ВНЕ публичного репозитория (папка AKRA_CONTENT).
Повторный запуск обновляет текст урока, но не трогает видео, попытки и прогресс учеников.
Запуск: AKRA_CONTENT=/путь/к/материалам python3 supabase/seed/build_lessons.py → lessons.sql в той же папке."""
import importlib.util, json, os, pathlib, uuid
from lesson_format import load
NS = uuid.UUID("6f0c1d2e-0000-4000-8000-00616b726121")
uid = lambda *p: str(uuid.uuid5(NS, "/".join(map(str, p))))
q = lambda v: "null" if v is None else "'" + str(v).replace("'", "''") + "'"
j = lambda v: q(json.dumps(v, ensure_ascii=False)) + "::jsonb"
ROOT = pathlib.Path(os.environ["AKRA_CONTENT"])
CPS = 14.5                      # знаков в секунду у спокойного диктора: длительность сцены до появления озвучки

def lesson_sql(L):
    lid, vid, lang = uid(L["course"], "l", L["n"]), uid(L["course"], "l", L["n"], "v1"), L["lang"]
    scenes = [dict(t=s["t"], title=s["title"], say=" ".join(s["say"]), show=s["show"], sec=s.get("sec") or round(sum(map(len, s["say"])) / CPS + 0.45 * len(s["say"]) + 1)) for s in L["scenes"]]
    out = [f"-- {L['course']} {L['n']} {lang}: {L['title']}",
           f"update public.lesson_versions set production = 'in_progress' where id = {q(vid)} and production = 'draft';",
           f"insert into public.lesson_version_translations(lesson_version_id, lang, title, goal, body, is_machine_translated) values ({q(vid)}, {q(lang)}, {q(L['title'])}, {q(L['goal'])}, {q(L['body'])}, {str(lang != 'ru').lower()})\n  on conflict (lesson_version_id, lang) do update set title = excluded.title, goal = excluded.goal, body = excluded.body;",
           f"insert into public.lesson_scripts(lesson_version_id, lang, scenes) values ({q(vid)}, {q(lang)}, {j(scenes)}) on conflict (lesson_version_id, lang) do update set scenes = excluded.scenes, updated_at = now();"]
    assert 20 + sum(t["ap"] for t in L["tasks"]) == 100, f"{L['n']}: AP урока должны давать 100"
    for i, t in enumerate(L["tasks"], 2):
        tid, qs, ks = uid(L["course"], "l", L["n"], "t", i), [x[0] for x in t["q"]], [x[1] for x in t["q"]]
        for a, b in zip(qs, ks):                      # ответы не выходят за список вариантов
            assert a["type"] == b["type"]
            if a["type"] == "single": assert 0 <= b["v"] < len(a["options"])
            if a["type"] in ("order", "multi"): assert all(0 <= x < len(a["options"]) for x in b["v"]) and len(set(b["v"])) == len(b["v"])
            if a["type"] == "match": assert len(b["v"]) == len(a["options"]) and all(0 <= x < len(a["right"]) for x in b["v"])
        out.append(f"insert into public.tasks(id, lesson_id, kind, position, ap_value, is_required_for_completion, pass_percent) values ({q(tid)}, {q(lid)}, {q(t['kind'])}, {i}, {t['ap']}, {str(t['kind'] == 'practice').lower()}, {t['pass_']})\n  on conflict (id) do update set ap_value = excluded.ap_value, pass_percent = excluded.pass_percent;")
        out.append(f"insert into public.task_translations(task_id, lang, title, questions, is_machine_translated) values ({q(tid)}, {q(lang)}, {q(t['title'])}, {j(qs)}, {str(lang != 'ru').lower()}) on conflict (task_id, lang) do update set title = excluded.title, questions = excluded.questions;")
        out.append(f"insert into public.task_keys(task_id, answers, hint, explanation) values ({q(tid)}, {j(ks)}, {j({lang: t['hint']})}, {j({lang: t['why']})})\n  on conflict (task_id) do update set answers = excluded.answers, hint = public.task_keys.hint || excluded.hint, explanation = public.task_keys.explanation || excluded.explanation;")
    for i, (a, b, k) in enumerate(L["faq"], 1):
        out.append(f"insert into public.lesson_faq(id, lesson_id, lang, position, question, answer, keywords) values ({q(uid(L['course'], 'l', L['n'], 'faq', lang, i))}, {q(lid)}, {q(lang)}, {i}, {q(a)}, {q(b)}, {q(k)}) on conflict (id) do update set question = excluded.question, answer = excluded.answer, keywords = excluded.keywords;")
    return "\n".join(out), sum(s["sec"] for s in scenes)

sql, total = [], 0
def read(f):
    if f.suffix == ".txt": return load(f)
    spec = importlib.util.spec_from_file_location(f.stem, f); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m.LESSON
files = sorted((ROOT / "lessons").rglob("*.py")) + sorted((ROOT / "lessons").rglob("*.txt"), key=lambda f: (f.parent.name, [int(x) for x in f.stem.split(".")[:2]]))
for f in files:
    L = read(f); s, sec = lesson_sql(L); sql.append(s); total += sec
    print(f"{L['course']} {L['n']} {L['lang']}: {sec // 60}:{sec % 60:02d}, сцен {len(L['scenes'])}, заданий {len(L['tasks'])}, ответов наставника {len(L['faq'])}")
(ROOT / "lessons.sql").write_text("begin;\n" + "\n\n".join(sql) + "\ncommit;\n")
