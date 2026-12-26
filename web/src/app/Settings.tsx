import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/auth/Auth";
import { useApp } from "@/i18n/app";
import { useI18n } from "@/i18n/I18n";
import { rpc, type ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { LANGS } from "@/i18n/strings";
import { Button } from "@/shared/ui/Button";
import { Card, Field, field, PageHead, useToast } from "@/shared/ui/kit";
import { HoldButton } from "@/shared/ui/kokonut/hold-button";
import { cn } from "@/lib/cn";

export default function Settings() {
  const { a, msg } = useApp(), { t, ui, setUi, learn, setLearn } = useI18n(), { session, owner, refresh } = useAuth(), toast = useToast(), [name, setName] = useState(""), [busy, setBusy] = useState(false), uid = session!.user.id;
  useEffect(() => { void supabase!.from("profiles").select("display_name").eq("id", uid).maybeSingle().then((r) => setName(r.data?.display_name ?? "")); }, [uid]);
  const wrap = async (f: () => Promise<{ error?: { code?: string; message?: string } | null } | void>, ok: string) => { setBusy(true); try { const r = await f(); if (r?.error) toast(msg(r.error.code ?? "UNKNOWN"), true); else toast(ok); } catch (e) { toast(msg((e as ApiError).code), true); } finally { setBusy(false); } };
  const pass = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = e.currentTarget, password = String(new FormData(f).get("password")); void wrap(async () => { const r = await supabase!.auth.updateUser({ password }); if (!r.error) f.reset(); return r; }, a.password_ok); };
  const Pick = ({ label, value, set }: { label: string; value: string; set: (l: (typeof LANGS)[number]["id"]) => void }) => <div><p className="mb-1.5 text-sm font-medium text-ink">{label}</p><div className="inline-flex rounded-control border border-line bg-ground p-1">{LANGS.map((l) => <button key={l.id} type="button" aria-pressed={value === l.id} onClick={() => set(l.id)} className={cn("rounded-[7px] px-4 py-1.5 text-sm font-semibold transition-colors", value === l.id ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink")}>{{ ru: "Русский", kk: "Қазақша", en: "English" }[l.id]}</button>)}</div></div>;
  return <><PageHead title={a.settings} /><div className="grid gap-5 lg:grid-cols-2">
    <Card><h2 className="font-semibold text-ink">{a.profile}</h2><form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); void wrap(async () => { const r = await supabase!.from("profiles").update({ display_name: name.trim() || null }).eq("id", uid); if (!r.error) await refresh(); return r; }, a.saved); }}><Field label={a.name_label} hint={a.name_hint}><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" className={field} /></Field><Field label={a.email}><input value={session!.user.email ?? ""} readOnly className={cn(field, "bg-ground/60 text-ink-muted")} /></Field><Button type="submit" disabled={busy}>{a.save}</Button></form></Card>
    <Card className="space-y-5"><h2 className="font-semibold text-ink">{a.language}</h2><Pick label={t.lang_ui} value={ui} set={setUi} /><Pick label={t.lang_learn} value={learn} set={setLearn} /><p className="text-sm text-ink-muted">{a.lang_hint}</p></Card>
    <Card><h2 className="font-semibold text-ink">{a.password}</h2><form className="mt-4 space-y-4" onSubmit={pass}><Field label={a.new_password} hint={a.password_hint}><input name="password" type="password" required minLength={8} autoComplete="new-password" className={field} /></Field><div className="flex flex-wrap gap-2.5"><Button type="submit" variant="secondary" disabled={busy}>{a.change_password}</Button><Button type="button" variant="ghost" onClick={() => void wrap(async () => supabase!.auth.signOut({ scope: "global" }), a.sessions_ok)}>{a.sessions}</Button></div></form></Card>
    {!owner && <Card><h2 className="font-semibold text-ink">{a.danger}</h2><p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{a.danger_text}</p><HoldButton tone="bad" ms={2000} holding={a.danger_hold} disabled={busy} className="mt-4" onHold={() => void wrap(async () => { await rpc("anonymize_account", { p_user: uid }); setName(""); }, a.danger_ok)}>{a.danger_btn}</HoldButton></Card>}
  </div></>;
}
