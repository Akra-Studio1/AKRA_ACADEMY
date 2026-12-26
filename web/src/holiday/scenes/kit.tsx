// Общее для сцен: нажатие по пустому месту страницы, плавающая фигура, подпись.
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
/** Нажатие мимо кнопок, ссылок, полей и карточек: там праздник отвечает на прикосновение, а учёбе не мешает. */
export function useBlankTap(cb: (x: number, y: number) => void) {
  const f = useRef(cb); f.current = cb;
  useEffect(() => { const h = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.("a,button,input,textarea,select,label,video,dialog,[role=button],[role=dialog],.card-face,header,aside,nav")) f.current(e.clientX, e.clientY); }; addEventListener("click", h); return () => removeEventListener("click", h); }, []);
}
export const v = (o: Record<string, string | number>) => o as CSSProperties;
/** Фигура в пейзаже по координатам; кликабельная — настоящая кнопка с подписью для чтения с экрана. */
export function Fig({ x, y, w, h, d = 6, on, label, className, style, children }: { x: number; y: number; w: number; h: number; d?: number; on?: () => void; label?: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  const box = { left: x, top: y, width: w, height: h, ...v({ "--d": d }), ...style }, svg = <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="size-full overflow-visible">{children}</svg>;
  return on ? <button type="button" aria-label={label} onClick={on} style={box} className={cn("par absolute z-[5] cursor-pointer rounded-full outline-offset-4", className)}>{svg}</button> : <span aria-hidden style={box} className={cn("par pointer-events-none absolute", className)}>{svg}</span>;
}
/** Цветок из n лепестков; класс bloom раскрывает его при появлении. */
export const Bloom = ({ x, y, s, c, c2, core = "#F6C44F", n = 5, delay = 0, r = 0, len = 13, wide = 7.5 }: { x: number; y: number; s: number; c: string; c2: string; core?: string; n?: number; delay?: number; r?: number; len?: number; wide?: number }) => <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><g className="bloom" style={{ animationDelay: `${delay}s` }}>{Array.from({ length: n }, (_, i) => <g key={i} transform={`rotate(${(i * 360) / n})`}><path d={`M0 0C${-wide} ${-len * 0.4} ${-wide} ${-len} 0 ${-len * 1.05}C${wide} ${-len} ${wide} ${-len * 0.4} 0 0Z`} fill={c} /><path d={`M0 0C${-wide * 0.35} ${-len * 0.3} ${-wide * 0.3} ${-len * 0.6} 0 ${-len * 0.72}C${wide * 0.3} ${-len * 0.6} ${wide * 0.35} ${-len * 0.3} 0 0Z`} fill={c2} opacity=".7" /></g>)}<circle r="3.4" fill={core} /><circle r="1.6" fill="#fff" opacity=".5" cx="-.8" cy="-.8" /></g></g>;
