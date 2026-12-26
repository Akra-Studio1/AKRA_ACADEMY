// Краски пейзажа: по времени Алматы в обычный день и свои для каждого праздника. Верх неба всегда тёмный — на нём светлый текст.
import { almatyHour } from "@/lib/format";
import type { HolidayId } from "@/holiday/themes";
export type Look = { sky: [string, string, string]; far: string; mid: string; near: string; lit: string; shade: string; cap: string; star: string; stars: number; bare?: true };
const T: Record<"dawn" | "day" | "dusk" | "night", Look> = {
  dawn: { sky: ["#2A2745", "#5D5383", "#D3A7A0"], far: "#8B7A9B", mid: "#5C5377", near: "#1E2A28", lit: "#8D86A8", shade: "#453F62", cap: "#F6E6DE", star: "#FFE3B0", stars: 26 },
  day: { sky: ["#23423C", "#47705F", "#BFD3BE"], far: "#8FAF9D", mid: "#5E8271", near: "#1F3630", lit: "#8CA79A", shade: "#3F5D55", cap: "#F4F7F1", star: "#FFF1C4", stars: 0 },
  dusk: { sky: ["#211C3A", "#54427D", "#D28F8C"], far: "#86699A", mid: "#4F416F", near: "#1B2527", lit: "#8A79A8", shade: "#3A3158", cap: "#F3DEE0", star: "#FFD9A0", stars: 34 },
  night: { sky: ["#0D1418", "#1C2A33", "#4A4A70"], far: "#3E4562", mid: "#2B3348", near: "#0F1716", lit: "#566079", shade: "#232B3E", cap: "#DDE4EE", star: "#FFF4D6", stars: 90 },
};
export const HOLIDAY_LOOK: Record<HolidayId, Look> = {
  newyear: { sky: ["#0A1430", "#1D3566", "#7FA3CF"], far: "#6787B4", mid: "#3D5C8E", near: "#E6EEF8", lit: "#C7D8EC", shade: "#6E8CB8", cap: "#FFFFFF", star: "#FFE9A8", stars: 110 },
  valentine: { sky: ["#2A1236", "#6E2C62", "#E8939E"], far: "#A65C86", mid: "#6C3465", near: "#2B1532", lit: "#B26A94", shade: "#532750", cap: "#FBE3E4", star: "#FFD3D8", stars: 60 },
  march8: { sky: ["#45306E", "#9273BC", "#FBCBC8"], far: "#C3A5D2", mid: "#A287BF", near: "#3C6A4A", lit: "#D3BCE3", shade: "#8A6CAF", cap: "#FFF5F4", star: "#FFE9BF", stars: 0 },
  nauryz: { sky: ["#1F4A4F", "#4E9183", "#F6D58E"], far: "#8DB99B", mid: "#5E9A63", near: "#2C5E35", lit: "#A9C48D", shade: "#4F8157", cap: "#FFFBEA", star: "#FFCF5C", stars: 0, bare: true },
  may7: { sky: ["#0F1C33", "#2B4569", "#9DB0C0"], far: "#6F87A0", mid: "#425A77", near: "#1C2A2B", lit: "#8194A8", shade: "#2F425B", cap: "#F2F4F2", star: "#FFE4A6", stars: 30 },
  aug13: { sky: ["#0B0910", "#1F1730", "#5A3B52"], far: "#3F2D46", mid: "#291F33", near: "#0D0B11", lit: "#6B5560", shade: "#241B2B", cap: "#E9C873", star: "#F5D88A", stars: 80 },
  sep1: { sky: ["#17352F", "#24564A", "#E2B66A"], far: "#5F8C6C", mid: "#36694F", near: "#16302A", lit: "#D79A4E", shade: "#7B5330", cap: "#FFF3D6", star: "#FFE08A", stars: 0 },
  halloween: { sky: ["#0C0814", "#2B1440", "#D4622A"], far: "#54285A", mid: "#2F173C", near: "#09060D", lit: "#4C2B57", shade: "#1D1028", cap: "#E88B45", star: "#FFE7B5", stars: 50, bare: true },
  dec16: { sky: ["#064E72", "#0092BC", "#BFEAF2"], far: "#6FC3D6", mid: "#2F93AE", near: "#0B4A63", lit: "#CDEFF4", shade: "#4AA6BE", cap: "#FFFFFF", star: "#FFD64A", stars: 0, bare: true },
};
const forced = () => { try { return Number(new URLSearchParams(location.search).get("hour") ?? NaN); } catch { return NaN; } };
export const partOfDay = (h = Number.isNaN(forced()) ? almatyHour() : forced()) => (h < 5 || h >= 21 ? "night" : h < 9 ? "dawn" : h < 17 ? "day" : "dusk") as keyof typeof T;
export const lookFor = (h: HolidayId | null | undefined): Look => (h ? HOLIDAY_LOOK[h] : T[partOfDay()]);
