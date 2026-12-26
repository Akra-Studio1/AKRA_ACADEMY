// Экран урока: видео с заданиями, практика, закрепление, конспект и ход урока.
import { Suspense, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, BookOpenCheck, Check, ChevronDown, CircleCheck, Clock3, FlaskConical, Languages, Lock, MousePointerClick, PencilLine, Play } from "lucide-react";
import { useApp } from "@/i18n/app";
import { useI18n } from "@/i18n/I18n";
import { LANGS } from "@/i18n/strings";
import { rpc, useRpc } from "@/lib/api";
import { button, Button } from "@/shared/ui/Button";
import { Badge, Bar, Card, Empty, Load, Skeleton } from "@/shared/ui/kit";
import { Prose } from "@/shared/ui/Prose";
import { t as tr } from "@/shared/motion/presets";
import { cn } from "@/lib/cn";
import { clock } from "@/lib/format";
import type { Beat, LessonData, LessonTask, TaskKind, Verdict } from "../types";
import { Player } from "./Player";
import { MentorPanel } from "../Mentor";
import { useRewards } from "./Rewards";
import { TaskForm } from "./TaskForm";
import { LABS } from "@/labs";
import { CountUp } from "@/shared/ui/CountUp";

const ICON: Record<TaskKind, typeof Play> = { video: Play, interactive: MousePointerClick, practice: PencilLine, recap: BookOpenCheck };
export default function Lesson() {
  const { id } = useParams(), { a, msg } = useApp(), q = useRpc<LessonData>("my_lesson", { p_lesson: id });
  return <Load q={q} retry={a.retry} message={msg} skeleton={<div className="space-y-5"><Skeleton className="h-10 w-2/3" /><Skeleton className="aspect-video rounded-panel" /><Skeleton className="h-40 rounded-card" /></div>}>{(d) => <View key={`${d.id}:${d.lang}:${d.state}`} d={d} />}</Load>;
}
function View({ d }: { d: LessonData }) {
  const { a } = useApp(), { setLearn } = useI18n();
  const head = <header className="mb-5"><Link to={`/app/courses/${d.course.id}`} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />{d.course.name} · {d.module.title}</Link><h1 className="mt-2 text-[24px] font-semibold leading-tight text-ink sm:text-[30px]"><span className="mr-2.5 tabular-nums text-ink-muted">{d.n}</span>{d.title}</h1></header>;
  if (d.state === "ok") return <>{head}<Ready d={d} /></>;
  const back = <Link to={`/app/courses/${d.course.id}`} className={button({ variant: "secondary" })}>{a.l_to_course}</Link>;
  if (d.state === "lang_missing") return <>{head}<Empty icon={Languages} title={a.l_lang} text={a.l_lang_t.replace("{x}", (d.langs ?? []).map((l) => l.toUpperCase()).join(", "))}>{d.langs?.map((l) => <Button key={l} onClick={() => setLearn(l)}>{LANGS.find((x) => x.id === l)!.label}</Button>)}{back}</Empty></>;
  if (d.state === "no_access") return <>{head}<Empty icon={Clock3} title={a.err.NO_ACCESS!}><Link to="/app/courses" className={button({})}>{a.courses}</Link></Empty></>;
  return <>{head}<Empty icon={Clock3} title={a.l_not_ready} text={a.l_not_ready_t}>{back}</Empty></>;
}
function Ready({ d }: { d: LessonData }) {
  const { a } = useApp(), reward = useRewards(), [tasks, setTasks] = useState(d.tasks), [watched, setWatched] = useState(d.watched), [half, setHalf] = useState(d.video_done), [done, setDone] = useState(d.done), [open, setOpen] = useState<string | null>(null), [tab, setTab] = useState<"tasks" | "lab" | "text" | "mentor">("tasks"), lab = LABS[`${d.course.id}/${d.n}`], panel = useRef<HTMLDivElement>(null), [jump, setJump] = useState<{ t: number; k: number } | null>(null), cues = tasks.filter((t) => t.kind === "interactive" && t.at !== null).map((t) => t.at!).sort((x, y) => x - y);
  const finish = (x: { lesson_completed: boolean; achievements: Verdict["achievements"] }) => { if (x.lesson_completed) setDone(true); reward(x.achievements); };
  const beat = (b: Beat) => { setWatched(b.watched_seconds); if (b.confirmed_50) setHalf(true); finish(b); };
  const verdict = (t: LessonTask) => (v: Verdict) => { setTasks((l) => l.map((x) => (x.id === t.id ? { ...x, got: x.got || v.passed, attempts: v.attempt, best: Math.max(x.best ?? 0, v.score) } : x))); finish(v); };
  const skip = (t: LessonTask) => { setTasks((l) => l.map((x) => (x.id === t.id ? { ...x, skipped: true } : x))); void rpc("skip_task", { p_task: t.id, p_version: d.version }).catch(() => {}); };
  const video = tasks.find((t) => t.kind === "video"), rest = tasks.filter((t) => t.kind !== "video" && (t.questions || t.locked)), ap = rest.reduce((s, t) => s + (t.got ? t.ap : 0), 0) + (half ? video?.ap ?? 0 : 0), missed = rest.some((t) => !t.got), name = { interactive: a.l_question, practice: "", recap: "", video: "" };
  const wasDone = useRef(d.done); useEffect(() => { if (done && !wasDone.current) { wasDone.current = true; panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); } }, [done]);
  return (
    <>
      <Player lesson={d} tasks={tasks} onBeat={beat} onSkip={skip} jump={jump} onOpen={(t) => setTasks((l) => l.map((x) => (x.id === t.id ? t : x)))} renderTask={(t, resume, sk) => <><p className="mb-1 flex items-center gap-2 text-sm font-medium text-lavender-700"><MousePointerClick className="size-4" />{t.title}<span className="ml-auto font-semibold text-sage-800">{!t.got && `+${t.ap} AP`}</span></p><div className="mt-3"><TaskForm key={t.id} compact task={t} version={d.version} onResult={verdict(t)} onSkip={sk} onClose={resume} closeLabel={a.l_continue} /></div></>} />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px] lg:items-start">
        <div className="min-w-0">
          <div role="tablist" className="no-bar mb-4 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-line">{([["tasks", a.l_tasks], ["lab", a.l_lab], ["text", a.l_text], ["mentor", a.mentor]] as const).filter(([k]) => (k === "text" ? !!d.body : k === "lab" ? !!lab : true)).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("relative whitespace-nowrap pb-3 text-[15px] font-medium transition-colors", tab === k ? "text-ink" : "text-ink-muted hover:text-ink")}>{l}{tab === k && <motion.span layoutId="lesson-tab" transition={tr.slow} className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-sage-700" />}</button>)}</div>
          {tab === "lab" && lab ? (half ? <Suspense fallback={<Skeleton className="h-96 rounded-panel" />}><lab.C /></Suspense> : <Empty icon={Lock} title={lab.title} text={`${lab.about} ${a.l_lab_lock}`} />) : tab === "mentor" ? <MentorPanel lesson={d.id} /> : tab === "text" ? <Card className="sm:p-8"><Prose text={d.body!} /></Card> : <ul className="space-y-3">{lab && <li><button type="button" onClick={() => setTab("lab")} className="fx flex w-full items-center gap-4 overflow-hidden rounded-card bg-charcoal p-4 text-left text-ivory sm:p-5"><span className="grid size-12 shrink-0 place-items-center rounded-control bg-white/10 text-[#FFE3A3]">{half ? <FlaskConical className="size-6" /> : <Lock className="size-5" />}</span><span className="min-w-0 flex-1"><span className="block text-sm text-ivory/75">{a.l_lab}</span><span className="block font-display text-lg font-semibold leading-snug">{lab.title}</span><span className="block text-[15px] leading-snug text-ivory/85">{half ? lab.about : a.l_lab_lock}</span></span><ArrowRight className="size-5 shrink-0" /></button></li>}
            <Row icon={Play} title={a.l_video} hint={half ? undefined : a.l_video_hint} ap={video?.ap ?? 0} got={half} />
            {rest.map((t) => t.locked ? <li key={t.id} className="flex items-center gap-3.5 rounded-card border border-dashed border-border-input/70 bg-surface/50 p-4"><span className="grid size-10 shrink-0 place-items-center rounded-control bg-ground text-ink-muted"><Lock className="size-5" /></span><span className="min-w-0 flex-1"><span className="block font-medium leading-snug text-ink">{t.title}</span><span className="block text-sm text-ink-muted">{a.l_locked.replace("{t}", clock(t.at ?? 0))}</span></span><Button size="sm" variant="secondary" onClick={() => setJump({ t: cues.filter((x) => x < (t.at ?? 0)).at(-1) ?? 0, k: Date.now() })}>{a.l_goto}</Button></li> : <Row key={t.id} icon={ICON[t.kind]} title={t.title ?? name[t.kind]} hint={t.required && !t.got ? a.l_required : undefined} ap={t.ap} got={t.got} skipped={t.skipped} open={open === t.id} onOpen={() => setOpen(open === t.id ? null : t.id)}><TaskForm task={t} version={d.version} onResult={verdict(t)} onClose={() => setOpen(null)} closeLabel={a.close} /></Row>)}</ul>}
        </div>
        <div ref={panel} className="lg:sticky lg:top-6"><Card className={cn("transition-colors", done && "border-sage-700/40 bg-sage/10")}>
          <AnimatePresence initial={false}>{done && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto", transition: tr.slow }} className="overflow-hidden"><p className="flex items-center gap-2 text-lg font-semibold text-sage-800"><CircleCheck className="size-6" />{a.l_finished}</p><p className="mt-1 text-[15px] leading-snug text-ink">{a.l_finished_t.replace("{x}", String(ap))} {missed && a.l_missed}</p><div className="my-4 border-t border-sage-700/20" /></motion.div>}</AnimatePresence>
          <p className="flex items-baseline justify-between"><span className="text-sm text-ink-muted">AP</span><span className="relative font-display text-3xl font-semibold tabular-nums text-ink"><CountUp to={ap} /><span className="font-sans text-sm font-normal text-ink-muted"> / 100</span><ApFly ap={ap} /></span></p><Bar value={ap} className="mt-2" label="AP" />
          <p className="mt-4 flex justify-between text-sm"><span className="text-ink-muted">{a.watched}</span><span className="tabular-nums text-ink">{Math.min(100, Math.round((watched / d.duration) * 100))}%</span></p>
          <div className="mt-5 space-y-2">{d.next && (d.next.ready ? <Link to={`/app/lesson/${d.next.id}`} className={button({ variant: done ? "primary" : "secondary", className: "h-auto w-full justify-between whitespace-normal py-2.5 text-left leading-snug" })}><span><span className="block text-xs font-normal opacity-80">{a.l_next}</span>{d.next.n} {d.next.title}</span><ArrowRight className="size-4 shrink-0" /></Link> : <p className="rounded-control border border-line px-4 py-2.5 text-sm leading-snug text-ink-muted">{a.l_next}: {d.next.n} {d.next.title}. {a.lesson_soon}.</p>)}
            {d.prev && <Link to={`/app/lesson/${d.prev.id}`} className="flex items-center gap-1.5 px-1 py-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4 shrink-0" />{d.prev.n} {d.prev.title}</Link>}</div></Card></div>
      </div>
    </>
  );
}
/** Прибавка AP: «+30» взлетает над счётчиком. На телефоне счётчик ниже видео, поэтому там прибавка всплывает по центру экрана. */
function ApFly({ ap }: { ap: number }) {
  const was = useRef(ap), [fly, setFly] = useState<{ n: number; k: number } | null>(null);
  useEffect(() => { const d = ap - was.current; was.current = ap; if (d <= 0) return; setFly({ n: d, k: Date.now() }); const id = setTimeout(() => setFly(null), 1700); return () => clearTimeout(id); }, [ap]);
  return <AnimatePresence>{fly && <motion.span key={fly.k} aria-hidden initial={{ opacity: 0, y: 26, scale: 0.5 }} animate={{ opacity: [0, 1, 1, 0], y: [26, -6, -14, -52], scale: [0.5, 1.25, 1, 1] }} transition={{ duration: 1.6, times: [0, 0.2, 0.65, 1] }} className="pointer-events-none fixed left-1/2 top-1/3 z-[65] -ml-16 flex w-32 items-center justify-center gap-1.5 rounded-full bg-charcoal py-2 text-2xl text-[#FFE3A3] shadow-2xl lg:absolute lg:left-auto lg:right-0 lg:top-0 lg:ml-0"><svg viewBox="-13 -13 26 26" className="size-5"><path d="M0-13 2.6-2.6 13 0 2.6 2.6 0 13-2.6 2.6-13 0-2.6-2.6Z" fill="currentColor" /></svg>+{fly.n} AP</motion.span>}</AnimatePresence>;
}
function Row({ icon: I, title, hint, ap, got, skipped, open, onOpen, children }: { icon: typeof Play; title: string; hint?: string; ap: number; got: boolean; skipped?: boolean; open?: boolean; onOpen?: () => void; children?: React.ReactNode }) {
  const { a } = useApp(), head = <><span className={cn("grid size-10 shrink-0 place-items-center rounded-control", got ? "bg-sage-700 text-white" : "bg-ground text-sage-800")}>{got ? <Check className="size-5" strokeWidth={3} /> : <I className="size-5" />}</span><span className="min-w-0 flex-1"><span className="block font-medium leading-snug text-ink">{title}</span>{hint && <span className="block text-sm text-ink-muted">{hint}</span>}</span>{!got && skipped && <Badge>{a.l_skipped}</Badge>}<span className={cn("text-sm font-semibold tabular-nums", got ? "text-sage-800" : "text-ink-muted")}>{got ? "" : "+"}{ap} AP</span></>;
  return <li className="card-face overflow-hidden rounded-card border border-line">{onOpen ? <button type="button" aria-expanded={open} onClick={onOpen} className="flex w-full items-center gap-3.5 p-4 text-left hover:bg-ground/50">{head}<ChevronDown className={cn("size-5 text-ink-muted transition-transform", open && "rotate-180")} /></button> : <div className="flex items-center gap-3.5 p-4">{head}</div>}
    <AnimatePresence initial={false}>{open && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1, transition: tr.slow }} exit={{ height: 0, opacity: 0, transition: tr.base }} className="overflow-hidden"><div className="border-t border-line bg-paper/60 p-4 sm:p-6">{children}</div></motion.div>}</AnimatePresence></li>;
}
