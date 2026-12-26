// Фон всего сайта: живой рельеф в обычный день, сцена праздника — в праздничный. На экране урока сцена спокойная: без частиц и игрушек.
import { Suspense, useEffect, useState } from "react";
import { useLocation } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { useHoliday } from "@/holiday/Holiday";
import { SCENES } from "@/holiday/scenes";
import { Contours } from "./Contours";
import { usePointer } from "./pointer";
export function Backdrop() {
  usePointer(); const h = useHoliday(), { pathname } = useLocation(), calm = pathname.startsWith("/app/lesson") || pathname.startsWith("/app/buy"), admin = pathname.startsWith("/admin"), S = h && !admin ? SCENES[h.id] : null, [aurora, setAurora] = useState(false);
  // Скрытая деталь: наберите на клавиатуре «akra» — над рельефом загорится сияние
  useEffect(() => { let s = "", id = 0; const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest?.("input,textarea,select")) return; s = (s + e.key.toLowerCase()).slice(-4); if (s === "akra" || s === "фкиф" || s === "акра") { s = ""; setAurora(true); clearTimeout(id); id = window.setTimeout(() => setAurora(false), 9000); } }; const show = () => { setAurora(true); clearTimeout(id); id = window.setTimeout(() => setAurora(false), 9000); }; addEventListener("keydown", k); document.addEventListener("akra:aurora", show); return () => { removeEventListener("keydown", k); document.removeEventListener("akra:aurora", show); clearTimeout(id); }; }, []);
  return <>
    <div aria-hidden className="page-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden"><Contours />{S && <Suspense fallback={null}><S.Back key={h!.id} calm={calm} /></Suspense>}
      <AnimatePresence>{aurora && <motion.div className="aurora absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.2 }} />}</AnimatePresence></div>
    {S && !calm && <Suspense fallback={null}><S.Toy key={h!.id} /></Suspense>}
  </>;
}
