import { describe, expect, it } from "vitest";
import { activeHoliday, almatyDate, DEFAULT_SETTINGS as S } from "./themes";

describe("праздничные темы (Asia/Almaty)", () => {
  it("1 января в Алматы наступает раньше, чем по UTC", () => {
    expect(activeHoliday(new Date("2026-12-31T19:30:00Z"), S, false)?.id).toBe("newyear"); // 00:30 в Алматы
    expect(activeHoliday(new Date("2026-12-31T18:30:00Z"), S, false)).toBeNull(); // 23:30 31 декабря
  });
  it("тема выключается в 00:00 следующего дня", () => {
    expect(activeHoliday(new Date("2026-12-16T18:59:00Z"), S, false)?.id).toBe("dec16");
    expect(activeHoliday(new Date("2026-12-16T19:00:00Z"), S, false)).toBeNull();
  });
  it("все пять утверждённых дат и только они", () => {
    const on = ["2027-01-01", "2027-03-08", "2027-05-07", "2027-08-13", "2027-12-16"].map((d) => activeHoliday(new Date(d + "T06:00:00Z"), S, false)?.id);
    expect(on).toEqual(["newyear", "march8", "may7", "aug13", "dec16"]);
    expect(activeHoliday(new Date("2027-09-01T06:00:00Z"), S, false)).toBeNull(); // День знаний не утверждён (HOL-P1)
  });
  it("ручное управление владельцем", () => {
    expect(activeHoliday(new Date("2027-01-01T06:00:00Z"), { ...S, mode: "off" }, false)).toBeNull();
    expect(activeHoliday(new Date("2027-06-01T06:00:00Z"), { ...S, mode: "march8" }, false)?.id).toBe("march8");
  });
  it("видимость темы 13 августа", () => {
    const d = new Date("2027-08-13T06:00:00Z");
    expect(activeHoliday(d, { ...S, founderVisibility: "owner" }, false)).toBeNull();
    expect(activeHoliday(d, { ...S, founderVisibility: "owner" }, true)?.id).toBe("aug13");
    expect(activeHoliday(d, { ...S, founderVisibility: "off" }, true)).toBeNull();
  });
  it("almatyDate", () => expect(almatyDate(new Date("2026-03-07T20:00:00Z"))).toEqual({ year: 2026, month: 3, day: 8 }));
});
