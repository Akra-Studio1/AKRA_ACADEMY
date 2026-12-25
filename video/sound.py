"""Звук урока. AKRA_CONTENT=<папка> python3 sound.py clean 1.2 A   — подрезать тишину и выровнять громкость реплик (audio/<урок>/A → A_ok)
                 AKRA_CONTENT=<папка> python3 sound.py check 1.2 A   — распознать каждую реплику и сравнить с текстом сценария
                 AKRA_CONTENT=<папка> python3 sound.py mix   1.2 A   — собрать дорожку: голос, тихая подложка, мягкие акценты на сменах сцен"""
import difflib, json, os, pathlib, re, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, sosfiltfilt
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent)); import timeline as T
MODE, ID, V = sys.argv[1:4]; C = pathlib.Path(os.environ["AKRA_CONTENT"]); SRC, OK, B = C / f"video/audio/{ID}/{V}", C / f"video/audio/{ID}/{V}_ok", C / f"video/build/{ID}"; SR = 48000
rms = lambda x: float(np.sqrt((x ** 2).mean() + 1e-12))
def clean():
    OK.mkdir(exist_ok=True); hp = None; cut = 0
    for f in sorted(SRC.glob("*.wav")):
        x, sr = sf.read(f, dtype="float32"); hp = butter(2, 70, "high", fs=sr, output="sos") if hp is None else hp; x = sosfiltfilt(hp, x).astype("float32")
        n = int(.01 * sr); e = np.array([rms(x[i:i + n]) for i in range(0, len(x) - n, n)]); on = np.where(e > max(e.max() * .035, 0.004))[0]; a, b = max(0, on[0] * n - int(.05 * sr)), min(len(x), (on[-1] + 1) * n + int(.14 * sr)); cut += len(x) - (b - a); x = x[a:b]
        v = x[np.abs(x) > .02]; x = x * min(4, .085 / rms(v)); k = int(.012 * sr); x[:k] *= np.linspace(0, 1, k); k = int(.06 * sr); x[-k:] *= np.linspace(1, 0, k); sf.write(OK / f.name, np.clip(x, -.97, .97), sr, subtype="PCM_16")
    print(f"{len(list(OK.glob('*.wav')))} реплик, срезано тишины {cut / sr:.1f} с")
NUM = {"0": "ноль", "1": "один", "2": "два", "3": "три", "4": "четыре", "5": "пять", "6": "шесть", "7": "семь", "8": "восемь", "9": "девять", "10": "десять", "12": "двенадцать", "16": "шестнадцать", "20": "двадцать", "40": "сорок", "512": "пятьсот двенадцать"}
def words(s): return re.sub(r"[^а-яa-z ]", " ", re.sub(r"\d+", lambda m: NUM.get(m[0], m[0]), s.lower().replace("ё", "е"))).split()
def check():
    from faster_whisper import WhisperModel
    m = WhisperModel(os.environ.get("ASR", "small"), device="cpu", compute_type="int8", cpu_threads=2); L = T.read(str(C), ID); bad = []; tot = []; pron = json.loads((C / "video/pron.json").read_text())
    for f in sorted(OK.glob("*.wav")):
        i, j = map(int, f.stem.split("_")); t = L["scenes"][i]["say"][j]; x, sr = sf.read(f, dtype="float32"); y = np.interp(np.arange(0, len(x), sr / 16000), np.arange(len(x)), x).astype("float32")
        s = " ".join(q.text for q in m.transcribe(y, language="ru", beam_size=3)[0]); a, b = words(T.plain(t)), words(s); r = difflib.SequenceMatcher(None, "".join(a), "".join(b)).ratio(); tot.append(r)
        n = int(.02 * sr); e = np.array([rms(x[q:q + n]) for q in range(0, len(x) - n, n)]) < .006; run = best = 0
        for q in e: run = run + 1 if q else 0; best = max(best, run)
        sp = len(T.plain(t)) / (len(x) / sr)
        if r < .93 or best * .02 > .95 or not 8.5 < sp < 18: bad.append(f"{f.stem} совпадение {r:.2f}, пауза {best * .02:.1f} с, {sp:.1f} зн/с\n      текст: {T.plain(t)[:150]}\n      слышно: {s.strip()[:150]}")
    print(f"{len(tot)} реплик, среднее совпадение {np.mean(tot):.3f}, под вопросом {len(bad)}"); [print("   ", b) for b in bad]
def pad(n):                                                # подложка: мягкие аккорды собственного сочинения, без чужой музыки
    t = np.arange(n) / SR; out = np.zeros((n, 2), "float32"); ch = [(130.81, 196.0, 246.94, 329.63), (110.0, 164.81, 220.0, 261.63), (87.31, 174.61, 220.0, 261.63), (98.0, 146.83, 246.94, 293.66)]; D = 9.0; k = int(D * SR)
    for q in range(int(np.ceil(n / k))):
        a = q * k; m = min(n - a, int(k * 1.35)); 
        if m <= 0: break
        tt = np.arange(m) / SR; env = np.minimum(1, tt / 3.2) * np.clip((D * 1.35 - tt) / 3.2, 0, 1)
        for c, fr in enumerate(ch[q % 4]):
            for side, det in ((0, .9985), (1, 1.0015)): out[a:a + m, side] += (env * (np.sin(2 * np.pi * fr * det * tt + c) + .28 * np.sin(4 * np.pi * fr * det * tt) + .1 * np.sin(6 * np.pi * fr * tt)) * (.9 - .13 * c)).astype("float32")
    return sosfilt(butter(2, 900, "low", fs=SR, output="sos"), out, axis=0).astype("float32") * .011
def chime(fr=880, d=.5, g=.03): t = np.arange(int(d * SR)) / SR; return ((np.sin(2 * np.pi * fr * t) + .4 * np.sin(2 * np.pi * fr * 1.5 * t)) * np.exp(-t * 9) * np.minimum(1, t / .006) * g).astype("float32")
def whoosh(d=.55, g=.05): n = int(d * SR); r = np.random.default_rng(3).normal(size=n); w = sosfilt(butter(2, [300, 2400], "band", fs=SR, output="sos"), r); return (w * np.hanning(n) * g).astype("float32")
def mix():
    pos, _ = T.build(str(C), ID, str(OK)); tl = json.loads((B / "timeline.json").read_text()); n = int(pos / 30 * SR); voice = np.zeros(n, "float32"); fx = np.zeros(n, "float32")
    def put(dst, x, sec): a = int(sec * SR); m = min(len(x), n - a); dst[a:a + m] += x[:m]
    for i, s in enumerate(tl["scenes"]):
        for j, b in enumerate(s["beats"]):
            x, sr = sf.read(OK / f"{i:02d}_{j:02d}.wav", dtype="float32"); y = np.interp(np.arange(0, len(x) * SR / sr) * sr / SR, np.arange(len(x)), x).astype("float32") if sr != SR else x; put(voice, y, (s["from"] + b["from"]) / 30)
        if i: put(fx, whoosh(), max(0, s["from"] / 30 - .2))
    if tl["title"]["dur"] > 1: put(fx, chime(659), tl["title"]["from"] / 30 + .25); put(fx, chime(988), tl["title"]["from"] / 30 + .45); put(fx, whoosh(), tl["title"]["from"] / 30 - .2)
    env = np.convolve(np.abs(voice[::480]), np.ones(40) / 40, "same"); duck = 1 - .45 * np.clip(np.interp(np.arange(n), np.arange(len(env)) * 480, env) / .03, 0, 1); p = pad(n) * duck[:, None]; k = SR * 2; p[:k] *= np.linspace(0, 1, k)[:, None]; k = SR * 3; p[-k:] *= np.linspace(1, 0, k)[:, None]
    sf.write(B / "mix.wav", np.clip(voice[:, None] + fx[:, None] + p, -.98, .98), SR, subtype="PCM_16"); print(f"{n / SR / 60:.2f} мин")
dict(clean=clean, check=check, mix=mix)[MODE]()
