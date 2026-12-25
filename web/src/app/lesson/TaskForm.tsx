// Задание: показывает вопросы, собирает ответы и отправляет на сервер. Правильных ответов в браузере нет — их знает только база.
import { useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, Check, CircleCheck, Lightbulb, X } from "lucide-react";
import { useApp } from "@/i18n/app";
import { rpc, type ApiError } from "@/lib/api";
import { Button } from "@/shared/ui/Button";
import { field } from "@/shared/ui/kit";
import { Code, Prose } from "@/shared/ui/Prose";
import { t as tr } from "@/shared/motion/presets";
import { cn } from "@/lib/cn";
import type { LessonTask, Question, Verdict } from "../types";

type Ans = number | number[] | string | boolean | null;
const empty = (q: Question): Ans => (q.type === "multi" ? [] : q.type === "order" ? q.options!.map((_, i) => i) : q.type === "match" ? q.options!.map(() => -1) : q.type === "check" ? false : q.type === "single" ? null : "");
const filled = (q: Question, a: Ans) => (q.type === "multi" ? (a as number[]).length > 0 : q.type === "match" ? (a as number[]).every((x) => x >= 0) : q.type === "single" ? a !== null : q.type === "check" ? a === true : q.type === "open" ? String(a).trim().length >= (q.min ?? 1) : q.type === "order" || String(a).trim() !== "");

export function TaskForm({ task, version, onResult, onSkip, onClose, closeLabel, compact }: { task: LessonTask; version: string; onResult: (v: Verdict) => void; onSkip?: () => void; onClose: () => void; closeLabel: string; compact?: boolean }) {
  const { a, msg } = useApp(), qs = task.questions ?? [], [ans, setAns] = useState<Ans[]>(() => qs.map(empty)), [v, setV] = useState<Verdict | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), t0 = useRef(Date.now()), top = useRef<HTMLDivElement>(null);
  const set = (i: number, x: Ans) => { setAns((l) => l.map((y, j) => (j === i ? x : y))); if (v && !v.passed) setV(null); };
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setErr("");
    try { const r = await rpc<Verdict>("submit_task", { p_task: task.id, p_version: version, p_answers: ans, p_seconds: Math.round((Date.now() - t0.current) / 1000) }); setV(r); onResult(r); top.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    catch (x) { setErr(msg((x as ApiError).code)); } finally { setBusy(false); }
  }
  const ready = qs.every((q, i) => filled(q, ans[i]!)), practice = task.kind === "practice";
  return (
    <form onSubmit={submit} className="text-ink"><div ref={top} />
      <AnimatePresence mode="wait" initial={false}>{v && <motion.div key={v.attempt} role="status" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0, transition: tr.slow }} exit={{ opacity: 0, transition: tr.fast }} className={cn("mb-5 rounded-control border p-4", v.passed ? "border-success-700/30 bg-success-700/8" : "border-warning-700/30 bg-warning-700/8")}>
        <p className={cn("flex flex-wrap items-center gap-2 font-semibold", v.passed ? "text-success-700" : "text-warning-700")}>{v.passed ? <CircleCheck className="size-5" /> : <Lightbulb className="size-5" />}{v.passed ? a.l_right : a.l_wrong}{v.max > 1 && <span className="font-normal">{a.l_part.replace("{x}", String(v.score)).replace("{y}", String(v.max))}</span>}{v.ap > 0 && <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="ml-auto rounded-full bg-sage-700 px-3 py-0.5 text-sm text-white">+{v.ap} AP</motion.span>}</p>
        {(v.explanation || v.hint) && <div className="mt-2 text-[15px] leading-relaxed"><span className="text-ink-muted">{v.explanation ? a.l_why : a.l_hint}: </span>{v.explanation ?? v.hint}</div>}</motion.div>}</AnimatePresence>
      <ol className="space-y-6">{qs.map((q, i) => { const mark = v ? v.results[i] : undefined, lock = v?.passed; return (
        <li key={i}>{q.type === "single" && q.options!.length === 2 && q.options!.every((o) => o.length <= 14) && qs.length > 2 ? (
          <div role="radiogroup" aria-label={q.q} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line pb-4"><span className="min-w-0 flex-1 basis-44 text-[16px] font-medium leading-snug"><span className="mr-2 text-ink-muted">{i + 1}.</span>{q.q}{mark !== undefined && (mark ? <Check className="ml-2 inline size-4 text-success-700" aria-label={a.l_right} /> : <X className="ml-2 inline size-4 text-warning-700" aria-label={a.l_wrong} />)}</span>
            <span className="flex rounded-control border border-line bg-ivory p-1">{q.options!.map((o, j) => <button key={j} type="button" role="radio" aria-checked={ans[i] === j} disabled={lock} onClick={() => set(i, j)} className={cn("rounded-[7px] px-3.5 py-1.5 text-sm font-semibold transition-colors", ans[i] === j ? "bg-sage-700 text-white" : "text-ink-muted hover:text-ink")}>{o}</button>)}</span></div>
        ) : <fieldset disabled={lock} className="min-w-0"><legend className={cn("mb-3 w-full font-medium leading-snug", compact ? "text-[17px]" : "text-[16px]")}>{qs.length > 1 && <span className="mr-2 text-ink-muted">{i + 1}.</span>}{q.q}{mark !== undefined && qs.length > 1 && (mark ? <Check className="ml-2 inline size-4 text-success-700" aria-label={a.l_right} /> : <X className="ml-2 inline size-4 text-warning-700" aria-label={a.l_wrong} />)}</legend>
          {q.code && <div className="mb-3"><Code>{q.code}</Code></div>}<Input q={q} value={ans[i]!} set={(x) => set(i, x)} /></fieldset>}</li>); })}</ol>
      {err && <p role="alert" className="mt-4 text-sm text-error-700">{err}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-2.5">{v?.passed ? <Button type="button" onClick={onClose} autoFocus>{closeLabel}</Button> : <><Button type="submit" disabled={busy || !ready}>{practice ? a.l_send : qs.length > 1 ? a.l_check : a.l_answer}</Button>{onSkip && <Button type="button" variant="ghost" onClick={onSkip}>{a.l_skip}</Button>}</>}</div>
    </form>
  );
}
function Input({ q, value, set }: { q: Question; value: Ans; set: (v: Ans) => void }) {
  const { a } = useApp(), opt = "flex w-full cursor-pointer items-center gap-3 rounded-control border px-4 py-3 text-left text-[15px] leading-snug transition-colors";
  if (q.type === "single" || q.type === "multi") return <div className="grid gap-2">{q.options!.map((o, i) => { const on = q.type === "single" ? value === i : (value as number[]).includes(i); return <label key={i} className={cn(opt, "has-focus-visible:ring-2 has-focus-visible:ring-sage-800/40", on ? "border-sage-700 bg-sage/12" : "border-line bg-white hover:border-border-input")}>
    <input type={q.type === "single" ? "radio" : "checkbox"} checked={on} onChange={() => set(q.type === "single" ? i : on ? (value as number[]).filter((x) => x !== i) : [...(value as number[]), i])} className="sr-only" /><span className={cn("grid size-5 shrink-0 place-items-center border", q.type === "single" ? "rounded-full" : "rounded-[6px]", on ? "border-sage-700 bg-sage-700 text-white" : "border-border-input")}>{on && <Check className="size-3.5" strokeWidth={3} />}</span><span className="min-w-0 break-words">{o}</span></label>; })}</div>;
  if (q.type === "order") { const v = value as number[], move = (i: number, d: number) => { const n = [...v]; [n[i], n[i + d]] = [n[i + d]!, n[i]!]; set(n); };
    return <ol className="grid gap-2" aria-label={a.l_order}>{v.map((x, i) => <motion.li layout transition={tr.base} key={x} className="flex items-center gap-3 rounded-control border border-line bg-white py-2 pl-4 pr-2 text-[15px]"><span className="w-4 tabular-nums text-ink-muted">{i + 1}</span><span className="min-w-0 flex-1 leading-snug">{q.options![x]}</span><span className="flex"><button type="button" disabled={!i} onClick={() => move(i, -1)} aria-label={`${a.l_up}: ${q.options![x]}`} className="rounded-control p-2 text-ink-muted hover:bg-charcoal/5 hover:text-ink disabled:opacity-25"><ArrowUp className="size-4" /></button><button type="button" disabled={i === v.length - 1} onClick={() => move(i, 1)} aria-label={`${a.l_down}: ${q.options![x]}`} className="rounded-control p-2 text-ink-muted hover:bg-charcoal/5 hover:text-ink disabled:opacity-25"><ArrowDown className="size-4" /></button></span></motion.li>)}</ol>; }
  if (q.type === "match") return <div className="grid gap-2.5">{q.options!.map((o, i) => <label key={i} className="grid gap-1.5 text-[15px] sm:grid-cols-2 sm:items-center sm:gap-4"><span className="leading-snug">{o}</span><select value={(value as number[])[i]} onChange={(e) => set((value as number[]).map((y, j) => (j === i ? Number(e.target.value) : y)))} className={field}><option value={-1} disabled>{a.l_pick}</option>{q.right!.map((r, j) => <option key={j} value={j}>{r}</option>)}</select></label>)}</div>;
  if (q.type === "check") return <label className="flex cursor-pointer items-center gap-3 text-[15px]"><input type="checkbox" checked={value === true} onChange={(e) => set(e.target.checked)} className="size-5 accent-sage-700" />{a.yes}</label>;
  if (q.type === "open") return <><textarea value={String(value)} onChange={(e) => set(e.target.value)} rows={5} maxLength={5000} aria-label={a.l_your} className={cn(field, "h-auto py-3 leading-relaxed")} />{q.min && String(value).trim().length < q.min && <p className="mt-1.5 text-[13px] text-ink-muted">{a.l_min.replace("{n}", String(q.min))} ({String(value).trim().length})</p>}</>;
  return <div className="flex max-w-xs items-center gap-3"><input value={String(value)} onChange={(e) => set(e.target.value)} inputMode={q.type === "number" ? "decimal" : "text"} maxLength={200} placeholder={q.type === "number" ? a.l_number : a.l_your} aria-label={a.l_your} autoComplete="off" className={field} />{q.unit && <span className="text-ink-muted">{q.unit}</span>}</div>;
}
export { Prose };
