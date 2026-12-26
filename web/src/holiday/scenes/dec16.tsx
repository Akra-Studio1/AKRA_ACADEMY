// 16 декабря: небо Казахстана. Солнце с 32 лучами, парящий беркут, облака и золотой орнамент «қошқар мүйіз». По мотивам флага, но не копия флага.
import { useState } from "react";
import { motion } from "motion/react";
import { Particles, type Flow } from "@/scene/Particles";
import { Clouds } from "@/scene/Landscape";
import { burst } from "@/scene/fx";
import { useHol } from "@/i18n/holiday";
import type { BackProps, DecoProps } from "./index";
import { Fig, useBlankTap, v } from "./kit";
const C = ["#FFCF33", "#FFE58A", "#00A3C4", "#FFFFFF"], F: Flow = { n: 22, colors: ["#FFD64A", "#FFFFFF"], kinds: ["star", "dot"], size: [3, 9], vy: [-14, -4], sway: 10, alpha: [0.4, 0.9] };
const HORN = "M0 40V22C0 6-19 3-19 17c0 9 11 9 11 2M0 22C0 6 19 3 19 17c0 9-11 9-11 2M0 40c-9 0-13 5-13 9M0 40c9 0 13 5 13 9";
/** Полоса орнамента: рисуется слева направо. */
const Band = ({ n, className }: { n: number; className?: string }) => <svg viewBox={`0 0 ${n * 48} 56`} className={className} fill="none" strokeLinecap="round" strokeWidth="3.2">{Array.from({ length: n }, (_, i) => <g key={i} transform={`translate(${i * 48 + 24} 2)`}><motion.path d={HORN} stroke={i % 2 ? "#00A3C4" : "#E0A800"} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, delay: i * 0.05 }} /></g>)}</svg>;
/** Беркут: размах крыльев, вид снизу. */
export const Eagle = ({ c = "#FFCF33", c2 = "#D89B00" }: { c?: string; c2?: string }) => <><path d="M100 34c-6-8-16-12-26-12C52 22 28 14 4 0c4 10 10 17 18 22-6 0-10 0-14-2 6 9 14 14 24 16-5 2-9 2-13 2 9 7 19 10 30 9-3 3-6 4-9 5 12 4 24 2 34-3 6-3 12-2 14 3l-5 24 9-5 8 9 8-9 9 5-5-24c2-5 8-6 14-3 10 5 22 7 34 3-3-1-6-2-9-5 11 1 21-2 30-9-4 0-8 0-13-2 10-2 18-7 24-16-4 2-8 2-14 2 8-5 14-12 18-22-24 14-48 22-70 22-10 0-20 4-26 12Z" fill={c} /><path d="M100 34c-6-8-16-12-26-12C52 22 28 14 4 0c22 22 46 30 70 32 12 1 20 6 26 14 6-8 14-13 26-14 24-2 48-10 70-32-24 14-48 22-70 22-10 0-20 4-26 12Z" fill={c2} opacity=".55" /><path d="M95 26c0-6 2-10 5-12 3 2 5 6 5 12l-5 8Z" fill={c} /></>;
export const Back = ({ calm }: BackProps) => <><div className="absolute -right-[16vw] -top-[20vw] size-[60vw]"><svg viewBox="0 0 400 400" className="medal-rays size-full" style={{ transformOrigin: "50% 50%" }}>{Array.from({ length: 32 }, (_, i) => <path key={i} d="M196 120 200 8l4 112Z" transform={`rotate(${i * 11.25} 200 200)`} fill="#FFCF33" opacity=".55" />)}<circle cx="200" cy="200" r="72" fill="#FFDF70" opacity=".6" /></svg></div>
  <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice"><Clouds w={1440} h={900} k={0.62} /></svg><Band n={34} className="absolute inset-x-0 bottom-0 w-full min-w-[900px] opacity-40" />{!calm && <Particles f={F} />}</>;
export function Deco({ w, h, peak, busy }: DecoProps) {
  const t = useHol(), [n, setN] = useState(0), small = w < 700, s = busy ? 134 : Math.min(250, h * 0.5), sx = busy ? (small ? 14 : w * 0.79) : small ? w - s * 0.8 : peak[0] - s * 0.5 - w * 0.17, sy = busy ? (small ? h * 0.48 : 4) : small ? h * 0.04 : h * 0.05, e = s * 1.12, ex = busy && !small ? w * 0.47 : sx + s / 2 - e / 2, ey = busy && !small ? 10 : sy + s * 0.6;
  return <><svg aria-hidden width={w} height={h} className="pointer-events-none absolute inset-0 overflow-hidden"><Clouds w={w} h={h} k={busy ? 0.16 : 0.45} /></svg>
    <Fig x={sx} y={sy} w={s} h={s} d={-9} label={t.sun} on={() => { setN((q) => q + 1); burst(innerWidth * 0.5, innerHeight * 0.32, { n: 90, colors: C, kinds: ["star", "rect"], power: 620, g: 260, size: 11, life: 2.6 }); }}><g transform={`scale(${s / 200})`}><motion.g key={n} initial={{ scale: 0.4, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 60, damping: 11 }} style={{ transformOrigin: "100px 100px" }}><g className="medal-rays" style={v({ transformOrigin: "100px 100px" })}>{Array.from({ length: 32 }, (_, i) => <path key={i} d="M97 50c0-12 1-26 3-40 2 14 3 28 3 40Z" transform={`rotate(${i * 11.25} 100 100)`} fill="#FFD64A" />)}</g><circle cx="100" cy="100" r="44" fill="#FFE27A" /><circle cx="100" cy="100" r="37" fill="#FFCF33" /></motion.g></g></Fig>
    <motion.div className="pointer-events-none absolute z-[4]" style={{ left: ex, top: ey, width: e }} initial={{ x: -w * 0.5, y: 90, rotate: 10, opacity: 0 }} animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }} transition={{ duration: 2.4, ease: [0.2, 0.7, 0.2, 1], delay: 0.3 }}><svg aria-hidden viewBox="0 0 200 86" className="bob w-full overflow-visible" style={{ filter: "drop-shadow(0 10px 12px rgb(3 50 70 / .35))" }}><Eagle /></svg></motion.div>
    {!small && <Band n={Math.round(w / 60)} className="pointer-events-none absolute inset-x-0 bottom-0 w-full opacity-90" />}</>;
}
export function Toy() { useBlankTap((x, y) => burst(x, y, { n: 20, colors: C, kinds: ["star", "petal"], power: 240, up: 120, g: 160, size: 11, life: 1.8 })); return null; }
