// Единые пресеты Motion (DS-A2): обычные переходы 150–250 мс, одна спокойная кривая. Anime.js — только в rewards.ts и holiday/.
import type { Transition, Variants } from "motion/react";
export const EASE = [0.2, 0.7, 0.2, 1] as const;
export const t = { fast: { duration: 0.15, ease: EASE }, base: { duration: 0.2, ease: EASE }, slow: { duration: 0.25, ease: EASE }, page: { duration: 0.35, ease: EASE } } satisfies Record<string, Transition>;
export const fadeUp: Variants = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } } };
export const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } };
export const page = { initial: { opacity: 0 }, animate: { opacity: 1, transition: t.base }, exit: { opacity: 0, transition: t.fast } };
