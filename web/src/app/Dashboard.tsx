import { Link } from "react-router";
import { motion } from "motion/react";
import { ArrowRight, Award, Check, Mountain, Play, Sparkles } from "lucide-react";
import { useApp } from "@/i18n/app";
import { useRpc } from "@/lib/api";
import { almatyHour, clock, date } from "@/lib/format";
import { button } from "@/shared/ui/Button";
import { Bar, Card, Load, Skeleton } from "@/shared/ui/kit";
import { Medal } from "@/shared/ui/Medal";
import { CountUp } from "@/shared/ui/CountUp";
import { Landscape } from "@/scene/Landscape";
import { Climb } from "@/scene/Ascent";
import { COURSE_LOOK } from "@/content/catalog";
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
      const on = d.courses.find((c) => c.id === go?.course) ?? mine[0], look = COURSE_LOOK[on?.id ?? "techlab"] ?? COURSE_LOOK.techlab!;
      const streakOff = d.discounts.some((x) => x.kind === "streak_50");
      return (
        <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-5">
          <motion.header variants={fadeUp} className="pb-2"><h1 className="text-[30px] font-semibold leading-tight text-ink sm:text-[44px]">{hello}{d.name && `, ${d.name}`}</h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-muted">{(today && a.milestone[d.streak]) || a.quotes[dayNo(d.today) % a.quotes.length]}</p></motion.header>

          <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
            <motion.section variants={fadeUp} className="relative flex min-h-[340px] flex-col overflow-hidden rounded-panel p-6 text-white sm:p-9">
              <Landscape style={look.terrain} seed={look.seed} peak={[0.78, 0.22]} className="absolute inset-0">{(s) => (on ? <Climb spot={s} percent={on.percent} /> : null)}</Landscape><div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/50 via-black/15 to-transparent" />
              {go ? <><p className="relative text-[15px] font-medium text-white/85">{resume ? a.last_lesson : a.next_lesson} · {d.courses.find((c) => c.id === go.course)?.name} {go.n}</p>
                <h2 className="relative mt-2 max-w-[440px] text-[26px] font-semibold leading-tight sm:text-[36px]">{go.title}</h2>
                <div className="relative mt-auto pt-8">{resume && <div className="mb-5 flex items-center gap-3 text-sm text-white/90"><Bar value={(resume.position / resume.duration) * 100} tone="bg-[#FFE3A3]" className="max-w-xs flex-1 bg-white/25" label={a.watched} />{clock(resume.position)} / {clock(resume.duration)}</div>}
                  <Link to={`/app/lesson/${go.id}`} className={button({ size: "lg" })}><Play className="size-4 fill-current" />{a.continue_btn}</Link></div></>
                : <><h2 className="relative max-w-[440px] text-[26px] font-semibold leading-tight sm:text-[36px]">{mine.length ? a.continue : a.start_title}</h2><p className="relative mt-3 max-w-lg leading-relaxed text-white/90">{mine.length ? a.all_ready_done : a.start_text}</p>
                  <div className="relative mt-auto pt-8"><Link to={mine.length ? "/app/courses" : "/courses"} className={button({ size: "lg" })}>{mine.length ? a.courses : a.choose}<ArrowRight className="size-4" /></Link></div></>}
            </motion.section>

            <motion.div variants={fadeUp}><Card className="fx flex h-full flex-col rounded-panel">
              <div className="flex items-center justify-between"><h2 className="font-semibold text-ink">{a.streak}</h2><Fire days={d.streak} lit={today} /></div>
              <p className="mt-3 flex items-baseline gap-2"><CountUp to={d.streak} className="font-display text-6xl font-semibold tabular-nums text-ink" /><span className="text-ink-muted">{pl(d.streak, a.streak_days)}</span></p>
              <ol className="mt-5 grid grid-cols-7 gap-1.5">{d.week.map((x) => <li key={x.d} className="text-center"><span className={cn("mx-auto grid aspect-square max-w-9 place-items-center rounded-full border text-white", x.on ? "border-transparent bg-[#E8A33D] shadow-[0_0_14px_rgb(232_163_61/.6)]" : "border-line bg-ground")}>{x.on && <Check className="size-4" strokeWidth={3} />}</span><span className="mt-1.5 block text-[11px] capitalize text-ink-muted">{date(x.d, ui, { weekday: "short" })}</span></li>)}</ol>
              <p className="mt-auto pt-5 text-sm leading-snug text-ink-muted">{today ? a.streak_keep : d.streak ? a.streak_risk : a.streak_start}</p>
            </Card></motion.div>
          </div>

          <motion.dl variants={fadeUp} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            {([[a.ap_title, d.ap, d.ap_today ? `+${d.ap_today} ${a.ap_today}` : ""], [a.lessons_done, total.done, total.all ? `${a.of} ${total.all}` : ""], [a.best, d.best_streak, pl(d.best_streak, a.streak_days)], [a.achievements, d.achievements.count, `${a.of} ${d.achievements.total}`]] as const).map(([l, v, s], i) => (
              <div key={l} className={cn("fx overflow-hidden rounded-card p-5", i ? "card-face border border-line" : "bg-charcoal text-ivory")}>{!i && <Mountain aria-hidden className="!absolute -bottom-3 -right-2 size-24 text-white/10" />}<dt className={cn("text-sm", i ? "text-ink-muted" : "text-ivory/80")}>{l}</dt><dd className={cn("mt-1.5 font-display font-semibold tabular-nums", i ? "text-3xl text-ink" : "text-4xl text-[#FFE3A3]")}><CountUp to={v} /> <span className={cn("font-sans text-sm font-normal", i ? "text-ink-muted" : "text-ivory/80")}>{s}</span></dd></div>))}
          </motion.dl>

          {mine.length > 0 && <motion.section variants={fadeUp} className="pt-3"><h2 className="mb-4 text-xl font-semibold text-ink">{a.courses}</h2><div className="grid gap-4 md:grid-cols-2">{mine.map((c) => <CourseTile key={c.id} c={c} />)}</div></motion.section>}

          <div className="grid gap-5 lg:grid-cols-2">
            <motion.div variants={fadeUp}><Card className="h-full"><h2 className="flex items-center gap-2 font-semibold text-ink"><Award className="size-5 text-lavender-700" />{a.recent}</h2>
              {d.achievements.last.length ? <ul className="mt-4 space-y-3">{d.achievements.last.map((x) => <li key={x.id} className="flex items-center gap-3"><Medal icon={x.icon} rarity={x.rarity} className="size-14 shrink-0" /><span className="min-w-0 flex-1 truncate font-medium text-ink">{x.name}</span><span className="text-sm text-ink-muted">{date(x.at, ui, { day: "numeric", month: "short" })}</span></li>)}</ul> : <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">{a.recent_none}</p>}<Link to="/app/achievements" className="mt-4 inline-block text-sm font-medium text-sage-800 underline-offset-4 hover:underline">{a.see_all}</Link></Card></motion.div>
            <motion.div variants={fadeUp}><Card className="h-full"><h2 className="flex items-center gap-2 font-semibold text-ink"><Sparkles className="size-5 text-sage-800" />{a.streak_goal}</h2>
              <div role="progressbar" aria-label={a.streak_goal} aria-valuemin={0} aria-valuemax={d.streak_goal} aria-valuenow={streakOff ? d.streak_goal : Math.min(d.streak, d.streak_goal)} className="mt-5 grid grid-cols-10 gap-1.5 sm:gap-2">{Array.from({ length: Math.min(100, d.streak_goal) }, (_, i) => { const on = streakOff || i < d.streak; return <motion.i key={i} aria-hidden initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.012 }} className={cn("aspect-square w-full max-w-7 rotate-45 rounded-[28%]", on ? "bg-[#E8A33D]" : i === d.streak ? "twinkle bg-[#E8A33D]/50" : "bg-ink/10")} />; })}</div><p className="mt-5 text-sm tabular-nums text-ink-muted">{streakOff ? d.streak_goal : Math.min(d.streak, d.streak_goal)} {a.of} {d.streak_goal}</p></Card></motion.div>
          </div>
          {others.length > 0 && <motion.section variants={fadeUp} className="pt-3"><h2 className="mb-4 text-xl font-semibold text-ink">{a.choose}</h2><div className="grid gap-4 md:grid-cols-3">{others.map((c) => <CourseTile key={c.id} c={c} />)}</div></motion.section>}
        </motion.div>);
    }}</Load>
  );
}
/** Костёр серии: чем длиннее серия, тем выше пламя; сегодня ещё не занимались — тлеют угли. */
function Fire({ days, lit }: { days: number; lit: boolean }) {
  const k = days ? Math.min(1.15, 0.55 + days * 0.04) : 0.3;
  return <svg viewBox="0 0 60 64" className="size-16 -my-2" aria-hidden><ellipse cx="30" cy="57" rx="24" ry="4" fill="#000" opacity=".1" /><g stroke="#6B4A2C" strokeWidth="5" strokeLinecap="round"><path d="M14 56 44 49" /><path d="M46 56 16 49" /></g>
    <g style={{ transformOrigin: "30px 50px", transform: `scale(${k})`, opacity: days ? (lit ? 1 : 0.75) : 0.35 }}><g className="flame"><path d="M30 4c4 10 16 16 16 30a16 16 0 0 1-32 0c0-8 5-11 7-17 3 3 4 6 5 9 4-6 5-13 4-22Z" fill="#E8742F" /></g><g className="flame" style={{ animationDelay: "-.4s", animationDuration: "1.1s" }}><path d="M30 18c3 7 9 10 9 18a9 9 0 0 1-18 0c0-6 5-9 9-18Z" fill="#F6B445" /></g><path d="M30 32c2 4 5 6 5 10a5 5 0 0 1-10 0c0-4 3-6 5-10Z" fill="#FFF0B8" /></g></svg>;
}
