// Пейзаж «Восхождение»: небо, хребты, главная вершина и звезда бренда. Праздничная тема добавляет в него свою композицию.
import { Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useHoliday } from "@/holiday/Holiday";
import { SCENES } from "@/holiday/scenes";
import { cn } from "@/lib/cn";
import { lookFor } from "./look";
import { facets, mountain, ridge, rnd, spruces, windows, type P, type Style } from "./terrain";

export function useSize(ref: RefObject<HTMLElement | null>) {
  const [s, set] = useState({ w: 0, h: 0 });
  useEffect(() => { const el = ref.current; if (!el) return; const o = new ResizeObserver(([e]) => { const { width: w, height: h } = e!.contentRect; set((p) => (Math.abs(p.w - w) < 2 && Math.abs(p.h - h) < 2 ? p : { w, h })); }); o.observe(el); return () => o.disconnect(); }, [ref]);
  return s;
}
export type Spot = { w: number; h: number; peak: P };
type Props = { style?: Style; seed?: number; peak?: P; tall?: boolean; quiet?: boolean; busy?: boolean; className?: string; children?: (s: Spot) => ReactNode };
/** peak — доля ширины и высоты; quiet — без праздничных фигур (мелкие карточки). */
export function Landscape({ style = "sharp", seed = 7, peak = [0.76, 0.2], quiet, busy, className, children }: Props) {
  const box = useRef<HTMLDivElement>(null), { w, h } = useSize(box), hol = useHoliday(), L = lookFor(hol?.id), id = useId().replace(/[^a-z0-9]/gi, ""), [fly, setFly] = useState(0), Deco = hol && !quiet ? SCENES[hol.id].Deco : null;
  const high = w < 640 && h > w * 1.3, pk: P = [Math.round((high ? 0.8 : peak[0]) * w), Math.round((high ? Math.max(peak[1], 0.5) : peak[1]) * h)], g = useMemo(() => {
    if (!w || !h) return null; const s = rnd(seed + 3), half = Math.max(w * 0.42, h * 0.72);
    const near = ridge(seed + 2, w, h, h * 1.0, h * 0.13, "smooth"), mid = ridge(seed + 1, w, h, h * 0.92, h * 0.22, style);
    return { far: ridge(seed, w, h, h * 0.78, h * 0.3, style === "step" ? "smooth" : style).d, far2: ridge(seed + 5, w, h, h * 0.86, h * 0.24, style === "step" ? "smooth" : style).d, mid: mid.d, near: near.d, trees: h > 230 ? spruces(seed, near.p, w, h) : "", lights: style === "step" ? windows(seed, pk, half, h) : "", facets: style !== "sharp" ? [] : facets(seed, pk, half, h), m: mountain(seed, pk, pk[0] - half, pk[0] + half * 0.95, h, style), stars: Array.from({ length: L.stars }, () => [s() * w, s() * h * 0.62, 0.5 + s() * 1.3] as const) };
  }, [w, h, seed, style, pk[0], pk[1], L]);
  const sx = pk[0] + Math.min(w * 0.1, 90), sy = Math.max(26, pk[1] - Math.min(46, h * 0.1));
  return <div ref={box} aria-hidden={!children || undefined} className={cn("overflow-hidden", className)} style={{ background: `linear-gradient(180deg, ${L.sky[0]}, ${L.sky[1]} 52%, ${L.sky[2]})` }}>
    {g && <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 select-none">
      <defs><linearGradient id={id + "m"} x1="0" y1="0" x2="0" y2="1"><stop stopColor={L.lit} /><stop offset="1" stopColor={L.mid} /></linearGradient><linearGradient id={id + "s"} x1="0" y1="0" x2="0" y2="1"><stop stopColor={L.shade} /><stop offset="1" stopColor={L.mid} /></linearGradient><clipPath id={id + "c"}><path d={g.m.full} /></clipPath><linearGradient id={id + "h"} x1="0" y1="0" x2="0" y2="1"><stop stopColor={L.sky[2]} stopOpacity="0" /><stop offset="1" stopColor={L.sky[2]} stopOpacity=".55" /></linearGradient><radialGradient id={id + "g"}><stop stopColor={L.star} stopOpacity=".75" /><stop offset=".25" stopColor={L.star} stopOpacity=".25" /><stop offset="1" stopColor={L.star} stopOpacity="0" /></radialGradient></defs>
      <g>{g.stars.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={0.35 + (i % 5) * 0.12} className={i % 7 ? undefined : "twinkle"} style={{ animationDelay: `${i * 0.13}s` }} />)}</g>
      {/* Звезда бренда. Нажатие — она падает и возвращается: первая из скрытых деталей */}
      {!L.bare && <g className="par" style={{ "--d": -8 } as React.CSSProperties}><g key={fly} style={fly ? { animation: "star-fall 1.6s cubic-bezier(.4,0,.2,1)" } : undefined} className={cn(!quiet && "cursor-pointer")} onClick={quiet ? undefined : () => setFly((n) => n + 1)}><circle cx={sx} cy={sy} r={Math.min(80, h * 0.2)} fill={`url(#${id}g)`} /><path transform={`translate(${sx} ${sy}) scale(${h < 220 ? 0.7 : 1.15})`} d="M0-13 2.6-2.6 13 0 2.6 2.6 0 13-2.6 2.6-13 0-2.6-2.6Z" fill={L.star} /></g></g>}
      {L.stars < 1 && !hol && <Clouds w={w} h={h} />}
      <path d={g.far} fill={L.far} opacity=".6" className="par" style={{ "--d": -6 } as React.CSSProperties} /><path d={g.far2} fill={L.far} opacity=".8" className="par" style={{ "--d": -2 } as React.CSSProperties} />
      <rect y={h * 0.55} width={w} height={h * 0.45} fill={`url(#${id}h)`} />
      <g className="par" style={{ "--d": 4 } as React.CSSProperties}><path d={g.m.full} fill={`url(#${id}m)`} /><g clipPath={`url(#${id}c)`}><path d={g.m.shade} fill={`url(#${id}s)`} />{g.facets.map((f, i) => <path key={i} d={f.d} fill={f.lit ? "#fff" : "#000"} opacity={f.lit ? 0.07 : 0.1} />)}{g.lights ? <path d={g.lights} fill={L.star} opacity={L.stars ? 0.85 : 0.5} /> : <path d={g.m.cap} fill={L.cap} opacity=".95" />}<path d={g.m.shade} fill={L.shade} opacity=".28" /></g></g>
      <path d={g.mid} fill={L.mid} opacity=".8" className="par" style={{ "--d": 10 } as React.CSSProperties} />
      <rect y={h * 0.72} width={w} height={h * 0.28} fill={`url(#${id}h)`} opacity=".7" />
      <g className="par" style={{ "--d": 18 } as React.CSSProperties} fill={L.near}><path d={g.near} />{g.trees && <path d={g.trees} />}</g>
    </svg>}
    {g && Deco && <Suspense fallback={null}><Deco w={w} h={h} peak={pk} busy={busy} /></Suspense>}
    {g && children?.({ w, h, peak: pk })}
  </div>;
}
const PUFF = "M0 0a24 24 0 0 1 46-10 32 32 0 0 1 60 4 20 20 0 0 1 28 6Z";
/** Дневные облака: две одинаковые полосы, поэтому сдвиг на половину незаметно повторяется. */
export const Clouds = ({ w, h, fill = "#fff", k = 0.16 }: { w: number; h: number; fill?: string; k?: number }) => <g className="drift" fill={fill}>{[0, w].flatMap((o) => [[0.08, 0.3, 1.2], [0.36, 0.14, 0.8], [0.58, 0.36, 1], [0.86, 0.2, 1.5]].map(([x, y, s], i) => <path key={`${o}${i}`} d={PUFF} opacity={k + (i % 2) * 0.08} transform={`translate(${o + x! * w} ${y! * h}) scale(${s})`} />))}</g>;
