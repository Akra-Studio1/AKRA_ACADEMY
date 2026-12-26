// Большая награда «в руках»: крутится перетаскиванием, нажатием или стрелками; у неё есть толщина и гравировка на обороте.
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import type { RarityId } from "@/app/types";
import { Medal, MAT, shapePath } from "./Medal";
import { cn } from "@/lib/cn";
type Props = { no: number; rarity: RarityId; icon?: string; name: string; locked?: boolean; secret?: boolean; back?: string; flip: string; className?: string };
export function MedalStage({ no, rarity, icon, name, locked, secret, back, flip, className }: Props) {
  const ry = useMotionValue(0), rx = useMotionValue(0), gx = useTransform(ry, (v) => String(0.5 + Math.sin((v * Math.PI) / 180) * 1.6)), m = MAT[locked ? "locked" : rarity], st = useRef({ on: false, x: 0, y: 0, r: 0, moved: 0 });
  const settle = (to: number) => { void animate(ry, to, { type: "spring", stiffness: 90, damping: 14 }); void animate(rx, 0, { type: "spring", stiffness: 120, damping: 14 }); };
  const near = (v: number) => Math.round(v / 180) * 180;
  const down = (e: PointerEvent<HTMLElement>) => { e.currentTarget.setPointerCapture(e.pointerId); st.current = { on: true, x: e.clientX, y: e.clientY, r: ry.get(), moved: 0 }; };
  const move = (e: PointerEvent) => { const s = st.current; if (!s.on) return; const dx = e.clientX - s.x; s.moved = Math.max(s.moved, Math.abs(dx)); ry.set(s.r + dx * 0.7); rx.set(Math.max(-22, Math.min(22, (s.y - e.clientY) * 0.25))); };
  const up = () => { const s = st.current; if (!s.on) return; s.on = false; settle(s.moved < 6 ? near(s.r) + 180 : near(ry.get() + ry.getVelocity() * 0.12)); };
  const key = (e: KeyboardEvent) => { const d = e.key === "ArrowLeft" ? -180 : ["ArrowRight", "Enter", " "].includes(e.key) ? 180 : 0; if (d) { e.preventDefault(); settle(near(ry.get()) + d); } };
  return <div role="button" tabIndex={0} aria-label={`${flip}: ${name}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} className={cn("relative cursor-grab touch-pan-y select-none rounded-full [perspective:900px] active:cursor-grabbing", className)}>
    <motion.div className="relative size-full [transform-style:preserve-3d]" style={{ rotateY: ry, rotateX: rx, "--gx": gx } as never}>
      {[-6, -4, -2, 0, 2, 4].map((z) => <svg key={z} viewBox="0 0 200 200" className="absolute inset-0" style={{ transform: `translateZ(${z}px)` }} aria-hidden><path d={shapePath(no, 1.05)} fill={z % 4 ? m.rim[2] : m.edge} /></svg>)}
      <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: "translateZ(7px)" }}><Medal no={no} rarity={rarity} icon={icon} locked={locked} secret={secret} live className="size-full" /></div>
      <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: "rotateY(180deg) translateZ(8px)" }}><svg viewBox="0 0 200 200" className="size-full" aria-hidden><defs><linearGradient id="bk" x1="0" y1="0" x2="1" y2="1"><stop stopColor={m.rim[0]} /><stop offset=".5" stopColor={m.rim[1]} /><stop offset="1" stopColor={m.rim[2]} /></linearGradient></defs>
        <g transform="matrix(-1 0 0 1 200 0)"><path d={shapePath(no, 1.05)} fill={m.edge} /><path d={shapePath(no, 1.02)} fill="url(#bk)" /><path d={shapePath(no, 0.86)} fill="none" stroke={m.edge} strokeOpacity=".5" strokeWidth="1.4" /></g>
        <g fill={m.edge} textAnchor="middle" fontFamily="var(--font-display)" fontWeight="600"><path d="M84 88 100 58l16 30M89.5 78h21" fill="none" stroke={m.edge} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" /><text x="100" y="108" fontSize="11">AKRA</text><text x="100" y="127" fontSize="15">№ {no}</text>{back && <text x="100" y="142" fontSize="8.5">{back}</text>}</g></svg></div>
    </motion.div>
  </div>;
}
