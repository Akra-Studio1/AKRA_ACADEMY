// Каркас кабинета: боковое меню на компьютере, нижняя панель на телефоне.
import { Suspense, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { BookMarked, BookOpen, CreditCard, Ellipsis, Gift, Globe, GraduationCap, History, House, LogOut, MessageCircleQuestion, Settings, ShieldCheck, Trophy, type LucideIcon } from "lucide-react";
import { useAuth } from "@/auth/Auth";
import { useApp } from "@/i18n/app";
import { useI18n } from "@/i18n/I18n";
import { HolidayGreeting } from "@/holiday/Holiday";
import { LangSwitch, Logo } from "@/layout/Layout";
import Loader from "@/shared/ui/kokonut/loader";
import { t as tr } from "@/shared/motion/presets";
import { cn } from "@/lib/cn";
import { RewardsProvider } from "./lesson/Rewards";

export type NavItem = { to: string; label: string; icon: LucideIcon; badge?: number; end?: boolean };
export function SideNav({ items, id }: { items: NavItem[]; id: string }) {
  const { pathname } = useLocation();
  return <nav className="flex flex-col gap-0.5">{items.map(({ to, label, icon: I, badge, end }) => {
    const on = end ? pathname === to : pathname.startsWith(to);
    return <NavLink key={to} to={to} end={end} className={cn("relative flex items-center gap-3 rounded-control px-3 py-2.5 text-[15px] transition-colors", on ? "font-semibold text-ink" : "text-ink-muted hover:bg-ink/4 hover:text-ink")}>
      {on && <motion.span layoutId={id} transition={tr.slow} className="absolute inset-0 rounded-control border border-line bg-surface card-face" />}
      <I className={cn("relative size-[18px]", on && "text-sage-800")} /><span className="relative flex-1">{label}</span>
      {!!badge && <span className="relative min-w-5 rounded-full bg-lavender-700 px-1.5 text-center text-xs font-semibold leading-5 text-white">{badge}</span>}
    </NavLink>; })}</nav>;
}
export function Shell({ items, tabs, id, top, foot, children }: { items: NavItem[]; tabs: NavItem[]; id: string; top?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  const { a } = useApp(), [more, setMore] = useState(false), { pathname } = useLocation();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[252px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2">↓</a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-line/70 bg-ground/55 px-4 backdrop-blur-sm py-6 lg:flex"><div className="px-2"><Logo /></div>{top}<SideNav items={items} id={id} /><div className="mt-auto space-y-3">{foot}</div></aside>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line/80 bg-ground/90 px-4 backdrop-blur-md lg:hidden"><Logo />{top}</header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-16 lg:pt-10"><Suspense fallback={<div className="grid place-items-center py-24"><Loader size="sm" /></div>}><motion.div key={pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={tr.page}>{children}</motion.div></Suspense></main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, 1fr)` }}>
        {tabs.map(({ to, label, icon: I, badge, end }) => { const on = end ? pathname === to : pathname.startsWith(to); return <Link key={to} to={to} aria-current={on ? "page" : undefined} className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", on ? "text-sage-800" : "text-ink-muted")}><I className="size-5" />{label}{!!badge && <span className="absolute right-[calc(50%-20px)] top-1 min-w-4 rounded-full bg-lavender-700 px-1 text-center text-[10px] font-semibold leading-4 text-white">{badge}</span>}</Link>; })}
        <button onClick={() => setMore(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-ink-muted"><Ellipsis className="size-5" />{a.more}</button>
      </nav>
      <AnimatePresence>{more && <>
        <motion.div className="fixed inset-0 z-50 bg-charcoal/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={tr.base} onClick={() => setMore(false)} />
        <motion.div role="dialog" aria-label={a.more} className="fixed inset-x-0 bottom-0 z-50 space-y-5 rounded-t-panel bg-ground p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] lg:hidden" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={tr.slow} onClick={(e) => { if ((e.target as HTMLElement).closest("a,button[data-close]")) setMore(false); }}><SideNav items={items} id={id + "-m"} />{foot}</motion.div></>}</AnimatePresence>
      <HolidayGreeting />
    </div>
  );
}
export const FootBtn = ({ icon: I, children, ...p }: { icon: LucideIcon; children: ReactNode; onClick?: () => void }) => <button data-close {...p} className="flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-[15px] text-ink-muted transition-colors hover:bg-ink/4 hover:text-ink"><I className="size-[18px]" />{children}</button>;

export default function AppShell() {
  const { a } = useApp(), { ui, setUi, learn, setLearn, t } = useI18n(), { owner, signOut } = useAuth();
  const items: NavItem[] = [{ to: "/app", label: a.home, icon: House, end: true }, { to: "/app/courses", label: a.courses, icon: BookOpen }, { to: "/app/achievements", label: a.achievements, icon: Trophy }, { to: "/app/rewards", label: a.rewards, icon: Gift }, { to: "/app/library", label: a.library, icon: BookMarked }, { to: "/app/mentor", label: a.mentor, icon: MessageCircleQuestion }, { to: "/app/history", label: a.history, icon: History }, { to: "/app/payments", label: a.payments, icon: CreditCard }, { to: "/app/settings", label: a.settings, icon: Settings }];
  return <Shell id="app-nav" items={owner ? [...items, { to: "/admin", label: a.admin, icon: ShieldCheck }] : items} tabs={items.filter((x) => ["/app", "/app/courses", "/app/achievements", "/app/mentor"].includes(x.to))}
    foot={<><div className="flex flex-wrap items-center gap-3 px-2"><LangSwitch label={t.lang_ui} value={ui} onChange={setUi} icon={Globe} /><LangSwitch label={t.lang_learn} value={learn} onChange={setLearn} icon={GraduationCap} /></div><FootBtn icon={LogOut} onClick={() => void signOut()}>{a.logout}</FootBtn></>}><RewardsProvider><Outlet /></RewardsProvider></Shell>;
}
