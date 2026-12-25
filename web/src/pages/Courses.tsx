import { useState } from "react";
import { Link, useParams } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Award, ChevronDown, Layers, PlayCircle } from "lucide-react";
import { useI18n } from "@/i18n/I18n";
import { button } from "@/shared/ui/Button";
import { cn } from "@/lib/cn";
import { fadeUp, stagger, t as tr } from "@/shared/motion/presets";
import { COURSE_LOOK, lessonCount, useCatalog, type Course } from "@/content/catalog";
import { useAuth } from "@/auth/Auth";
import { isSupabaseConfigured } from "@/lib/supabase";
import { Skeleton } from "@/shared/ui/kit";
import { money } from "@/lib/format";
import { NotFound } from "./NotFound";
import { plural } from "@/i18n/plural";

export function CourseCard({ c }: { c: Course }) {
  const { t, ui, learn } = useI18n(), L = COURSE_LOOK[c.id]!, I = L.icon;
  return (
    <motion.div whileHover={{ y: -3 }} transition={tr.base} className="h-full">
      <Link to={`/courses/${c.id}`} className="group flex h-full flex-col rounded-card border border-line bg-white p-6 transition-shadow duration-200 hover:shadow-[0_20px_40px_-24px_rgba(32,37,34,.35)]">
        <span className={cn("grid size-12 place-items-center rounded-control", L.tint, L.ink)}><I className="size-6" /></span>
        <h3 className="mt-5 text-xl font-semibold text-ink">{c.name}</h3>
        <p className="mt-2 flex-1 text-[15px] leading-relaxed text-ink-muted">{c.goal[learn]}</p>
        <div className="mt-6 flex items-center gap-4 text-sm text-ink-muted">
          <span>{lessonCount(c)} {plural(ui, lessonCount(c), "lesson")}</span><span className="size-1 rounded-full bg-border-input" /><span>{c.modules.length} {plural(ui, c.modules.length, "module")}</span>
        </div>
        {c.price != null && <p className="mt-4 text-xl font-semibold tabular-nums text-ink">{money(c.price)}</p>}
        <span className="mt-4 inline-flex items-center gap-1.5 text-[15px] font-medium text-sage-800">{t.open_course}<ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" /></span>
      </Link>
    </motion.div>
  );
}

export function Courses() {
  const { t } = useI18n(), COURSES = useCatalog();
  return (
    <section className="mx-auto max-w-6xl px-5 py-16">
      <h1 className="text-4xl font-semibold text-ink">{t.courses_title}</h1>
      <p className="mt-3 max-w-2xl text-ink-muted">{t.courses_text}</p>
      <motion.div variants={stagger} initial="hidden" animate="show" className="mt-10 grid gap-5 md:grid-cols-3">
        {COURSES.map((c) => <motion.div variants={fadeUp} key={c.id}><CourseCard c={c} /></motion.div>)}
      </motion.div>
    </section>
  );
}

export function CoursePage() {
  const { id } = useParams(), { t, ui, learn } = useI18n(), { session } = useAuth(), COURSES = useCatalog();
  const c = COURSES.find((x) => x.id === id);
  const [open, setOpen] = useState<number | null>(1);
  if (!c) return <NotFound />;
  const L = COURSE_LOOK[c.id]!, I = L.icon;
  return (
    <>
      <section className="border-b border-line bg-paper">
        <div className="mx-auto max-w-6xl px-5 pb-12 pt-10">
          <Link to="/courses" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />{t.all_courses}</Link>
          <div className="mt-6 flex items-start gap-5">
            <span className={cn("hidden size-16 shrink-0 place-items-center rounded-card sm:grid", L.tint, L.ink)}><I className="size-8" /></span>
            <div>
              <h1 className="text-4xl font-semibold text-ink md:text-5xl">{c.name}</h1>
              <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-muted"><span className="sr-only">{t.course_goal}: </span>{c.goal[learn]}</p>
              <div className="mt-6 flex flex-wrap gap-2 text-sm">
                {([[c.sections.length, "section"], [c.modules.length, "module"], [lessonCount(c), "lesson"]] as const).map(([n, w]) => [n, plural(ui, n, w)] as const).map(([n, l]) => <span key={l} className="rounded-full border border-line bg-white px-3 py-1 text-ink"><b className="font-semibold">{n}</b> <span className="text-ink-muted">{l}</span></span>)}
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                {isSupabaseConfigured && c.price == null && <Skeleton className="h-14 w-64" />}{c.price != null && <p><span className="block text-sm text-ink-muted">{t.price}</span><span className="text-3xl font-semibold tabular-nums text-ink">{money(c.price)}</span></p>}
                {isSupabaseConfigured && c.price == null ? null : c.sales_open === false ? <p className="max-w-xs text-[15px] leading-snug text-ink-muted">{t.sales_soon}</p> : <Link to={session ? `/app/buy/${c.id}` : `/register?next=/app/buy/${c.id}`} className={button({ size: "lg" })}>{t.enroll}</Link>}
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-14 lg:grid-cols-[1fr_320px]">
        <div>
          <h2 className="text-2xl font-semibold text-ink">{t.course_program}</h2>
          <div className="mt-6 space-y-10">
            {c.sections.map((s) => (
              <div key={s.id}>
                <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-lavender-700"><Layers className="size-4" />{t.section} {s.id} · {s.title[learn]}</p>
                <div className="mt-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-white">
                  {s.modules.map((n) => { const m = c.modules.find((x) => x.n === n)!; const isOpen = open === n;
                    return (
                      <div key={n}>
                        <button onClick={() => setOpen(isOpen ? null : n)} aria-expanded={isOpen} className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-ivory/60">
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ivory text-sm font-semibold text-ink">{n}</span>
                          <span className="flex-1"><span className="block font-medium text-ink">{m.title[learn]}</span><span className="block text-sm text-ink-muted">{m.goal[learn]}</span></span>
                          <span className="hidden text-sm text-ink-muted sm:block">{m.lessons.length} {plural(ui, m.lessons.length, "lesson")}</span>
                          <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={tr.base}><ChevronDown className="size-5 text-ink-muted" /></motion.span>
                        </button>
                        <AnimatePresence initial={false}>{isOpen && (
                          <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1, transition: tr.slow }} exit={{ height: 0, opacity: 0, transition: tr.base }} className="overflow-hidden bg-ivory/40">
                            {m.lessons.map((l) => <li key={l.n} className="flex items-center gap-3 px-5 py-2.5 pl-[4.25rem] text-[15px] text-ink"><PlayCircle className="size-4 shrink-0 text-sage-800" /><span className="w-10 shrink-0 text-ink-muted">{l.n}</span><span className="flex-1">{l.title[learn]}</span>{l.ready && <span className="text-xs font-semibold text-sage-800">{t.lesson_ready}</span>}</li>)}
                          </motion.ul>)}</AnimatePresence>
                      </div>
                    ); })}
                </div>
              </div>
            ))}
          </div>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-card border border-line bg-white p-6">
            <Award className="size-6 text-lavender-700" /><h3 className="mt-3 font-semibold text-ink">{t.course_final}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{t.course_final_t}</p>
          </div>
          <div className="rounded-card border border-line bg-white p-6">
            <h3 className="font-semibold text-ink">{t.access_title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{t.access_text}</p>
          </div>
        </aside>
      </section>
    </>
  );
}
