import { describe, expect, it } from "vitest";
import { COURSES, lessonCount } from "./catalog";
import { plural } from "@/i18n/plural";
import { STRINGS } from "@/i18n/strings";

describe("каталог курсов (CUR-A3, CUR-A4)", () => {
  it("116 уроков: 40 / 36 / 40, разделы 4 / 3 / 4", () => {
    expect(COURSES.map(lessonCount)).toEqual([40, 36, 40]);
    expect(COURSES.map((c) => c.sections.length)).toEqual([4, 3, 4]);
  });
  it("каждый модуль входит ровно в один раздел", () => COURSES.forEach((c) =>
    expect(c.sections.flatMap((s) => s.modules).sort((a, b) => a - b)).toEqual(c.modules.map((m) => m.n))));
  it("все тексты есть на RU, KK и EN — без fallback", () => {
    const texts = COURSES.flatMap((c) => [c.goal, ...c.sections.map((s) => s.title), ...c.modules.flatMap((m) => [m.title, m.goal, ...m.lessons.map((l) => l.title)])]);
    for (const x of texts) for (const l of ["ru", "kk", "en"] as const) expect(x[l].trim().length).toBeGreaterThan(0);
  });
  it("строки интерфейса: одинаковый набор ключей, пустых нет", () => {
    const keys = Object.keys(STRINGS.ru).sort();
    for (const l of ["kk", "en"] as const) { expect(Object.keys(STRINGS[l]).sort()).toEqual(keys); Object.values(STRINGS[l]).forEach((v) => expect(v.length).toBeGreaterThan(0)); }
  });
  it("склонение", () => {
    expect([1, 3, 5, 21, 116].map((n) => plural("ru", n, "lesson"))).toEqual(["урок", "урока", "уроков", "урок", "уроков"]);
    expect(plural("en", 1, "lesson") + "/" + plural("en", 4, "lesson")).toBe("lesson/lessons");
    expect(plural("kk", 40, "lesson")).toBe("сабақ");
  });
});
