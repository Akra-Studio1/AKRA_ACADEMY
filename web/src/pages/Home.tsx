import { Link } from "react-router";
import { motion } from "motion/react";
import { ArrowRight, BookOpenCheck, Clapperboard, Lightbulb, ListChecks, MousePointerClick, PencilLine, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/I18n";
import { button } from "@/shared/ui/Button";
import { RarityBadge, type Rarity } from "@/shared/ui/Rarity";
import { fadeUp, stagger } from "@/shared/motion/presets";
import { TOTAL_LESSONS, useCatalog } from "@/content/catalog";
import { CourseCard } from "./Courses";
import { plural } from "@/i18n/plural";

const STEPS = [
  { k: "hook", icon: Lightbulb }, { k: "explain", icon: BookOpenCheck }, { k: "demo", icon: Clapperboard },
  { k: "inter", icon: MousePointerClick }, { k: "practice", icon: PencilLine }, { k: "recap", icon: ListChecks },
] as const;
const AP = [{ k: "ap_video", v: 20 }, { k: "step_inter", v: 30 }, { k: "step_practice", v: 30 }, { k: "step_recap", v: 20 }] as const;

export function Home() {
  const { t, ui, learn } = useI18n(), COURSES = useCatalog();
  const facts = ([[COURSES.length, "course"], [TOTAL_LESSONS, "lesson"], [3, "language"], [3, "month"]] as const).map(([n, w]) => [n, plural(ui, n, w)] as const);
  return (
    <>
      {/* Первый экран */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 size-[520px] rounded-full bg-sage/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-32 size-[420px] rounded-full bg-lavender/15 blur-3xl" />
        <motion.div variants={stagger} initial="hidden" animate="show" className="relative mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-16 md:grid-cols-[1.15fr_.85fr] md:pt-24">
          <div>
            <motion.p variants={fadeUp} className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1 text-sm text-ink-muted">
              <span className="size-1.5 rounded-full bg-[var(--holiday-accent)]" />{t.hero_kicker}</motion.p>
            <motion.h1 variants={fadeUp} className="text-[clamp(2.1rem,5vw,3.6rem)] font-semibold leading-[1.05] text-ink">{t.hero_title}</motion.h1>
            <motion.p variants={fadeUp} className="mt-6 max-w-xl text-lg leading-relaxed text-ink-muted">{t.hero_text}</motion.p>
            <motion.div variants={fadeUp} className="mt-9 flex flex-wrap gap-3">
              <Link to="/courses" className={button({ size: "lg" })}>{t.hero_cta}<ArrowRight className="size-4" /></Link>
              <Link to="/?s=how" className={button({ variant: "secondary", size: "lg" })}>{t.hero_cta2}</Link>
            </motion.div>
          </div>
          {/* Карточка-превью урока: показывает реальную структуру урока и начисление AP (AP-A1) */}
          <motion.div variants={fadeUp} className="self-center rounded-panel border border-line bg-white p-6 shadow-[0_30px_60px_-30px_rgba(32,37,34,.35)]">
            <div className="flex items-center justify-between text-sm"><span className="font-medium text-ink">TechLab · 3.1</span><span className="text-ink-muted">7–10 min</span></div>
            <p className="mt-2 text-lg font-semibold text-ink">{COURSES[0].modules[2].lessons[0].title[learn]}</p>
            <ol className="mt-5 space-y-2.5">
              {AP.map((a, i) => (
                <li key={a.k} className="flex items-center gap-3">
                  <span className="grid size-7 place-items-center rounded-full bg-ivory text-xs font-semibold text-ink-muted">{i + 1}</span>
                  <span className="flex-1 text-[15px] text-ink">{t[a.k]}</span>
                  <span className="rounded-full bg-sage/15 px-2.5 py-0.5 text-sm font-semibold text-sage-800">+{a.v} AP</span>
                </li>
              ))}
            </ol>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-sm"><span className="text-ink-muted">max</span><span className="font-semibold text-ink">100 AP</span></div>
          </motion.div>
        </motion.div>
        <div className="mx-auto max-w-6xl px-5 pb-16">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line md:grid-cols-4">
            {facts.map(([n, l]) => <div key={l} className="bg-ivory px-6 py-5"><dt className="text-3xl font-semibold text-ink">{n}</dt><dd className="mt-1 text-sm text-ink-muted">{l}</dd></div>)}
          </dl>
        </div>
      </section>

      {/* Курсы */}
      <section className="border-t border-line bg-paper py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-3xl font-semibold text-ink">{t.courses_title}</h2>
          <p className="mt-3 max-w-2xl text-ink-muted">{t.courses_text}</p>
          <div className="mt-10 grid gap-5 md:grid-cols-3">{COURSES.map((c) => <CourseCard key={c.id} c={c} />)}</div>
        </div>
      </section>

      {/* Структура урока */}
      <section id="how" className="scroll-mt-24 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-3xl font-semibold text-ink">{t.how_title}</h2>
          <p className="mt-3 max-w-2xl text-ink-muted">{t.how_text}</p>
          <motion.ol variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-80px" }} className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STEPS.map(({ k, icon: I }, i) => (
              <motion.li variants={fadeUp} key={k} className="rounded-card border border-line bg-white p-6">
                <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-control bg-ivory text-sage-800"><I className="size-5" /></span><span className="text-sm font-medium text-ink-muted">0{i + 1}</span></div>
                <h3 className="mt-4 text-lg font-semibold text-ink">{t[`step_${k}`]}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-muted">{t[`step_${k}_t`]}</p>
              </motion.li>
            ))}
          </motion.ol>
        </div>
      </section>

      {/* AP и достижения */}
      <section className="bg-charcoal py-20 text-ivory">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 md:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold">{t.ap_title}</h2>
            <p className="mt-4 leading-relaxed text-[#C9CEC8]">{t.ap_text}</p>
          </div>
          <div>
            <h2 className="flex items-center gap-2 text-3xl font-semibold"><Sparkles className="size-6 text-lavender-300" />{t.ach_title}</h2>
            <p className="mt-4 leading-relaxed text-[#C9CEC8]">{t.ach_text}</p>
            <div className="mt-6 flex flex-wrap gap-2">{(["SPAWN", "UNCOMMON", "EPIC", "ASCENDED", "MYTHIC"] as Rarity[]).map((r) => <RarityBadge key={r} rarity={r} className="bg-white" />)}</div>
          </div>
        </div>
      </section>

      {/* Доступ */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="rounded-panel border border-line bg-white p-8 md:flex md:items-center md:justify-between md:gap-10">
            <div><h2 className="text-2xl font-semibold text-ink">{t.access_title}</h2><p className="mt-2 max-w-2xl text-ink-muted">{t.access_text}</p></div>
            <Link to="/courses" className={button({ size: "lg", className: "mt-6 md:mt-0" })}>{t.hero_cta}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
