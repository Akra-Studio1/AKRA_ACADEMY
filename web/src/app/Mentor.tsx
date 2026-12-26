// Наставник: отвечает по подготовленным материалам урока и курса. Внешняя модель не подключена, поэтому и не изображаем её.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ArrowUp, GraduationCap, Lightbulb, MessageCircleQuestion } from "lucide-react";
import { useApp } from "@/i18n/app";
import { rpc, useRpc, type ApiError } from "@/lib/api";
import { button } from "@/shared/ui/Button";
import { Card, Empty, field, Load, PageHead } from "@/shared/ui/kit";
import { Prose } from "@/shared/ui/Prose";
import { cn } from "@/lib/cn";
import type { CourseDetail, Dashboard, MentorAnswer, MentorStart } from "./types";
type Msg = { me: true; text: string } | { me: false; a: MentorAnswer } | { me: false; err: string };
export function MentorPanel({ lesson }: { lesson: string }) {
  const { a, msg } = useApp(), s = useRpc<MentorStart>("mentor_start", { p_lesson: lesson }), [log, setLog] = useState<Msg[]>([]), [text, setText] = useState(""), [busy, setBusy] = useState(false), end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (log.length) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [log]);
  const ask = async (q: string) => { if (busy || q.trim().length < 3) return; setBusy(true); setText(""); setLog((l) => [...l, { me: true, text: q }]); try { const r = await rpc<MentorAnswer>("ask_mentor", { p_lesson: lesson, p_question: q }); setLog((l) => [...l, { me: false, a: r }]); } catch (e) { setLog((l) => [...l, { me: false, err: msg((e as ApiError).code) }]); } finally { setBusy(false); } };
  const Chips = ({ list }: { list: string[] }) => <div className="mt-2.5 flex flex-wrap gap-2">{list.map((q) => <button key={q} type="button" onClick={() => void ask(q)} className="rounded-control border border-line bg-surface px-3 py-2 text-left text-sm leading-snug text-ink transition-colors hover:border-border-input">{q}</button>)}</div>;
  return <Card className="flex flex-col"><p className="flex gap-3 text-[15px] leading-relaxed text-ink-muted"><GraduationCap className="mt-0.5 size-5 shrink-0 text-sage-800" />{a.mt_text}</p>
    {s.data && !!s.data.mistakes.length && <section className="mt-5 rounded-control border border-warning-700/25 bg-warning-700/6 p-4"><h3 className="flex items-center gap-2 font-semibold text-ink"><Lightbulb className="size-4 text-warning-700" />{a.mt_mist}</h3><ul className="mt-2 space-y-2.5 text-[15px] leading-relaxed text-ink">{s.data.mistakes.map((m) => <li key={m.title}><b className="font-semibold">{m.title}.</b> <span className="text-ink-muted">{a.mt_mist_t.replace("{n}", String(m.attempts))}</span> {m.explanation ?? m.hint}</li>)}</ul></section>}
    <div className="mt-5 space-y-4" aria-live="polite">{log.map((m, i) => m.me ? <p key={i} className="ml-auto w-fit max-w-[85%] rounded-card rounded-br-sm bg-charcoal px-4 py-2.5 text-[15px] leading-relaxed text-ivory">{m.text}</p> : <div key={i} className="max-w-[92%] rounded-card rounded-bl-sm bg-ground px-4 py-3">{"err" in m ? <p className="text-[15px] text-error-700">{m.err}</p> : !m.a.found ? <><p className="text-[15px] leading-relaxed text-ink">{a.mt_nofind}</p><Chips list={m.a.more} /></> : <>{m.a.source === "notes" && <p className="mb-2 text-sm text-ink-muted">{a.mt_notes}</p>}<Prose text={m.a.answer!} />{m.a.lesson && <Link to={`/app/lesson/${m.a.lesson.id}`} className="mt-2 inline-block text-sm font-medium text-sage-800 underline-offset-4 hover:underline">{a.mt_from} {m.a.lesson.n} {m.a.lesson.title}</Link>}{m.a.more.length > 0 && <><p className="mt-4 text-sm text-ink-muted">{a.mt_more}</p><Chips list={m.a.more} /></>}</>}</div>)}
      {!log.length && !!s.data?.questions.length && <div><p className="text-sm text-ink-muted">{a.mt_start}</p><Chips list={s.data.questions} /></div>}<div ref={end} /></div>
    <form className="mt-5 flex gap-2.5" onSubmit={(e: FormEvent) => { e.preventDefault(); void ask(text); }}><input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={a.mt_ph} aria-label={a.mt_ph} className={field} /><button type="submit" disabled={busy || text.trim().length < 3} aria-label={a.mt_ask} className={button({ className: "w-11 shrink-0 px-0" })}><ArrowUp className="size-5" /></button></form></Card>;
}
export default function MentorPage() {
  const { a, msg } = useApp(), d = useRpc<Dashboard>("my_dashboard"), [slug, setSlug] = useState("");
  return <><PageHead title={a.mentor} /><Load q={d} retry={a.retry} message={msg}>{(x) => { const open = x.courses.filter((c) => c.open && c.ready > 0), cur = open.find((c) => c.id === (slug || x.last_lesson?.course)) ?? open[0];
    return !cur ? <Empty icon={MessageCircleQuestion} title={a.mt_none} text={a.mt_none_t}><Link to="/app/courses" className={button({})}>{a.courses}</Link></Empty> : <>{open.length > 1 && <div className="mb-4 flex gap-1.5">{open.map((c) => <button key={c.id} type="button" aria-pressed={c.id === cur.id} onClick={() => setSlug(c.id)} className={cn("rounded-full border px-4 py-1.5 text-sm font-medium", c.id === cur.id ? "border-charcoal bg-charcoal text-ivory" : "border-line bg-surface text-ink-muted")}>{c.name}</button>)}</div>}<ByLesson key={cur.id} slug={cur.id} first={x.last_lesson?.course === cur.id ? x.last_lesson.id : cur.next?.id} next={cur.next} /></>; }}</Load></>;
}
function ByLesson({ slug, first, next }: { slug: string; first?: string; next: CourseDetail["next"] }) {
  const { a, msg } = useApp(), q = useRpc<CourseDetail>("my_course", { p_slug: slug }), [id, setId] = useState("");
  return <Load q={q} retry={a.retry} message={msg}>{(c) => { const ls = c.modules.flatMap((m) => m.lessons).filter((l) => l.ready), cur = id || (ls.some((l) => l.id === first) ? first! : ls[0]!.id); return <div className="space-y-4"><label className="block max-w-xl text-sm font-medium text-ink"><span className="mb-1.5 block">{a.mt_pick}</span><select value={cur} onChange={(e) => setId(e.target.value)} className={field}>{ls.map((l) => <option key={l.id} value={l.id}>{l.n} {l.title}</option>)}</select></label><MentorPanel key={cur} lesson={cur} />{next && <p className="text-[15px] text-ink-muted">{a.mt_next}: <Link to={`/app/lesson/${next.id}`} className="font-medium text-sage-800 underline-offset-4 hover:underline">{next.n} {next.title}</Link></p>}</div>; }}</Load>;
}
