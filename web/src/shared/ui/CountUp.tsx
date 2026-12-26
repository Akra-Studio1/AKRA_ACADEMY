// Число, которое добегает до значения, когда его видно. Для чтения с экрана — сразу итог.
import { useEffect, useRef } from "react";
import { animate, useInView } from "motion/react";
import { prefersReducedMotion } from "@/shared/motion/reduced";
export function CountUp({ to, className }: { to: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null), seen = useInView(ref, { once: true }), was = useRef(0);
  useEffect(() => { const el = ref.current; if (!el || !seen) return; if (prefersReducedMotion()) { el.textContent = String(to); return; } const c = animate(was.current, to, { duration: Math.min(1.4, 0.4 + Math.abs(to - was.current) / 120), ease: "easeOut", onUpdate: (v) => { el.textContent = String(Math.round(v)); } }); was.current = to; return () => c.stop(); }, [to, seen]);
  return <><span ref={ref} aria-hidden className={className}>0</span><span className="sr-only">{to}</span></>;
}
