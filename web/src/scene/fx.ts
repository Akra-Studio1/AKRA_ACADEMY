// Разовые эффекты поверх страницы: конфетти, салют, золотая пыль, лепестки. Холст создаётся при первом вызове и сам себя убирает.
import { prefersReducedMotion } from "@/shared/motion/reduced";
type Bit = { x: number; y: number; vx: number; vy: number; g: number; r: number; vr: number; s: number; c: string; life: number; age: number; k: Kind };
export type Kind = "rect" | "dot" | "petal" | "heart" | "star" | "coin";
let cv: HTMLCanvasElement | null = null, bits: Bit[] = [], raf = 0, prev = 0;
export function shape(g: CanvasRenderingContext2D, k: Kind, s: number) {
  g.beginPath();
  if (k === "rect") g.rect(-s / 2, -s / 3, s, s / 1.6);
  else if (k === "dot") g.arc(0, 0, s / 2, 0, 7);
  else if (k === "petal") { g.moveTo(0, s * 0.6); g.bezierCurveTo(-s * 0.7, s * 0.1, -s * 0.4, -s * 0.6, 0, -s * 0.5); g.bezierCurveTo(s * 0.4, -s * 0.6, s * 0.7, s * 0.1, 0, s * 0.6); }
  else if (k === "heart") { g.moveTo(0, s * 0.45); g.bezierCurveTo(-s * 0.9, -s * 0.15, -s * 0.4, -s * 0.75, 0, -s * 0.3); g.bezierCurveTo(s * 0.4, -s * 0.75, s * 0.9, -s * 0.15, 0, s * 0.45); }
  else if (k === "star") { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? s * 0.17 : s * 0.6; g[i ? "lineTo" : "moveTo"](Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); }
  else g.ellipse(0, 0, s * 0.5, s * 0.42, 0, 0, 7);
  g.fill();
}
function tick(now: number) {
  const g = cv!.getContext("2d")!, dt = Math.min(0.04, (now - prev) / 1000); prev = now; g.clearRect(0, 0, cv!.width, cv!.height);
  bits = bits.filter((b) => (b.age += dt) < b.life && b.y < innerHeight + 40);
  for (const b of bits) { b.vy += b.g * dt; b.vx *= 1 - 0.9 * dt; b.vy *= 1 - 0.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; g.save(); g.translate(b.x, b.y); g.rotate(b.r); if (b.k === "rect" || b.k === "coin") g.scale(1, Math.abs(Math.cos(b.age * 7 + b.r)) * 0.9 + 0.1); g.globalAlpha = Math.min(1, (b.life - b.age) * 2.2); g.fillStyle = b.c; shape(g, b.k, b.s); g.restore(); }
  if (bits.length) raf = requestAnimationFrame(tick); else { cv!.remove(); cv = null; raf = 0; }
}
/** Вспышка частиц в точке экрана. power — разлёт, up — толчок вверх, g — тяжесть. */
export function burst(x: number, y: number, o: { n?: number; colors: string[]; kinds?: Kind[]; power?: number; up?: number; g?: number; size?: number; life?: number }) {
  if (prefersReducedMotion()) return; const { n = 40, colors, kinds = ["rect"], power = 420, up = 160, g = 620, size = 10, life = 2 } = o;
  if (!cv) { cv = document.createElement("canvas"); cv.width = innerWidth; cv.height = innerHeight; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;z-index:95;pointer-events:none"; document.body.append(cv); }
  for (let i = 0; i < n && bits.length < 600; i++) { const a = Math.random() * Math.PI * 2, v = power * (0.25 + Math.random() * 0.75); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g, r: Math.random() * 6, vr: (Math.random() - 0.5) * 9, s: size * (0.6 + Math.random() * 0.8), c: colors[i % colors.length]!, life: life * (0.6 + Math.random() * 0.5), age: 0, k: kinds[i % kinds.length]! }); }
  if (!raf) { prev = performance.now(); raf = requestAnimationFrame(tick); }
}
export const salute = (colors: string[], shots = 5) => { for (let i = 0; i < shots; i++) setTimeout(() => burst(innerWidth * (0.15 + Math.random() * 0.7), innerHeight * (0.14 + Math.random() * 0.32), { n: 70, colors: [colors[i % colors.length]!, "#FFFFFF"], kinds: ["dot", "star"], power: 380, up: 20, g: 190, size: 7, life: 1.9 }), i * 330); };
