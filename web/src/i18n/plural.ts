// Склонение слов после числа: русский (1 урок, 3 урока, 5 уроков), английский (1 lesson, 2 lessons), казахский — форма не меняется.
import type { Lang } from "./strings";
type W = "lesson" | "module" | "section" | "course" | "language" | "month";
const F: Record<Lang, Record<W, string[]>> = {
  ru: { lesson: ["урок", "урока", "уроков"], module: ["модуль", "модуля", "модулей"], section: ["раздел", "раздела", "разделов"], course: ["курс", "курса", "курсов"], language: ["язык обучения", "языка обучения", "языков обучения"], month: ["месяц доступа", "месяца доступа", "месяцев доступа"] },
  kk: { lesson: ["сабақ"], module: ["модуль"], section: ["бөлім"], course: ["курс"], language: ["оқу тілі"], month: ["ай қолжетімділік"] },
  en: { lesson: ["lesson", "lessons"], module: ["module", "modules"], section: ["section", "sections"], course: ["course", "courses"], language: ["learning language", "learning languages"], month: ["month of access", "months of access"] },
};
export function plural(lang: Lang, n: number, w: W) {
  const f = F[lang][w]; if (f.length === 1) return f[0]!;
  if (lang === "en") return f[n === 1 ? 0 : 1]!;
  const r = new Intl.PluralRules("ru").select(n); return f[r === "one" ? 0 : r === "few" ? 1 : 2]!;
}
