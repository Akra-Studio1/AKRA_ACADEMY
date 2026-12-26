// Каталог курсов (CUR-A3, CUR-A4). Главный источник — база (функция catalog): владелец меняет названия и цены в админке.
// courses.json собирается скриптом scripts/build-catalog.py и показывается сразу, пока ответ базы в пути или она не подключена.
import { useEffect, useState } from "react";
import data from "./courses.json";
import { supabase } from "@/lib/supabase";
import { BriefcaseBusiness, Code2, Wallet } from "lucide-react";
import type { Style } from "@/scene/terrain";
import type { Lang } from "@/i18n/strings";

export type L10n = Record<Lang, string>;
export type Lesson = { n: string; title: L10n; id?: string; ready?: boolean };
export type Module = { n: number; title: L10n; goal: L10n; lessons: Lesson[] };
export type Section = { id: string; title: L10n; modules: number[] };
export type Course = { id: string; name: string; goal: L10n; sections: Section[]; modules: Module[]; uid?: string; price?: number; sales_open?: boolean; months?: number };

export const COURSES = data as Course[];
/** terrain — характер горы курса: острые грани, плавные холмы, ступени. */
export const COURSE_LOOK: Record<string, { icon: typeof Code2; tint: string; ink: string; terrain: Style; seed: number }> = {
  techlab: { icon: Code2, tint: "bg-info-700/10", ink: "text-info-700", terrain: "sharp", seed: 11 },
  finwise: { icon: Wallet, tint: "bg-sage/20", ink: "text-sage-800", terrain: "smooth", seed: 23 },
  bizcore: { icon: BriefcaseBusiness, tint: "bg-lavender/20", ink: "text-lavender-700", terrain: "step", seed: 5 },
};
export const lessonCount = (c: Course) => c.modules.reduce((n, m) => n + m.lessons.length, 0);
export const TOTAL_LESSONS = COURSES.reduce((n, c) => n + lessonCount(c), 0);

let cached: Course[] | null = null;
export function useCatalog(): Course[] {
  const [list, set] = useState<Course[]>(cached ?? COURSES);
  useEffect(() => {
    if (cached || !supabase) return;
    let alive = true;
    void supabase.rpc("catalog").then(({ data: d }) => { if (Array.isArray(d) && d.length) { cached = d as Course[]; if (alive) set(cached); } });
    return () => { alive = false; };
  }, []);
  return list;
}
