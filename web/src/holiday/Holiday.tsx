// Праздничная система: тема по календарю Asia/Almaty, ручное управление владельцем (platform_settings),
// декоративная полоса с одной анимацией Anime.js и приветствие один раз за праздник.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { activeHoliday, almatyDate, DEFAULT_SETTINGS, type Holiday, type HolidayId, type HolidaySettings, HOLIDAYS } from "./themes";
import { supabase } from "@/lib/supabase";
import { store } from "@/lib/storage";
import { useI18n } from "@/i18n/I18n";
import { prefersReducedMotion } from "@/shared/motion/reduced";
import { t as tr } from "@/shared/motion/presets";

const Ctx = createContext<Holiday | null>(null);
export const useHoliday = () => useContext(Ctx);

async function loadSettings(): Promise<HolidaySettings> {
  if (!supabase) return DEFAULT_SETTINGS;
  const { data } = await supabase.from("platform_settings").select("key,value").in("key", ["holiday.mode", "holiday.founder_visibility"]);
  const get = (k: string) => data?.find((r) => r.key === k)?.value as string | undefined;
  return { mode: (get("holiday.mode") as HolidaySettings["mode"]) ?? "auto", founderVisibility: (get("holiday.founder_visibility") as HolidaySettings["founderVisibility"]) ?? "all" };
}

export function HolidayProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  useEffect(() => { loadSettings().then(setSettings).catch(() => {}); }, []);
  // Предпросмотр темы: ?holiday=newyear (только отображение, ничего не меняет на сервере)
  const preview = new URLSearchParams(location.search).get("holiday") as HolidayId | null;
  const h = useMemo(() => (preview && HOLIDAYS.some((x) => x.id === preview) ? HOLIDAYS.find((x) => x.id === preview)! : activeHoliday(new Date(), settings, false)), [settings, preview]);
  useEffect(() => {
    const r = document.documentElement.style;
    r.setProperty("--holiday-accent", h?.accent ?? "var(--color-sage-700)");
    r.setProperty("--holiday-accent-2", h?.accent2 ?? "var(--color-lavender-700)");
  }, [h]);
  return <Ctx.Provider value={h}>{children}</Ctx.Provider>;
}

/* ───── Декор: SVG-полоса под шапкой. Национальный орнамент — только 16 декабря (HOL-A1). ───── */
const W = 1440;
function Art({ id }: { id: HolidayId }) {
  switch (id) {
    case "newyear": return <>{/* гирлянда: тонкая провисающая нить и мягкие огни; снег падает один раз */}
      <path className="hd-line" d={`M0 6 Q180 34 360 8 T720 8 T1080 8 T1440 6`} stroke="#8F977F" strokeWidth="1.2" fill="none" />
      {Array.from({ length: 24 }, (_, i) => { const x = 30 + i * 60, y = 8 + Math.abs(Math.sin((x / 360) * Math.PI)) * 22; return <circle key={i} className="hd-dot" cx={x} cy={y + 5} r="4" fill={i % 3 ? "#D8B46A" : "#F2E3B8"} opacity="0" />; })}
      {Array.from({ length: 36 }, (_, i) => <circle key={"s" + i} className="hd-snow" cx={(i * 997) % W} cy={-6} r={1.2 + (i % 3)} fill="#C9D6E3" opacity="0" />)}</>;
    case "march8": return <>{/* веточка мимозы и мелкие цветы */}
      <path className="hd-line" d="M40 44 C260 10 480 50 720 22 S1180 8 1400 36" stroke="#82749D" strokeWidth="1.2" fill="none" opacity=".7" />
      {Array.from({ length: 30 }, (_, i) => { const x = 60 + i * 46, y = 26 + Math.sin(i * 1.3) * 12; return <g key={i} className="hd-dot" opacity="0" transform={`translate(${x} ${y})`}>{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} rx="2.6" ry="5" transform={`rotate(${a}) translate(0 -4)`} fill={i % 2 ? "#E9C46A" : "#D9A7B5"} />)}<circle r="1.8" fill="#B7798A" /></g>; })}</>;
    case "may7": return <>{/* строгая геометрия: ломаная линия и ромбы, глубокий синий */}
      <path className="hd-line" d={Array.from({ length: 25 }, (_, i) => `${i ? "L" : "M"}${i * 60} ${i % 2 ? 14 : 36}`).join(" ")} stroke="#2F4A7A" strokeWidth="1.6" fill="none" />
      {Array.from({ length: 24 }, (_, i) => <rect key={i} className="hd-dot" x={i * 60 + 24} y={20} width="10" height="10" transform={`rotate(45 ${i * 60 + 29} 25)`} fill={i % 2 ? "#2F4A7A" : "#5E7263"} opacity="0" />)}</>;
    case "dec16": return <>{/* казахский орнамент «қошқар мүйіз» (бараньи рога) — голубой и золотой */}
      {Array.from({ length: 18 }, (_, i) => { const x = i * 80 + 40; return <path key={i} className="hd-line" stroke={i % 2 ? "#C9A227" : "#00A3C4"} strokeWidth="2" fill="none" strokeLinecap="round"
        d={`M${x} 44 L${x} 28 C${x} 12 ${x - 22} 10 ${x - 22} 24 C${x - 22} 32 ${x - 12} 32 ${x - 12} 26 M${x} 28 C${x} 12 ${x + 22} 10 ${x + 22} 24 C${x + 22} 32 ${x + 12} 32 ${x + 12} 26`} />; })}
      <path className="hd-line" d="M0 48 H1440" stroke="#C9A227" strokeWidth="1" opacity=".6" /></>;
    case "aug13": return <>{/* персональная тема основателя: монограмма AKRA и лёгкие искры */}
      <text x={W / 2} y={34} textAnchor="middle" fontSize="18" fontWeight="700" letterSpacing="8" fill="#756691" className="hd-dot" opacity="0">AKRA · 13.08</text>
      {Array.from({ length: 28 }, (_, i) => <path key={i} className="hd-dot" opacity="0" transform={`translate(${(i * 523) % W} ${10 + ((i * 37) % 32)})`} d="M0 -4 L1 -1 L4 0 L1 1 L0 4 L-1 1 L-4 0 L-1 -1Z" fill={i % 2 ? "#756691" : "#667C6B"} />)}</>;
  }
}

export function HolidayBand() {
  const h = useHoliday(), ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || !h) return;
    const dots = el.querySelectorAll(".hd-dot"), lines = el.querySelectorAll<SVGPathElement>(".hd-line"), snow = el.querySelectorAll(".hd-snow");
    if (prefersReducedMotion()) { dots.forEach((d) => d.setAttribute("opacity", "1")); return; }
    // Одна последовательная анимация при появлении (Anime.js, DS-A2); дальше декор неподвижен.
    // Anime.js грузится отдельно и только в праздничный день — на обычные страницы он не попадает.
    import("animejs").then(({ animate, stagger, svg }) => {
    lines.forEach((l) => animate(svg.createDrawable(l), { draw: ["0 0", "0 1"], duration: 1400, ease: "inOutQuad" }));
    animate(dots, { opacity: [0, 1], scale: [0.4, 1], delay: stagger(45, { start: 500 }), duration: 500, ease: "outQuad" });
    if (snow.length) animate(snow, { cy: [-6, () => 30 + Math.random() * 26], opacity: [0, 0.9, 0.6], delay: stagger(90), duration: 4200, ease: "outSine" });
    });
  }, [h]);
  if (!h) return null;
  return <div aria-hidden className="pointer-events-none h-14 overflow-hidden border-b border-line/70 bg-paper/60">
    <svg ref={ref} viewBox={`0 0 ${W} 56`} preserveAspectRatio="xMidYMid slice" className="h-full w-full"><Art id={h.id} /></svg>
  </div>;
}

/** Приветствие: один раз за праздник (ключ — тема и год), без повтора при обновлении страницы. */
export function HolidayGreeting() {
  const h = useHoliday(), { t } = useI18n();
  const key = h ? `akra.greeted.${h.id}.${almatyDate().year}` : "";
  const [open, setOpen] = useState(false);
  useEffect(() => { if (h && !store.get(key)) { const id = setTimeout(() => setOpen(true), 900); return () => clearTimeout(id); } }, [h, key]);
  const close = () => { store.set(key, "1"); setOpen(false); };
  return <AnimatePresence>{open && h && (
    <motion.div role="status" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: tr.slow }} exit={{ opacity: 0, y: 8, transition: tr.fast }}
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-start gap-3 rounded-card border border-line bg-white p-4 shadow-[0_12px_40px_-12px_rgba(32,37,34,.25)] sm:inset-x-auto sm:right-6">
      <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: h.accent }} />
      <p className="flex-1 text-[15px] leading-snug text-ink">{t[h.greet]}</p>
      <button onClick={close} aria-label={t.holiday_close} className="rounded-sm p-1 text-ink-muted hover:text-ink"><X className="size-4" /></button>
    </motion.div>)}</AnimatePresence>;
}
