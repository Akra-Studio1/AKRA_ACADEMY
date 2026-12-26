// Награды коллекции. Редкость задаёт материал и сложность рамки, номер в каталоге — собственный силуэт и узор поля, значок — сюжет.
//  SPAWN — речной камень · UNCOMMON — бронза и листья · EPIC — огранённый сапфир · ASCENDED — аметист с крыльями · MYTHIC — обсидиан, золото и сияние.
import { memo, useId } from "react";
import { Award, Lock } from "lucide-react";
import type { RarityId } from "@/app/types";
import { ICONS } from "./AchIcon";
type Kind = "poly" | "scal" | "star" | "gear" | "shield" | "drop" | "arch";
type Shape = [kind: Kind, n: number, amp: number, rot?: number, sx?: number, sy?: number];
const S: Record<number, Shape> = {
  1: ["scal", 8, 0.05], 2: ["poly", 4, 0.7, 45], 3: ["poly", 6, 0.5], 20: ["shield", 0, 0], 21: ["poly", 4, 0.55, 0], 22: ["poly", 5, 0.5], 23: ["drop", 0, 0], 24: ["poly", 3, 0.62, 0, 1.1, 1.1], 25: ["arch", 0, 0], 26: ["scal", 12, 0.04],
  4: ["star", 8, 0.1], 5: ["drop", 1, 0], 6: ["gear", 12, 0.07], 7: ["poly", 7, 0.3], 8: ["scal", 5, 0.12], 9: ["scal", 16, 0.05], 27: ["poly", 8, 0.25, 22.5], 28: ["star", 7, 0.12], 29: ["poly", 6, 0.25, 30], 30: ["gear", 8, 0.1], 31: ["shield", 1, 0], 32: ["gear", 16, 0.05], 33: ["scal", 10, 0.07], 34: ["star", 12, 0.08], 35: ["scal", 6, 0.1, 30],
  10: ["poly", 8, 0, 22.5, 0.92, 1.08], 11: ["arch", 1, 0], 12: ["poly", 6, 0, 30, 0.95, 1.06], 13: ["poly", 8, 0, 0], 14: ["star", 4, 0.2, 0, 1.04, 1.04], 15: ["poly", 10, 0, 18, 1.12, 0.86], 36: ["poly", 4, 0.12, 0], 37: ["poly", 6, 0, 0, 1.02, 1.02], 38: ["poly", 5, 0.06, 0, 1.04, 1.04], 39: ["star", 16, 0.06], 40: ["shield", 2, 0], 41: ["star", 6, 0.16], 42: ["poly", 12, 0, 15], 43: ["star", 5, 0.16, 0, 1.08, 1.08], 44: ["poly", 7, 0, 0, 1.03, 1.03],
  16: ["star", 10, 0.17], 17: ["poly", 8, 0, 22.5, 0.82, 1.12], 45: ["drop", 2, 0], 46: ["star", 8, 0.2, 22.5], 47: ["poly", 6, 0, 0, 0.92, 1.1],
  18: ["star", 12, 0.22], 19: ["star", 16, 0.18, 0, 1.12, 0.95], 48: ["star", 9, 0.22], 49: ["star", 6, 0.28, 0, 1.08, 1.08], 50: ["star", 20, 0.16],
};
/** Значок → номер в каталоге: там, где сервер номер не присылает (кабинет, админка). */
const BY_ICON: Record<string, number> = {"play": 1, "save": 2, "mouse-pointer-click": 3, "flag": 20, "box": 21, "pencil": 22, "lightbulb": 23, "list-ordered": 24, "map": 25, "repeat": 26, "zap": 4, "flame": 5, "crosshair": 6, "footprints": 7, "waves": 8, "badge-check": 9, "calendar-check": 27, "calendar-days": 28, "boxes": 29, "wrench": 30, "book-open-check": 31, "timer": 32, "check-check": 33, "activity": 34, "music": 35, "swords": 10, "library": 11, "brain": 12, "file-check": 13, "compass": 14, "infinity": 15, "contrast": 36, "layers": 37, "hammer": 38, "target": 39, "shield": 40, "telescope": 41, "coins": 42, "puzzle": 43, "graduation-cap": 44, "hourglass": 16, "feather": 17, "flame-kindling": 45, "medal": 46, "gem": 47, "crown": 18, "eye": 19, "landmark": 48, "rocket": 49, "sparkles": 50};
/** Радиус силуэта под углом a (0 — вверх). */
function radius([k, n, amp]: Shape, a: number): number {
  const T = Math.PI * 2, tri = (x: number) => Math.abs((((x % 1) + 1) % 1) * 2 - 1);
  if (k === "poly") { const s = T / n, q = (((a % s) + s) % s) - s / 2, p = Math.cos(s / 2) / Math.cos(q), soft = 1 - amp * (1 - p); return amp ? soft * (n === 3 ? 0.95 : 0.98) : p * (n < 7 ? 1.06 : 1.02); }
  if (k === "scal") return 1 - amp + amp * Math.abs(Math.cos((a * n) / 2));
  if (k === "star") return 1 - amp + amp * tri((a / T) * n) * 1.15;
  if (k === "gear") return 1 - amp * (1 / (1 + Math.exp(9 * Math.cos(a * n))));
  const x = Math.sin(a), y = -Math.cos(a), lim = (b: number, v: number) => (v > 0.001 ? b / v : 9);
  if (k === "shield") return Math.min(lim(0.86, Math.abs(x)), lim(0.92 - (n === 2 ? 0.1 * Math.cos(x * 6) : n ? 0.12 * Math.abs(x) : 0), -y), y > 0 ? lim(1.05, y + Math.abs(x) * (n ? 0.75 : 0.62)) : 9);
  if (k === "drop") return n === 1 ? 0.86 + 0.24 * Math.exp(-(((a > Math.PI ? a - T : a) / 0.3) ** 2)) : n === 2 ? 0.84 + 0.26 * Math.exp(-(((a > Math.PI ? a - T : a) / 0.34) ** 2)) + 0.09 * Math.abs(Math.cos(a * 3)) : 0.88 + 0.16 * Math.exp(-(((a > Math.PI ? a - T : a) / 0.45) ** 2));
  return Math.min(y < 0 ? 0.98 : 9, lim(0.86, Math.abs(x)), lim(n ? 0.94 : 0.9, y)); // arch
}
const cache = new Map<string, string>();
/** Силуэт награды: одинаковый у лицевой стороны, рамки, кромки и оборота. */
export function shapePath(no: number, k = 1): string {
  const id = `${no}:${k}`, hit = cache.get(id); if (hit) return hit; const sh = S[no] ?? ["poly", 8, 0.2, 22.5] as Shape, [kind, n, , rot = 0, sx = 1, sy = 1] = sh, N = kind === "poly" && !sh[2] ? n : 240, off = kind === "poly" && !sh[2] ? Math.PI / n : 0; let d = "";
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 + (kind === "poly" && !sh[2] ? off * 2 : 0), r = radius(sh, a) * 66 * k, t = a + (rot * Math.PI) / 180; d += `${i ? "L" : "M"}${(100 + Math.sin(t) * r * sx).toFixed(1)} ${(100 - Math.cos(t) * r * sy).toFixed(1)}`; }
  d += "Z"; cache.set(id, d); return d;
}
type Mat = { rim: [string, string, string]; edge: string; field: [string, string]; ink: [string, string]; glow: string };
export const MAT: Record<RarityId | "locked", Mat> = {
  spawn: { rim: ["#EDF0E8", "#A9B5A8", "#5F6E62"], edge: "#4A584E", field: ["#8EA192", "#435548"], ink: ["#FFFFFF", "#D5DED3"], glow: "#A9B5A8" },
  uncommon: { rim: ["#FFE2BF", "#C48449", "#6B3F1D"], edge: "#573214", field: ["#5C9A7A", "#1A3E30"], ink: ["#FFF1DC", "#F0BE86"], glow: "#C48449" },
  epic: { rim: ["#FFFFFF", "#A6BDD6", "#465E7C"], edge: "#34496A", field: ["#6CB8F7", "#0F3478"], ink: ["#FFFFFF", "#CBE5FF"], glow: "#4F9BEA" },
  ascended: { rim: ["#FFF6D2", "#DDB258", "#7D5519"], edge: "#6A4511", field: ["#C39BF5", "#3B1A70"], ink: ["#FFFDF0", "#FFE3A0"], glow: "#A078E0" },
  mythic: { rim: ["#FFF3C4", "#F2BC4C", "#8A5712"], edge: "#5B360A", field: ["#3A2A58", "#0C0716"], ink: ["#FFFFFF", "#FFE08C"], glow: "#F2BC4C" },
  locked: { rim: ["#D6DBD2", "#ABB3A8", "#8A9388"], edge: "#7C857B", field: ["#B9C0B6", "#949D92"], ink: ["#7F887D", "#6E776D"], glow: "#8A9388" },
};
const HUE = ["#6CB8F7", "#5AD0D8", "#8EA6FF", "#62C7A8", "#7FB4FF"], HUE2 = ["#0F3478", "#0B4B5E", "#24277E", "#0C4F44", "#152E6E"];
/** Узор поля: свой у каждого номера. */
function Pattern({ no, c }: { no: number; c: string }) {
  const k = no % 7, n = 7 + (no % 6); const p = { stroke: c, strokeWidth: 1.4, fill: "none", opacity: 0.32 };
  if (k === 0) return <g {...p}>{Array.from({ length: n * 2 }, (_, i) => <path key={i} d="M100 100V20" transform={`rotate(${(i * 180) / n} 100 100)`} />)}</g>;
  if (k === 1) return <g {...p}>{Array.from({ length: 5 }, (_, i) => <circle key={i} cx={100} cy={148 - (no % 3) * 8} r={18 + i * 17} />)}</g>;
  if (k === 2) return <path fill={c} opacity=".22" d={`M30 160 68 ${92 + (no % 5) * 3}l14 14L108 70l22 34 12-10 34 66Z`} />;
  if (k === 3) return <g {...p}>{Array.from({ length: 9 }, (_, i) => <path key={i} d={`M20 ${40 + i * 15}q20-${8 + (no % 4) * 2} 40 0t40 0 40 0 40 0`} />)}</g>;
  if (k === 4) return <g {...p}>{Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${10 + i * 17} 190 ${70 + i * 17} 10`} />)}</g>;
  if (k === 5) return <g fill={c} opacity=".38">{Array.from({ length: 40 }, (_, i) => <circle key={i} cx={40 + ((i * 37 + no * 11) % 120)} cy={38 + ((i * 53 + no * 7) % 124)} r={0.9 + (i % 3) * 0.6} />)}</g>;
  return <g {...p}>{Array.from({ length: 4 }, (_, i) => <path key={i} d={shapePath(no, 0.66 - i * 0.15)} />)}</g>;
}
const Leaf = ({ m, f }: { m: Mat; f?: boolean }) => <g transform={f ? "matrix(-1 0 0 1 200 0)" : undefined}>{[0, 1, 2, 3, 4].map((i) => <path key={i} d="M0 0C-13-5-18-17-14-27-3-22 3-11 0 0Z" transform={`translate(${70 - i * 12} ${172 - i * i * 3.2}) rotate(${-52 + i * 14}) scale(${1 - i * 0.07})`} fill={i % 2 ? m.rim[1] : m.rim[2]} stroke={m.edge} strokeWidth=".8" />)}</g>;
const Wing = ({ m, f }: { m: Mat; f?: boolean }) => <g transform={f ? "matrix(-1 0 0 1 200 0)" : undefined} className="medal-wing">{[0, 1, 2, 3].map((i) => <path key={i} d="M0 0C-26 4-48-10-58-34-34-32-10-22 0 0Z" transform={`translate(${52 + i * 3} ${92 + i * 15}) rotate(${22 - i * 17}) scale(${1.02 - i * 0.15})`} fill={i % 2 ? m.rim[1] : m.rim[0]} stroke={m.edge} strokeWidth="1" />)}</g>;
const Star = ({ x, y, s, c }: { x: number; y: number; s: number; c: string }) => <path d="M0-10 2-2 10 0 2 2 0 10-2 2-10 0-2-2Z" transform={`translate(${x} ${y}) scale(${s})`} fill={c} />;

export const Medal = memo(function Medal({ no: given, rarity, icon, locked, secret, className, live }: { no?: number; rarity: RarityId; icon?: string; locked?: boolean; secret?: boolean; className?: string; live?: boolean }) {
  const no = given ?? BY_ICON[icon ?? ""] ?? 1, id = "m" + useId().replace(/[^a-zA-Z0-9]/g, ""), m = MAT[locked ? "locked" : rarity], I = secret ? Lock : ICONS[icon ?? ""] ?? Award, h = no % 5, f: [string, string] = !locked && rarity === "epic" ? [HUE[h]!, HUE2[h]!] : m.field, on = !locked, r = rarity, hi = r === "ascended" || r === "mythic", is = hi ? 58 : 62, sw = 2.1;
  const cut = r === "epic" || r === "ascended" ? Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, b = a + Math.PI / 8; return `M100 100L${(100 + Math.sin(a) * 90).toFixed(0)} ${(100 - Math.cos(a) * 90).toFixed(0)} ${(100 + Math.sin(b) * 90).toFixed(0)} ${(100 - Math.cos(b) * 90).toFixed(0)}Z`; }) : [];
  return <svg viewBox="0 0 200 200" className={className} aria-hidden style={{ overflow: "visible" }}>
    <defs>
      <linearGradient id={id + "r"} x1=".15" y1="0" x2=".85" y2="1"><stop stopColor={m.rim[0]} /><stop offset=".32" stopColor={m.rim[1]} /><stop offset=".5" stopColor={m.rim[0]} /><stop offset=".72" stopColor={m.rim[2]} /><stop offset="1" stopColor={m.rim[1]} /></linearGradient>
      <linearGradient id={id + "b"} x1=".85" y1="1" x2=".15" y2="0"><stop stopColor={m.rim[0]} /><stop offset=".5" stopColor={m.rim[2]} /><stop offset="1" stopColor={m.edge} /></linearGradient>
      <radialGradient id={id + "f"} cx=".38" cy=".28" r=".85"><stop stopColor={f[0]} /><stop offset="1" stopColor={f[1]} /></radialGradient>
      <linearGradient id={id + "i"} gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="22"><stop stopColor={m.ink[0]} /><stop offset="1" stopColor={m.ink[1]} /></linearGradient>
      <linearGradient id={id + "a"} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FF8E7C" /><stop offset=".28" stopColor="#F7CB5E" /><stop offset=".5" stopColor="#5FD6B6" /><stop offset=".74" stopColor="#6E8FF7" /><stop offset="1" stopColor="#C274F2" /></linearGradient>
      <radialGradient id={id + "g"}><stop stopColor={m.glow} stopOpacity=".55" /><stop offset=".6" stopColor={m.glow} stopOpacity=".16" /><stop offset="1" stopColor={m.glow} stopOpacity="0" /></radialGradient>
      <linearGradient id={id + "l"} x1="0" y1="0" x2="1" y2="1"><stop offset=".3" stopColor="#fff" stopOpacity="0" /><stop offset=".46" stopColor="#fff" stopOpacity=".5" /><stop offset=".52" stopColor="#fff" stopOpacity=".12" /><stop offset=".62" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <clipPath id={id + "c"}><path d={shapePath(no, 0.8)} /></clipPath><clipPath id={id + "k"}><path d={shapePath(no, 1)} /></clipPath>
    </defs>
    {on && r !== "spawn" && r !== "uncommon" && <circle cx="100" cy="100" r="98" fill={`url(#${id}g)`} />}
    {r === "mythic" && <g className={live && on ? "medal-rays" : undefined}>{Array.from({ length: 24 }, (_, i) => <path key={i} d={i % 2 ? "M97 40 100 6l3 34Z" : "M98 40 100 18l2 22Z"} transform={`rotate(${i * 15} 100 100)`} fill={m.rim[i % 2 ? 1 : 0]} opacity={on ? 0.9 : 0.5} />)}</g>}
    {r === "uncommon" && <><Leaf m={m} /><Leaf m={m} f /></>}
    {r === "ascended" && <><Wing m={m} /><Wing m={m} f /></>}
    {r === "epic" && [45, 135, 225, 315].map((a) => <g key={a} transform={`rotate(${a} 100 100)`}><path d="M91 34h18l-4 16h-10Z" fill={`url(#${id}r)`} stroke={m.edge} /><path d="M100 24l7 9-7 9-7-9Z" fill={f[0]} stroke={m.rim[0]} strokeWidth="1.2" /></g>)}
    <path d={shapePath(no, 1.05)} transform="translate(0 4)" fill="#000" opacity=".22" />
    <path d={shapePath(no, 1.05)} fill={m.edge} /><path d={shapePath(no, 1.02)} fill={`url(#${id}r)`} />
    {hi && <path d={shapePath(no, 0.95)} fill="none" stroke={m.edge} strokeWidth="1.2" strokeDasharray={r === "mythic" ? "1 4" : "5 3"} opacity=".8" />}
    {r === "uncommon" && Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6 + 0.26, k = (radius(S[no] ?? ["poly", 8, 0.2], a - (((S[no]?.[3] ?? 0) * Math.PI) / 180)) * 66 * 0.915); return <circle key={i} cx={100 + Math.sin(a) * k} cy={100 - Math.cos(a) * k} r="1.9" fill={m.rim[0]} stroke={m.edge} strokeWidth=".6" />; })}
    <path d={shapePath(no, 0.87)} fill={`url(#${id}b)`} /><path d={shapePath(no, 0.8)} fill={`url(#${id}f)`} />
    <g clipPath={`url(#${id}c)`}>
      {r === "mythic" && on && <rect x="20" y="20" width="160" height="160" fill={`url(#${id}a)`} opacity=".62" className={live ? "medal-aurora" : undefined} />}
      {cut.map((d, i) => <path key={i} d={d} fill={i % 2 ? "#000" : "#fff"} opacity={(i % 4 ? 0.07 : 0.17) * (on ? 1 : 0.5)} />)}
      <Pattern no={no} c={m.ink[0]} />
      {(r === "epic" || r === "ascended") && <path d={shapePath(no, 0.5)} fill="#fff" opacity=".1" stroke="#fff" strokeOpacity=".5" />}
      {hi && <circle cx="100" cy="100" r="37" fill={f[1]} opacity=".5" />}
    </g>
    <path d={shapePath(no, 0.8)} fill="none" stroke={m.rim[0]} strokeOpacity=".7" strokeWidth="1.1" />
    <g transform={`translate(${100 - is / 2} ${100 - is / 2 + (S[no]?.[0] === "drop" ? 4 : 0)})`}>
      <g transform="translate(0 2.6)" opacity=".5"><I width={is} height={is} stroke="#000" strokeWidth={sw + 0.5} /></g><I width={is} height={is} stroke={`url(#${id}i)`} strokeWidth={sw} fill={m.ink[1]} fillOpacity={on ? 0.2 : 0.08} />
      {on && <g transform="translate(-.7 -.9)" opacity=".75"><I width={is} height={is} stroke="#fff" strokeWidth=".5" /></g>}
    </g>
    {r === "spawn" && <circle cx="100" cy={100 + radius(S[no]!, Math.PI - ((S[no]![3] ?? 0) * Math.PI) / 180) * 66 * 0.93 * (S[no]![5] ?? 1)} r="3.4" fill={m.rim[0]} stroke={m.edge} />}
    {r === "ascended" && <><Star x={100} y={26} s={1.7} c={m.rim[1]} /><Star x={100} y={26} s={0.9} c="#fff" /></>}
    {r === "mythic" && <g transform="translate(100 27)"><path d="M-22 10-26-12-12-2 0-20 12-2 26-12 22 10Z" fill={`url(#${id}r)`} stroke={m.edge} strokeWidth="1.4" strokeLinejoin="round" />{[-26, 0, 26].map((x) => <circle key={x} cx={x} cy={x ? -13 : -21} r="3" fill={on ? "#FF8E7C" : m.rim[0]} stroke={m.edge} />)}<path d="M-21 5H21" stroke={m.edge} strokeWidth="1.6" /></g>}
    <g clipPath={`url(#${id}k)`}><rect x="-60" y="0" width="320" height="200" fill={`url(#${id}l)`} opacity={on ? 0.75 : 0.3} className="medal-glare" /></g>
  </svg>;
});
