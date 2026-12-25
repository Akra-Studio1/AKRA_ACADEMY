// Новые достижения: показываем по одному. Anime.js — только для награды (DS-A2), при «уменьшить движение» карточка просто появляется.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "@/i18n/app";
import { AchIcon } from "@/shared/ui/AchIcon";
import { RarityBadge, type Rarity } from "@/shared/ui/Rarity";
import { prefersReducedMotion } from "@/shared/motion/reduced";
import { t as tr } from "@/shared/motion/presets";
import type { NewAch } from "../types";
const Ctx = createContext<(l: NewAch[]) => void>(() => {});
export const useRewards = () => useContext(Ctx);
export function RewardsProvider({ children }: { children: ReactNode }) {
  const [q, setQ] = useState<NewAch[]>([]), push = useCallback((l: NewAch[]) => { if (l.length) setQ((o) => [...o, ...l.filter((x) => !o.some((y) => y.id === x.id))]); }, []), x = q[0];
  useEffect(() => { if (!x) return; const id = setTimeout(() => setQ((o) => o.slice(1)), 4200); return () => clearTimeout(id); }, [x]);
  return <Ctx.Provider value={push}>{children}<div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-4 z-[70] flex justify-center lg:inset-x-auto lg:right-6 lg:top-6"><AnimatePresence mode="wait">{x && <Pop key={x.id} x={x} onClose={() => setQ((o) => o.slice(1))} />}</AnimatePresence></div></Ctx.Provider>;
}
function Pop({ x, onClose }: { x: NewAch; onClose: () => void }) {
  const { a } = useApp(), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || prefersReducedMotion()) return;
    void import("animejs").then(({ animate, stagger, createTimeline }) => { const tl = createTimeline(); tl.add(el.querySelector(".rw-icon")!, { scale: [0.4, 1.12, 1], rotate: [-18, 6, 0], duration: 620, ease: "outBack" }); animate(el.querySelectorAll(".rw-dot"), { translateX: (_: unknown, i = 0) => Math.cos((i / 10) * Math.PI * 2) * 38, translateY: (_: unknown, i = 0) => Math.sin((i / 10) * Math.PI * 2) * 38, scale: [0, 1, 0], opacity: [1, 1, 0], delay: stagger(18, { start: 220 }), duration: 760, ease: "outQuad" }); });
  }, []);
  return <motion.div ref={ref} role="status" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0, transition: tr.slow }} exit={{ opacity: 0, y: -10, transition: tr.fast }} onClick={onClose} className="pointer-events-auto flex w-full max-w-sm cursor-pointer items-center gap-4 rounded-card border border-line bg-white p-4 pr-5 shadow-[0_18px_50px_-18px_rgba(32,37,34,.45)]">
    <span className="relative"><span className="rw-icon block"><AchIcon icon={x.icon} rarity={x.rarity} size="lg" /></span>{Array.from({ length: 10 }, (_, i) => <i key={i} aria-hidden className={`rw-dot absolute left-1/2 top-1/2 -ml-1 -mt-1 size-2 rounded-full opacity-0 ${i % 2 ? "bg-lavender" : "bg-sage"}`} />)}</span>
    <span className="min-w-0 flex-1"><span className="block text-[13px] text-ink-muted">{a.l_new_ach}</span><span className="block truncate text-[17px] font-semibold text-ink">{x.name}</span><span className="mt-1 flex items-center gap-2"><RarityBadge rarity={x.rarity.toUpperCase() as Rarity} />{x.ap > 0 && <b className="text-sm font-semibold text-sage-800">+{x.ap} AP</b>}</span></span></motion.div>;
}
