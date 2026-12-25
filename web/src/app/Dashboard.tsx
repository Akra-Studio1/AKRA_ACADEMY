import { Link } from "react-router";
import { motion } from "motion/react";
import { ArrowRight, Award, Check, Flame, Play, Sparkles } from "lucide-react";
import { useApp } from "@/i18n/app";
import { useRpc } from "@/lib/api";
import { almatyHour, clock, date } from "@/lib/format";
import { button } from "@/shared/ui/Button";
import { Bar, Card, Load, Skeleton } from "@/shared/ui/kit";
import { AchIcon } from "@/shared/ui/AchIcon";
import { fadeUp, stagger } from "@/shared/motion/presets";
import { cn } from "@/lib/cn";
import { CourseTile } from "./Courses";
import type { Dashboard as D } from "./types";

const dayNo = (iso: string) => Math.floor(new Date(iso + "T00:00:00Z").getTime() / 864e5);
export default function Dashboard() {
  const { a, ui, msg, pl } = useApp(), q = useRpc<D>("my_dashboard");
  const h = almatyHour(), hello = h < 5 ? a.night : h < 12 ? a.morning : h < 18 ? a.day : a.evening;
  return (
    <Load q={q} retry={a.retry} message={msg} skeleton={<div className="space-y-5"><Skeleton className="h-16 w-2/3" /><div className="grid gap-5 lg:grid-cols-3"><Skeleton className="h-56 rounded-panel lg:col-span-2" /><Skeleton className="h-56 rounded-panel" /></div><Skeleton className="h-64 rounded-card" /></div>}>{(d) => {
      const today = d.week.at(-1)!.on, mine = d.courses.filter((c) => c.state), others = d.courses.filter((c) => !c.state), next = mine.find((c) => c.open && c.next)?.next ?? null, total = mine.reduce((s, c) => ({ done: s.done + c.done, all: s.all + c.total }), { done: 0, all: 0 });
      const resume = d.last_lesson && d.last_lesson.watched < d.last_lesson.duration - 5 && mine.some((c) => c.open && c.id === d.last_lesson!.course) ? d.last_lesson : null, go = resume ?? next;
      const streakOff = d.discounts.some((x) => x.kind === "streak_50");
      return (
        <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-5">
          <motion.header variants={fadeUp} className="pb-2"><h1 className="text-[26px] font-semibold leading-tight text-ink sm:text-[34px]">{hello}{d.name && `, ${d.name}`}</h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-muted">{(today && a.milestone[d.streak]) || a.quotes[dayNo(d.today) % a.quotes.length]}</p></motion.header>

          <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
            <motion.section variants={fadeUp} className="relative flex min-h-56 flex-col overflow-hidden rounded-panel bg-charcoal p-6 text-ivory sm:p-8">
              <div aria-hidden className="absolute -right-16 -top-24 size-72 rounded-full bg-sage/20 blur-3xl" />
              {go ? <><p className="relative text-sm font-medium text-[#B9C1BA]">{resume ? a.last_lesson : a.next_lesson} · {d.courses.find((c) => c.id === go.course)?.name} {go.n}</p>
                <h2 className="relative mt-2 max-w-lg text-2xl font-semibold leading-snug sm:text-[28px]">{go.title}</h2>
                <div className="relative mt-auto pt-8">{resume && <div className="mb-5 flex items-center gap-3 text-sm text-[#B9C1BA]"><Bar value={(resume.position / resume.duration) * 100} tone="bg-sage" className="flex-1 bg-white/12" label={a.watched} />{clock(resume.position)} / {clock(resume.duration)}</div>}
                  <Link to={`/app/lesson/${go.id}`} className={button({ size: "lg" })}><Play className="size-4 fill-current" />{a.continue_btn}</Link></div></>
                : <><h2 className="relative max-w-lg text-2xl font-semibold leading-snug sm:text-[28px]">{mine.length ? a.continue : a.start_title}</h2><p className="relative mt-3 max-w-lg leading-relaxed text-[#C9CEC8]">{mine.length ? a.all_ready_done : a.start_text}</p>
                  <div className="relative mt-auto pt-8"><Link to={mine.length ? "/app/courses" : "/courses"} className={button({ size: "lg" })}>{mine.length ? a.courses : a.choose}<ArrowRight className="size-4" /></Link></div></>}
            </motion.section>

            <motion.div variants={fadeUp}><Card className="flex h-full flex-col rounded-panel">
              <div className="flex items-center justify-between"><h2 className="font-semibold text-ink">{a.streak}</h2><Flame className={cn("size-6", d.streak ? "fill-warning-700/25 text-warning-700" : "text-border-input")} /></div>
              <p className="mt-3 flex items-baseline gap-2"><span className="text-5xl font-semibold tabular-nums text-ink">{d.streak}</span><span className="text-ink-muted">{pl(d.streak, a.streak_days)}</span></p>
              <ol className="mt-5 grid grid-cols-7 gap-1.5">{d.week.map((x) => <li key={x.d} className="text-center"><span className={cn("mx-auto grid aspect-square max-w-9 place-items-center rounded-full border text-white", x.on ? "border-sage-700 bg-sage-700" : "border-line bg-ivory")}>{x.on && <Check className="size-4" strokeWidth={3} />}</span><span className="mt-1.5 block text-[11px] capitalize text-ink-muted">{date(x.d, ui, { weekday: "short" })}</span></li>)}</ol>
              <p className="mt-auto pt-5 text-sm leading-snug text-ink-muted">{today ? a.streak_keep : d.streak ? a.streak_risk : a.streak_start}</p>
            </Card></motion.div>
          </div>

          <motion.dl variants={fadeUp} className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-4">
            {([[a.ap_title, d.ap, d.ap_today ? `+${d.ap_today} ${a.ap_today}` : ""], [a.lessons_done, total.done, total.all ? `${a.of} ${total.all}` : ""], [a.best, d.best_streak, pl(d.best_streak, a.streak_days)], [a.achievements, d.achievements.count, `${a.of} ${d.achievements.total}`]] as const).map(([l, v, s]) => (
              <div key={l} className="bg-white p-5"><dt className="text-sm text-ink-muted">{l}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{v} <span className="text-sm font-normal text-ink-muted">{s}</span></dd></div>))}
          </motion.dl>

          {mine.length > 0 && <motion.section variants={fadeUp} className="pt-3"><h2 className="mb-4 text-xl font-semibold text-ink">{a.courses}</h2><div className="grid gap-4 md:grid-cols-2">{mine.map((c) => <CourseTile key={c.id} c={c} />)}</div></motion.section>}

          <div className="grid gap-5 lg:grid-cols-2">
            <motion.div variants={fadeUp}><Card className="h-full"><h2 className="flex items-center gap-2 font-semibold text-ink"><Award className="size-5 text-lavender-700" />{a.recent}</h2>
              {d.achievements.last.length ? <ul className="mt-4 space-y-3">{d.achievements.last.map((x) => <li key={x.id} className="flex items-center gap-3"><AchIcon icon={x.icon} rarity={x.rarity} /><span className="min-w-0 flex-1 truncate font-medium text-ink">{x.name}</span><span className="text-sm text-ink-muted">{date(x.at, ui, { day: "numeric", month: "short" })}</span></li>)}</ul> : <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">{a.recent_none}</p>}<Link to="/app/achievements" className="mt-4 inline-block text-sm font-medium text-sage-800 underline-offset-4 hover:underline">{a.see_all}</Link></Card></motion.div>
            <motion.div variants={fadeUp}><Card className="h-full"><h2 className="flex items-center gap-2 font-semibold text-ink"><Sparkles className="size-5 text-sage-800" />{a.streak_goal}</h2>
              <Bar value={streakOff ? 100 : (d.streak / d.streak_goal) * 100} className="mt-5" label={a.streak_goal} /><p className="mt-2.5 text-sm tabular-nums text-ink-muted">{streakOff ? d.streak_goal : Math.min(d.streak, d.streak_goal)} {a.of} {d.streak_goal}</p></Card></motion.div>
          </div>
          {others.length > 0 && <motion.section variants={fadeUp} className="pt-3"><h2 className="mb-4 text-xl font-semibold text-ink">{a.choose}</h2><div className="grid gap-4 md:grid-cols-3">{others.map((c) => <CourseTile key={c.id} c={c} />)}</div></motion.section>}
        </motion.div>);
    }}</Load>
  );
}
