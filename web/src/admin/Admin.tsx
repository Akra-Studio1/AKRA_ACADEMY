// Админка владельца: только роль owner и только после второго фактора (код из приложения). Интерфейс — на русском.
import { lazy, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import { BookOpen, ChartNoAxesColumn, CreditCard, House, Settings, ShieldCheck, TicketPercent, Trophy, Users } from "lucide-react";
import { useAuth } from "@/auth/Auth";
import { useRpc } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { Shell, FootBtn, type NavItem } from "@/app/AppShell";
import { NotFound } from "@/pages/NotFound";
import { Button } from "@/shared/ui/Button";
import { Card, Field, field, Note, Skeleton } from "@/shared/ui/kit";
import { Logo } from "@/layout/Layout";
import type { OwnerDash } from "./types";

const Overview = lazy(() => import("./Overview")), Orders = lazy(() => import("./Orders")), Students = lazy(() => import("./Students")), Student = lazy(() => import("./Students").then((m) => ({ default: m.Student }))), Courses = lazy(() => import("./Courses")), Promo = lazy(() => import("./Promo")), AdminSettings = lazy(() => import("./Settings")), LessonEditor = lazy(() => import("./Lesson")), Game = lazy(() => import("./Game"));

export default function Admin() {
  const { ready, owner, mfa } = useAuth();
  if (!ready) return null;
  if (!owner) return <NotFound />;                 // посторонним не говорим, что админка существует
  return mfa ? <Panel /> : <SecondFactor />;
}
function Panel() {
  const d = useRpc<OwnerDash>("owner_dashboard", {}, 20000), { signOut } = useAuth();   // заявки и показатели обновляются сами
  const items: NavItem[] = [{ to: "/admin", label: "Сводка", icon: ChartNoAxesColumn, end: true }, { to: "/admin/orders", label: "Оплаты", icon: CreditCard, badge: d.data?.orders_waiting }, { to: "/admin/students", label: "Ученики", icon: Users, badge: d.data?.projects_waiting }, { to: "/admin/courses", label: "Курсы", icon: BookOpen }, { to: "/admin/game", label: "Награды и материалы", icon: Trophy }, { to: "/admin/promo", label: "Промокоды", icon: TicketPercent }, { to: "/admin/settings", label: "Настройки", icon: Settings }];
  return <Shell id="admin-nav" items={[...items, { to: "/app", label: "Кабинет ученика", icon: House, end: true }]} tabs={items.slice(0, 4)} foot={<FootBtn icon={ShieldCheck} onClick={() => void signOut()}>Выйти</FootBtn>}>
    <Routes>
      <Route index element={<Overview d={d} />} /><Route path="orders" element={<Orders onChange={d.reload} />} /><Route path="students" element={<Students />} /><Route path="students/:id" element={<Student />} />
      <Route path="courses" element={<Courses d={d} />} /><Route path="lessons/:id" element={<LessonEditor />} /><Route path="game" element={<Game />} /><Route path="promo" element={<Promo />} /><Route path="settings" element={<AdminSettings />} /><Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes></Shell>;
}

/** Второй фактор: первый раз — подключить приложение по QR-коду, дальше — вводить шесть цифр. */
function SecondFactor() {
  const { refresh } = useAuth(), [step, setStep] = useState<{ id: string; qr?: string; secret?: string } | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const start = useRef<Promise<{ id: string; qr?: string; secret?: string } | null> | null>(null);
  useEffect(() => {
    let alive = true;
    start.current ??= (async () => {                                     // один запуск даже при повторном подключении компонента
      const mfa = supabase!.auth.mfa, { data } = await mfa.listFactors(), done = data?.totp[0];
      if (done) return { id: done.id };
      for (const f of data?.all.filter((x) => x.status !== "verified") ?? []) await mfa.unenroll({ factorId: f.id });    // незавершённое подключение начинаем заново
      const r = await mfa.enroll({ factorType: "totp", friendlyName: "AKRA Academy" });
      return r.error ? null : { id: r.data.id, qr: r.data.totp.qr_code, secret: r.data.totp.secret };
    })();
    void start.current.then((x) => { if (!alive) return; if (x) setStep(x); else setErr("Не удалось начать подключение. Обновите страницу."); });
    return () => { alive = false; };
  }, []);
  const submit = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); if (!step) return; setBusy(true); setErr(""); const { error } = await supabase!.auth.mfa.challengeAndVerify({ factorId: step.id, code: String(new FormData(e.currentTarget).get("code")).replace(/\s/g, "") }); if (error) { setErr("Код не подошёл. Проверьте время на телефоне и введите новый код."); setBusy(false); } else await refresh(); };
  if (!step) return <Box>{err ? <Note tone="bad">{err}</Note> : <Skeleton className="h-64" />}</Box>;
  return <Box><h1 className="text-2xl font-semibold text-ink">{step.qr ? "Подключите второй фактор" : "Код из приложения"}</h1><p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{step.qr ? "Откройте Google Authenticator или другое приложение с кодами, отсканируйте QR-код и введите шесть цифр. Без этого админка не откроется." : "Введите шесть цифр из приложения с кодами."}</p>
    {step.qr && <><img src={step.qr} alt="QR-код для приложения с кодами" className="mx-auto mt-5 size-48 rounded-control border border-line bg-surface p-2" /><p className="mt-3 text-center text-[13px] text-ink-muted">Если камера не работает, введите ключ вручную: <span className="select-all break-all font-mono text-ink">{step.secret}</span></p></>}
    <form onSubmit={submit} className="mt-6 space-y-4"><Field label="Шесть цифр" error={err}><input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} autoFocus className={field + " text-center text-xl tracking-[.3em]"} /></Field><Button type="submit" className="w-full" disabled={busy}>Войти в админку</Button></form></Box>;
}
function Box({ children }: { children: ReactNode }) {
  const { signOut } = useAuth();
  return <div className="mx-auto max-w-md px-5 py-14"><Logo /><Card className="mt-8 rounded-panel sm:p-8">{children}</Card><button onClick={() => void signOut()} className="mt-5 text-sm text-ink-muted hover:text-ink">Выйти из аккаунта</button></div>;
}
