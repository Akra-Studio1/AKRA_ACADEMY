// Праздничные темы (HOL-A1). Даты по календарю Asia/Almaty; тема действует с 00:00 до 23:59 этого дня.
// Дополнительные даты (1 сентября, День учителя — HOL-P1) не активируются до утверждения владельцем.
import type { Strings } from "@/i18n/strings";

export type HolidayId = "newyear" | "march8" | "may7" | "dec16" | "aug13";
export type Holiday = { id: HolidayId; month: number; day: number; accent: string; accent2: string; greet: keyof Strings; national: boolean };

export const HOLIDAYS: Holiday[] = [
  { id: "newyear", month: 1, day: 1, accent: "#B08A3E", accent2: "#5D7997", greet: "hol_newyear", national: false },
  { id: "march8", month: 3, day: 8, accent: "#B7798A", accent2: "#82749D", greet: "hol_march8", national: false },
  { id: "may7", month: 5, day: 7, accent: "#2F4A7A", accent2: "#5E7263", greet: "hol_may7", national: false },
  { id: "dec16", month: 12, day: 16, accent: "#00A3C4", accent2: "#C9A227", greet: "hol_dec16", national: true },
  { id: "aug13", month: 8, day: 13, accent: "#756691", accent2: "#667C6B", greet: "hol_aug13", national: false },
];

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
  const h = s.mode === "auto" ? HOLIDAYS.find((x) => { const d = almatyDate(now); return x.month === d.month && x.day === d.day; }) : HOLIDAYS.find((x) => x.id === s.mode);
  if (!h) return null;
  if (h.id === "aug13" && (s.founderVisibility === "off" || (s.founderVisibility === "owner" && !isOwner))) return null;
  return h;
}
