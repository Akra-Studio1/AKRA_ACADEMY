import { describe, expect, it } from "vitest";
import { activeHoliday, almatyDate, DEFAULT_SETTINGS as S, HOLIDAYS } from "./themes";
const at = (iso: string, s = S, own = false) => activeHoliday(new Date(iso), s, own)?.id ?? null, noon = (d: string) => at(d + "T06:00:00Z");

describe("праздничные темы (Asia/Almaty)", () => {
  it("Новый год: с 00:00 31 декабря по 23:59 7 января, через границу года", () => {
    expect(at("2026-12-30T18:59:00Z")).toBeNull(); expect(at("2026-12-30T19:00:00Z")).toBe("newyear");
    expect(["2026-12-31", "2027-01-01", "2027-01-07"].map(noon)).toEqual(["newyear", "newyear", "newyear"]); expect(at("2027-01-07T18:59:00Z")).toBe("newyear"); expect(at("2027-01-07T19:00:00Z")).toBeNull();
  });
  it("Наурыз идёт три дня, остальные темы один", () => {
    expect(["2027-03-20", "2027-03-21", "2027-03-22", "2027-03-23", "2027-03-24"].map(noon)).toEqual([null, "nauryz", "nauryz", "nauryz", null]);
    expect(["2027-02-14", "2027-03-08", "2027-05-07", "2027-08-13", "2027-09-01", "2027-10-31", "2027-12-16"].map(noon)).toEqual(["valentine", "march8", "may7", "aug13", "sep1", "halloween", "dec16"]);
    expect(["2027-02-15", "2027-03-07", "2027-08-14", "2027-09-02", "2027-11-01", "2027-12-17"].map(noon)).toEqual([null, null, null, null, null, null]);
  });
  it("в любой день года активна не больше чем одна тема", () => {
    for (let i = 0; i < 366; i++) { const d = new Date(Date.UTC(2028, 0, 1 + i)), k = (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); const n = HOLIDAYS.filter((h) => { const a = h.from[0] * 100 + h.from[1], b = h.to[0] * 100 + h.to[1]; return a <= b ? k >= a && k <= b : k >= a || k <= b; }).length; expect(n).toBeLessThan(2); }
  });
  it("ручное управление владельцем", () => { expect(at("2027-01-01T06:00:00Z", { ...S, mode: "off" })).toBeNull(); expect(at("2027-06-01T06:00:00Z", { ...S, mode: "march8" })).toBe("march8"); });
  it("видимость темы 13 августа", () => { const d = "2027-08-13T06:00:00Z"; expect(at(d, { ...S, founderVisibility: "owner" })).toBeNull(); expect(at(d, { ...S, founderVisibility: "owner" }, true)).toBe("aug13"); expect(at(d, { ...S, founderVisibility: "off" }, true)).toBeNull(); });
  it("almatyDate", () => expect(almatyDate(new Date("2026-03-07T20:00:00Z"))).toEqual({ year: 2026, month: 3, day: 8 }));
});
