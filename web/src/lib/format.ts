// Деньги, даты и длительность по языку интерфейса; время — всегда Алматы.
import type { Lang } from "@/i18n/strings";
const LOC: Record<Lang, string> = { ru: "ru-KZ", kk: "kk-KZ", en: "en-GB" }, TZ = "Asia/Almaty";
export const money = (v: number | string | null | undefined) => v == null ? "—" : new Intl.NumberFormat("ru-RU", { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(Number(v)) + " ₸";
export const date = (v: string | null | undefined, l: Lang = "ru", o: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) => v ? new Intl.DateTimeFormat(LOC[l], { timeZone: TZ, ...o }).format(new Date(v)) : "—";
export const dateTime = (v: string | null | undefined, l: Lang = "ru") => date(v, l, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const daysLeft = (v: string) => Math.max(0, Math.ceil((new Date(v).getTime() - Date.now()) / 864e5));
/** Час в Алматы — для приветствия. */
export const almatyHour = (d = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(d));
/** Русское склонение для админки: ruPlural(3, "продажа", "продажи", "продаж"). */
export const ruPlural = (n: number, one: string, few: string, many: string) => { const r = new Intl.PluralRules("ru").select(n); return `${n} ${r === "one" ? one : r === "few" ? few : many}`; };
