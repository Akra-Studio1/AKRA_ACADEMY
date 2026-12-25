"""Раскладка урока по кадрам: длительность каждой реплики берётся из готовой озвучки, пока её нет — оценка по числу знаков.
AKRA_CONTENT=<папка> python3 timeline.py techlab_1_1 [папка с репликами]   → build/<урок>: timeline.json, lesson.json, субтитры .vtt, время заданий"""
import importlib.util, json, os, pathlib, re, sys, wave
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "supabase/seed")); from lesson_format import label, load
FPS, LEAD, TAIL, GAP, TITLE = 30, 14, 18, 14, 90; NAMES = {"techlab": "TechLab", "finwise": "FinWise", "bizcore": "BizCore"}
plain = lambda t: re.sub(r"\[([^=\]]+)=([^\]]+)\]", r"\1", t)   # «[docx=док икс]» — показываем левое, произносим правое

def read(C, ID):
    f = next(iter(pathlib.Path(C, "lessons").rglob(f"{ID}.*")))
    if f.suffix == ".txt": return load(f)
    s = importlib.util.spec_from_file_location("l", f); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m.LESSON

def parts(v):                                              # элементы картинки в порядке появления → подписи для поиска в речи
    k, it = v["k"], v["items"]
    if k == "code": return [""]
    if k in ("table", "tree"): return [r.lstrip("! ").split(" | ")[0] for r in v["rows"]]
    if k == "vs":
        out = []
        for s in it[:2]:
            x = label(s); h, _, rest = x.partition(":"); out += [h] + [y.strip() for y in rest.split(";") if y.strip()]
        return out
    if k in ("art", "photo"): return [""] + [x.rsplit(":", 1)[0] for x in it[1:]]
    if k == "grid": return ["", (it + [""])[1]]
    if k == "scale": return [label(x) for x in it[:2]]
    if k in ("line", "map"): return [""] + [x.lstrip("!").split(":")[0] for x in it[1:]]
    if k == "page": return [""] + [x.lstrip("!").split(":", 1)[-1] for x in it[1:]]
    if k in ("chat", "sms", "doc", "big", "quote", "icon"): return ["" if i == 0 and k != "chat" else label(x) for i, x in enumerate(it)]
    if k in ("bars", "split", "funnel"): return [re.sub(r"^\[.+?\]\s*", "", label(x)).rsplit(":", 1)[0] for x in it]
    return [label(x) for x in it]

def pause(sc, j):                                          # код и таблицы нужно успеть прочитать: короткая тишина после реплики
    r = {"code": 0.24, "table": 0.14, "tree": 0.08, "doc": 0.1, "sms": 0.3}
    return round(FPS * min(2.4, sum(r.get(v["k"], 0) * (len(v["rows"]) or len(v["items"])) for v in sc.get("visuals") or [] if v["at"] == j)))

low = lambda s: s.lower().replace("ё", "е")
def times(v, say, beats, a, b, start, end):               # когда диктор называет элемент; не нашли — равномерно между соседями
    P = parts(v); n = len(P); T = [None] * n; T[0] = start; used = -1; text = [low(plain(x)) for x in say]
    for i, p in enumerate(P):
        best = None
        for w in sorted(re.findall(r"[а-яa-z]{4,}", low(p)), key=len, reverse=True)[:3]:
            stem = w[:max(4, len(w) - 2)]
            for l in range(a, b):
                j = text[l].find(stem)
                if j >= 0:
                    fr = beats[l]["from"] + beats[l]["dur"] * j / max(1, len(text[l])) - 5
                    if start <= fr <= end - 8 and fr > used and (best is None or fr < best): best = fr
                    break
            if best is not None: break
        if best is not None and (i > 0 or v["k"] in ("tiles", "steps", "check", "flow", "bars", "chat", "table", "tree", "timeline", "vs", "split", "funnel", "scale")): T[i] = best; used = best
    T[0] = min(start + 12, start if T[0] is None else T[0])      # картинка не ждёт диктора пустой
    if v["k"] == "vs":                                     # заголовок второй колонки выходит сразу за первым, если его не назвали раньше
        h = 1 + len([y for y in label(v["items"][0]).partition(":")[2].split(";") if y.strip()])
        if h < n: P2 = T[h]; T[h] = None
    z = max(start + 10, end - min(45, (end - start) * 0.22)); known = [i for i in range(n) if T[i] is not None]
    for i in range(n):
        if T[i] is None:
            l = max(x for x in known if x < i) if any(x < i for x in known) else None; r = min((x for x in known if x > i), default=None)
            A, ia = (T[l], l) if l is not None else (start, -1); Bv, ib = (T[r], r) if r is not None else (max(z, A + 6), n)
            T[i] = A + (Bv - A) * (i - ia) / (ib - ia)
    for i in range(1, n): T[i] = min(max(T[i], T[i - 1] + 4), end - 4)
    if v["k"] == "vs" and h < n: T[h] = min(T[h], T[0] + 14) if P2 is None else min(P2, T[h])
    return [round(x) for x in T]

def build(C, ID, vo=None):
    L = read(C, ID)
    def dur(i, j, t):
        f = vo and f"{vo}/{i:02d}_{j:02d}.wav"
        if f and os.path.exists(f):
            with wave.open(f) as w: return w.getnframes() / w.getframerate()
        return len(plain(t)) / 14.0                     # темп готовой озвучки урока 1.1 после подрезки тишины
    pos, scenes, title, cues, subs, auto = 0, [], None, [], [], []
    for i, sc in enumerate(L["scenes"]):
        f, beats, N = LEAD, [], len(sc["say"])
        for j, t in enumerate(sc["say"]):
            d = round(dur(i, j, t) * FPS); beats.append({"from": f, "dur": d}); subs.append(((pos + f) / FPS, (pos + f + d) / FPS, plain(t))); f += d + (GAP if j < N - 1 else 0) + pause(sc, j)
        n = f + TAIL; scenes.append({"from": pos, "dur": n, "beats": beats}); vis = []
        V = list(sc.get("visuals") or [])
        if V and V[0]["at"] > 0: V.insert(0, dict(k="big", at=0, arg="", items=[sc["title"]], rows=[]))   # до первой картинки — название сцены
        for q, v in enumerate(V):
            same = [x for x in V if x["at"] == v["at"]]; m = same.index(v); nxt = next((x for x in V[q + 1:] if x["at"] > v["at"]), None); lb = nxt["at"] if nxt else N
            a, z = beats[v["at"]]["from"] if (v["at"] or m or q) else 0, beats[nxt["at"]]["from"] - 4 if nxt else n
            if len(same) > 1: w = (beats[v["at"]]["dur"]) / len(same); a2 = a + w * m; z = a + w * (m + 1) if m < len(same) - 1 else z; a = a2
            vis.append(dict(k=v["k"], arg=v["arg"], items=v["items"], rows=v["rows"], t=times(v, sc["say"], beats, v["at"], lb, a + 2, z), **{"from": round(a), "to": round(z)}))
        auto.append(dict(type=sc["t"], title=sc["title"], vis=vis)); pos += n
        if "task" in sc: cues.append(dict(task=sc["task"], sec=round((pos - 12) / FPS, 1)))
        if i == 0: title = {"from": pos, "dur": TITLE}; pos += TITLE
    out = f"{C}/video/build/{ID}"; os.makedirs(out, exist_ok=True); W = lambda n, d: open(f"{out}/{n}", "w").write(d if isinstance(d, str) else json.dumps(d, ensure_ascii=False))
    W("timeline.json", dict(total=pos, title=title, scenes=scenes)); W("cues.json", dict(duration=round(pos / FPS), cues=cues)); W("lesson.json", dict(course=NAMES[L["course"]], n=L["n"], title=L["title"], scenes=auto))
    ts = lambda x: f"{int(x // 3600):02d}:{int(x // 60 % 60):02d}:{x % 60:06.3f}"
    def split(t, n=84):                                    # субтитры не длиннее двух строк, разрез — по знаку препинания
        if len(t) <= n: return [t]
        cut = max((t.rfind(c, 20, n) for c in (". ", ": ", ", ", "? ", " — ")), default=-1); cut = cut + 1 if cut > 0 else t.rfind(" ", 0, n)
        return [t[:cut].strip()] + split(t[cut:].strip(" —"), n)
    v = ["WEBVTT", ""]
    for a, b, t in subs:
        p, total, x = split(t), len(t), a
        for q in p: y = min(b, x + (b - a) * len(q) / total) if q is not p[-1] else b; v += [f"{ts(x)} --> {ts(y)}", q, ""]; x = y
    W(f"{ID.split(chr(47))[-1]}.{L["lang"]}.vtt", "\n".join(v)); return pos, cues
if __name__ == "__main__":
    pos, cues = build(os.environ["AKRA_CONTENT"], sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None); print(f"{pos} кадров, {pos / FPS / 60:.2f} мин; задания: {cues}")
