// Задание: показывает вопросы, собирает ответы и отправляет на сервер. Правильных ответов в браузере нет: они приходят только после попытки.
// Ошибка урок не останавливает: видно верный ответ и объяснение, можно попробовать ещё раз или идти дальше.
import { useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Lightbulb, RotateCcw } from "lucide-react";
import { useApp } from "@/i18n/app";
import { rpc, type ApiError } from "@/lib/api";
import { Button } from "@/shared/ui/Button";
import { Code, Prose } from "@/shared/ui/Prose";
import { t as tr } from "@/shared/motion/presets";
import { cn } from "@/lib/cn";
import type { LessonTask, Question, Verdict } from "../types";
import { Input, Mark, Prompt, type Ans } from "./inputs";

const empty = (q: Question): Ans => (q.type === "multi" ? [] : q.type === "order" ? q.options!.map((_, i) => i) : q.type === "match" ? q.options!.map(() => -1) : q.type === "check" ? false : q.type === "single" ? null : "");
const filled = (q: Question, a: Ans) => (q.type === "multi" ? (a as number[]).length > 0 : q.type === "match" ? (a as number[]).every((x) => x >= 0) : q.type === "single" ? a !== null : q.type === "check" ? a === true : q.type === "open" ? String(a).trim().length >= (q.min ?? 1) : q.type === "order" || String(a).trim() !== "");

export function TaskForm({ task, version, onResult, onSkip, onClose, closeLabel, compact }: { task: LessonTask; version: string; onResult: (v: Verdict) => void; onSkip?: () => void; onClose: () => void; closeLabel: string; compact?: boolean }) {
  const { a, msg } = useApp(), qs = task.questions ?? [], [ans, setAns] = useState<Ans[]>(() => qs.map(empty)), [v, setV] = useState<Verdict | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), t0 = useRef(Date.now()), top = useRef<HTMLDivElement>(null);
  const set = (i: number, x: Ans) => { setAns((l) => l.map((y, j) => (j === i ? x : y))); if (v && !v.passed) setV(null); };
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy || v) return; setBusy(true); setErr("");
    try { const r = await rpc<Verdict>("submit_task", { p_task: task.id, p_version: version, p_answers: ans, p_seconds: Math.round((Date.now() - t0.current) / 1000) }); setV(r); onResult(r); top.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    catch (x) { setErr(msg((x as ApiError).code)); } finally { setBusy(false); }
  }
  const ready = qs.every((q, i) => filled(q, ans[i]!)), practice = task.kind === "practice", done = qs.filter((q, i) => filled(q, ans[i]!)).length;
  return (
    <form onSubmit={submit} className="text-ink"><div ref={top} />
      <AnimatePresence mode="wait" initial={false}>{v && <motion.div key={v.attempt} role="status" initial={{ opacity: 0, scale: 0.96, y: -6 }} animate={{ opacity: 1, scale: 1, y: 0, transition: tr.page }} exit={{ opacity: 0, transition: tr.fast }} className={cn("mb-5 rounded-card border-2 p-4 sm:p-5", v.passed ? "border-success-700/40 bg-success-700/10" : "border-warning-700/40 bg-warning-700/10")}>
        <p className={cn("flex flex-wrap items-center gap-2 font-display text-lg font-semibold", v.passed ? "text-success-700" : "text-warning-700")}>{v.passed ? <CircleCheck className="size-6" /> : <Lightbulb className="size-6" />}{v.passed ? a.l_right : a.l_wrong}{v.max > 1 && <span className="font-sans text-[15px] font-normal">{a.l_part.replace("{x}", String(v.score)).replace("{y}", String(v.max))}</span>}{v.ap > 0 && <motion.span initial={{ scale: 0.4, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 400, damping: 14 }} className="ml-auto rounded-full bg-sage-700 px-3 py-0.5 text-sm text-white">+{v.ap} AP</motion.span>}</p>
        {(v.explanation || v.hint) && <div className="mt-2 text-[15px] leading-relaxed"><span className="text-ink-muted">{v.explanation ? a.l_why : a.l_hint}: </span>{v.explanation ?? v.hint}</div>}</motion.div>}</AnimatePresence>
      {qs.length > 1 && !v && <div aria-hidden className="mb-5 flex gap-1.5">{qs.map((q, i) => <i key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-300", filled(q, ans[i]!) ? "bg-sage-700" : "bg-ink/12")} />)}</div>}
      <ol className="space-y-8">{qs.map((q, i) => { const mark = v ? v.results[i] : undefined; return <li key={i}><fieldset disabled={!!v} className="min-w-0"><legend className="mb-3.5 w-full leading-snug"><Prompt q={q} n={qs.length > 1 ? i + 1 : undefined} compact={compact} mark={mark !== undefined && qs.length > 1 && <Mark ok={mark} />} /></legend>
        {q.code && <div className="mb-3"><Code>{q.code}</Code></div>}<Input q={q} value={ans[i]!} set={(x) => set(i, x)} lock={!!v} right={mark === false ? v?.answers?.[i] : undefined} /></fieldset></li>; })}</ol>
      {err && <p role="alert" className="mt-4 text-sm text-error-700">{err}</p>}
      <div className="mt-7 flex flex-wrap items-center gap-2.5">{v ? <><Button type="button" onClick={onClose} autoFocus>{closeLabel}</Button>{!v.passed && <Button type="button" variant="secondary" onClick={() => { setV(null); setAns(qs.map(empty)); t0.current = Date.now(); }}><RotateCcw className="size-4" />{a.l_again}</Button>}</> : <><Button type="submit" disabled={busy || !ready}>{practice ? a.l_send : qs.length > 1 ? `${a.l_check} (${done}/${qs.length})` : a.l_answer}</Button>{onSkip && <Button type="button" variant="ghost" onClick={onSkip}>{a.l_skip}</Button>}</>}</div>
    </form>
  );
}
export { Prose };
