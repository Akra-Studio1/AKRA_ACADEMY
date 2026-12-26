import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { Globe, GraduationCap, Menu, X } from "lucide-react";
import { useI18n } from "@/i18n/I18n";
import { useAuth } from "@/auth/Auth";
import { LANGS, type Lang } from "@/i18n/strings";
import { HolidayGreeting } from "@/holiday/Holiday";
import { button } from "@/shared/ui/Button";
import { cn } from "@/lib/cn";
import { EASE, t as tr } from "@/shared/motion/presets";

export const Logo = () => (
  <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-ink">
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden><rect width="32" height="32" rx="9" fill="#1D2622" /><path d="M9 23 16 8l7 15M11.5 18h9" stroke="#F1F1EA" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /><path d="M25 4.4l.9 2.7 2.7.9-2.7.9-.9 2.7-.9-2.7-2.7-.9 2.7-.9z" fill="var(--holiday-accent)" /></svg>
    <span className="font-display text-[17px]">AKRA <span className="font-normal text-ink-muted">Academy</span></span>
  </Link>
);

export function LangSwitch({ label, value, onChange, icon: I }: { label: string; value: Lang; onChange: (l: Lang) => void; icon: typeof Globe }) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={label} title={label}>
      <I className="size-4 text-ink-muted" aria-hidden />
      <div className="flex rounded-control border border-line bg-surface/60 p-0.5">
        {LANGS.map((l) => (
          <button key={l.id} onClick={() => onChange(l.id)} aria-pressed={value === l.id}
            className={cn("rounded-[7px] px-2 py-1 text-xs font-semibold transition-colors", value === l.id ? "bg-charcoal text-ivory" : "text-ink-muted hover:text-ink")}>{l.label}</button>
        ))}
      </div>
    </div>
  );
}

export function Layout() {
  const { t, ui, setUi, learn, setLearn } = useI18n(), { session } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const nav = [{ to: "/courses", label: t.nav_courses }, { to: "/?s=how", label: t.nav_how }];
  const langs = <><LangSwitch label={t.lang_ui} value={ui} onChange={setUi} icon={Globe} /><LangSwitch label={t.lang_learn} value={learn} onChange={setLearn} icon={GraduationCap} /></>;
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2">Skip</a>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-ground/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
          <Logo />
          <nav className="hidden gap-1 md:flex">{nav.map((n) => <NavLink key={n.to} to={n.to} className={({ isActive }) => cn("rounded-control px-3 py-2 text-[15px] text-ink-muted transition-colors hover:text-ink", isActive && n.to === loc.pathname && "text-ink")}>{n.label}</NavLink>)}</nav>
          <div className="ml-auto hidden items-center gap-4 lg:flex">{langs}</div>
          <div className="ml-auto hidden items-center gap-2 md:flex lg:ml-0">
            {session ? <Link to="/app" className={button({ variant: "primary", size: "sm" })}>{t.nav_cabinet}</Link> : <><Link to="/login" className={button({ variant: "ghost", size: "sm" })}>{t.nav_login}</Link>
            <Link to="/register" className={button({ variant: "primary", size: "sm" })}>{t.nav_register}</Link></>}
          </div>
          <button className="ml-auto rounded-control p-2 md:hidden" onClick={() => setOpen(true)} aria-label={t.menu}><Menu className="size-5" /></button>
        </div>
      </header>
      <AnimatePresence>{open && <>
        <motion.div className="fixed inset-0 z-50 bg-charcoal/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={tr.base} onClick={() => setOpen(false)} />
        <motion.aside role="dialog" aria-label={t.menu} className="fixed inset-y-0 right-0 z-50 flex w-80 max-w-[88vw] flex-col gap-6 bg-ground p-6" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={tr.slow}>
          <div className="flex items-center justify-between"><Logo /><button onClick={() => setOpen(false)} aria-label={t.close} className="p-2"><X className="size-5" /></button></div>
          <nav className="flex flex-col gap-1">{nav.map((n) => <Link key={n.to} to={n.to} onClick={() => setOpen(false)} className="rounded-control px-3 py-3 text-lg hover:bg-ink/5">{n.label}</Link>)}</nav>
          <div className="flex flex-col gap-3">{langs}</div>
          <div className="mt-auto flex flex-col gap-2">
            {session ? <Link to="/app" onClick={() => setOpen(false)} className={button({ variant: "primary" })}>{t.nav_cabinet}</Link> : <><Link to="/login" onClick={() => setOpen(false)} className={button({ variant: "secondary" })}>{t.nav_login}</Link>
            <Link to="/register" onClick={() => setOpen(false)} className={button({ variant: "primary" })}>{t.nav_register}</Link></>}
          </div>
        </motion.aside></>}</AnimatePresence>
      <main id="main" className="flex-1"><motion.div key={loc.pathname} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}><Outlet /></motion.div></main>
      <footer className="border-t border-line bg-ground/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-10 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} {t.footer_rights}</span><span>{t.footer_legal}</span>
        </div>
      </footer>
      <HolidayGreeting />
    </div>
  );
}
