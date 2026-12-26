// 7 мая: строго и торжественно. Лучи прожекторов, лёгкий салют по нажатию.
import { Fig, useBlankTap, v } from "./kit";
import { burst, salute } from "@/scene/fx";
import { useHol } from "@/i18n/holiday";
import type { BackProps, DecoProps } from "./index";
const C = ["#E8B74A", "#9DB8E0", "#FFFFFF", "#8FA66B"];
export const Back = (_: BackProps) => <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none">{Array.from({ length: 9 }, (_, i) => <path key={i} d={`M-40 ${760 - i * 26}L520 ${520 - i * 26} 980 ${700 - i * 26} 1480 ${430 - i * 26}`} stroke={i % 3 === 1 ? "#E8B74A" : i % 3 ? "#5E7263" : "#2F4A7A"} strokeOpacity=".2" strokeWidth={i % 3 === 1 ? 5 : 12} />)}</svg>;
export function Deco({ w, h, peak, busy }: DecoProps) { const t = useHol(), s = Math.min(120, h * 0.26); return <>
  <Fig x={0} y={0} w={w} h={h} d={-6} className="[&>svg]:overflow-hidden"><defs><linearGradient id="beam" x1="0" y1="1" x2="0" y2="0"><stop stopColor="#FFF3CF" stopOpacity=".55" /><stop offset="1" stopColor="#FFF3CF" stopOpacity="0" /></linearGradient></defs>{[0.42, 0.55, 0.94].map((x, i) => <g key={x} style={{ transformOrigin: `${w * x}px ${h}px`, animationDelay: `${-i * 2.4}s`, animationDuration: `${8 + i}s` }} className="beam"><path d={`M${w * x - 4} ${h}L${w * x - 70} ${-h * 0.3}H${w * x + 70}L${w * x + 4} ${h}Z`} fill="url(#beam)" /></g>)}</Fig>
  <Fig x={busy ? (w < 700 ? 18 : w * 0.78) : peak[0] - s / 2 - Math.min(w * 0.2, 190)} y={busy ? (w < 700 ? h * 0.5 : 10) : h * 0.1} w={s} h={s} d={-10} label={t.salute} on={() => salute(C, 7)}><g transform={`scale(${s / 100})`}><circle cx="50" cy="50" r="46" fill="none" stroke="#E8B74A" strokeWidth="2" strokeDasharray="2 6" className="medal-rays" style={v({ transformOrigin: "50px 50px" })} /><path d="M50 8 60 38 92 38 66 57 76 88 50 69 24 88 34 57 8 38 40 38Z" fill="#E8B74A" /><path d="M50 8 50 69 24 88 34 57 8 38 40 38Z" fill="#fff" opacity=".25" /></g></Fig></>; }
export function Toy() { useBlankTap((x, y) => burst(x, y, { n: 46, colors: C, kinds: ["dot", "star"], power: 330, up: 20, g: 200, size: 7, life: 1.7 })); return null; }
