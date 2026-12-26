// Праздничные темы. Даты по календарю Asia/Almaty: тема действует с 00:00 первого дня до 23:59 последнего.
// Периоды не пересекаются (проверяет тест), поэтому одновременно активна только одна тема.
import type { Strings } from "@/i18n/strings";

export type HolidayId = "newyear" | "valentine" | "march8" | "nauryz" | "may7" | "aug13" | "sep1" | "halloween" | "dec16";
/** from и to — [месяц, день] включительно; период может переходить через Новый год. */
export type Holiday = { id: HolidayId; from: [number, number]; to: [number, number]; name: string; greet: keyof Strings };

export const HOLIDAYS: Holiday[] = [
  { id: "newyear", from: [12, 31], to: [1, 7], name: "Новый год", greet: "hol_newyear" },
  { id: "valentine", from: [2, 14], to: [2, 14], name: "14 февраля", greet: "hol_valentine" },
  { id: "march8", from: [3, 8], to: [3, 8], name: "8 Марта", greet: "hol_march8" },
  { id: "nauryz", from: [3, 21], to: [3, 23], name: "Наурыз", greet: "hol_nauryz" },
  { id: "may7", from: [5, 7], to: [5, 7], name: "7 мая", greet: "hol_may7" },
  { id: "aug13", from: [8, 13], to: [8, 13], name: "Royal AKRA", greet: "hol_aug13" },
  { id: "sep1", from: [9, 1], to: [9, 1], name: "1 сентября", greet: "hol_sep1" },
  { id: "halloween", from: [10, 31], to: [10, 31], name: "Хэллоуин", greet: "hol_halloween" },
  { id: "dec16", from: [12, 16], to: [12, 16], name: "День Независимости", greet: "hol_dec16" },
];
const inside = (h: Holiday, m: number, d: number) => { const k = m * 100 + d, a = h.from[0] * 100 + h.from[1], b = h.to[0] * 100 + h.to[1]; return a <= b ? k >= a && k <= b : k >= a || k <= b; };

/** Дата в Алматы как {year, month, day}, независимо от часового пояса устройства. */
export function almatyDate(now: Date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(now).filter((x) => x.type !== "literal").map((x) => [x.type, Number(x.value)]));
  return { year: p.year as number, month: p.month as number, day: p.day as number };
}

/** Настройки владельца (platform_settings): режим и видимость персональной темы 13 августа. */
export type HolidaySettings = { mode: "auto" | "off" | HolidayId; founderVisibility: "all" | "owner" | "off" };
export const DEFAULT_SETTINGS: HolidaySettings = { mode: "auto", founderVisibility: "all" };

export function activeHoliday(now: Date, s: HolidaySettings, isOwner: boolean): Holiday | null {
  if (s.mode === "off") return null;
  const h = s.mode === "auto" ? HOLIDAYS.find((x) => { const d = almatyDate(now); return inside(x, d.month, d.day); }) : HOLIDAYS.find((x) => x.id === s.mode);
  if (!h) return null;
  if (h.id === "aug13" && (s.founderVisibility === "off" || (s.founderVisibility === "owner" && !isOwner))) return null;
  return h;
}
