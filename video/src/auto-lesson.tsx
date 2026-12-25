// Урок, собранный из текстового сценария: данные готовит timeline.py (build/<урок>/lesson.json).
import React from "react";
import data from "@data";
import { Auto, AutoTitle, isDark, type AutoScene } from "./auto";
const D = data as unknown as { course: string; n: string; title: string; scenes: AutoScene[] };
export const SCENES = D.scenes.map((s) => ({ c: () => <Auto scene={s} />, dark: isDark(s.type), chapter: s.title }));
export const Title = () => <AutoTitle course={D.course} n={D.n} title={D.title} />, TITLE_AFTER = 0, TAG = `${D.course} ${D.n}`;
