// Небольшой набор элементов кабинета и админки поверх утверждённых токенов (Calm Premium Learning).
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { t as tr } from "@/shared/motion/presets";
import { Button } from "./Button";

export const Card = ({ className, ...p }: ComponentProps<"section">) => <section className={cn("card-face rounded-card border border-line p-5 sm:p-6", className)} {...p} />;
export const field = "h-11 w-full rounded-control border border-border-input bg-surface px-3.5 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-muted/70 focus-visible:ring-2 focus-visible:ring-sage-800/40 disabled:opacity-60";
export function Field({ label, hint, error, className, children }: { label: string; hint?: ReactNode; error?: string; className?: string; children: ReactNode }) {
  return <label className={cn("block text-sm font-medium text-ink", className)}><span className="mb-1.5 block">{label}</span>{children}{hint && <span className="mt-1.5 block text-[13px] font-normal leading-snug text-ink-muted">{hint}</span>}{error && <span role="alert" className="mt-1.5 block text-[13px] font-normal text-error-700">{error}</span>}</label>;
}
const TONE = { neutral: "border-line bg-ground text-ink-muted", ok: "border-success-700/25 bg-success-700/10 text-success-700", warn: "border-warning-700/25 bg-warning-700/10 text-warning-700", bad: "border-error-700/25 bg-error-700/10 text-error-700", info: "border-info-700/25 bg-info-700/10 text-info-700", violet: "border-lavender-700/25 bg-lavender-700/10 text-lavender-700" };
export type Tone = keyof typeof TONE;
export const Badge = ({ tone = "neutral", className, ...p }: ComponentProps<"span"> & { tone?: Tone }) => <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", TONE[tone], className)} {...p} />;
export function Bar({ value, className, tone = "bg-sage-700", label }: { value: number; className?: string; tone?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return <div role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label} className={cn("h-2 overflow-hidden rounded-full bg-ink/10 shadow-[inset_0_1px_2px_rgb(0_0_0/.08)]", className)}><motion.div className={cn("bar-fill h-full rounded-full", tone)} initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }} /></div>;
}
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-pulse rounded-control bg-ink/6", className)} />;
export function Empty({ icon: I, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return <div className="flex flex-col items-center rounded-card border border-dashed border-border-input/60 bg-surface/50 px-6 py-12 text-center"><span className="grid size-12 place-items-center rounded-full bg-sage/15 text-sage-800"><I className="size-6" /></span><h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>{text && <p className="mt-1.5 max-w-md text-[15px] leading-relaxed text-ink-muted">{text}</p>}{children && <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>}</div>;
}
export function Note({ tone = "info", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <p role="note" className={cn("flex gap-2.5 rounded-control border p-3.5 text-sm leading-relaxed", TONE[tone], className)}><CircleAlert className="mt-0.5 size-4 shrink-0" /><span>{children}</span></p>;
}
export const PageHead = ({ title, text, children }: { title: ReactNode; text?: ReactNode; children?: ReactNode }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><h1 className="text-[28px] font-semibold leading-tight text-ink sm:text-[38px]">{title}</h1>{text && <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-ink-muted">{text}</p>}</div>{children && <div className="flex flex-wrap gap-2.5">{children}</div>}</header>
);

/** Окно поверх страницы: родной <dialog> сам держит фокус и закрывается по Esc. */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} className={cn("m-auto w-[calc(100vw-2rem)] rounded-panel border border-line bg-paper p-0 text-ink shadow-[0_30px_80px_-30px_rgba(32,37,34,.5)] backdrop:bg-charcoal/45 backdrop:backdrop-blur-[2px]", wide ? "max-w-3xl" : "max-w-lg")}>
    {open && <div className="p-5 sm:p-7"><div className="mb-4 flex items-start justify-between gap-4"><h2 id={id} className="text-xl font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="×" className="-mr-1 -mt-1 rounded-control p-2 text-ink-muted hover:bg-ink/5 hover:text-ink"><X className="size-5" /></button></div>{children}</div>}
  </dialog>;
}

/** Короткие уведомления о результате действия. */
type Toast = { id: number; text: string; bad?: boolean };
const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, set] = useState<Toast[]>([]), n = useRef(0);
  const push = useCallback((text: string, bad?: boolean) => { const id = ++n.current; set((l) => [...l.slice(-2), { id, text, bad }]); setTimeout(() => set((l) => l.filter((x) => x.id !== id)), bad ? 7000 : 4000); }, []);
  return <ToastCtx.Provider value={push}>{children}
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex flex-col items-center gap-2 lg:bottom-6"><AnimatePresence>{list.map((x) => (
      <motion.div key={x.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: tr.slow }} exit={{ opacity: 0, y: 6, transition: tr.fast }} className="pointer-events-auto flex max-w-md items-start gap-2.5 rounded-control bg-charcoal px-4 py-3 text-sm leading-snug text-ivory shadow-lg">
        {x.bad ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#E3A9A9]" /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-[#A9C4B0]" />}{x.text}</motion.div>))}</AnimatePresence></div>
  </ToastCtx.Provider>;
}
/** Состояния запроса одним элементом: скелет, ошибка с повтором, содержимое. */
export function Load<T>({ q, skeleton, retry, message, children }: { q: { data?: T; error?: { code: string }; loading: boolean; reload: () => void }; skeleton?: ReactNode; retry: string; message: (code: string) => string; children: (d: T) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.error) return <div role="alert" className="rounded-card border border-error-700/25 bg-surface p-8 text-center"><p className="text-[15px] text-ink">{message(q.error.code)}</p><Button variant="secondary" className="mt-4" onClick={q.reload}>{retry}</Button></div>;
  return <>{skeleton ?? <div className="space-y-4"><Skeleton className="h-28 rounded-card" /><Skeleton className="h-44 rounded-card" /><Skeleton className="h-28 rounded-card" /></div>}</>;
}
