// Язык интерфейса и язык обучения независимы (DS: §5 директивы). Переключение не трогает прогресс — он хранится на сервере.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { STRINGS, type Lang, type Strings } from "./strings";
import { store } from "@/lib/storage";

type Ctx = { ui: Lang; learn: Lang; setUi: (l: Lang) => void; setLearn: (l: Lang) => void; t: Strings };
const I18n = createContext<Ctx | null>(null);
const pick = (v: string | null, d: Lang): Lang => (v === "ru" || v === "kk" || v === "en" ? v : d);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [ui, setUi] = useState<Lang>(() => pick(store.get("akra.ui"), "ru"));
  const [learn, setLearn] = useState<Lang>(() => pick(store.get("akra.learn"), "ru"));
  useEffect(() => { store.set("akra.ui", ui); document.documentElement.lang = ui; }, [ui]);
  useEffect(() => store.set("akra.learn", learn), [learn]);
  const v = useMemo(() => ({ ui, learn, setUi, setLearn, t: STRINGS[ui] }), [ui, learn]);
  return <I18n.Provider value={v}>{children}</I18n.Provider>;
}
export const useI18n = () => { const c = useContext(I18n); if (!c) throw new Error("I18nProvider отсутствует"); return c; };
