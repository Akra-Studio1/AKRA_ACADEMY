// Вход и регистрация через Supabase Auth. Без подключённой базы честно показываем, что вход ещё не работает (без имитации).
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { motion } from "motion/react";
import { CircleAlert, MailCheck } from "lucide-react";
import { useI18n } from "@/i18n/I18n";
import { Button } from "@/shared/ui/Button";
import Loader from "@/shared/ui/kokonut/loader";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { fadeUp } from "@/shared/motion/presets";

const field = "mt-1.5 h-11 w-full rounded-control border border-border-input bg-white px-3.5 text-[15px] text-ink outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-sage-800/40";

export function Auth({ mode }: { mode: "login" | "register" }) {
  const { t, ui, learn } = useI18n(); const nav = useNavigate();
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const reg = mode === "register";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!supabase) return;
    const f = new FormData(e.currentTarget), email = String(f.get("email")), password = String(f.get("password"));
    setState("busy");
    if (reg) {
      const { error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: String(f.get("name")).slice(0, 80) } } });
      setState(error ? "error" : "sent");
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) return setState("error");
      await supabase.from("profiles").update({ interface_lang: ui, learning_lang: learn }).eq("id", data.user.id); // языки — в профиль, прогресс не трогаем
      nav("/");
    }
  }
  return (
    <section className="mx-auto flex max-w-md flex-col px-5 py-16">
      <motion.div variants={fadeUp} initial="hidden" animate="show" className="rounded-panel border border-line bg-white p-8">
        <h1 className="text-2xl font-semibold text-ink">{reg ? t.register_title : t.login_title}</h1>
        {!isSupabaseConfigured && <p role="note" className="mt-4 flex gap-2.5 rounded-control border border-info-700/30 bg-info-700/5 p-3 text-sm leading-relaxed text-info-700"><CircleAlert className="mt-0.5 size-4 shrink-0" />{t.auth_not_ready}</p>}
        {state === "sent" ? <p className="mt-6 flex gap-2.5 text-ink"><MailCheck className="size-5 shrink-0 text-success-700" />{t.auth_check_email}</p> : state === "busy" ? <Loader size="sm" /> : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            {reg && <label className="block text-sm font-medium text-ink">{t.name}<input name="name" required maxLength={80} autoComplete="name" className={field} /></label>}
            <label className="block text-sm font-medium text-ink">{t.email}<input name="email" type="email" required autoComplete="email" className={field} /></label>
            <label className="block text-sm font-medium text-ink">{t.password}<input name="password" type="password" required minLength={8} autoComplete={reg ? "new-password" : "current-password"} className={field} /></label>
            {reg && <label className="flex items-start gap-2.5 text-sm text-ink-muted"><input type="checkbox" required className="mt-0.5 size-4 accent-sage-700" />{t.consent}</label>}
            {state === "error" && <p role="alert" className="text-sm text-error-700">{t.auth_error}</p>}
            <Button type="submit" className="w-full" disabled={!isSupabaseConfigured}>{reg ? t.register_btn : t.login_btn}</Button>
          </form>)}
        <p className="mt-6 text-center text-sm text-ink-muted">{reg ? t.have_account : t.no_account}{" "}
          <Link to={reg ? "/login" : "/register"} className="font-medium text-sage-800 underline-offset-4 hover:underline">{reg ? t.login_btn : t.register_btn}</Link></p>
      </motion.div>
    </section>
  );
}
