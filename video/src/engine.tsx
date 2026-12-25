// Движок видеоуроков AKRA Academy (Remotion): палитра, движение, базовые элементы и привязка анимации к репликам диктора.
// Сами уроки (текст, сцены, озвучка) лежат вне публичного репозитория.
import React, { createContext, useContext } from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame } from "remotion";
import type { LucideIcon } from "lucide-react";

export const FPS = 30, W = 1920, H = 1080;
export const C = { ivory: "#F1F1EA", paper: "#F9F9F5", white: "#FFFFFF", ink: "#242824", char: "#202522", char2: "#2C332F", char3: "#3B443E", mute: "#696F69", muteD: "#A8B0A9", line: "#DADDD4", sage: "#829887", sageL: "#D3DDD3", sageD: "#5E7263", lav: "#82749D", lavL: "#DDD5EA", lavD: "#655785", gold: "#C59A54", goldL: "#F1E1C2", red: "#B96B6B", redL: "#EED5D3", blue: "#718BA7", blueL: "#D5E0EB", skin: "#E9C6A4" };
export const FONT = "'Inter Variable', Inter, sans-serif";
export const ease = Easing.bezier(0.2, 0.7, 0.2, 1), inOut = Easing.bezier(0.6, 0, 0.3, 1);
/** Плавное значение между кадрами a и b. */
export const k = (f: number, a: number, b: number, from = 0, to = 1, e: (t: number) => number = ease) => interpolate(f, [a, Math.max(b, a + 0.01)], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e });
/** Упругое появление. */
export const pop = (f: number, at: number, damping = 13) => (f < at ? 0 : spring({ frame: f - at, fps: FPS, config: { damping, stiffness: 150, mass: 0.7 } }));
export const wave = (f: number, period: number, phase = 0) => Math.sin(((f / period) + phase) * Math.PI * 2);

// ---------- Реплики: сцена знает, на каком кадре начинается каждая ----------
export type Beat = { from: number; dur: number };
const Beats = createContext<Beat[]>([]);
export const BeatsProvider = Beats.Provider;
/** b(i) — кадр начала реплики i, b(i, 0.5) — её середина. */
export function useScene() {
  const f = useCurrentFrame(), bs = useContext(Beats);
  const b = (i: number, part = 0) => (bs[i] ? bs[i]!.from + bs[i]!.dur * part : 1e6);
  return { f, b, n: bs.length };
}

// ---------- Элементы ----------
type Box = { x: number; y: number; w?: number; h?: number; style?: React.CSSProperties; children?: React.ReactNode; o?: number; s?: number; r?: number };
/** Блок по координатам центра. */
export const At = ({ x, y, w, h, o = 1, s = 1, r = 0, style, children }: Box) => <div style={{ position: "absolute", left: x, top: y, width: w, height: h, transform: `translate(-50%,-50%) rotate(${r}deg) scale(${s})`, opacity: o, ...style }}>{children}</div>;
export const Bg = ({ dark, children, glow = C.sage }: { dark?: boolean; children?: React.ReactNode; glow?: string }) => (
  <AbsoluteFill style={{ background: dark ? C.char : C.ivory, fontFamily: FONT, color: dark ? C.ivory : C.ink }}>
    <div style={{ position: "absolute", right: -260, top: -420, width: 1100, height: 1100, borderRadius: "50%", background: `radial-gradient(circle, ${glow}${dark ? "38" : "30"}, transparent 68%)` }} />
    <div style={{ position: "absolute", left: -380, bottom: -520, width: 1100, height: 1100, borderRadius: "50%", background: `radial-gradient(circle, ${C.lav}${dark ? "30" : "22"}, transparent 68%)` }} />{children}</AbsoluteFill>);
export function Txt({ x, y, size = 48, w, at = 0, out, color, weight = 600, align = "center", children, font, lh = 1.2, ls = "-0.02em", rise = 26 }: { x: number; y: number; size?: number; w?: number; at?: number; out?: number; color?: string; weight?: number; align?: "center" | "left"; children: React.ReactNode; font?: string; lh?: number; ls?: string; rise?: number }) {
  const f = useCurrentFrame(), p = k(f, at, at + 14), q = out === undefined ? 0 : k(f, out, out + 10);
  return <div style={{ position: "absolute", left: x, top: y, width: w, transform: `translate(${align === "center" ? "-50%" : "0"},-50%) translateY(${(1 - p) * rise - q * 16}px)`, opacity: p * (1 - q), fontSize: size, fontWeight: weight, color, textAlign: align, lineHeight: lh, letterSpacing: ls, fontFamily: font, whiteSpace: w ? "normal" : "nowrap" }}>{children}</div>;
}
export const Ic = ({ i: I, x, y, size = 96, color = C.ink, o = 1, s = 1, r = 0, sw = 1.75, dash, fill = "none" }: { i: LucideIcon; x: number; y: number; size?: number; color?: string; o?: number; s?: number; r?: number; sw?: number; dash?: string; fill?: string }) => <I style={{ position: "absolute", left: x - size / 2, top: y - size / 2, opacity: o, transform: `rotate(${r}deg) scale(${s})`, strokeDasharray: dash }} size={size} color={color} strokeWidth={sw} fill={fill} />;
/** Карточка с иконкой и подписью. */
export const Tile = ({ i, x, y, label, size = 220, p = 1, tone = C.sage, bg = C.white, ink = C.ink, dy = 0, r = 0, sub, dash, o }: { i: LucideIcon; x: number; y: number; label?: string; size?: number; p?: number; tone?: string; bg?: string; ink?: string; dy?: number; r?: number; sub?: string; dash?: boolean; o?: number }) => (
  <At x={x} y={y + dy} s={p} r={r} o={o ?? Math.min(1, p * 1.6)} w={size} h={size} style={{ borderRadius: size * 0.17, background: bg, border: dash ? `4px dashed ${tone}` : `2px solid ${tone}40`, boxShadow: dash ? "none" : "0 26px 50px -26px rgba(32,37,34,.38)" }}>
    <Ic i={i} x={size / 2 - (dash ? 4 : 2)} y={label ? size * 0.345 : size / 2 - 2} size={size * 0.4} color={tone} sw={1.7} />{label && <div style={{ position: "absolute", left: 2, right: 2, top: size * 0.57, height: size * 0.39, display: "grid", placeItems: "center", alignContent: "center", textAlign: "center", fontSize: size * Math.min(0.142, 1.42 / Math.max(...label.split(" ").map((v) => v.length))), fontWeight: 600, color: ink, lineHeight: 1.12, letterSpacing: "-0.02em" }}>{label}{sub && <div style={{ fontWeight: 500, fontSize: size * 0.1, color: C.mute, marginTop: 4 }}>{sub}</div>}</div>}</At>);
export const Tag = ({ x, y, p = 1, children, bg = C.char, color = C.ivory, size = 34 }: { x: number; y: number; p?: number; children: React.ReactNode; bg?: string; color?: string; size?: number }) => <At x={x} y={y} s={0.8 + 0.2 * p} o={Math.min(1, p * 1.5)} style={{ background: bg, color, borderRadius: 999, padding: `${size * 0.38}px ${size * 0.8}px`, fontSize: size, fontWeight: 600, whiteSpace: "nowrap", letterSpacing: "-0.01em", boxShadow: "0 14px 30px -16px rgba(32,37,34,.5)" }}>{children}</At>;
/** Линия, которая рисуется от 0 до p. */
export const Path = ({ d, p = 1, color = C.sage, w = 6, dash, head }: { d: string; p?: number; color?: string; w?: number; dash?: number; head?: boolean }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}>{head && <defs><marker id={`h${color.slice(1)}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1 8 5 1 9" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></marker></defs>}
    {dash === undefined ? <path d={d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" markerEnd={head && p > 0.97 ? `url(#h${color.slice(1)})` : undefined} /> : <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray="14 16" strokeDashoffset={-dash} opacity={p} markerEnd={head ? `url(#h${color.slice(1)})` : undefined} />}</svg>);
/** Переход между сценами и подпись раздела. */
export function Stage({ children, dur, dark, chapter, tag }: { children: React.ReactNode; dur: number; dark?: boolean; chapter: string; tag: string }) {
  const f = useCurrentFrame(), a = k(f, 0, 12), z = k(f, dur - 10, dur);
  return <AbsoluteFill style={{ opacity: a * (1 - z), transform: `translateY(${(1 - a) * 18}px)` }}>{children}
    <div style={{ position: "absolute", left: 72, top: 56, display: "flex", gap: 18, alignItems: "center", fontFamily: FONT, fontSize: 26, fontWeight: 600, color: dark ? C.muteD : C.mute }}><span style={{ width: 12, height: 12, borderRadius: 6, background: C.sage }} />{tag}<span style={{ fontWeight: 500, opacity: 0.8 }}>{chapter}</span></div></AbsoluteFill>;
}
/** Печатающийся текст. */
export const typed = (s: string, f: number, at: number, cps = 26) => s.slice(0, Math.max(0, Math.floor(((f - at) / FPS) * cps)));
