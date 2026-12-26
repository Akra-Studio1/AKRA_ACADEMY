// Новые награды по одной. SPAWN и UNCOMMON — короткая карточка, чтобы не прерывать урок; EPIC и выше — полный экран.
// Anime.js грузится только в момент награды. При «уменьшить движение» награда просто появляется.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "@/i18n/app";
import { Medal } from "@/shared/ui/Medal";
import { MedalStage } from "@/shared/ui/MedalStage";
import { RarityBadge, type Rarity } from "@/shared/ui/Rarity";
import { Button } from "@/shared/ui/Button";
import { prefersReducedMotion } from "@/shared/motion/reduced";
import { t as tr } from "@/shared/motion/presets";
import type { NewAch } from "../types";
const Ctx = createContext<(l: NewAch[]) => void>(() => {});
export const useRewards = () => useContext(Ctx);
const BIG = new Set(["epic", "ascended", "mythic"]);
export function RewardsProvider({ children }: { children: ReactNode }) {
  const [q, setQ] = useState<NewAch[]>([]), push = useCallback((l: NewAch[]) => { if (l.length) setQ((o) => [...o, ...l.filter((x) => !o.some((y) => y.id === x.id))]); }, []), next = () => setQ((o) => o.slice(1)), [full, setFull] = useState(false), x = q[0], big = !!x && (full || BIG.has(x.rarity));
  useEffect(() => { setFull(false); }, [x]);
  useEffect(() => { if (!x || big) return; const id = setTimeout(next, 5200); return () => clearTimeout(id); }, [x, big]);
  useEffect(() => { if (big) document.querySelectorAll("video").forEach((v) => v.pause()); }, [big]);
  return <Ctx.Provider value={push}>{children}
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-4 z-[70] flex justify-center lg:inset-x-auto lg:right-6 lg:top-6"><AnimatePresence mode="wait">{x && !big && <Pop key={x.id} x={x} onClick={() => setFull(true)} />}</AnimatePresence></div>
    <AnimatePresence>{x && big && <Ceremony key={x.id} x={x} onClose={next} />}</AnimatePresence></Ctx.Provider>;
}
const sparks = (n: number, c: string) => Array.from({ length: n }, (_, i) => <i key={i} aria-hidden className={`rw-dot pointer-events-none absolute left-1/2 top-1/2 -ml-1 -mt-1 rotate-45 opacity-0 ${i % 3 ? "size-2" : "size-3"}`} style={{ background: i % 2 ? c : "#fff" }} />);
function Pop({ x, onClick }: { x: NewAch; onClick: () => void }) {
  const { a } = useApp(), ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { const el = ref.current; if (!el || prefersReducedMotion()) return; void import("animejs").then(({ animate, stagger }) => { animate(el.querySelector(".rw-icon")!, { rotateY: [-200, 0], scale: [0.3, 1.1, 1], duration: 900, ease: "outBack" }); animate(el.querySelectorAll(".rw-dot"), { translateX: (_: unknown, i = 0) => Math.cos((i / 12) * Math.PI * 2) * 58, translateY: (_: unknown, i = 0) => Math.sin((i / 12) * Math.PI * 2) * 58, scale: [0, 1, 0], opacity: [1, 1, 0], delay: stagger(16, { start: 420 }), duration: 800, ease: "outQuad" }); }); }, []);
  return <motion.button ref={ref} initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0, transition: tr.page }} exit={{ opacity: 0, y: -10, transition: tr.fast }} onClick={onClick} className="pointer-events-auto flex w-full max-w-sm items-center gap-4 rounded-card bg-charcoal p-3.5 pr-5 text-left text-ivory shadow-2xl">
    <span className="relative [perspective:500px]"><span className="rw-icon block size-[76px]"><Medal no={x.no} rarity={x.rarity} icon={x.icon} className="size-full" /></span>{sparks(12, "#FFE3A3")}</span>
    <span className="min-w-0 flex-1"><span className="block text-[13px] text-white/75">{a.l_new_ach}</span><span className="block truncate font-display text-lg font-semibold">{x.name}</span><span className="mt-1 flex items-center gap-2"><RarityBadge rarity={x.rarity.toUpperCase() as Rarity} className="bg-white" />{x.ap > 0 && <b className="text-sm font-semibold text-[#FFE3A3]">+{x.ap} AP</b>}</span></span></motion.button>;
}
/** Церемония: каменная заготовка дрожит, трескается, из вспышки выходит награда. У ASCENDED раскрываются крылья, у MYTHIC загорается сияние. */
export function Ceremony({ x, onClose }: { x: NewAch; onClose: () => void }) {
  const { a } = useApp(), ref = useRef<HTMLDivElement>(null), top = x.rarity === "mythic" || x.rarity === "ascended";
  useEffect(() => {
    const el = ref.current; if (!el) return; const $ = (s: string) => el.querySelectorAll(s), show = () => { $(".cr-stone, .cr-flash").forEach((n) => ((n as HTMLElement).style.display = "none")); $(".cr-in").forEach((n) => ((n as HTMLElement).style.opacity = "1")); };
    (el.querySelector("button.cr-btn") as HTMLElement | null)?.focus(); if (prefersReducedMotion()) { show(); return; }
    let stop = () => {}; void import("animejs").then(({ createTimeline, stagger }) => {
      const tl = createTimeline({ onComplete: show }), T = top ? 1300 : 800;
      tl.add($(".cr-stone"), { opacity: [0, 1], scale: [0.7, 1], duration: 350, ease: "outQuad" }, 0).add($(".cr-stone"), { rotate: [0, -3, 4, -5, 5, -7, 7, 0], translateX: [0, 3, -4, 5, -6, 6, 0], duration: T, ease: "inQuad" }, 300)
        .add($(".cr-crack"), { strokeDashoffset: [120, 0], opacity: [0, 1], delay: stagger(70), duration: T * 0.7, ease: "inQuad" }, 420).add($(".cr-flash"), { scale: [0.1, 5], opacity: [0, 1, 0], duration: 760, ease: "outQuad" }, 260 + T).add($(".cr-stone"), { opacity: 0, duration: 60 }, 420 + T)
        .add($(".cr-medal"), { opacity: [0, 1], scale: [0.35, 1.12, 1], rotateY: [top ? -1080 : -540, 0], duration: top ? 1700 : 1150, ease: "outQuart" }, 420 + T).add($(".cr-rays"), { opacity: [0, 1], scale: [0.4, 1], duration: 1100, ease: "outQuad" }, 560 + T)
        .add($(".rw-dot"), { translateX: (_: unknown, i = 0) => Math.cos(i * 2.4) * (110 + (i % 5) * 42), translateY: (_: unknown, i = 0) => Math.sin(i * 2.4) * (110 + (i % 5) * 42) + 30, rotate: (_: unknown, i = 0) => 45 + i * 40, scale: [0, 1.2, 0], opacity: [1, 1, 0], delay: stagger(9), duration: 1500, ease: "outQuad" }, 460 + T).add($(".cr-txt"), { opacity: [0, 1], translateY: [22, 0], delay: stagger(110), duration: 520, ease: "outQuad" }, 1050 + T);
      stop = () => tl.pause();
    }); return () => stop();
  }, [top]);
  return <motion.div role="dialog" aria-modal="true" aria-label={x.name ?? a.l_new_ach} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className={`fixed inset-0 z-[90] overflow-y-auto overflow-x-hidden bg-charcoal text-ivory case-${x.rarity}`} onKeyDown={(e) => e.key === "Escape" && onClose()}>
    {x.rarity === "mythic" && <div aria-hidden className="aurora cr-in cr-rays absolute inset-0 opacity-0" />}
    <div ref={ref} className="relative mx-auto flex min-h-full max-w-lg flex-col items-center justify-center px-6 py-10 text-center">
      <div className="relative size-[min(300px,72vw)] [perspective:1000px]">
        <svg aria-hidden viewBox="0 0 400 400" className="cr-in cr-rays absolute -inset-[45%] opacity-0"><radialGradient id="cr-ray" gradientUnits="userSpaceOnUse" cx="200" cy="200" r="200"><stop offset=".25" stopColor="#FFE3A3" stopOpacity=".45" /><stop offset="1" stopColor="#FFE3A3" stopOpacity="0" /></radialGradient><g className="medal-rays" style={{ transformOrigin: "200px 200px" }}>{Array.from({ length: top ? 18 : 12 }, (_, i) => <path key={i} d="M200 200 186 0h28Z" transform={`rotate(${(i * 360) / (top ? 18 : 12)} 200 200)`} fill="url(#cr-ray)" opacity={i % 2 ? 0.5 : 1} />)}</g></svg>
        <div className="cr-stone absolute inset-0"><Medal no={x.no} rarity={x.rarity} icon={x.icon} locked className="size-full" /><svg viewBox="0 0 200 200" className="absolute inset-0" aria-hidden fill="none" stroke="#FFF3CF" strokeWidth="2.4" strokeLinecap="round">{["M100 100 88 74 96 58 82 38", "M100 100 128 92 138 104 164 96", "M100 100 108 128 98 142 112 166", "M100 100 74 112 60 104 38 122", "M100 100 122 72 118 56 134 44"].map((d) => <path key={d} className="cr-crack" d={d} strokeDasharray="120" strokeDashoffset="120" />)}</svg></div>
        <div className="cr-flash absolute inset-[35%] rounded-full bg-white opacity-0 blur-md" />
        <div className="cr-in cr-medal absolute inset-0 opacity-0"><MedalStage no={x.no} rarity={x.rarity} icon={x.icon} name={x.name ?? ""} flip={a.g_flip} className="size-full" /></div>{sparks(26, "#FFE3A3")}</div>
      <p className="cr-in cr-txt mt-8 text-white/80 opacity-0">{a.g_up}</p><h2 className="cr-in cr-txt mt-1.5 text-[clamp(2rem,8vw,3.2rem)] font-semibold leading-tight opacity-0">{x.name}</h2>
      <p className="cr-in cr-txt mt-4 flex items-center gap-3 opacity-0"><RarityBadge rarity={x.rarity.toUpperCase() as Rarity} className="bg-white" />{x.ap > 0 && <b className="text-lg font-semibold text-[#FFE3A3]">+{x.ap} AP</b>}</p>
      <div className="cr-in cr-txt mt-9 opacity-0"><Button size="lg" className="cr-btn" onClick={onClose}>{a.g_take}</Button></div>
    </div></motion.div>;
}
