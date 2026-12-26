import { Link } from "react-router";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BookOpenCheck, Check, Clapperboard, Lightbulb, ListChecks, MousePointerClick, PencilLine } from "lucide-react";
import { useI18n } from "@/i18n/I18n";
import { button } from "@/shared/ui/Button";
import { RarityBadge, type Rarity } from "@/shared/ui/Rarity";
import { Medal } from "@/shared/ui/Medal";
import { MedalStage } from "@/shared/ui/MedalStage";
import { CountUp } from "@/shared/ui/CountUp";
import { Landscape } from "@/scene/Landscape";
import { lookFor } from "@/scene/look";
import { useHoliday } from "@/holiday/Holiday";
import { cn } from "@/lib/cn";
import type { RarityId } from "@/app/types";
import { EASE, fadeUp, stagger } from "@/shared/motion/presets";
import { TOTAL_LESSONS, useCatalog } from "@/content/catalog";
import { CourseCard } from "./Courses";
import { plural } from "@/i18n/plural";

const STEPS = [
  { k: "hook", icon: Lightbulb }, { k: "explain", icon: BookOpenCheck }, { k: "demo", icon: Clapperboard },
  { k: "inter", icon: MousePointerClick }, { k: "practice", icon: PencilLine }, { k: "recap", icon: ListChecks },
] as const;
const AP = [{ k: "ap_video", v: 20 }, { k: "step_inter", v: 30 }, { k: "step_practice", v: 30 }, { k: "step_recap", v: 20 }] as const;

const SHOW: [number, RarityId, string][] = [[1, "spawn", "play"], [6, "uncommon", "crosshair"], [12, "epic", "brain"], [47, "ascended", "gem"], [18, "mythic", "crown"]];

/** Попробовать урок: отметьте шаги, и AP поднимется до 100. Числа — настоящие правила начисления (AP-A1). */
function TryAp({ lesson }: { lesson: string }) {
  const { t } = useI18n(), [got, setGot] = useState<number[]>([]), sum = got.reduce((s, i) => s + AP[i]!.v, 0), full = sum === 100;
  return <motion.div variants={fadeUp} className="card-face relative w-full max-w-md self-center justify-self-end overflow-hidden rounded-panel max-md:mt-48 border border-white/40 p-6 text-ink">
    <div className="flex items-start justify-between gap-4"><div><p className="text-sm text-ink-muted">TechLab · 3.1</p><p className="mt-1 font-display text-lg font-semibold leading-snug">{lesson}</p></div>
      <div className="relative grid size-[76px] shrink-0 place-items-center"><svg viewBox="0 0 76 76" className="absolute inset-0 -rotate-90" aria-hidden><circle cx="38" cy="38" r="33" fill="none" stroke="var(--color-line)" strokeWidth="6" /><motion.circle cx="38" cy="38" r="33" fill="none" stroke={full ? "#D9A441" : "var(--btn)"} strokeWidth="6" strokeLinecap="round" initial={false} animate={{ pathLength: sum / 100, opacity: sum ? 1 : 0 }} transition={{ type: "spring", stiffness: 90, damping: 18 }} /></svg><span aria-live="polite" className="text-center font-display text-xl font-semibold leading-none tabular-nums">{sum}<span className="block font-sans text-[11px] font-medium text-ink-muted">AP</span></span></div></div>
    <ol className="mt-5 space-y-2">{AP.map((x, i) => { const on = got.includes(i); return <li key={x.k}><button type="button" aria-pressed={on} onClick={() => setGot((g) => (on ? g.filter((q) => q !== i) : [...g, i]))} className={cn("flex w-full items-center gap-3 rounded-control border px-3 py-2.5 text-left transition-colors duration-200", on ? "border-transparent [background:var(--btn)] text-[var(--btn-ink)]" : "border-line bg-ground/60 hover:border-border-input")}>
      <span className={cn("grid size-7 place-items-center rounded-full font-display text-xs font-semibold", on ? "bg-white/25" : "bg-surface")}>{on ? <motion.span initial={{ scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}><Check className="size-4" strokeWidth={3} /></motion.span> : i + 1}</span><span className="flex-1 text-[15px]">{t[x.k]}</span><span className="relative text-sm font-semibold tabular-nums">+{x.v} AP<AnimatePresence>{on && <motion.i key="f" aria-hidden initial={{ opacity: 1, y: 0 }} animate={{ opacity: 0, y: -34 }} transition={{ duration: 0.8 }} className="absolute right-0 top-0 not-italic text-[#FFE3A3]">+{x.v}</motion.i>}</AnimatePresence></span></button></li>; })}</ol>
    <AnimatePresence>{full && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden"><div className="mt-4 flex items-center gap-3 rounded-control bg-charcoal p-3 text-ivory"><Medal no={4} rarity="uncommon" icon="zap" className="size-14" /><span className="text-sm leading-snug"><b className="block font-display text-base">No AFK</b>100 AP</span></div></motion.div>}</AnimatePresence>
  </motion.div>;
}

export function Home() {
  const { t, ui, learn } = useI18n(), COURSES = useCatalog(), sky = lookFor(useHoliday()?.id).sky[0];
  const facts = ([[COURSES.length, "course"], [TOTAL_LESSONS, "lesson"], [3, "language"], [3, "month"]] as const).map(([n, w]) => [n, plural(ui, n, w)] as const);
  return (
    <>
      {/* Первый экран: вершина бренда и пробный урок */}
      <section className="relative overflow-hidden text-white" style={{ background: sky }}>
        <Landscape busy peak={[0.6, 0.14]} seed={7} className="absolute inset-0" /><div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/45 via-black/10 to-transparent" />
        <motion.div variants={stagger} initial="hidden" animate="show" className="pointer-events-none relative mx-auto grid max-w-6xl gap-10 px-5 pb-24 pt-14 md:min-h-[640px] md:grid-cols-[1.15fr_.85fr] md:pb-36 md:pt-20 [&>*]:pointer-events-auto">
          <div className="self-center">
            <motion.h1 variants={fadeUp} className="text-[clamp(2.5rem,5.6vw,4.4rem)] font-semibold leading-[1.02]">{t.hero_title}</motion.h1>
            <motion.p variants={fadeUp} className="mt-6 max-w-xl text-lg leading-relaxed text-white/90">{t.hero_text}</motion.p>
            <motion.div variants={fadeUp} className="mt-9 flex flex-wrap gap-3">
              <Link to="/courses" className={button({ size: "lg" })}>{t.hero_cta}<ArrowRight className="size-4" /></Link>
              <Link to="/?s=how" className={button({ variant: "onScene", size: "lg" })}>{t.hero_cta2}</Link>
            </motion.div>
          </div>
          <TryAp lesson={COURSES[0]!.modules[2]!.lessons[0]!.title[learn]} />
        </motion.div>
      </section>
      <dl className="card-face relative z-10 mx-auto -mt-14 grid w-[calc(100%-2.5rem)] max-w-5xl grid-cols-2 gap-y-6 rounded-panel border border-line px-4 py-7 md:grid-cols-4">
        {facts.map(([n, l]) => <div key={l} className="text-center"><dt className="sr-only">{l}</dt><dd><CountUp to={n} className="font-display text-4xl font-semibold tabular-nums text-ink sm:text-5xl" /><span className="mt-1 block text-[15px] text-ink-muted">{l}</span></dd></div>)}
      </dl>

      {/* Курсы */}
      <section className="pb-20 pt-24">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-[clamp(2rem,4.5vw,3.2rem)] font-semibold leading-tight text-ink">{t.courses_title}</h2>
          <p className="mt-3 max-w-2xl text-lg text-ink-muted">{t.courses_text}</p>
          <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-80px" }} className="mt-10 grid gap-5 md:grid-cols-3">{COURSES.map((c) => <motion.div key={c.id} variants={fadeUp}><CourseCard c={c} /></motion.div>)}</motion.div>
        </div>
      </section>

      {/* Структура урока */}
      <section id="how" className="scroll-mt-24 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-[clamp(2rem,4.5vw,3.2rem)] font-semibold leading-tight text-ink">{t.how_title}</h2>
          <p className="mt-3 max-w-2xl text-lg text-ink-muted">{t.how_text}</p>
          <motion.ol variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-80px" }} className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STEPS.map(({ k, icon: I }, i) => (
              <motion.li variants={fadeUp} key={k}><div className="fx card-face h-full overflow-hidden rounded-card border border-line p-6">
                <span aria-hidden className="!absolute -right-1 -top-5 font-display text-[92px] font-bold leading-none text-ink/[.06]">{i + 1}</span><span className="grid size-12 place-items-center rounded-control [background:var(--btn)] text-[var(--btn-ink)]"><I className="size-6" /></span>
                <h3 className="mt-5 text-xl font-semibold text-ink">{t[`step_${k}`]}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-muted">{t[`step_${k}_t`]}</p>
              </div></motion.li>
            ))}
          </motion.ol>
        </div>
      </section>

      {/* Награды: их можно покрутить прямо здесь */}
      <section className="relative overflow-hidden bg-charcoal py-24 text-ivory">
        <div aria-hidden className="case-ascended absolute inset-0 opacity-60" />
        <div className="relative mx-auto max-w-6xl px-5">
          <div className="grid gap-x-12 gap-y-6 md:grid-cols-2"><div><h2 className="text-[clamp(2rem,4.5vw,3.2rem)] font-semibold leading-tight">{t.ach_title}</h2><p className="mt-4 leading-relaxed text-white/85">{t.ach_text}</p></div><div className="md:pt-3"><h3 className="text-2xl font-semibold">{t.ap_title}</h3><p className="mt-3 leading-relaxed text-white/85">{t.ap_text}</p></div></div>
          <ul className="no-bar -mx-5 mt-10 flex snap-x gap-2 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-5 md:px-0">{SHOW.map(([no, r, icon], i) => <motion.li key={no} initial={{ opacity: 0, y: 40, rotateY: 90 }} whileInView={{ opacity: 1, y: 0, rotateY: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1, duration: 0.7, ease: EASE }} className="flex w-44 shrink-0 snap-center flex-col items-center md:w-auto"><MedalStage no={no} rarity={r} icon={icon} name={r.toUpperCase()} flip={r.toUpperCase()} className="aspect-square w-full max-w-[210px]" /><RarityBadge rarity={r.toUpperCase() as Rarity} className="mt-2 bg-white" /></motion.li>)}</ul>
        </div>
      </section>

      {/* Доступ */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="card-face rounded-panel border border-line p-8 md:flex md:items-center md:justify-between md:gap-10">
            <div><h2 className="text-3xl font-semibold text-ink">{t.access_title}</h2><p className="mt-2 max-w-2xl text-ink-muted">{t.access_text}</p></div>
            <Link to="/courses" className={button({ size: "lg", className: "mt-6 md:mt-0" })}>{t.hero_cta}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
