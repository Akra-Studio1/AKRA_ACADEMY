// Сессия, роль и второй фактор. Интерфейс лишь показывает разрешённое — права всё равно проверяет база (RLS и is_owner()).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { Navigate, useLocation } from "react-router";
import { supabase } from "@/lib/supabase";
import { useI18n } from "@/i18n/I18n";
import type { Lang } from "@/i18n/strings";
import Loader from "@/shared/ui/kokonut/loader";

type Ctx = { ready: boolean; session: Session | null; owner: boolean; mfa: boolean; recovery: boolean; dataKey: string; refresh: () => Promise<void>; signOut: () => Promise<void> };
const AuthCtx = createContext<Ctx | null>(null);
export const useAuth = () => { const c = useContext(AuthCtx); if (!c) throw new Error("AuthProvider отсутствует"); return c; };

export function AuthProvider({ children }: { children: ReactNode }) {
  const { ui, learn, setUi, setLearn } = useI18n();
  const [session, setSession] = useState<Session | null>(null), [ready, setReady] = useState(!supabase), [recovery, setRecovery] = useState(false);
  const [role, setRole] = useState({ owner: false, mfa: false }), [ver, setVer] = useState(0), synced = useRef<{ ui: Lang; learn: Lang } | null>(null);
  const uid = session?.user.id;

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession(); setSession(data.session);
    if (!data.session) { setRole({ owner: false, mfa: false }); synced.current = null; setReady(true); return; }
    const [roles, aal, prof] = await Promise.all([supabase.from("user_roles").select("role"), supabase.auth.mfa.getAuthenticatorAssuranceLevel(), supabase.from("profiles").select("interface_lang,learning_lang").maybeSingle()]);
    setRole({ owner: !!roles.data?.some((r) => r.role === "owner"), mfa: aal.data?.currentLevel === "aal2" });
    if (prof.data && !synced.current) { synced.current = { ui: prof.data.interface_lang, learn: prof.data.learning_lang }; setUi(prof.data.interface_lang); setLearn(prof.data.learning_lang); }
    setReady(true);
  }, [setUi, setLearn]);

  useEffect(() => {
    if (!supabase) return;
    void refresh();
    // Внутри обработчика нельзя ждать другие вызовы supabase — откладываем на следующий тик
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e === "PASSWORD_RECOVERY") setRecovery(true); if (e === "SIGNED_OUT") synced.current = null; setSession((p) => (p?.access_token === s?.access_token ? p : s)); if (e !== "TOKEN_REFRESHED") setTimeout(() => void refresh(), 0); });
    return () => data.subscription.unsubscribe();
  }, [refresh]);

  // Языки хранятся в профиле: меняются вместе с переключателем, прогресс не трогаем
  useEffect(() => {
    const was = synced.current; if (!supabase || !uid || !was || (was.ui === ui && was.learn === learn)) return;
    synced.current = { ui, learn };
    void supabase.from("profiles").update({ interface_lang: ui, learning_lang: learn }).eq("id", uid).then(() => setVer((v) => v + 1));
  }, [ui, learn, uid]);

  const signOut = useCallback(async () => { await supabase?.auth.signOut(); setRecovery(false); }, []);
  const v = useMemo(() => ({ ready, session, ...role, recovery, dataKey: `${uid}:${ver}:${role.mfa}`, refresh, signOut }), [ready, session, role, recovery, uid, ver, refresh, signOut]);
  return <AuthCtx.Provider value={v}>{children}</AuthCtx.Provider>;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { ready, session } = useAuth(), loc = useLocation();
  if (!ready) return <div className="grid min-h-dvh place-items-center"><Loader size="sm" /></div>;
  return session ? children : <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
}
