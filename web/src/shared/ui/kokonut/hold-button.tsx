/**
 * Kokonut UI — Hold Button (MIT, https://github.com/kokonut-labs/kokonutui, автор @dorianbaffier).
 * «Удерживайте для подтверждения»: защита от случайного необратимого нажатия. Сокращено и перекрашено в токены AKRA.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, useMotionValue, useTransform, type AnimationPlaybackControls } from "motion/react";
import { cn } from "@/lib/cn";

export function HoldButton({ children, holding, onHold, tone = "ok", ms = 900, disabled, className }: { children: ReactNode; holding: string; onHold: () => void; tone?: "ok" | "bad"; ms?: number; disabled?: boolean; className?: string }) {
  const p = useMotionValue(0), clipPath = useTransform(p, (v) => `inset(0 ${(1 - v) * 100}% 0 0)`), a = useRef<AnimationPlaybackControls | null>(null), [on, setOn] = useState(false);
  const held = useRef(false), done = useRef(onHold); done.current = onHold;      // состояние нажатия — в ref: отпускание может прийти раньше перерисовки
  const set = (v: boolean) => { held.current = v; setOn(v); };
  useEffect(() => () => a.current?.stop(), []);
  const start = () => { if (disabled || held.current) return; set(true); a.current?.stop(); a.current = animate(p, 1, { duration: ((1 - p.get()) * ms) / 1000, ease: "linear", onComplete: () => { if (!held.current) return; set(false); p.set(0); done.current(); } }); };
  const stop = () => { if (!held.current) return; set(false); a.current?.stop(); a.current = animate(p, 0, { duration: 0.25 }); };
  return (
    <button type="button" disabled={disabled} onPointerDown={(e) => { if (e.button === 0) { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); start(); } }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onBlur={stop}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) start(); } }} onKeyUp={stop}
      className={cn("relative inline-flex h-10 touch-none select-none items-center justify-center overflow-hidden rounded-control border px-4 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50", tone === "ok" ? "border-sage-700/40 bg-sage/15 text-sage-800" : "border-error-700/40 bg-error-700/8 text-error-700", className)}>
      <motion.span aria-hidden className="absolute inset-0 bg-current/20" style={{ clipPath }} />{/* обе надписи занимают одно место: ширина не меняется, и палец не «соскальзывает» с кнопки */}
      <span className="relative grid place-items-center [&>span]:[grid-area:1/1]"><span className={on ? "invisible" : ""}>{children}</span><span aria-hidden={!on} className={on ? "" : "invisible"}>{holding}</span></span>
    </button>
  );
}
