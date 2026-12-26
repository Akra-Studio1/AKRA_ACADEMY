// Медленные частицы фона: снег, лепестки, листья, искры. 30 кадров в секунду, пауза в скрытой вкладке, при «уменьшить движение» — один кадр.
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/shared/motion/reduced";
import { shape, type Kind } from "./fx";
export type Flow = { n: number; colors: string[]; kinds: Kind[]; size: [number, number]; vy: [number, number]; sway?: number; spin?: number; alpha?: [number, number]; wind?: number };
export function Particles({ f }: { f: Flow }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext("2d")!, still = prefersReducedMotion(), R = (a: [number, number]) => a[0] + Math.random() * (a[1] - a[0]); let W = 0, H = 0, raf = 0, prev = 0;
    const size = () => { const r = Math.min(devicePixelRatio, 1.5); W = innerWidth; H = innerHeight; cv.width = W * r; cv.height = H * r; g.setTransform(r, 0, 0, r, 0, 0); }; size();
    const P = Array.from({ length: Math.round(f.n * Math.min(1, 0.45 + W / 2200)) }, () => { const d = Math.random(); return { x: Math.random() * W, y: Math.random() * H, s: f.size[0] + d * (f.size[1] - f.size[0]), v: f.vy[0] + d * (f.vy[1] - f.vy[0]), p: Math.random() * 7, r: Math.random() * 7, a: R(f.alpha ?? [0.5, 1]), c: f.colors[Math.floor(Math.random() * f.colors.length)]!, k: f.kinds[Math.floor(Math.random() * f.kinds.length)]! }; });
    const draw = (t: number, dt: number) => { g.clearRect(0, 0, W, H); for (const p of P) { p.y += p.v * dt; p.x += (Math.sin(t * 0.7 + p.p) * (f.sway ?? 12) + (f.wind ?? 0)) * dt; p.r += (f.spin ?? 0.4) * dt; if (p.y > H + 20) { p.y = -20; p.x = Math.random() * W; } if (p.y < -24) { p.y = H + 18; p.x = Math.random() * W; } if (p.x > W + 20) p.x = -20; if (p.x < -20) p.x = W + 20; g.save(); g.translate(p.x, p.y); g.rotate(p.r + Math.sin(t + p.p) * 0.4); g.globalAlpha = p.a; g.fillStyle = p.c; shape(g, p.k, p.s); g.restore(); } };
    const loop = (n: number) => { raf = requestAnimationFrame(loop); if (document.hidden || n - prev < 32) return; const dt = Math.min(0.06, (n - prev) / 1000); prev = n; draw(n / 1000, dt); };
    if (still) draw(0, 0); else raf = requestAnimationFrame(loop); addEventListener("resize", size); return () => { cancelAnimationFrame(raf); removeEventListener("resize", size); };
  }, [f]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
