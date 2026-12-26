// Один слушатель на весь сайт: параллакс сцены (--px, --py) и карточки .fx (наклон и свет под курсором).
// Телефон и «уменьшить движение» — без наклона: значения остаются нулевыми.
import { useEffect } from "react";
import { prefersReducedMotion } from "@/shared/motion/reduced";
export function usePointer() {
  useEffect(() => {
    if (prefersReducedMotion() || !matchMedia("(hover: hover)").matches) return;
    const root = document.documentElement; let tx = 0, ty = 0, x = 0, y = 0, raf = 0, last: HTMLElement | null = null;
    const step = () => { x += (tx - x) * 0.08; y += (ty - y) * 0.08; root.style.setProperty("--px", x.toFixed(3)); root.style.setProperty("--py", y.toFixed(3)); raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.004 ? requestAnimationFrame(step) : 0; };
    const reset = (el: HTMLElement) => { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); };
    const move = (e: PointerEvent) => {
      tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; if (!raf) raf = requestAnimationFrame(step);
      const el = (e.target as HTMLElement).closest?.<HTMLElement>(".fx") ?? null; if (last && last !== el) reset(last); last = el; if (!el) return;
      const r = el.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height, k = Math.min(1, 340 / r.width);
      el.style.setProperty("--mx", `${u * 100}%`); el.style.setProperty("--my", `${v * 100}%`); el.style.setProperty("--ry", `${(u - 0.5) * 9 * k}deg`); el.style.setProperty("--rx", `${(0.5 - v) * 7 * k}deg`);
    };
    addEventListener("pointermove", move, { passive: true }); return () => { removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, []);
}
