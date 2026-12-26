// Коллекция наград: полученные стоят на витрине, закрытые — каменные заготовки с прогрессом. Условия, AP и порядок считает сервер.
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BadgePercent, Lock, RotateCw, X } from "lucide-react";
import { useApp } from "@/i18n/app";
import { useRpc } from "@/lib/api";
import { date } from "@/lib/format";
import { Medal } from "@/shared/ui/Medal";
import { MedalStage } from "@/shared/ui/MedalStage";
import { Bar, Load } from "@/shared/ui/kit";
import { RarityBadge, type Rarity } from "@/shared/ui/Rarity";
import { Landscape } from "@/scene/Landscape";
import { fadeUp, stagger, t as tr } from "@/shared/motion/presets";
import { cn } from "@/lib/cn";
import type { Ach, RarityId } from "./types";
const ORDER: RarityId[] = ["spawn", "uncommon", "epic", "ascended", "mythic"], SAMPLE: Record<RarityId, [number, string]> = { spawn: [1, "play"], uncommon: [6, "crosshair"], epic: [12, "brain"], ascended: [47, "gem"], mythic: [18, "crown"] };
const pct = (x: Ach) => (x.goal ? Math.min(100, ((x.value ?? 0) / x.goal) * 100) : 0);
export default function Achievements() {
  const { a, ui, msg } = useApp(), q = useRpc<Ach[]>("my_achievements"), [r, setR] = useState<RarityId | "all">("all"), [sel, setSel] = useState<Ach | null>(null);
  return <Load q={q} retry={a.retry} message={msg}>{(all) => {
    const list = all.filter((x) => r === "all" || x.rarity === r), got = list.filter((x) => x.at).sort((x, y) => ORDER.indexOf(y.rarity) - ORDER.indexOf(x.rarity)), rest = list.filter((x) => !x.at).sort((x, y) => pct(y) - pct(x)), have = all.filter((x) => x.at).length;
    return <>
      <section className="relative mb-7 overflow-hidden rounded-panel text-white"><Landscape peak={[0.8, 0.26]} seed={31} className="absolute inset-0" /><div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/45 to-transparent" />
        <div className="pointer-events-none relative p-6 pb-14 sm:p-10 sm:pb-16"><h1 className="text-[34px] font-semibold leading-none sm:text-[52px]">{a.achievements}</h1><p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/90">{a.g_text}</p><p className="mt-6 flex items-baseline gap-2.5"><span className="font-display text-6xl font-semibold tabular-nums">{have}</span><span className="text-lg text-white/85">{a.of} {all.length}</span></p></div></section>
      {/* Фильтр по редкости: сами материалы, на каждом видно, сколько собрано */}
      <div role="tablist" aria-label={a.g_every} className="no-bar -mx-4 mb-9 flex gap-2.5 overflow-x-auto px-4 pb-3 pt-2 sm:mx-0 sm:grid sm:grid-cols-6 sm:px-0">{(["all", ...ORDER] as const).map((k) => { const l = all.filter((x) => k === "all" || x.rarity === k), n = l.filter((x) => x.at).length, on = r === k; return <button key={k} role="tab" aria-selected={on} onClick={() => setR(k)} className={cn("card-face relative flex min-w-[112px] flex-col items-center rounded-card border px-2 pb-3.5 pt-3 text-center transition-all duration-300", on ? "-translate-y-1 border-[var(--btn)]" : "border-line hover:-translate-y-0.5")}>
        {on && <motion.span layoutId="rarity" transition={tr.page} className="absolute inset-x-6 -bottom-px h-1 rounded-full [background:var(--btn)]" />}
        {k === "all" ? <span className="flex h-16 items-center"><Medal no={18} rarity="mythic" icon="crown" className="-mr-7 size-14" /><Medal no={12} rarity="epic" icon="brain" className="size-14" /></span> : <Medal no={SAMPLE[k][0]} rarity={k} icon={SAMPLE[k][1]} className="size-16" />}
        <span className="mt-1.5 text-xs font-semibold tracking-wide text-ink">{k === "all" ? a.g_all : k.toUpperCase()}</span><span className="text-[13px] tabular-nums text-ink-muted">{n} {a.of} {l.length}</span></button>; })}</div>

      <h2 className="mb-5 text-2xl font-semibold text-ink">{a.g_open_t}</h2>
      {got.length ? <motion.ul key={"g" + r} variants={stagger} initial="hidden" animate="show" className="mb-12 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">{got.map((x) => <motion.li key={x.no} variants={fadeUp}><button onClick={() => setSel(x)} className="group flex w-full flex-col items-center rounded-card p-2 text-center"><motion.span layoutId={`md${x.no}`} className="block w-full max-w-[180px] transition-transform duration-300 group-hover:-translate-y-1.5 group-hover:scale-105"><Medal no={x.no} rarity={x.rarity} icon={x.icon} live={x.rarity === "mythic"} className="w-full" /></motion.span><span className="plinth" /><span className="mt-3 font-display font-semibold leading-snug text-ink">{x.name}</span><span className="mt-0.5 text-[13px] text-ink-muted">{date(x.at, ui, { day: "numeric", month: "short", year: "numeric" })}</span></button></motion.li>)}</motion.ul>
        : <p className="mb-12 rounded-card border border-dashed border-border-input/70 px-6 py-8 text-center text-ink-muted">{a.g_first}</p>}

      <h2 className="mb-5 text-2xl font-semibold text-ink">{a.g_closed_t}</h2>
      {rest.length ? <motion.ul key={"r" + r} variants={stagger} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rest.map((x) => <motion.li key={x.no} variants={fadeUp}><button onClick={() => setSel(x)} className="fx card-face flex h-full w-full items-center gap-4 rounded-card border border-line p-4 text-left"><motion.span layoutId={`md${x.no}`} className="block w-[84px] shrink-0"><Medal no={x.no} rarity={x.rarity} icon={x.icon} locked secret={x.secret} className="w-full" /></motion.span>
        <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 font-display font-semibold leading-snug text-ink">{x.secret ? a.g_secret : x.name}{x.for_discount && <BadgePercent className="size-4 shrink-0 text-lavender-700" aria-label={a.g_set} />}</span><span className="mt-1 line-clamp-2 block text-sm leading-snug text-ink-muted">{x.secret ? a.g_secret_t : x.text}</span>
          {!!x.goal && !x.secret && <span className="mt-2.5 flex items-center gap-2.5"><Bar value={pct(x)} className="h-1.5 flex-1" label={x.name} /><span className="text-[13px] tabular-nums text-ink-muted">{x.value ?? 0} / {x.goal}</span></span>}<span className="mt-2 block text-xs font-semibold tracking-wide text-ink-muted">{x.rarity.toUpperCase()}</span></span></button></motion.li>)}</motion.ul>
        : <p className="rounded-card border border-dashed border-border-input/70 px-6 py-8 text-center text-ink-muted">{a.g_full}</p>}
      <AnimatePresence>{sel && <Detail key={sel.no} x={sel} onClose={() => setSel(null)} />}</AnimatePresence>
    </>;
  }}</Load>;
}
function Detail({ x, onClose }: { x: Ach; onClose: () => void }) {
  const { a, ui } = useApp(), name = x.secret ? a.g_secret : x.name!, lock = !x.at;
  return <motion.dialog ref={(d) => { if (d && !d.open) d.showModal(); }} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} aria-label={name} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={tr.base} className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-[760px] overflow-y-auto rounded-panel border border-white/15 bg-charcoal p-0 text-ivory shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm">
    <div className="grid md:grid-cols-[320px_1fr]">
      <div className={cn("relative grid place-items-center overflow-hidden px-6 pb-8 pt-10 md:py-14", `case-${lock ? "locked" : x.rarity}`)}><motion.div layoutId={`md${x.no}`} className="relative w-[230px]"><MedalStage no={x.no} rarity={x.rarity} icon={x.icon} name={name} locked={lock} secret={x.secret} back={x.at ? date(x.at, ui, { day: "2-digit", month: "2-digit", year: "numeric" }) : undefined} flip={a.g_flip} className="aspect-square w-full" /></motion.div><span className="mt-4 flex items-center gap-2 text-[13px] text-white/75"><RotateCw className="size-3.5" />{a.g_flip}</span></div>
      <div className="p-6 md:p-8"><button type="button" onClick={onClose} aria-label={a.close} className="absolute right-3 top-3 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"><X className="size-5" /></button>
        <p className="flex flex-wrap items-center gap-2.5"><RarityBadge rarity={x.rarity.toUpperCase() as Rarity} className="bg-white" /><b className="font-semibold text-[#FFE3A3]">{x.rarity === "mythic" ? a.g_material : `+${x.ap} AP`}</b></p>
        <h2 className="mt-4 text-[32px] font-semibold leading-tight">{name}</h2>
        <h3 className="mt-6 text-sm font-medium text-white/70">{a.g_how}</h3><p className="mt-1.5 text-[17px] leading-relaxed text-white/95">{x.secret ? a.g_secret_t : x.text}</p>
        {lock && x.three_courses && <p className="mt-2 text-[15px] text-white/80">{a.g_three}</p>}{x.for_discount && <p className="mt-3 flex items-center gap-2 text-[15px] text-white/80"><BadgePercent className="size-4 text-lavender-300" />{a.g_set}</p>}
        <div className="mt-7 border-t border-white/15 pt-5">{x.at ? <p className="text-white/90">{a.g_got_at} <b className="font-semibold">{date(x.at, ui)}</b></p> : x.goal && !x.secret ? <><p className="mb-2.5 flex justify-between text-[15px] text-white/85"><span>{a.g_progress}</span><span className="tabular-nums">{x.value ?? 0} / {x.goal}</span></p><Bar value={pct(x)} tone="bg-[#FFE3A3]" className="h-3 bg-white/15" label={a.g_progress} /></> : <Lock className="size-5 text-white/60" />}</div></div>
    </div></motion.dialog>;
}
