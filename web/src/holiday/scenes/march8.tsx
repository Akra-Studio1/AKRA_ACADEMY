// 8 Марта: цветущий сад. Крупные цветы растут по краям страниц, у подножия горы — поле тюльпанов. Нажмите на пустое место: там раскроется цветок.
import { useEffect, useMemo, useRef, useState } from "react";
import { Particles, type Flow } from "@/scene/Particles";
import { burst } from "@/scene/fx";
import { rnd } from "@/scene/terrain";
import type { BackProps, DecoProps } from "./index";
import { Bloom, Fig, useBlankTap, v } from "./kit";
const PETAL: Flow = { n: 34, colors: ["#F2A9BB", "#F9CFD6", "#D9B8E8", "#FFE3C2"], kinds: ["petal"], size: [9, 19], vy: [14, 34], sway: 26, spin: 0.5, alpha: [0.5, 0.9], wind: 8 };
const PAL = [["#F2A9BB", "#E27F9B"], ["#D3B3E8", "#A67BC8"], ["#FFD9B8", "#F5A97A"], ["#FFFFFF", "#F3C6D3"], ["#F58BA0", "#D85C7C"]] as const;
/** Букет в углу страницы: стебли, листья, цветы разного размера. Раскрывается при прокрутке. */
function Corner({ seed, className, flip }: { seed: number; className: string; flip?: boolean }) {
  const it = useMemo(() => { const r = rnd(seed); return Array.from({ length: 13 }, (_, i) => { const a = 0.05 + r() * 1.45, d = 70 + r() * 250; return { x: Math.cos(a) * d, y: -Math.sin(a) * d, s: 1.5 + r() * 2.4 - d / 260, p: PAL[i % 5]!, n: 5 + (i % 4), r: r() * 70, k: i }; }).sort((a, b) => a.s - b.s); }, [seed]);
  return <svg viewBox="0 -340 340 340" className={className} style={flip ? { transform: "scaleX(-1)" } : undefined}><g stroke="#7FA081" strokeWidth="3" fill="none" strokeLinecap="round">{it.map((f) => <path key={f.k} d={`M0 10Q${f.x * 0.25} ${f.y * 0.75} ${f.x} ${f.y}`} />)}</g>{it.map((f) => <path key={"l" + f.k} d="M0 0C10-14 26-18 42-14 34 0 16 6 0 0Z" fill={f.k % 2 ? "#8DB08C" : "#6C9572"} transform={`translate(${f.x * 0.55} ${f.y * 0.72}) rotate(${-40 + f.r})`} />)}
    {it.map((f, i) => <g key={"f" + f.k} className="sway" style={v({ animationDelay: `${-i * 0.7}s` })}><Bloom x={f.x} y={f.y} s={f.s} c={f.p[0]} c2={f.p[1]} n={f.n} r={f.r} delay={0.15 + i * 0.09} /></g>)}</svg>;
}
export const Back = ({ calm }: BackProps) => { const ref = useRef<HTMLDivElement>(null); useEffect(() => { const f = () => ref.current?.style.setProperty("--s", String(scrollY)); f(); addEventListener("scroll", f, { passive: true }); return () => removeEventListener("scroll", f); }, []);
  return <><div ref={ref} className="absolute inset-0"><Corner seed={3} className="absolute -bottom-6 -left-8 w-[clamp(170px,27vw,420px)] opacity-80" /><Corner seed={9} flip className="absolute -bottom-6 -right-8 w-[clamp(190px,30vw,470px)] opacity-80" /><div className="absolute -right-10 -top-10 w-[clamp(130px,20vw,300px)] rotate-180 opacity-60" style={{ translate: "0 calc(var(--s) * -0.06px)" }}><Corner seed={17} className="w-full" /></div></div>{!calm && <Particles f={PETAL} />}</>; };
export function Deco({ w, h }: DecoProps) {
  const n = Math.round(w / 26), t = useMemo(() => { const r = rnd(5); return Array.from({ length: n }, (_, i) => ({ x: (i + r()) * 26, y: h + 6 - r() * 16, s: (0.75 + r() * 0.75) * Math.min(1.25, h / 420 + 0.3), c: ["#E2557A", "#F58BA0", "#F7C1CB", "#B57BD0", "#F6A84C"][i % 5]!, i })); }, [n, h]);
  return <Fig x={0} y={0} w={w} h={h} d={26} className="[&>svg]:overflow-hidden">{t.map((q) => <g key={q.i} transform={`translate(${q.x} ${q.y}) scale(${q.s})`}><g className="sway" style={v({ animationDelay: `${-q.i * 0.37}s`, animationDuration: `${3.4 + (q.i % 5) * 0.5}s` })}><g className="bloom" style={v({ animationDelay: `${0.3 + (q.i % 11) * 0.08}s`, transformOrigin: "0 0" })}><path d="M0 0C2-22-2-36 0-56" stroke="#4F8A57" strokeWidth="3.4" fill="none" /><path d="M0-4C-14-14-16-30-12-42-4-32 0-20 0-4Z" fill="#5E9A63" /><path d="M0-2C12-12 15-24 12-36 4-28 0-16 0-2Z" fill="#477F50" /><path d="M-11-78C-15-62-9-52 0-52S15-62 11-78C7-73 4-73 0-82-4-73-7-73-11-78Z" fill={q.c} /><path d="M0-82C-7-72-7-58 0-52 7-58 7-72 0-82Z" fill="#fff" opacity=".28" /></g></g></g>)}</Fig>;
}
export function Toy() {
  const [l, setL] = useState<{ x: number; y: number; k: number; p: number }[]>([]);
  useBlankTap((x, y) => { const k = Date.now(); setL((o) => [...o.slice(-13), { x: x + scrollX, y: y + scrollY, k, p: k % 5 }]); burst(x, y, { n: 8, colors: [PAL[k % 5]![0], PAL[k % 5]![1]], kinds: ["petal"], power: 120, up: 60, g: 90, size: 11, life: 1.6 }); setTimeout(() => setL((o) => o.filter((q) => q.k !== k)), 14000); });
  return <>{l.map((f) => <svg key={f.k} aria-hidden viewBox="-40 -40 80 80" className="pointer-events-none absolute z-[5] size-24" style={{ left: f.x - 48, top: f.y - 48 }}><Bloom x={0} y={0} s={2} c={PAL[f.p]![0]} c2={PAL[f.p]![1]} n={5 + (f.k % 4)} r={f.k % 60} /></svg>)}</>;
}
