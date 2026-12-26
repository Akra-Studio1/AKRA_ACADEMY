// Маршрут курса: модули — лагеря на склоне. Наведение показывает название, нажатие открывает модуль в программе ниже.
import { useState } from "react";
import { motion } from "motion/react";
import { Check, Flag } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Spot } from "./Landscape";
import { trail } from "./terrain";
export type Camp = { n: number; title: string; state?: "done" | "here" };
export function Ascent({ spot: { w, h, peak }, camps, active, onPick, label }: { spot: Spot; camps: Camp[]; active?: number | null; onPick: (n: number) => void; label: string }) {
  const [hov, setHov] = useState<number | null>(null), wide = w > 760, pts = trail(camps.length, peak, wide ? [w * 0.6, h * 0.93] : [w * 0.12, h * 0.95], wide ? Math.min(46, w * 0.035) : w * 0.1), d = "M" + [...pts, peak].map((p) => p.map(Math.round).join(" ")).join("L"), reached = camps.reduce((m, c, i) => (c.state ? i : m), -1), k = reached < 0 ? 0 : (reached + 0.5) / (camps.length + 1);
  const show = hov ?? active ?? null, at = show == null ? -1 : camps.findIndex((c) => c.n === show), tip = pts[at];
  return <div role="group" aria-label={label} className="par pointer-events-none absolute inset-0 z-[8]" style={{ "--d": 4 } as React.CSSProperties}>
    <svg width={w} height={h} className="pointer-events-none absolute inset-0"><motion.path d={d} fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="1 7" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }} />{k > 0 && <motion.path d={d} fill="none" stroke="#FFE3A3" strokeWidth="3" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: k }} transition={{ duration: 1.4, ease: "easeOut" }} />}</svg>
    {camps.map((c, i) => { const p = pts[i]!, on = show === c.n; return <motion.button key={c.n} type="button" aria-label={`${c.n}. ${c.title}`} onClick={() => onPick(c.n)} onPointerEnter={() => setHov(c.n)} onPointerLeave={() => setHov(null)} onFocus={() => setHov(c.n)} onBlur={() => setHov(null)}
      initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25 + i * 0.07, type: "spring", stiffness: 380, damping: 20 }} style={{ left: p[0] - 20, top: p[1] - 20 }} className="pointer-events-auto absolute grid size-10 place-items-center rounded-full outline-offset-0">
      <span className={cn("grid place-items-center rounded-full border-2 font-display text-xs font-semibold tabular-nums transition-all duration-200", on ? "size-9 border-white bg-white text-[#1D2622] shadow-[0_0_0_6px_rgb(255_255_255/.25)]" : c.state === "done" ? "size-7 border-[#FFE3A3] bg-[#FFE3A3] text-[#1D2622]" : "size-7 border-white/80 bg-[#1D2622]/75 text-white")}>{c.state === "done" && !on ? <Check className="size-3.5" strokeWidth={3.5} /> : c.n}</span></motion.button>; })}
    <span className="pointer-events-none absolute text-white" style={{ left: peak[0] - 3, top: peak[1] - 26 }}><Flag className="size-6 fill-[var(--holiday-accent)] stroke-white" strokeWidth={1.6} /></span>
    {tip && <motion.div key={show} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }} className="pointer-events-none absolute z-10 w-max max-w-[230px] rounded-control bg-white px-3 py-2 text-sm font-medium leading-snug text-[#1D2622] shadow-xl" style={{ left: Math.max(12, Math.min(w - 242, tip[0] - 115)), bottom: h - tip[1] + 28 }}>{camps[at]!.title}</motion.div>}
  </div>;
}
/** Свёрнутый маршрут: где ученик сейчас на пути к вершине. Одна точка, без кнопок. */
export function Climb({ spot: { w, h, peak }, percent }: { spot: Spot; percent: number }) {
  const pts = trail(7, peak, [w * 0.34, h * 0.96], w * 0.045), d = "M" + [...pts, peak].map((p) => p.map(Math.round).join(" ")).join("L"), v = Math.max(0.02, percent / 100);
  return <svg width={w} height={h} className="par pointer-events-none absolute inset-0" style={{ "--d": 4 } as React.CSSProperties}><path d={d} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2" strokeDasharray="1 6" strokeLinecap="round" /><motion.path d={d} fill="none" stroke="#FFE3A3" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: v }} transition={{ duration: 1.6, ease: "easeOut" }} />
    <g style={{ offsetPath: `path("${d}")`, offsetDistance: `${v * 100}%`, offsetRotate: "0deg" } as React.CSSProperties}><circle r="13" fill="#FFE3A3" opacity=".3" className="twinkle" /><circle r="6.5" fill="#FFE3A3" stroke="#1D2622" strokeWidth="2.5" /></g></svg>;
}
