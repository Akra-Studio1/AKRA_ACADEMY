// Запросы к базе: один хук для чтения и одна функция для действий. Все правила — на сервере, здесь только вызов и ошибки.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { useAuth } from "@/auth/Auth";

/** Код ошибки сервера: первое слово сообщения вида «SALES_CLOSED: пояснение» либо NETWORK. */
export class ApiError extends Error { constructor(public code: string, public detail = "") { super(detail || code); } }
export const toError = (e: { message?: string; code?: string } | null | undefined) => {
  const m = e?.message ?? "";
  if (/fetch|network|load failed/i.test(m)) return new ApiError("NETWORK", m);
  return new ApiError(/^([A-Z][A-Z0-9_]{3,})/.exec(m)?.[1] ?? (e?.code === "42501" ? "FORBIDDEN" : "UNKNOWN"), m);
};
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new ApiError("NOT_CONFIGURED");
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw toError(error);
  return data as T;
}
/** Чтение с состояниями «загрузка / ошибка / данные». poll — тихое обновление, пока вкладка открыта. */
export function useRpc<T>(fn: string, args: Record<string, unknown> = {}, poll = 0) {
  const { dataKey } = useAuth(), n = useRef(0), key = JSON.stringify(args);
  const [s, set] = useState<{ data?: T; error?: ApiError; loading: boolean }>({ loading: true });
  const load = useCallback(async (quiet: boolean) => {
    const id = ++n.current; if (!quiet) set((p) => ({ ...p, loading: true, error: undefined }));
    try { const data = await rpc<T>(fn, JSON.parse(key)); if (id === n.current) set({ data, loading: false }); }
    catch (e) { if (id === n.current) set((p) => ({ data: quiet ? p.data : undefined, error: e as ApiError, loading: false })); }
  }, [fn, key]);
  useEffect(() => { void load(false); }, [load, dataKey]);
  useEffect(() => {
    if (!poll) return;
    const tick = () => { if (document.visibilityState === "visible") void load(true); };
    const id = setInterval(tick, poll); document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [load, poll]);
  return { ...s, reload: useCallback(() => load(true), [load]) };
}
