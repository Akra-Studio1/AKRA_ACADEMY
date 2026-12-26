// Живой рельеф: линии равных высот на весь экран. Под курсором вырастает холм, при переходе между разделами по рельефу идёт волна.
// Считаем редкой сеткой и не чаще 14 раз в секунду; в скрытой вкладке и при «уменьшить движение» кадр один.
import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { prefersReducedMotion } from "@/shared/motion/reduced";
const CELL = 26, LEVELS = 9;
const hill = (x: number, y: number, t: number) => Math.sin(x * 1.7 + t * 0.21) * 0.42 + Math.sin(y * 2.3 - t * 0.17 + x * 0.8) * 0.36 + Math.sin((x + y) * 1.25 + 1.7) * 0.34 + Math.sin(Math.hypot(x - 2.1, y - 0.7) * 3.1 - t * 0.12) * 0.3;
export function Contours() {
  const ref = useRef<HTMLCanvasElement>(null), wave = useRef(-1), { pathname } = useLocation();
  useEffect(() => { wave.current = performance.now(); }, [pathname]);
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext("2d")!, still = prefersReducedMotion(), small = innerWidth < 760; let raf = 0, prev = 0, W = 0, H = 0, mx = -9, my = -9, sx = -9, sy = -9;
    const css = () => { const s = getComputedStyle(document.documentElement), v = (k: string) => s.getPropertyValue(k).trim().split(/\s+/).join(","); return { a: v("--contour"), b: v("--contour-2"), k: Number(s.getPropertyValue("--contour-alpha")) || 0.3 }; }; let c = css();
    const size = () => { const r = Math.min(devicePixelRatio, 1.5); W = innerWidth; H = innerHeight; cv.width = W * r; cv.height = H * r; g.setTransform(r, 0, 0, r, 0, 0); draw(performance.now()); };
    function draw(now: number) {
      const t = now / 1000, cols = Math.ceil(W / CELL) + 1, rows = Math.ceil(H / CELL) + 1, f = new Float32Array(cols * rows), off = scrollY * 0.0009, w = (now - wave.current) / 1000, ripple = w > 0 && w < 1.4;
      sx += (mx - sx) * 0.25; sy += (my - sy) * 0.25;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = i * CELL, y = j * CELL, d = (x - sx) ** 2 + (y - sy) ** 2; let v = hill(x / 420, y / 420 + off, t) + 0.75 * Math.exp(-d / 26000); if (ripple) { const q = Math.hypot(x - W / 2, y) - w * 1500; v += Math.exp(-(q * q) / 24000) * (1.4 - w) * 0.8; } f[j * cols + i] = v; }
      g.clearRect(0, 0, W, H);
      for (let l = 0; l < LEVELS; l++) {
        const z = -1.1 + (l / (LEVELS - 1)) * 2.4; g.beginPath();
        for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
          const a = f[j * cols + i]! - z, b = f[j * cols + i + 1]! - z, d = f[(j + 1) * cols + i]! - z, e = f[(j + 1) * cols + i + 1]! - z, m = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (e > 0 ? 2 : 0) | (d > 0 ? 1 : 0); if (m === 0 || m === 15) continue;
          const x = i * CELL, y = j * CELL, T = () => [x + (a / (a - b)) * CELL, y] as const, R = () => [x + CELL, y + (b / (b - e)) * CELL] as const, B = () => [x + (d / (d - e)) * CELL, y + CELL] as const, L = () => [x, y + (a / (a - d)) * CELL] as const;
          const s = (p: readonly [number, number], q: readonly [number, number]) => { g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); };
          if (m === 1 || m === 14) s(L(), B()); else if (m === 2 || m === 13) s(B(), R()); else if (m === 3 || m === 12) s(L(), R()); else if (m === 4 || m === 11) s(T(), R()); else if (m === 6 || m === 9) s(T(), B()); else if (m === 7 || m === 8) s(L(), T()); else { s(L(), T()); s(B(), R()); }
        }
        g.strokeStyle = `rgba(${l % 3 === 1 ? c.b : c.a},${c.k * (l % 4 === 0 ? 1 : 0.6)})`; g.lineWidth = l % 4 === 0 ? 1.3 : 0.8; g.stroke();
      }
    }
    const loop = (n: number) => { raf = requestAnimationFrame(loop); if (document.hidden || n - prev < (n - wave.current < 1500 ? 33 : small ? 110 : 70)) return; prev = n; draw(n); };
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") { if (sx < -5) { sx = e.clientX; sy = e.clientY; } mx = e.clientX; my = e.clientY; } };
    const theme = new MutationObserver(() => { c = css(); if (still) draw(performance.now()); }); theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    size(); addEventListener("resize", size); if (!still) { addEventListener("pointermove", move, { passive: true }); raf = requestAnimationFrame(loop); }
    return () => { cancelAnimationFrame(raf); theme.disconnect(); removeEventListener("resize", size); removeEventListener("pointermove", move); };
  }, []);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
