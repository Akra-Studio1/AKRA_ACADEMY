// Праздничная система: какая тема действует сейчас (календарь Asia/Almaty, решение владельца или предпросмотр) и приветствие.
// Сами сцены — в holiday/scenes, цвета поверхностей — в holiday/themes.css, краски пейзажа — в scene/look.ts.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { EyeOff, X } from "lucide-react";
import { activeHoliday, almatyDate, DEFAULT_SETTINGS, type Holiday, type HolidayId, type HolidaySettings, HOLIDAYS } from "./themes";
import { useAuth } from "@/auth/Auth";
import { supabase } from "@/lib/supabase";
import { store } from "@/lib/storage";
import { useI18n } from "@/i18n/I18n";
import { t as tr } from "@/shared/motion/presets";
import "./themes.css";

const Ctx = createContext<{ h: Holiday | null; preview: boolean; stop: () => void }>({ h: null, preview: false, stop: () => {} });
export const useHoliday = () => useContext(Ctx).h;

async function loadSettings(): Promise<HolidaySettings> {
  if (!supabase) return DEFAULT_SETTINGS;
  const { data } = await supabase.from("platform_settings").select("key,value").in("key", ["holiday.mode", "holiday.founder_visibility"]);
  const get = (k: string) => data?.find((r) => r.key === k)?.value as string | undefined;
  return { mode: (get("holiday.mode") as HolidaySettings["mode"]) ?? "auto", founderVisibility: (get("holiday.founder_visibility") as HolidaySettings["founderVisibility"]) ?? "all" };
}
// Предпросмотр: ?holiday=newyear. Живёт до закрытия вкладки, на сервере и у других людей ничего не меняет.
const KEY = "akra.preview";
const readPreview = () => { try { const q = new URLSearchParams(location.search).get("holiday"); if (q !== null) sessionStorage.setItem(KEY, q); return sessionStorage.getItem(KEY); } catch { return null; } };

export function HolidayProvider({ children }: { children: ReactNode }) {
  const { owner } = useAuth(), [settings, setSettings] = useState(DEFAULT_SETTINGS), [preview, setPreview] = useState(readPreview), [day, setDay] = useState(() => JSON.stringify(almatyDate()));
  useEffect(() => { loadSettings().then(setSettings).catch(() => {}); }, []);
  useEffect(() => { const id = setInterval(() => setDay(JSON.stringify(almatyDate())), 60_000); return () => clearInterval(id); }, []); // в полночь тема сменится сама
  const shown = HOLIDAYS.find((x) => x.id === (preview as HolidayId)), h = useMemo(() => shown ?? activeHoliday(new Date(), settings, owner), [shown, settings, owner, day]);
  useEffect(() => { if (h) document.documentElement.dataset.theme = h.id; else delete document.documentElement.dataset.theme; }, [h]);
  const v = useMemo(() => ({ h, preview: !!shown, stop: () => { try { sessionStorage.removeItem(KEY); } catch { /* хранилище недоступно */ } setPreview(null); } }), [h, shown]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

/** Приветствие: один раз за праздник (ключ — тема и год). В предпросмотре — каждый раз, плюс кнопка выхода. */
export function HolidayGreeting() {
  const { h, preview, stop } = useContext(Ctx), { t } = useI18n(), key = h ? `akra.greeted.${h.id}.${almatyDate().year}` : "", [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); if (!h || (!preview && store.get(key))) return; const id = setTimeout(() => setOpen(true), 1400); return () => clearTimeout(id); }, [h, key, preview]);
  const close = () => { if (!preview) store.set(key, "1"); setOpen(false); };
  return <>
    <AnimatePresence>{open && h && (
      <motion.div role="status" initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 260, damping: 22 } }} exit={{ opacity: 0, y: 8, transition: tr.fast }} className="card-face no-deco fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-md items-start gap-3 rounded-card border border-line p-4 sm:inset-x-auto sm:right-6 lg:bottom-6">
        <span className="mt-1 size-3 shrink-0 rotate-45 rounded-[3px]" style={{ background: "var(--holiday-accent)" }} /><p className="flex-1 text-[15px] leading-snug text-ink">{t[h.greet]}</p>
        <button onClick={close} aria-label={t.holiday_close} className="rounded-sm p-1 text-ink-muted hover:text-ink"><X className="size-4" /></button></motion.div>)}</AnimatePresence>
    {preview && <button onClick={stop} className="fixed left-1/2 top-2 z-[80] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-charcoal px-3.5 py-1.5 text-xs font-medium text-ivory shadow-lg"><EyeOff className="size-3.5" />{h?.name}</button>}
  </>;
}
