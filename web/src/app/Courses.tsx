import { useState } from "react";
import { Link, useParams } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Award, Check, ChevronDown, Clock3, Play } from "lucide-react";
import { useApp } from "@/i18n/app";
import { rpc, useRpc, type ApiError } from "@/lib/api";
import { date, daysLeft, money } from "@/lib/format";
import { COURSE_LOOK } from "@/content/catalog";
import { button, Button } from "@/shared/ui/Button";
import { Badge, Bar, Card, Field, field, Load, Note, PageHead, useToast, type Tone } from "@/shared/ui/kit";
import { t as tr } from "@/shared/motion/presets";
import { Landscape } from "@/scene/Landscape";
import { Ascent, Climb } from "@/scene/Ascent";
import { cn } from "@/lib/cn";
import type { AccessState, CourseDetail, CourseSummary, Dashboard, ProjectStatus } from "./types";

export const STATE_TONE: Record<AccessState, Tone> = { active: "ok", expired: "warn", pending_payment: "info", cancelled: "neutral", refunded: "neutral", revoked: "bad" };
export function AccessLine({ c }: { c: CourseSummary }) {
  const { a, ui, pl } = useApp(); if (!c.open || !c.ends_at) return null; const n = daysLeft(c.ends_at);
  return <span className={cn("text-sm", n <= 14 ? "text-warning-700" : "text-ink-muted")}>{c.renewed_until ? `${a.renewed} ${date(c.renewed_until, ui)}` : `${a.access_until} ${date(c.ends_at, ui, { day: "numeric", month: "long" })}, ${pl(n, a.access_left)}`}</span>;
}
export function CourseTile({ c }: { c: CourseSummary }) {
  const { a, pl } = useApp(), L = COURSE_LOOK[c.id] ?? COURSE_LOOK.techlab!, I = L.icon;
  return (
    <Card className="fx flex h-full flex-col overflow-hidden">
      <div className="-mx-5 -mt-5 mb-1 h-36 overflow-hidden sm:-mx-6 sm:-mt-6"><Landscape quiet style={L.terrain} seed={L.seed} peak={[0.72, 0.3]} className="absolute inset-0">{(s) => (c.state ? <Climb spot={s} percent={c.percent} /> : null)}</Landscape>
        <span className="absolute left-5 top-4 grid size-10 place-items-center rounded-control border border-white/30 bg-white/15 text-white"><I className="size-5" /></span>{c.state && <Badge tone={STATE_TONE[c.state]} className="absolute right-4 top-4 border-white/60 bg-surface">{a[`st_${c.state}`]}</Badge>}
        <h3 className="absolute bottom-3 left-5 text-2xl font-semibold text-white [text-shadow:0_2px_14px_rgb(0_0_0/.5)]">{c.name}</h3></div>
      {c.state ? <><div className="mt-3 flex items-center gap-3"><Bar value={c.percent} className="flex-1" label={a.progress} /><span className="text-sm font-semibold tabular-nums text-ink">{c.percent}%</span></div>
        <p className="mt-2 text-sm text-ink-muted">{a.lessons_done}: <span className="tabular-nums">{c.done} {a.of} {c.total}</span></p><div className="mt-1 min-h-5"><AccessLine c={c} /></div></>
        : <><p className="mt-1.5 text-2xl font-semibold tabular-nums text-ink">{money(c.price)}</p><p className="mt-1 text-sm text-ink-muted">{c.months} {pl(c.months, a.months)}</p></>}
      <div className="mt-auto flex flex-wrap gap-2.5 pt-5">
        {c.state === "pending_payment" ? <Link to="/app/payments" className={button({ size: "sm" })}>{a.payments}<ArrowRight className="size-4" /></Link>
          : c.open ? <Link to={`/app/courses/${c.id}`} className={button({ size: "sm" })}>{a.open}<ArrowRight className="size-4" /></Link>
          : c.sales_open ? <Link to={`/app/buy/${c.id}`} className={button({ size: "sm" })}>{c.state ? a.renew : a.buy}</Link> : <p className="text-sm leading-snug text-ink-muted">{a.sales_closed}</p>}
        {!c.open && <Link to={`/app/courses/${c.id}`} className={button({ size: "sm", variant: "secondary" })}>{a.details}</Link>}
      </div>
    </Card>
  );
}
export default function MyCourses() {
  const { a, msg } = useApp(), q = useRpc<Dashboard>("my_dashboard");
  return <><PageHead title={a.courses} /><Load q={q} retry={a.retry} message={msg}>{(d) => <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[...d.courses].sort((x, y) => Number(!!y.state) - Number(!!x.state)).map((c) => <CourseTile key={c.id} c={c} />)}</div>}</Load></>;
}

const PR_TONE: Record<ProjectStatus, Tone> = { draft: "neutral", submitted: "info", changes_requested: "warn", accepted: "ok", archived: "neutral" };
export function CourseView() {
  const { slug } = useParams(), { a, msg } = useApp(), q = useRpc<CourseDetail>("my_course", { p_slug: slug });
  return <><Link to="/app/courses" className="mb-5 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />{a.courses}</Link><Load q={q} retry={a.retry} message={msg}>{(c) => <Body c={c} reload={q.reload} />}</Load></>;
}
function Body({ c, reload }: { c: CourseDetail; reload: () => void }) {
  const { a } = useApp(), here = c.modules.find((m) => m.lessons.some((l) => l.id === c.next?.id))?.n ?? c.modules[0]?.n, [open, setOpen] = useState<number | null>(here ?? null), L = COURSE_LOOK[c.id] ?? COURSE_LOOK.techlab!, go = (n: number) => { setOpen(n); document.getElementById(`m${n}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); };
  return (
    <div className="space-y-6">
      <div className="relative h-[300px] overflow-hidden rounded-panel sm:h-[380px]"><Landscape style={L.terrain} seed={L.seed} peak={[0.74, 0.2]} className="absolute inset-0">{(s) => <Ascent spot={s} active={open} onPick={go} label={a.section} camps={c.modules.map((m) => ({ n: m.n, title: m.title, state: m.lessons.length > 0 && m.lessons.every((l) => l.done) ? "done" : m.n === here ? "here" : undefined }))} />}</Landscape>
        <h1 className="pointer-events-none absolute left-6 top-6 text-[clamp(2.4rem,7vw,4.6rem)] font-semibold leading-none text-white [text-shadow:0_2px_20px_rgb(0_0_0/.4)] sm:left-9 sm:top-9">{c.name}</h1></div>
      <header className="card-face relative z-10 mx-3 !-mt-10 rounded-panel border border-line p-6 sm:mx-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-3">{c.state && <Badge tone={STATE_TONE[c.state]}>{a[`st_${c.state}`]}</Badge>}</div>
        <p className="mt-2 max-w-3xl leading-relaxed text-ink-muted">{c.goal}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4"><div className="min-w-56 flex-1"><div className="mb-2 flex justify-between text-sm"><span className="text-ink-muted">{a.lessons_done}</span><span className="font-semibold tabular-nums text-ink">{c.done} {a.of} {c.total}</span></div><Bar value={c.percent} label={a.progress} /></div>
          <div className="text-sm"><span className="text-ink-muted">AP </span><span className="font-semibold tabular-nums text-ink">{c.ap}</span></div><AccessLine c={c} />
          {c.open ? c.next && <Link to={`/app/lesson/${c.next.id}`} className={button({})}><Play className="size-4 fill-current" />{a.continue_btn}</Link>
            : c.state === "pending_payment" ? <Link to="/app/payments" className={button({})}>{a.payments}</Link> : c.sales_open ? <Link to={`/app/buy/${c.id}`} className={button({})}>{c.state ? a.renew : a.buy} · {money(c.price)}</Link> : null}</div>
        {!c.open && !c.sales_open && <Note className="mt-5">{a.sales_closed}. {a.lessons_ready}: {c.ready} {a.of} {c.total}.</Note>}
      </header>
      {[...new Set(c.modules.map((m) => m.section_no))].map((s) => (
        <section key={s}><h2 className="mb-4 mt-10 text-xl font-semibold text-ink"><span className="mr-2 text-lavender-700">{String.fromCharCode(64 + s)}</span>{c.modules.find((m) => m.section_no === s)!.section}</h2>
          <div className="route space-y-3">{c.modules.filter((m) => m.section_no === s).map((m) => { const done = m.lessons.filter((l) => l.done).length, is = open === m.n; return (
            <div key={m.n} id={`m${m.n}`} className="relative pl-14 sm:pl-[72px]"><div className={cn("card-face overflow-hidden rounded-card border transition-colors", is ? "border-[var(--btn)]/60" : "fx border-line")}><button onClick={() => setOpen(is ? null : m.n)} aria-expanded={is} className="flex w-full items-center gap-4 p-4 text-left sm:p-5">
              
              <span className="min-w-0 flex-1"><span className="block font-display text-[17px] font-semibold leading-snug text-ink">{m.title}</span><span className="block text-sm leading-snug text-ink-muted">{m.goal}</span></span><span className="text-sm tabular-nums text-ink-muted">{done}/{m.lessons.length}</span>
              <motion.span animate={{ rotate: is ? 180 : 0 }} transition={tr.base}><ChevronDown className="size-5 text-ink-muted" /></motion.span></button>
              <AnimatePresence initial={false}>{is && <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1, transition: tr.slow }} exit={{ height: 0, opacity: 0, transition: tr.base }} className="overflow-hidden border-t border-line bg-ground/45">{m.lessons.map((l) => {
                const row = <><span className={cn("grid size-7 shrink-0 place-items-center rounded-full border", l.done ? "border-sage-700 bg-sage-700 text-white" : l.ready ? "border-sage-700 text-sage-800" : "border-line text-border-input")}>{l.done ? <Check className="size-3.5" strokeWidth={3} /> : l.ready ? <Play className="size-3 fill-current" /> : <Clock3 className="size-3.5" />}</span>
                  <span className="min-w-0 flex-1"><span className={cn("block leading-snug", l.ready ? "text-ink" : "text-ink-muted")}><span className="mr-2 tabular-nums text-ink-muted">{l.n}</span>{l.title}</span>{l.ready && !l.done && l.watched > 0 && <Bar value={l.watched} className="mt-1.5 h-1 max-w-40" label={a.watched} />}</span>
                  <span className="shrink-0 text-right text-sm tabular-nums text-ink-muted">{l.ready ? <>{l.ap > 0 && <b className="font-semibold text-sage-800">{l.ap} AP</b>}{l.ap === 0 && l.minutes && `${l.minutes} ${a.min}`}</> : a.lesson_soon}</span></>;
                return <li key={l.id}>{l.ready && c.open ? <Link to={`/app/lesson/${l.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface sm:px-5">{row}</Link> : <div className="flex items-center gap-3 px-4 py-3 sm:px-5">{row}</div>}</li>; })}</motion.ul>}</AnimatePresence></div>
              <Ring value={(done / Math.max(1, m.lessons.length)) * 100} done={done > 0 && done === m.lessons.length} here={m.n === here} className="absolute left-0 top-3">{m.n}</Ring></div>); })}</div></section>))}
      <Project key={c.project?.status} c={c} reload={reload} />
    </div>
  );
}
/** Лагерь модуля: кольцо заполняется с каждым пройденным уроком. */
function Ring({ value, done, here, className, children }: { value: number; done: boolean; here: boolean; className?: string; children: React.ReactNode }) {
  return <span className={cn("z-10 grid size-11 place-items-center rounded-full font-display font-semibold tabular-nums sm:size-12", done ? "[background:var(--btn)] text-[var(--btn-ink)]" : "bg-surface text-ink", here && !done && "shadow-[0_0_0_7px_rgb(var(--glow)/.2)]", className)}>
    <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden><circle cx="24" cy="24" r="22" fill="none" stroke="var(--color-border-input)" strokeOpacity=".55" strokeWidth="2.5" /><motion.circle cx="24" cy="24" r="22" fill="none" stroke="var(--holiday-accent)" strokeWidth="3" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: value / 100, opacity: value ? 1 : 0 }} transition={{ duration: 0.9, ease: "easeOut" }} /></svg>
    {done ? <Check className="size-5" strokeWidth={3} /> : children}</span>;
}
function Project({ c, reload }: { c: CourseDetail; reload: () => void }) {
  const { a, ui, msg } = useApp(), toast = useToast(), p = c.project, [busy, setBusy] = useState(false), locked = !c.open || p?.status === "submitted" || p?.status === "accepted";
  async function save(form: HTMLFormElement, submit: boolean) {
    const f = new FormData(form); setBusy(true);
    try { await rpc("save_final_project", { p_course: c.uid, p_content_ref: String(f.get("ref")), p_description: String(f.get("text")), p_submit: submit }); toast(submit ? a.project_sent : a.saved); reload(); } catch (e) { toast(msg((e as ApiError).code), true); } finally { setBusy(false); }
  }
  return (
    <Card className="rounded-panel"><div className="flex flex-wrap items-center gap-3"><Award className="size-6 text-lavender-700" /><h2 className="text-xl font-semibold text-ink">{a.project}</h2>{p && <Badge tone={PR_TONE[p.status]}>{a[`pr_${p.status}`]}</Badge>}</div>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-muted">{a.project_text}</p>
      {p?.feedback && <Note tone={p.status === "accepted" ? "ok" : "warn"} className="mt-4"><b className="font-semibold">{a.feedback}:</b> {p.feedback}</Note>}
      {c.certificate && <div className="mt-4 rounded-control border border-lavender-700/25 bg-lavender-700/8 p-4 text-[15px] text-ink"><b className="font-semibold">{a.certificate}</b><p className="mt-1 text-sm">{a.cert_no}: <span className="font-mono">{c.certificate.number}</span> · {a.cert_code}: <span className="font-mono">{c.certificate.code}</span> · {date(c.certificate.issued_at, ui)}</p></div>}
      {p && locked && p.status !== "draft" ? <dl className="mt-4 space-y-1.5 text-[15px]"><div><dt className="text-sm text-ink-muted">{a.project_link}</dt><dd className="break-all text-ink">{p.content_ref}</dd></div><div><dt className="text-sm text-ink-muted">{a.project_desc}</dt><dd className="whitespace-pre-line text-ink">{p.description}</dd></div></dl>
        : !c.open ? <Note className="mt-4">{a.project_locked}</Note>
        : <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); void save(e.currentTarget, true); }}><Field label={a.project_link}><input name="ref" type="url" required maxLength={2000} defaultValue={p?.content_ref ?? ""} placeholder="https://" className={field} /></Field><Field label={a.project_desc}><textarea name="text" required minLength={20} maxLength={10000} rows={5} defaultValue={p?.description ?? ""} className={cn(field, "h-auto py-3 leading-relaxed")} /></Field>
          <div className="flex flex-wrap gap-2.5"><Button type="submit" disabled={busy}>{a.project_send}</Button><Button type="button" variant="secondary" disabled={busy} onClick={(e) => void save(e.currentTarget.form!, false)}>{a.project_draft}</Button></div></form>}
    </Card>
  );
}
