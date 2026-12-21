// Учитываем «уменьшить движение»: Anime.js-сценарии не запускаются.
export const prefersReducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
