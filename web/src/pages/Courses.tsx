import { useState } from "react";
import { Link, useParams } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, ChevronDown, Flag, PlayCircle } from "lucide-react";
import { Landscape } from "@/scene/Landscape";
import { lookFor } from "@/scene/look";
import { useHoliday } from "@/holiday/Holiday";
import { Ascent } from "@/scene/Ascent";
import { useI18n } from "@/i18n/I18n";
import { button } from "@/shared/ui/Button";
import { cn } from "@/lib/cn";
import { EASE, fadeUp, stagger, t as tr } from "@/shared/motion/presets";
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
    <Link to={`/courses/${c.id}`} className="fx card-face group flex h-full flex-col overflow-hidden rounded-panel border border-line">
      <div className="h-44 w-full overflow-hidden"><Landscape quiet style={L.terrain} seed={L.seed} peak={[0.62, 0.34]} className="absolute inset-0 transition-transform duration-500 ease-[var(--ease-calm)] group-hover:scale-[1.06]" />
        <span className="absolute left-5 top-5 grid size-11 place-items-center rounded-control border border-white/30 bg-white/15 text-white"><I className="size-5" /></span>
        <h3 className="absolute bottom-4 left-5 text-[26px] font-semibold text-white [text-shadow:0_2px_14px_rgb(0_0_0/.45)]">{c.name}</h3></div>
      <div className="flex flex-1 flex-col p-6 pt-5">
        <p className="flex-1 text-[15px] leading-relaxed text-ink-muted">{c.goal[learn]}</p>
        <div className="mt-5 flex items-end justify-between gap-4 border-t border-line pt-4">
          <div><p className="text-sm text-ink-muted">{lessonCount(c)} {plural(ui, lessonCount(c), "lesson")}, {c.modules.length} {plural(ui, c.modules.length, "module")}</p>{c.price != null && <p className="mt-0.5 font-display text-xl font-semibold tabular-nums text-ink">{money(c.price)}</p>}</div>
          <span aria-label={t.open_course} className="grid size-11 shrink-0 place-items-center rounded-full [background:var(--btn)] text-[var(--btn-ink)] transition-transform duration-300 group-hover:translate-x-1"><ArrowRight className="size-5" /></span></div>
      </div>
    </Link>
  );
}

export function Courses() {
  const { t } = useI18n(), COURSES = useCatalog();
  return (
    <section className="mx-auto max-w-6xl px-5 py-16">
      <h1 className="text-[clamp(2.4rem,6vw,4rem)] font-semibold leading-none text-ink">{t.courses_title}</h1>
      <p className="mt-5 max-w-2xl text-lg text-ink-muted">{t.courses_text}</p>
      <motion.div variants={stagger} initial="hidden" animate="show" className="mt-10 grid gap-5 md:grid-cols-3">
        {COURSES.map((c) => <motion.div variants={fadeUp} key={c.id}><CourseCard c={c} /></motion.div>)}
      </motion.div>
    </section>
  );
}

export function CoursePage() {
  const { id } = useParams(), { t, ui, learn } = useI18n(), { session } = useAuth(), COURSES = useCatalog(), hol = useHoliday();
  const c = COURSES.find((x) => x.id === id);
  const [open, setOpen] = useState<number | null>(1);
  if (!c) return <NotFound />;
  const L = COURSE_LOOK[c.id]!, sky = lookFor(hol?.id).sky[0], go = (n: number) => { setOpen(n); document.getElementById(`m${n}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); };
  return (
    <>
      {/* Главный экран: гора курса, модули — лагеря на маршруте */}
      <section className="relative overflow-hidden text-white" style={{ background: sky }}>
        <Landscape style={L.terrain} seed={L.seed} peak={[0.79, 0.2]} className="absolute inset-0 hidden md:block">{(s) => <Ascent spot={s} camps={c.modules.map((m) => ({ n: m.n, title: m.title[learn] }))} active={open} onPick={go} label={t.course_program} />}</Landscape>
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 hidden w-3/5 bg-gradient-to-r from-black/35 to-transparent md:block" />
        <div className="relative mx-auto max-w-6xl px-5 pb-10 pt-8 md:pointer-events-none md:flex md:min-h-[600px] md:flex-col md:pb-24 md:[&_a]:pointer-events-auto">
          <Link to="/courses" className="inline-flex items-center gap-1.5 text-sm text-white/80 hover:text-white"><ArrowLeft className="size-4" />{t.all_courses}</Link>
          <motion.div variants={stagger} initial="hidden" animate="show" className="mt-8 md:my-auto md:max-w-[520px]">
            <motion.h1 variants={fadeUp} className="text-[clamp(3rem,8vw,5.6rem)] font-semibold leading-[.95]">{c.name}</motion.h1>
            <motion.p variants={fadeUp} className="mt-5 text-lg leading-relaxed text-white/90"><span className="sr-only">{t.course_goal}: </span>{c.goal[learn]}</motion.p>
            <motion.div variants={fadeUp} className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              {isSupabaseConfigured && c.price == null ? <Skeleton className="h-14 w-64 bg-white/15" /> : <>{c.price != null && <p><span className="block text-sm text-white/75">{t.price}</span><span className="font-display text-3xl font-semibold tabular-nums">{money(c.price)}</span></p>}
                {c.sales_open === false ? <p className="max-w-xs text-[15px] leading-snug text-white/80">{t.sales_soon}</p> : <Link to={session ? `/app/buy/${c.id}` : `/register?next=/app/buy/${c.id}`} className={button({ size: "lg" })}>{t.enroll}</Link>}</>}
            </motion.div>
            <motion.dl variants={fadeUp} className="mt-9 flex gap-8">
              {([[c.sections.length, "section"], [c.modules.length, "module"], [lessonCount(c), "lesson"]] as const).map(([n, w]) => <div key={w}><dt className="sr-only">{plural(ui, n, w)}</dt><dd className="font-display text-2xl font-semibold tabular-nums">{n}<span className="block font-sans text-sm font-normal text-white/75">{plural(ui, n, w)}</span></dd></div>)}
            </motion.dl>
          </motion.div>
        </div>
        <div className="relative h-[360px] md:hidden"><Landscape style={L.terrain} seed={L.seed} peak={[0.66, 0.24]} className="absolute inset-0">{(s) => <Ascent spot={s} camps={c.modules.map((m) => ({ n: m.n, title: m.title[learn] }))} active={open} onPick={go} label={t.course_program} />}</Landscape></div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-14 lg:grid-cols-[1fr_300px]">
        <div>
          <h2 className="text-[32px] font-semibold text-ink">{t.course_program}</h2>
          <div className="mt-8 space-y-12">
            {c.sections.map((s) => (
              <div key={s.id}>
                <h3 className="text-xl font-semibold text-ink"><span className="mr-2 text-lavender-700">{s.id}</span>{s.title[learn]}</h3>
                <ol className="route mt-4 space-y-3">
                  {s.modules.map((n) => { const m = c.modules.find((x) => x.n === n)!, isOpen = open === n;
                    return (
                      <motion.li key={n} id={`m${n}`} initial={{ opacity: 0, x: 18 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.4, ease: EASE }} className="relative pl-14 sm:pl-[72px]">
                        <span className={cn("absolute left-0 top-3 z-10 grid size-11 place-items-center rounded-full border-2 font-display text-base font-semibold tabular-nums transition-all duration-300 sm:size-12", isOpen ? "border-[var(--btn)] [background:var(--btn)] text-[var(--btn-ink)] shadow-[0_0_0_7px_rgb(var(--glow)/.18)]" : "border-border-input/70 bg-surface text-ink")}>{n}</span>
                        <div className={cn("card-face overflow-hidden rounded-card border transition-colors duration-300", isOpen ? "border-[var(--btn)]/60" : "fx border-line")}>
                          <button onClick={() => setOpen(isOpen ? null : n)} aria-expanded={isOpen} className="flex w-full items-center gap-4 p-5 text-left">
                            <span className="flex-1"><span className="block font-display text-[17px] font-semibold leading-snug text-ink">{m.title[learn]}</span><span className="mt-1 block text-[15px] leading-snug text-ink-muted">{m.goal[learn]}</span></span>
                            <span className="hidden whitespace-nowrap text-sm text-ink-muted sm:block">{m.lessons.length} {plural(ui, m.lessons.length, "lesson")}</span>
                            <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={tr.base}><ChevronDown className="size-5 text-ink-muted" /></motion.span>
                          </button>
                          <AnimatePresence initial={false}>{isOpen && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1, transition: tr.page }} exit={{ height: 0, opacity: 0, transition: tr.base }} className="overflow-hidden">
                              <motion.ul variants={stagger} initial="hidden" animate="show" className="grid gap-2 px-5 pb-5 sm:grid-cols-2">
                                {m.lessons.map((l) => <motion.li variants={fadeUp} key={l.n} className="flex items-start gap-3 rounded-control bg-ground/75 px-3.5 py-3 text-[15px] leading-snug text-ink"><span className="mt-px shrink-0 font-display text-sm font-semibold tabular-nums text-lavender-700">{l.n}</span><span className="flex-1">{l.title[learn]}</span>{l.ready && <PlayCircle className="size-5 shrink-0 text-sage-800" aria-label={t.lesson_ready} />}</motion.li>)}
                              </motion.ul></motion.div>)}</AnimatePresence>
                        </div>
                      </motion.li>
                    ); })}
                </ol>
              </div>
            ))}
          </div>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="fx overflow-hidden rounded-card bg-charcoal p-6 text-ivory">
            <Flag className="size-7 fill-[var(--holiday-accent)] text-[var(--holiday-accent)]" /><h3 className="mt-4 text-xl font-semibold">{t.course_final}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-ivory/80">{t.course_final_t}</p>
          </div>
          <div className="card-face rounded-card border border-line p-6">
            <h3 className="text-lg font-semibold text-ink">{t.access_title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{t.access_text}</p>
          </div>
        </aside>
      </section>
    </>
  );
}
