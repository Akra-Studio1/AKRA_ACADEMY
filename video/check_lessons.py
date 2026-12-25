"""Проверка сценариев до озвучки: длина, ритм картинок, иконки, расчёты, задания, повторы.
AKRA_CONTENT=<папка> python3 check_lessons.py [номер урока …]"""
import ast, collections, contextlib, io, json, os, pathlib, re, sqlite3, sys
HERE = pathlib.Path(__file__).resolve().parent; sys.path[:0] = [str(HERE), str(HERE.parent / "supabase/seed")]
import timeline as T; from lesson_format import ICONS, label, load
C = os.environ["AKRA_CONTENT"]
LIM = {"tiles": (2, 8), "steps": (2, 6), "flow": (2, 5), "check": (2, 6), "bars": (2, 7), "split": (2, 6), "funnel": (2, 5), "chat": (1, 5), "timeline": (2, 6), "vs": (2, 2), "scale": (2, 3), "calc": (1, 5), "big": (1, 2), "quote": (1, 2), "icon": (1, 2), "grid": (1, 2), "sms": (1, 5), "doc": (2, 8), "map": (2, 7), "line": (2, 4), "page": (2, 7), "if": (3, 3), "loop": (3, 3), "photo": (1, 3)}
num = lambda s: float(re.sub(r"[^\d.\-]", "", s.replace(",", ".").replace("−", "-")) or "nan")
def calc(s):                                               # «40 000 × 12 = 480 000 ₸» — считаем сами
    e = re.split(r"\s[=≈]\s", s)
    if len(e) < 2 or not re.search(r"\d", e[0]): return None
    def val(x):
        x = re.sub(r"[₸%]|[А-Яа-яA-Za-z]+\.?", "", x.replace("−", "-").replace("×", "*").replace("÷", "/").replace(",", ".")); x = re.sub(r"(?<=\d)\s+(?=\d)", "", x)
        if not re.fullmatch(r"[\d.\s()+\-*/]+", x): raise ValueError
        return eval(x)
    try: v = [val(x) for x in e]
    except Exception: return None
    p = 0.006 if "≈" in s else 1e-9
    if "%" in s: return None if any(abs(v[0] - x) > max(1, abs(x)) * 1.0 for x in v[1:]) and all(abs(v[0] * k - v[-1]) > abs(v[-1]) * 0.006 for k in (1, 100, 0.01)) and False else None
    return all(abs(v[0] - x) <= max(0.005, abs(x) * p) for x in v[1:])
def check(f):
    E, W = [], []; L = load(f); ch = sum(len(T.plain(x)) for s in L["scenes"] for x in s["say"]); pos, cues = T.build(C, f"{f.parent.name}/{f.stem}"); d = json.load(open(f"{C}/video/build/{f.parent.name}/{f.stem}/lesson.json")); tl = json.load(open(f"{C}/video/build/{f.parent.name}/{f.stem}/timeline.json"))
    if not 6.8 <= pos / 1800 <= 10.2: W.append(f"длина {pos / 1800:.1f} мин")
    kinds = collections.Counter(t["kind"] for t in L["tasks"])
    if kinds["interactive"] not in (2, 3) or kinds["practice"] != 1 or kinds["recap"] != 1: E.append(f"задания: {dict(kinds)}")
    ap = 20 + sum(t["ap"] for t in L["tasks"])
    if ap != 100: E.append(f"AP = {ap}")
    ty = [s["t"] for s in L["scenes"]]
    if ty[0] != "hook" or ty[-1] != "recap" or "practice" not in ty: E.append(f"порядок сцен {ty}")
    if not L["goal"]: E.append("нет цели")
    if len(L["body"]) < 500: W.append(f"короткий конспект {len(L['body'])}")
    if len(L["faq"]) < 5: W.append(f"ответов наставника {len(L['faq'])}")
    for t in L["tasks"]:
        if not t["hint"] or not t["why"]: E.append(f"нет подсказки или объяснения: {t['title']}")
        for a, b in t["q"]:
            o = a.get("options") or []
            if len(set(o)) != len(o): E.append(f"повтор вариантов: {a['q'][:50]}")
            if a["type"] == "single" and len(o) > 2 and max(map(len, o)) == len(o[b["v"]]) and len(o[b["v"]]) > 1.7 * sorted(map(len, o))[-2]: W.append(f"верный ответ заметно длиннее: {a['q'][:50]}")
    ev, sq = [], None
    for i, (s, sc) in enumerate(zip(d["scenes"], L["scenes"])):
        for v in s["vis"]:
            k, it = v["k"], v["items"]; lo, hi = LIM.get(k, (0, 99)); n = len(it) if k not in ("code", "table", "tree") else len(v["rows"])
            if k in ("code", "table", "tree") and not 1 <= n <= 15: E.append(f"сц.{i} {k}: строк {n}")
            elif not lo <= n <= hi: E.append(f"сц.{i} {k}: элементов {n}")
            if k not in ("line", "map", "bars", "split", "funnel", "chat", "code", "calc", "big", "quote", "page"):
                for x in it:
                    m = re.match(r"^[+\-~!]?([A-Z][A-Za-z0-9]+):", x)
                    if m and m[1] not in ICONS and k != "vs": E.append(f"сц.{i} нет иконки {m[1]}")
            if k == "calc":
                for x in it:
                    if calc(x) is False: E.append(f"сц.{i} расчёт неверен: {x}")
            if k == "table" and any(len(r.split(" | ")) != len(it) for r in v["rows"]): E.append(f"сц.{i} таблица: разное число колонок")
            if k in ("bars", "split", "funnel") and any(not re.search(r":\s*[−\-]?\d", x) for x in it): E.append(f"сц.{i} {k}: нет числа")
            if k == "split" and any("%" in x for x in it) and abs(sum(num(x.rsplit(":", 1)[1]) for x in it) - 100) > 0.5: E.append(f"сц.{i} доли не дают 100 %")
            if k == "code" and v["arg"] == "py" and any(r[:2] in ("> ", ">") for r in v["rows"]):
                src = "\n".join(r.removeprefix("!") for r in v["rows"] if r[:2] not in ("> ", ">")); want = [r[2:] for r in v["rows"] if r[:2] in ("> ", ">")]; used, o = set(), io.StringIO()
                def inp(p=""):                             # что «ввёл» человек, видно в самом выводе: «Как вас зовут? Аида»
                    j = next(q for q, w in enumerate(want) if q not in used and w.startswith(p)); used.add(j); print(want[j]); return want[j][len(p):]
                try:
                    with contextlib.redirect_stdout(o): exec(src, {"input": inp})
                except Exception as x: print(f"{type(x).__name__}", file=o)
                got = o.getvalue().rstrip().split("\n")
                if [g.rstrip() for g in got] != want and not any("Error" in w for w in want): E.append(f"сц.{i} вывод кода: ждали {want}, вышло {got}")
            more = [v["from"] + (v["to"] - v["from"]) * q for q in (0.3, 0.6)] if k == "code" else list(range(v["from"], v["to"], 150)) if k in ("loop", "flow", "icon", "art", "photo") else []   # здесь движение не прекращается
            ev += [(tl["scenes"][i]["from"] + t) / 30 for t in v["t"] + more]
    ev = sorted(ev + [pos / 30]); gaps = [(b - a, a) for a, b in zip(ev, ev[1:]) if b - a > 13 and not tl["title"]["from"] / 30 - 11 < a < tl["title"]["from"] / 30]
    for g, a in gaps[:6]: W.append(f"{int(a // 60)}:{int(a % 60):02d} — {g:.0f} с без движения")
    say = [x for s in L["scenes"] for x in s["say"]]
    dig = [x for x in say if re.search(r"\d", re.sub(r"\b\w*[A-Za-z]\w*\b", "", re.sub(r"\[([^=\]]+)=[^\]]+\]", "", x)))]
    if dig: W.append(f"цифры в речи ({len(dig)}): {dig[0][:60]}")
    for x in say:
        if len(T.plain(x)) > 330: W.append(f"длинная реплика ({len(x)}): {x[:50]}")
    return L, ch, pos, E, W
if __name__ == "__main__":
    only, bad, tot = sys.argv[1:], 0, 0
    for f in sorted(pathlib.Path(C, "lessons").rglob("*.txt"), key=lambda f: (f.parent.name, [int(x) for x in f.stem.split("-")[0].split(".")])):
        if only and f.stem not in only and f"{f.parent.name}/{f.stem}" not in only: continue
        L, ch, pos, E, W = check(f); tot += pos; bad += bool(E); print(f"{'✗' if E else '✓'} {L['course']} {L['n']} {L['title']}: {ch} зн, {pos / 1800:.1f} мин, сцен {len(L['scenes'])}, картинок {sum(len(s['visuals']) for s in L['scenes'])}" + "".join(f"\n    ОШИБКА {e}" for e in E) + "".join(f"\n    · {w}" for w in W))
    print(f"Всего {tot / 1800:.0f} мин, с ошибками: {bad}"); sys.exit(bool(bad))
