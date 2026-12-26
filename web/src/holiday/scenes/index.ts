// Сцены праздников. Каждая грузится отдельным файлом и только в свой день.
//  Back — фон всех страниц; Deco — фигуры в пейзаже главного экрана; Toy — интерактив темы.
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { P } from "@/scene/terrain";
import type { HolidayId } from "../themes";
/** busy — главная страница: слева заголовок, справа карточка, снизу полоса чисел. Фигуры встают в свободные места. */
export type DecoProps = { w: number; h: number; peak: P; busy?: boolean };
export type BackProps = { calm: boolean };
type Mod = { Back: ComponentType<BackProps>; Deco: ComponentType<DecoProps>; Toy?: ComponentType };
type Scene = { Back: LazyExoticComponent<ComponentType<BackProps>>; Deco: LazyExoticComponent<ComponentType<DecoProps>>; Toy: LazyExoticComponent<ComponentType> };
const scene = (load: () => Promise<Mod>): Scene => ({ Back: lazy(() => load().then((m) => ({ default: m.Back }))), Deco: lazy(() => load().then((m) => ({ default: m.Deco }))), Toy: lazy(() => load().then((m) => ({ default: m.Toy ?? (() => null) }))) });
export const SCENES: Record<HolidayId, Scene> = {
  newyear: scene(() => import("./newyear")), valentine: scene(() => import("./valentine")), march8: scene(() => import("./march8")), nauryz: scene(() => import("./nauryz")), may7: scene(() => import("./may7")),
  aug13: scene(() => import("./aug13")), sep1: scene(() => import("./sep1")), halloween: scene(() => import("./halloween")), dec16: scene(() => import("./dec16")),
};
