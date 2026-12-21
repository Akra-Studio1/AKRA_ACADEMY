# Каталог курсов из утверждённой карты (CUR-A4) в трёх языках. Без fallback: нет перевода — сборка падает.
# Запуск из web/: python3 scripts/build-catalog.py
import re, json, sys, os
sys.path.insert(0, os.path.dirname(__file__)); from importlib import import_module
T = import_module("course-translations").T
s = open("../docs/audits/COURSE_CURRICULUM_MAP.md", encoding="utf-8").read()
missing = set()
def tr(ru):
    if ru not in T: missing.add(ru); return {"ru": ru, "kk": "", "en": ""}
    return {"ru": ru, "kk": T[ru][0], "en": T[ru][1]}
parts = re.split(r"\n## (TechLab|FinWise|BizCore)[^\n]*\n", s); out = []
for i in range(1, len(parts), 2):
    name, body = parts[i], parts[i + 1]
    mods = []
    for m in re.finditer(r"### Модуль (\d+)\. ([^\n]+)\n\nЦель модуля: ([^\n]+)\n(.*?)(?=\n### |\n## |\Z)", body, re.S):
        les = [{"n": r[0], "title": tr(r[1].strip())} for r in re.findall(r"^\| (\d+\.\d+) \| ([^|]+)\|", m.group(4), re.M)]
        mods.append({"n": int(m.group(1)), "title": tr(m.group(2).strip()), "goal": tr(m.group(3).strip()), "lessons": les})
    secs = [{"id": a, "title": tr(t.strip()), "modules": [int(x) for x in ms.split(",")]}
            for a, t, ms in re.findall(r"^- ([A-D]) — ([^(\n]+?) \(модул[ьи] ([\d, ]+)\)", body, re.M)]
    out.append({"id": name.lower(), "name": name, "goal": tr(re.search(r"\*\*Цель курса\.\*\* ([^\n]*)", body).group(1)), "sections": secs, "modules": mods})
if missing: print("Нет перевода:", *sorted(missing), sep="\n  "); sys.exit(1)
n = [sum(len(m["lessons"]) for m in c["modules"]) for c in out]
assert n == [40, 36, 40] and [len(c["sections"]) for c in out] == [4, 3, 4], (n, "структура не совпадает с CUR-A3/CUR-A4")
json.dump(out, open("src/content/courses.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("каталог:", n, "уроков, языки RU/KK/EN полные")
