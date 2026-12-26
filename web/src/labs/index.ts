// Лаборатории уроков: ключ — курс и номер урока. Каждая грузится отдельным файлом, только когда её открыли.
// Лаборатория — тренажёр: AP за неё нет, очки даёт практика урока, которую проверяет сервер.
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
type Lab = { title: string; about: string; C: LazyExoticComponent<ComponentType> };
const lab = (title: string, about: string, load: () => Promise<{ default: ComponentType }>): Lab => ({ title, about, C: lazy(load) });
export const LABS: Record<string, Lab> = {
  "techlab/1.1": lab("Сборочный стол", "Соберите компьютер и найдите деталь, которая тормозит остальных.", () => import("./techlab-1-1")),
  "techlab/1.2": lab("Найди за 10 секунд", "Один файл, хаос и порядок. Секундомер покажет разницу.", () => import("./techlab-1-2")),
  "techlab/1.3": lab("Диспетчер сети", "Режьте кабели, отправляйте пакеты и раскрывайте поломки.", () => import("./techlab-1-3")),
  "finwise/1.1": lab("Машина времени цен", "Что купят 100 000 ₸ через пять, десять и пятнадцать лет.", () => import("./finwise-1-1")),
  "finwise/1.2": lab("Маршрут цели", "Три ручки, срок и неожиданности: дойдёт ли план до вершины.", () => import("./finwise-1-2")),
  "finwise/1.3": lab("Месяц Данияра", "Четыре конверта и тридцать дней, о которых вы ничего не знаете.", () => import("./finwise-1-3")),
  "bizcore/1.1": lab("Money Lab", "Миллион выручки. Сколько из него ваше?", () => import("./bizcore-1-1")),
  "bizcore/1.2": lab("Радар идей", "Послушайте район и проверьте идею дешевле, чем за 5 000 ₸.", () => import("./bizcore-1-2")),
  "bizcore/1.3": lab("Карта рисков", "Сто лет одной кофейни: сколько из них она переживёт?", () => import("./bizcore-1-3")),
};
