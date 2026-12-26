// Плеер урока: воспроизведение, перемотка, громкость, скорость, субтитры, полный экран и задания в нужную секунду видео.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Captions, LoaderCircle, Lock, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Volume1, Volume2, VolumeX, WifiOff } from "lucide-react";
import { useApp } from "@/i18n/app";
import { clock } from "@/lib/format";
import { fileUrl } from "@/lib/media";
import { store } from "@/lib/storage";
import { t as tr } from "@/shared/motion/presets";
import { Button } from "@/shared/ui/Button";
import { cn } from "@/lib/cn";
import { rpc } from "@/lib/api";
import type { Beat, Gate, LessonData, LessonTask } from "../types";
import { resumeAt, useTracker } from "./tracker";

const RATES = [1, 1.25, 1.5];
const Btn = ({ label, className, ...p }: { label: string } & React.ComponentProps<"button">) => <button type="button" aria-label={label} title={label} className={cn("grid size-10 shrink-0 place-items-center rounded-control text-white/90 transition-colors hover:bg-white/15 hover:text-white", className)} {...p} />;

export function Player({ lesson: L, tasks, onBeat, onSkip, onOpen, jump, renderTask }: { lesson: LessonData; tasks: LessonTask[]; onBeat: (b: Beat) => void; onSkip: (t: LessonTask) => void; onOpen: (t: LessonTask) => void; jump: { t: number; k: number } | null; renderTask: (t: LessonTask, resume: () => void, skip: () => void) => ReactNode }) {
  const { a } = useApp(), v = useRef<HTMLVideoElement>(null), box = useRef<HTMLDivElement>(null), last = useRef(0), hide = useRef(0), cues = useMemo(() => tasks.filter((t) => t.kind === "interactive" && t.at !== null), [tasks]);
  const [src, setSrc] = useState(""), [subs, setSubs] = useState(""), [err, setErr] = useState(false), [on, setOn] = useState(false), [cur, setCur] = useState(0), [dur, setDur] = useState(L.duration), [wait, setWait] = useState(false), [ui, setUi] = useState(true), [cue, setCue] = useState<LessonTask | null>(null), [gate, setGate] = useState<{ t: LessonTask; from: number; need: number } | null>(null), asking = useRef(false), [full, setFull] = useState(false), [note, setNote] = useState("");
  const [vol, setVol] = useState(() => Number(store.get("akra.vol") ?? 1)), [rate, setRate] = useState(() => (RATES.includes(Number(store.get("akra.rate"))) ? Number(store.get("akra.rate")) : 1)), [say, setSay] = useState(""), [cc, setCc] = useState(store.get("akra.cc") !== "0");
  const track = useTracker(L.version, L.lang, L.duration, onBeat);

  const load = useCallback(async () => { setErr(false); try { setSrc(await fileUrl(L.video_ref)); } catch { setErr(true); } }, [L.video_ref]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { let url = ""; if (L.subtitles_ref) void fileUrl(L.subtitles_ref).then((u) => fetch(u)).then((r) => r.blob()).then((b) => { url = URL.createObjectURL(new Blob([b], { type: "text/vtt" })); setSubs(url); }).catch(() => {}); return () => { if (url) URL.revokeObjectURL(url); }; }, [L.subtitles_ref]);
  useEffect(() => { const x = v.current; if (x) { x.volume = vol; x.muted = vol === 0; } store.set("akra.vol", String(vol)); }, [vol, src]);
  useEffect(() => { if (v.current) v.current.playbackRate = rate; store.set("akra.rate", String(rate)); }, [rate, src]);
  useEffect(() => { const t = v.current?.textTracks[0]; store.set("akra.cc", cc ? "1" : "0"); if (!t) return; t.mode = "hidden"; const f = () => setSay([...(t.activeCues ?? [])].map((c) => (c as VTTCue).text).join(" ")); t.addEventListener("cuechange", f); f(); return () => t.removeEventListener("cuechange", f); }, [cc, subs]);
  // Раз в 10 секунд, пока идёт видео; уход со страницы — сразу
  useEffect(() => { if (!on) return; const id = setInterval(() => track.cut(v.current!.currentTime, true), 10000); return () => clearInterval(id); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const h = () => { if (document.visibilityState === "hidden" && v.current && !v.current.paused) track.cut(v.current.currentTime, true); }; document.addEventListener("visibilitychange", h); const x = v.current; return () => { document.removeEventListener("visibilitychange", h); if (x) track.cut(x.currentTime, false); }; }, [track.cut]); // eslint-disable-line react-hooks/exhaustive-deps

  const wake = useCallback(() => { setUi(true); clearTimeout(hide.current); hide.current = window.setTimeout(() => { if (v.current && !v.current.paused) setUi(false); }, 2600); }, []);
  const toggle = useCallback(() => { const x = v.current; if (!x || cue || gate) return; if (x.paused) void x.play().catch(() => {}); else x.pause(); wake(); }, [cue, gate, wake]);
  const seek = useCallback((t: number) => { const x = v.current; if (!x || cue || gate) return; x.currentTime = Math.max(0, Math.min(t, x.duration || L.duration)); wake(); }, [cue, gate, wake, L.duration]);
  const fs = useCallback(() => { const b = box.current!; if (document.fullscreenElement) void document.exitFullscreen(); else if (document.fullscreenEnabled) void b.requestFullscreen().catch(() => setFull((f) => !f)); else setFull((f) => !f); }, []);  // на iPhone полноэкранный режим — средствами страницы, чтобы задания оставались видны
  useEffect(() => { const h = () => setFull(!!document.fullscreenElement); document.addEventListener("fullscreenchange", h); return () => document.removeEventListener("fullscreenchange", h); }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { const el = e.target as HTMLElement; if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === "BUTTON" && /^( |Enter)$/.test(e.key))) return; const x = v.current; if (!x) return;
      const k: Record<string, () => void> = { " ": toggle, k: toggle, ArrowLeft: () => seek(x.currentTime - 10), ArrowRight: () => seek(x.currentTime + 10), ArrowUp: () => setVol((n) => Math.min(1, n + 0.1)), ArrowDown: () => setVol((n) => Math.max(0, n - 0.1)), m: () => setVol((n) => (n ? 0 : 1)), f: fs, Escape: () => setFull(false) };
      const f = k[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (f && (box.current?.contains(el) || el === document.body)) { if (e.key !== "Escape") e.preventDefault(); f(); wake(); } };
    addEventListener("keydown", h); return () => removeEventListener("keydown", h);
  }, [toggle, seek, fs, wake]);

  const onTime = () => {
    const x = v.current!, now = x.currentTime, prev = last.current; if (x.seeking) return; last.current = now; setCur(now);
    const hit = now > prev && now - prev < 2 ? cues.find((c) => !c.got && c.at! > prev && c.at! <= now) : undefined;
    if (hit && !asking.current) void ask(hit);
  };
  /** Момент интерактива: пауза, досылаем просмотренное, вопросы отдаёт сервер — или говорит, сколько фрагмента ещё не просмотрено. */
  async function ask(t: LessonTask) {
    const x = v.current!; asking.current = true; x.pause(); track.cut(x.currentTime, false); setWait(true);
    try { await track.settle(); const g = await rpc<Gate>("open_interactive", { p_task: t.id, p_version: L.version }); if (g.open) { const q = { ...t, title: g.title ?? t.title, questions: g.questions ?? t.questions, locked: false }; onOpen(q); setCue(q); } else setGate({ t, from: g.from, need: g.need }); }
    catch { void x.play().catch(() => {}); } finally { asking.current = false; setWait(false); }
  }
  useEffect(() => { const x = v.current; if (!jump || !x) return; setGate(null); setCue(null); x.currentTime = jump.t; last.current = jump.t; setCur(jump.t); box.current?.scrollIntoView({ behavior: "smooth", block: "center" }); void x.play().catch(() => {}); }, [jump]);
  const onSeeked = () => { const x = v.current!, from = last.current; last.current = x.currentTime; setCur(x.currentTime); cues.filter((c) => !c.got && !c.skipped && c.at! > from && c.at! < x.currentTime).forEach(onSkip); if (!x.paused) track.start(x.currentTime); };
  const resume = () => { setCue(null); void v.current?.play().catch(() => {}); };
  const V = vol === 0 ? VolumeX : vol < 0.5 ? Volume1 : Volume2, show = (ui || !on) && !cue && !gate, pct = dur ? (cur / dur) * 100 : 0;
  const line = cc && subs && !cue ? say : "";
  return (<>
    <div ref={box} onMouseMove={wake} onTouchStart={wake} className={cn("group relative overflow-hidden bg-charcoal select-none", full ? "fixed inset-0 z-50 grid place-items-center rounded-none" : "aspect-video rounded-panel", !show && on && !cue && "cursor-none")}>
      <video ref={v} src={src || undefined} playsInline preload="metadata" onClick={toggle} onError={() => src && setErr(true)} className="size-full object-contain" aria-label={L.title}
        onLoadedMetadata={(e) => { const x = e.currentTarget, p = resumeAt(L.version, L.position, L.position_at, L.duration); setDur(x.duration || L.duration); x.playbackRate = rate; if (p && last.current === 0) { last.current = p; x.currentTime = p; setCur(p); setNote(a.l_resume.replace("{t}", clock(p))); setTimeout(() => setNote(""), 3000); } }}
        onPlay={(e) => { setOn(true); track.start(e.currentTarget.currentTime); wake(); }} onPause={(e) => { setOn(false); setUi(true); track.cut(e.currentTarget.currentTime, false); }} onTimeUpdate={onTime} onSeeking={() => track.cut(last.current, false)} onSeeked={onSeeked} onEnded={() => setOn(false)} onWaiting={() => setWait(true)} onPlaying={() => setWait(false)} onCanPlay={() => setWait(false)}>
        {subs && <track kind="subtitles" src={subs} srcLang={L.lang} label={L.lang.toUpperCase()} />}</video>
      {(wait || (!src && !err)) && !cue && <LoaderCircle className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 animate-spin text-white/80" aria-label={a.loading} />}
      {err && <div className="absolute inset-0 grid place-content-center gap-4 text-center text-ivory"><p>{a.l_video_err}</p><Button variant="secondary" className="border-white/40 text-ivory hover:bg-white/10" onClick={() => void load()}>{a.retry}</Button></div>}
      {!on && !cue && !gate && !err && src && !wait && <button type="button" onClick={toggle} aria-label={a.p_play} className="absolute left-1/2 top-1/2 z-10 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ivory text-charcoal shadow-xl transition-transform hover:scale-105 sm:size-18"><Play className="ml-1 size-7 fill-current sm:size-8" /></button>}
      <AnimatePresence>{note && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute left-4 top-4 rounded-control bg-charcoal/80 px-3 py-1.5 text-sm text-ivory">{note}</motion.p>}</AnimatePresence>
      {track.offline && <p role="status" className="absolute right-4 top-4 flex items-center gap-2 rounded-control bg-warning-700 px-3 py-1.5 text-sm text-white"><WifiOff className="size-4" />{a.l_offline}</p>}

      <div className={cn("pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-charcoal/85 to-transparent px-2 pb-1.5 pt-12 transition-opacity duration-200 sm:px-3 sm:pb-2", show ? "opacity-100 *:pointer-events-auto" : "opacity-0")}>
        <div className="relative mx-2 flex h-6 items-center"><div className="relative h-1.5 w-full rounded-full bg-white/25"><div className="absolute inset-y-0 left-0 rounded-full bg-sage" style={{ width: `${pct}%` }} />{cues.map((c) => <span key={c.id} title={c.title ?? ""} className={cn("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-charcoal", c.got ? "bg-sage" : "bg-[#C3B6DA]")} style={{ left: `${(c.at! / dur) * 100}%` }} />)}<span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" style={{ left: `${pct}%` }} /></div>
          <input type="range" min={0} max={Math.max(1, Math.floor(dur))} step={1} value={Math.floor(cur)} onChange={(e) => seek(Number(e.target.value))} aria-label={a.p_seek} aria-valuetext={`${clock(cur)} / ${clock(dur)}`} className="absolute inset-0 w-full cursor-pointer opacity-0" /></div>
        <div className="flex items-center">
          <Btn label={on ? a.p_pause : a.p_play} onClick={toggle}>{on ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}</Btn>
          <Btn label={a.p_back} onClick={() => seek(cur - 10)}><RotateCcw className="size-5" /></Btn><Btn label={a.p_fwd} onClick={() => seek(cur + 10)}><RotateCw className="size-5" /></Btn>
          <div className="group/vol hidden items-center sm:flex"><Btn label={vol ? a.p_mute : a.p_unmute} onClick={() => setVol(vol ? 0 : 1)}><V className="size-5" /></Btn><input type="range" min={0} max={1} step={0.05} value={vol} onChange={(e) => setVol(Number(e.target.value))} aria-label={a.p_volume} className="h-1 w-0 cursor-pointer accent-white opacity-0 transition-all group-hover/vol:w-20 group-hover/vol:opacity-100 focus-visible:w-20 focus-visible:opacity-100" /></div>
          <span className="ml-2 text-[13px] tabular-nums text-white/90">{clock(cur)} / {clock(dur)}</span>
          <span className="ml-auto flex items-center"><Btn label={vol ? a.p_mute : a.p_unmute} className="sm:hidden" onClick={() => setVol(vol ? 0 : 1)}><V className="size-5" /></Btn><Btn label={`${a.p_speed}: ${rate}×`} onClick={() => setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length]!)} className="w-12 text-sm font-semibold tabular-nums">{rate}×</Btn>{subs && <Btn label={a.p_subs} aria-pressed={cc} onClick={() => setCc(!cc)} className={cn(cc && "text-white underline underline-offset-4")}><Captions className="size-5" /></Btn>}<Btn label={full ? a.p_exit : a.p_full} onClick={fs}>{full ? <Minimize className="size-5" /> : <Maximize className="size-5" />}</Btn></span>
        </div>
      </div>
      <AnimatePresence>{gate && <motion.div role="dialog" aria-label={a.l_need} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-40 grid place-items-center overflow-y-auto bg-charcoal/85 p-4 text-center text-ivory"><div className="max-w-sm"><Lock className="mx-auto size-8 text-[#FFE3A3]" /><h3 className="mt-3 text-xl font-semibold">{a.l_need}</h3><p className="mt-2 text-[15px] leading-relaxed text-ivory/85">{a.l_need_t.replace("{n}", String(gate.need))}</p><div className="mt-5 flex flex-wrap justify-center gap-2.5"><Button onClick={() => { const x = v.current!; setGate(null); x.currentTime = gate.from; last.current = gate.from; void x.play().catch(() => {}); }}><RotateCcw className="size-4" />{a.l_rewatch}</Button><Button variant="onScene" onClick={() => { onSkip(gate.t); setGate(null); void v.current?.play().catch(() => {}); }}>{a.l_onward}</Button></div></div></motion.div>}</AnimatePresence>
      {/* Задание поверх видео; на телефоне — шторка снизу, чтобы вопрос читался целиком */}
      <AnimatePresence>{cue && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: tr.base }} exit={{ opacity: 0, transition: tr.fast }} className="z-50 flex items-end justify-center bg-charcoal/75 max-sm:fixed max-sm:inset-0 sm:absolute sm:inset-0 sm:items-center sm:p-4"><motion.div role="dialog" aria-label={cue.title ?? a.l_question} initial={{ y: 24 }} animate={{ y: 0, transition: tr.slow }} className="max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-t-panel bg-paper p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:max-h-full sm:rounded-panel sm:p-6">{renderTask(cue, resume, () => { onSkip(cue); resume(); })}</motion.div></motion.div>}</AnimatePresence>
      {full && line && <p className={cn("pointer-events-none absolute inset-x-0 mx-auto w-fit max-w-[92%] text-balance rounded-control bg-black/75 px-4 py-2 text-center text-xl leading-snug text-white transition-[bottom]", show ? "bottom-24" : "bottom-5")}>{line}</p>}
    </div>
    {/* Субтитры стоят под кадром: на самом кадре они закрывали бы подписи ролика */}
    {!full && cc && subs && <p className="mt-2.5 min-h-12 text-balance px-2 text-center text-[15px] leading-6 text-ink sm:text-base" aria-hidden>{line}</p>}
  </>);
}
