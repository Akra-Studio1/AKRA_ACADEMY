// Каталог курсов (CUR-A3, CUR-A4). Данные собираются скриптом scripts/build-catalog.py из утверждённой карты.
import data from "./courses.json";
import { BriefcaseBusiness, Code2, Wallet } from "lucide-react";
import type { Lang } from "@/i18n/strings";

export type L10n = Record<Lang, string>;
export type Lesson = { n: string; title: L10n };
export type Module = { n: number; title: L10n; goal: L10n; lessons: Lesson[] };
export type Section = { id: string; title: L10n; modules: number[] };
export type Course = { id: string; name: string; goal: L10n; sections: Section[]; modules: Module[] };

export const COURSES = data as Course[];
export const COURSE_LOOK: Record<string, { icon: typeof Code2; tint: string; ink: string }> = {
  techlab: { icon: Code2, tint: "bg-info-700/10", ink: "text-info-700" },
  finwise: { icon: Wallet, tint: "bg-sage/20", ink: "text-sage-800" },
  bizcore: { icon: BriefcaseBusiness, tint: "bg-lavender/20", ink: "text-lavender-700" },
};
export const lessonCount = (c: Course) => c.modules.reduce((n, m) => n + m.lessons.length, 0);
export const TOTAL_LESSONS = COURSES.reduce((n, c) => n + lessonCount(c), 0);
