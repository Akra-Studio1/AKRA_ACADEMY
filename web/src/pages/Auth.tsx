// Вход, регистрация и восстановление пароля через Supabase Auth. Без подключённой базы честно показываем, что вход ещё не работает.
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { motion } from "motion/react";
import { CircleAlert, MailCheck } from "lucide-react";
import { useI18n } from "@/i18n/I18n";
import { useApp } from "@/i18n/app";
import { useAuth } from "@/auth/Auth";
import { Button } from "@/shared/ui/Button";
import { Field, field, Note, useToast } from "@/shared/ui/kit";
import { isSupabaseConfigured, siteUrl, supabase } from "@/lib/supabase";
import { fadeUp } from "@/shared/motion/presets";

/** Версия документов, с которой согласился ученик; хранится в профиле вместе со временем. */
export const CONSENT_VERSION = "draft-2026-12";
/** Возврат только внутрь сайта: чужой адрес в ?next= игнорируется. */
const safeNext = (v: string | null) => (v && /^\/(?![/\\])/.test(v) ? v : "/app");
const code = (e: { code?: string; message?: string }) => (/fetch|network/i.test(e.message ?? "") ? "NETWORK" : e.code ?? "UNKNOWN");

function Panel({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  const { t } = useI18n();
  return <section className="mx-auto flex max-w-md flex-col px-5 py-14 sm:py-20"><motion.div variants={fadeUp} initial="hidden" animate="show" className="rounded-panel border border-line bg-white p-7 sm:p-8"><h1 className="text-2xl font-semibold text-ink">{title}</h1>{text && <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{text}</p>}
    {!isSupabaseConfigured && <p role="note" className="mt-4 flex gap-2.5 rounded-control border border-info-700/30 bg-info-700/5 p-3 text-sm leading-relaxed text-info-700"><CircleAlert className="mt-0.5 size-4 shrink-0" />{t.auth_not_ready}</p>}{children}</motion.div></section>;
}
const Err = ({ text }: { text: string }) => (text ? <p role="alert" className="text-sm text-error-700">{text}</p> : null);
function useForm(run: (f: FormData) => Promise<void>) {
  const { msg } = useApp(), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); if (!supabase || busy) return; setBusy(true); setErr(""); try { await run(new FormData(e.currentTarget)); } catch (x) { setErr(msg(code(x as Error))); } finally { setBusy(false); } };
  return { err, busy, submit };
}

export function Login() {
  const { t } = useI18n(), { a } = useApp(), { session, ready } = useAuth(), nav = useNavigate(), [sp] = useSearchParams(), next = safeNext(sp.get("next"));
  const f = useForm(async (d) => { const { error } = await supabase!.auth.signInWithPassword({ email: String(d.get("email")), password: String(d.get("password")) }); if (error) throw error; nav(next, { replace: true }); });
  if (ready && session) return <Navigate to={next} replace />;
  return <Panel title={t.login_title}>{sp.has("confirmed") && <Note tone="ok" className="mt-4">{a.confirmed}</Note>}
    <form onSubmit={f.submit} className="mt-6 space-y-4"><Field label={t.email}><input name="email" type="email" required autoComplete="email" className={field} /></Field><Field label={t.password}><input name="password" type="password" required autoComplete="current-password" className={field} /></Field><Err text={f.err} />
      <Button type="submit" className="w-full" disabled={!isSupabaseConfigured || f.busy}>{t.login_btn}</Button></form>
    <p className="mt-5 text-center text-sm"><Link to="/reset" className="text-ink-muted underline-offset-4 hover:underline">{a.forgot}</Link></p>
    <p className="mt-3 text-center text-sm text-ink-muted">{t.no_account} <Link to={`/register${sp.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-sage-800 underline-offset-4 hover:underline">{t.register_btn}</Link></p></Panel>;
}
export function Register() {
  const { t, ui, learn } = useI18n(), { a, msg } = useApp(), { session, ready } = useAuth(), nav = useNavigate(), toast = useToast(), [sp] = useSearchParams(), next = safeNext(sp.get("next")), [sent, setSent] = useState("");
  const redirect = siteUrl(`/login?confirmed=1&next=${encodeURIComponent(next)}`);
  const f = useForm(async (d) => {
    const email = String(d.get("email")).trim();
    const { data, error } = await supabase!.auth.signUp({ email, password: String(d.get("password")), options: { emailRedirectTo: redirect, data: { display_name: String(d.get("name")).slice(0, 80), interface_lang: ui, learning_lang: learn, consent_version: CONSENT_VERSION } } });
    if (error) throw error;
    if (data.session) nav(next, { replace: true }); else setSent(email);
  });
  if (ready && session) return <Navigate to={next} replace />;
  if (sent) return <Panel title={t.register_title}><p className="mt-5 flex gap-3 leading-relaxed text-ink"><MailCheck className="mt-0.5 size-5 shrink-0 text-success-700" />{a.mail_check.replace("{email}", sent)}</p><p className="mt-4 text-sm leading-relaxed text-ink-muted">{a.mail_hint}</p>
    <Button variant="secondary" size="sm" className="mt-5" onClick={() => void supabase!.auth.resend({ type: "signup", email: sent, options: { emailRedirectTo: redirect } }).then(({ error }) => toast(error ? msg(code(error)) : a.resent, !!error))}>{a.resend}</Button></Panel>;
  return <Panel title={t.register_title}><form onSubmit={f.submit} className="mt-6 space-y-4"><Field label={t.name}><input name="name" required maxLength={80} autoComplete="name" className={field} /></Field><Field label={t.email}><input name="email" type="email" required autoComplete="email" className={field} /></Field><Field label={t.password} hint={a.password_hint}><input name="password" type="password" required minLength={8} autoComplete="new-password" className={field} /></Field>
    <label className="flex items-start gap-2.5 text-sm leading-snug text-ink-muted"><input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-sage-700" />{a.age}</label><label className="flex items-start gap-2.5 text-sm leading-snug text-ink-muted"><input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-sage-700" />{t.consent}</label><Err text={f.err} />
    <Button type="submit" className="w-full" disabled={!isSupabaseConfigured || f.busy}>{t.register_btn}</Button></form><p className="mt-6 text-center text-sm text-ink-muted">{t.have_account} <Link to={`/login${sp.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-sage-800 underline-offset-4 hover:underline">{t.login_btn}</Link></p></Panel>;
}
export function ResetPassword() {
  const { t } = useI18n(), { a } = useApp(), [sent, setSent] = useState(false);
  const f = useForm(async (d) => { const { error } = await supabase!.auth.resetPasswordForEmail(String(d.get("email")).trim(), { redirectTo: siteUrl("/new-password") }); if (error) throw error; setSent(true); });
  return <Panel title={a.reset_title} text={sent ? undefined : a.reset_text}>{sent ? <p className="mt-5 flex gap-3 leading-relaxed text-ink"><MailCheck className="mt-0.5 size-5 shrink-0 text-success-700" />{a.reset_sent}</p> : <form onSubmit={f.submit} className="mt-6 space-y-4"><Field label={t.email}><input name="email" type="email" required autoComplete="email" className={field} /></Field><Err text={f.err} /><Button type="submit" className="w-full" disabled={!isSupabaseConfigured || f.busy}>{a.reset_btn}</Button></form>}
    <p className="mt-6 text-center text-sm"><Link to="/login" className="font-medium text-sage-800 underline-offset-4 hover:underline">{t.login_btn}</Link></p></Panel>;
}
export function NewPassword() {
  const { a } = useApp(), { session, ready } = useAuth(), nav = useNavigate(), toast = useToast();
  const f = useForm(async (d) => { const { error } = await supabase!.auth.updateUser({ password: String(d.get("password")) }); if (error) throw error; toast(a.password_ok); nav("/app", { replace: true }); });
  if (ready && !session) return <Navigate to="/reset" replace />;
  return <Panel title={a.new_pass_title}><form onSubmit={f.submit} className="mt-6 space-y-4"><Field label={a.new_password} hint={a.password_hint}><input name="password" type="password" required minLength={8} autoComplete="new-password" className={field} /></Field><Err text={f.err} /><Button type="submit" className="w-full" disabled={f.busy}>{a.change_password}</Button></form></Panel>;
}
