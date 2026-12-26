// Геометрия гор: хребты и главная вершина строятся из числа-зерна, поэтому картинка всегда одна и та же и не весит ни байта.
export type Style = "sharp" | "smooth" | "step";
export type P = [number, number];
export const rnd = (seed: number) => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };
const line = (p: P[]) => "M" + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");
const curve = (p: P[]) => { let d = `M${p[0]![0].toFixed(1)} ${p[0]![1].toFixed(1)}`; for (let i = 1; i < p.length - 1; i++) { const [x, y] = p[i]!, [a, b] = p[i + 1]!; d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + a) / 2).toFixed(1)} ${((y + b) / 2).toFixed(1)}`; } const e = p.at(-1)!; return d + `L${e[0]} ${e[1]}`; };
/** Дальний хребет: ломаная с постепенным дроблением, поэтому гребень неровный, как у настоящих гор. */
export function ridge(seed: number, w: number, h: number, base: number, amp: number, st: Style) {
  const r = rnd(seed); let p: P[] = [];
  if (st === "sharp") {
    const n = Math.max(3, Math.round(w / 260)); for (let i = 0; i <= n; i++) p.push([-40 + ((w + 80) * i) / n, base - amp * (0.25 + r() * 0.6)]);
    for (let k = 0, j = amp * 0.42; k < 5; k++, j *= 0.52) p = p.flatMap((q, i) => { const e = p[i + 1]; return e ? [q, [(q[0] + e[0]) / 2 + (r() - 0.5) * (e[0] - q[0]) * 0.3, (q[1] + e[1]) / 2 + (r() - 0.55) * j] as P] : [q]; });
  } else { const n = st === "smooth" ? Math.max(5, Math.round(w / 160)) : Math.max(8, Math.round(w / 84)); for (let i = 0; i <= n; i++) { const x = -40 + ((w + 80) * i) / n, y = base - amp * (0.15 + r() * 0.85); if (st === "step" && p.length) p.push([x, p.at(-1)![1]]); p.push([x, y]); } }
  return { d: `${st === "smooth" ? curve(p) : line(p)}L${w + 40} ${h + 40}L-40 ${h + 40}Z`, p };
}
/** Ели на ближнем склоне. */
export function spruces(seed: number, p: P[], w: number, h: number) {
  const r = rnd(seed), at = (x: number) => { const i = p.findIndex((q) => q[0] > x), a = p[Math.max(0, i - 1)]!, b = p[Math.max(1, i)]!; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); }, n = Math.round(w / 34), H = Math.min(54, h * 0.13); let d = "";
  for (let i = 0; i < n; i++) { const g = Math.sin(i * 0.55 + seed) > -0.25; if (!g) continue; const x = r() * w, y = at(x) + 8, t = H * (0.45 + r() * 0.75), k = t * 0.2; d += `M${x.toFixed(0)} ${(y - t).toFixed(0)}l${k * 0.55} ${t * 0.36}h${-k * 0.25}l${k * 0.45} ${t * 0.32}h${-k * 0.3}l${k * 0.6} ${t * 0.4}h${-k * 2.1}l${k * 0.6} ${-t * 0.4}h${-k * 0.3}l${k * 0.45} ${-t * 0.32}h${-k * 0.25}Z`; }
  return d;
}
/** Мелкие грани на склоне: дают горе объём. */
export function facets(seed: number, peak: P, half: number, h: number) { const r = rnd(seed + 9); return Array.from({ length: 16 }, () => { const t = 0.12 + r() * 0.8, y = peak[1] + (h - peak[1]) * t, x = peak[0] + (r() - 0.6) * half * 1.5 * t, s = 18 + 60 * t; return { d: `M${x.toFixed(0)} ${y.toFixed(0)}l${(s * (0.5 + r())).toFixed(0)} ${(s * 1.1).toFixed(0)}l${(-s * (0.7 + r() * 0.8)).toFixed(0)} ${(s * 0.35).toFixed(0)}Z`, lit: r() > 0.45 }; }); }
/** Главная вершина: освещённая и теневая грани, шапка. Склон — функция от 0 (подножие) до 1 (пик). */
export function mountain(seed: number, peak: P, lx: number, rx: number, h: number, st: Style) {
  const r = rnd(seed), [px, py] = peak, N = st === "sharp" ? 9 : st === "step" ? 7 : 18, up = (t: number) => (st === "smooth" ? 1 - (1 - t) ** 1.7 * (1 + 0.6 * t) : t);
  const side = (x0: number, jit: number) => { const p: P[] = []; for (let i = 0; i <= N; i++) { const t = i / N, e = i && i < N ? (r() - 0.5) * jit : 0, y = h + 20 + (py - h - 20) * (st === "smooth" ? (1 - Math.cos(Math.PI * t)) / 2 : up(t)); const x = x0 + (px - x0) * t + e; if (st === "step" && p.length) p.push([p.at(-1)![0], y]); p.push([x, st === "sharp" ? y + e * 0.5 : y]); } return p; };
  const L = side(lx, st === "sharp" ? 26 : st === "step" ? 6 : 0), R = side(rx, st === "sharp" ? 34 : st === "step" ? 6 : 0).reverse(), mid: P[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; mid.push([px + (rx - px) * 0.18 * t + (i ? (r() - 0.5) * (st === "smooth" ? 10 : 46) * (0.4 + t) : 0), py + (h + 20 - py) * t]); }
  const d = st === "smooth" ? curve : line, full = `${d([...L, ...R.slice(1)])}Z`, shade = `${line([...mid].reverse())}L${line(R.slice(st === "smooth" ? 0 : 0)).slice(1)}Z`;
  const cy = py + (h - py) * 0.27, cap: P[] = [[px - w3(px, lx), cy]]; function w3(a: number, b: number) { return Math.abs(a - b) * 0.4; } const cw = w3(px, lx) + w3(px, rx), k = 9; for (let i = 1; i < k; i++) cap.push([px - w3(px, lx) + (cw * i) / k, cy + (i % 2 ? -1 : 0.7) * (h - py) * (0.05 + r() * 0.06)]); cap.push([px + w3(px, rx), cy], [px + w3(px, rx), py - 30], [px - w3(px, lx), py - 30]);
  return { full, shade, cap: line(cap) + "Z" };
}
/** Окна ступенчатого города (BizCore). */
export const windows = (seed: number, peak: P, half: number, h: number) => { const r = rnd(seed + 4); let d = ""; for (let i = 0; i < 90; i++) { const t = 0.06 + r() * 0.85, y = peak[1] + (h - peak[1]) * t, x = peak[0] + (r() * 1.9 - 1) * half * t; d += `M${Math.round(x / 9) * 9} ${Math.round(y / 13) * 13}h4v6h-4z`; } return d; };
/** Лагеря на склоне: серпантин от подножия к пику. */
export const trail = (n: number, peak: P, from: P, swing: number): P[] => Array.from({ length: n }, (_, i) => { const t = (i + 0.35) / (n + 0.2), s = (1 - t) * swing; return [from[0] + (peak[0] - from[0]) * t + (i % 2 ? s : -s * 0.6), from[1] + (peak[1] - from[1]) * t]; });
