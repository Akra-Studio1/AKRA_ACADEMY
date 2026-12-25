"""Простой текстовый формат урока → сценарий, картинки, задания, конспект, ответы наставника. Один файл на урок, правится в любом редакторе.

techlab 1.2 ru | Название                первая строка: курс, номер, язык, название
= цель урока
# hook | Заголовок сцены                 типы сцен: hook, explain, demo, practice, recap
Реплика диктора (одна строка — одна реплика)
@tiles Cpu:Процессор | HardDrive:Диск    картинка к последней реплике и дальше, до следующей картинки. Виды — в VISUALS
| строка                                 продолжение картинки (код, таблица, дерево папок); «|> » — вывод программы
! i | Заголовок                          задание: i — внутри видео (после этой сцены), p — практика, r — проверка в конце
? Вопрос                                 + верный, - неверный (порядок перемешивается сам; несколько «+» — несколько ответов)
?м Вопрос                                пары «лево => право»
?п Вопрос                                шаги «> шаг» в правильном порядке
?ч Вопрос                                = число | допуск | единица
?т Вопрос                                = ответ | другой допустимый ответ
?о Вопрос                                = минимум знаков (развёрнутый ответ, засчитывается отправка)
?г Утверждение для самопроверки
?к Железо | Программа                    быстрая сортировка: «1 Клавиатура», «2 Браузер»
~ подсказка / ^ объяснение               после вопросов задания; код к вопросу — строками «| »
## конспект                              дальше обычный текст с разметкой
## наставник                             В: вопрос | ключевые слова / О: ответ"""
import hashlib, pathlib, random, re
VISUALS = {"big": "Крупный текст", "tiles": "Карточки", "icon": "Крупный рисунок", "vs": "Сравнение", "steps": "Шаги", "flow": "Схема со стрелками", "code": "Код на экране", "bars": "Столбцы", "line": "График", "split": "Доли целого", "calc": "Расчёт", "table": "Таблица", "chat": "Переписка", "sms": "Сообщение на телефоне", "doc": "Документ", "check": "Список проверки", "quote": "Цитата", "funnel": "Воронка", "grid": "Наглядная доля", "map": "Карта по двум осям", "page": "Страница сайта", "scale": "Весы", "timeline": "Лента времени", "tree": "Дерево папок", "if": "Развилка", "loop": "Цикл", "art": "Рисованная сцена", "photo": "Фотография"}
KINDS = {"i": ("interactive", 10, 100), "p": ("practice", 30, 80), "r": ("recap", 20, 75)}

def shuffled(n, seed):                                     # постоянное перемешивание: повторная сборка даёт тот же порядок
    p = list(range(n)); r = random.Random(int(hashlib.sha1(seed.encode()).hexdigest()[:8], 16)); r.shuffle(p)
    return p[1:] + p[:1] if p == list(range(n)) and n > 1 else p

def parse(text, name="урок"):
    lines = text.replace("\u00a0", " ").split("\n"); head, title = lines[0].split(" | ", 1); course, n, lang = head.split()
    L = dict(course=course, n=n, lang=lang, title=title.strip(), goal="", scenes=[], tasks=[], body="", faq=[]); mode, task, qs, vis = "scenes", None, None, None
    def bad(i, m): raise ValueError(f"{name}, строка {i}: {m}")
    def close():
        nonlocal qs
        if not qs: return
        t, q, items, code = qs["t"], qs["q"], qs["items"], "\n".join(qs["code"]); base = dict(q=q, **({"code": code} if code else {})); out = []
        if t == "":
            good = [x for ok, x in items if ok]
            if not good or len(good) == len(items): bad(qs["i"], "нужны и верные, и неверные варианты")
            p = shuffled(len(items), q); o = [items[k] for k in p]; v = [k for k, x in enumerate(o) if x[0]]; ty = "single" if len(good) == 1 else "multi"
            out = [(dict(type=ty, options=[x for _, x in o], **base), dict(type=ty, v=v[0] if ty == "single" else v))]
        elif t == "м": p = shuffled(len(items), q); out = [(dict(type="match", options=[a for a, _ in items], right=[items[k][1] for k in p], **base), dict(type="match", v=[p.index(k) for k in range(len(items))]))]
        elif t == "п": p = shuffled(len(items), q); out = [(dict(type="order", options=[items[k] for k in p], **base), dict(type="order", v=[p.index(k) for k in range(len(items))]))]
        elif t == "ч": v = items[0]; num = float(v[0].replace(" ", "").replace(",", ".")); out = [(dict(type="number", **base, **({"unit": v[2]} if len(v) > 2 else {})), dict(type="number", v=int(num) if num == int(num) else num, tol=float((v[1] if len(v) > 1 else "0").replace(" ", "").replace(",", "."))))]
        elif t == "т": out = [(dict(type="text", **base), dict(type="text", v=items[0]))]
        elif t == "о": m = int(items[0][0]) if items else 40; out = [(dict(type="open", min=m, **base), dict(type="open", min=m))]
        elif t == "г": out = [(dict(type="check", **base), dict(type="check"))]
        elif t == "к": opts = [x.strip() for x in q.split(" | ")]; out = [(dict(type="single", q=x, options=opts), dict(type="single", v=k)) for k, x in items]
        if not out or (t in "мпчтк" and t and not items): bad(qs["i"], "у вопроса нет ответов")
        task["q"] += out; qs = None
    for i, raw in enumerate(lines[1:], 2):
        s = raw.strip()
        if s.lower() in ("## конспект", "## наставник"): close(); mode = s[3:].strip().lower(); vis = None; continue
        if mode == "конспект": L["body"] += raw.rstrip() + "\n"; continue
        if mode == "наставник":
            if s.startswith("В: "): a = s[3:].split(" | "); L["faq"].append([a[0], "", a[1] if len(a) > 1 else ""])
            elif s.startswith("О: "): L["faq"][-1][1] = s[3:]
            elif s: bad(i, "ожидалось «В: » или «О: »")
            continue
        if not s: continue
        if s.startswith("= ") and not L["scenes"]: L["goal"] = s[2:]; continue
        if s.startswith("# "): close(); t, ti = s[2:].split(" | ", 1); L["scenes"].append(dict(t=t.strip(), title=ti.strip(), say=[], visuals=[])); mode, vis, task = "scenes", None, None; continue
        if s.startswith("! "):
            close(); k, ti = s[2:].split(" | ", 1); kind, ap, ps = KINDS[k.strip()]; task = dict(kind=kind, ap=ap, title=ti.strip(), pass_=ps, q=[], hint="", why=""); L["tasks"].append(task); mode, vis = "task", None
            if kind == "interactive": L["scenes"][-1]["task"] = len(L["tasks"]) - 1
            continue
        if mode == "scenes":
            sc = L["scenes"][-1]
            if s.startswith("@"):
                k, _, arg = s[1:].partition(" ")
                if k not in VISUALS: bad(i, f"неизвестная картинка «{k}»")
                vis = dict(k=k, at=max(0, len(sc["say"]) - 1), arg=arg.strip(), items=[] if k in ("code", "tree") else [x.strip() for x in arg.split(" | ")], rows=[]); sc["visuals"].append(vis)
            elif s.startswith("|"):
                if not vis: bad(i, "строка «|» без картинки")
                vis["rows"].append(raw.strip("\n")[raw.index("|") + 1:].removeprefix(" ").rstrip())
            else: sc["say"].append(s); vis = None
            continue
        if s[0] == "?":
            close(); m = re.match(r"\?([мпчтогк]?) (.+)", s) or bad(i, "непонятный вопрос"); qs = dict(t=m[1], q=m[2], items=[], code=[], i=i)
            continue
        if s.startswith("~ "): close(); task["hint"] = s[2:]; continue
        if s.startswith("^ "): close(); task["why"] = s[2:]; continue
        if not qs: bad(i, f"лишняя строка «{s[:40]}»")
        t = qs["t"]
        if s.startswith("|"): qs["code"].append(raw[raw.index("|") + 1:].removeprefix(" ").rstrip())
        elif t == "" and s[:2] in ("+ ", "- "): qs["items"].append((s[0] == "+", s[2:]))
        elif t == "м" and " => " in s: qs["items"].append(tuple(x.strip() for x in s.split(" => ", 1)))
        elif t == "п" and s.startswith("> "): qs["items"].append(s[2:])
        elif t in "что" and t and s.startswith("= "): qs["items"].append([x.strip() for x in s[2:].split(" | ")])
        elif t == "к" and (m := re.match(r"(\d) (.+)", s)): qs["items"].append((int(m[1]) - 1, m[2]))
        else: bad(i, f"не подходит к вопросу: «{s[:40]}»")
    close(); L["body"] = L["body"].strip(); L["faq"] = [tuple(x) for x in L["faq"]]
    inter = [t for t in L["tasks"] if t["kind"] == "interactive"]
    for t in inter: t["ap"] = 30 // len(inter)             # три задания по 10 AP или два по 15
    for s in L["scenes"]: s["show"] = "; ".join(describe(v) for v in s["visuals"])
    return L

ICONS = set((pathlib.Path(__file__).parent / "icon_names.txt").read_text().split())   # имена рисунков lucide-react
def label(x):                                              # «+Cpu:Процессор» → «Процессор», но «HTML: разметка» остаётся как есть
    m = re.match(r"^[+\-~!]?(?:([A-Z][A-Za-z0-9]+):)?", x); return x[m.end() if not m[1] or m[1] in ICONS else (x[:1] in "+-~!"):].strip()
def describe(v):                                           # понятное описание картинки для сценария в админке
    a = ", ".join(label(x) for x in v["items"] if x) or " / ".join(r.strip() for r in v["rows"][:12])
    return f"{VISUALS[v['k']]}: {a}" if a else VISUALS[v["k"]]
def load(path): p = pathlib.Path(path); return parse(p.read_text(encoding="utf-8"), p.stem)
