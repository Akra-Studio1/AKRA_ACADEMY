// Учёт просмотра: отправляем реально просмотренные отрезки раз в 10 секунд, на паузе, при перемотке и уходе со страницы.
// Сервер сверяет длину отрезка с прошедшим временем, поэтому перемотка не засчитывается (VID-A1).
import { useEffect, useMemo, useRef, useState } from "react";
import { rpc, type ApiError } from "@/lib/api";
import { store } from "@/lib/storage";
import type { Beat } from "../types";
export function useTracker(version: string, lang: string, duration: number, onBeat: (b: Beat) => void) {
  const [offline, setOffline] = useState(false), cb = useRef(onBeat); cb.current = onBeat;
  const api = useMemo(() => {
    let from: number | null = null, busy = false; const queue: [number, number][] = [];
    const flush = async () => {
      if (busy) return; busy = true;
      while (queue.length) {
        const [s, e] = queue[0]!;
        try { const b = await rpc<Beat>("record_watch_segment", { p_version: version, p_start: s, p_end: e, p_lang: lang }); queue.shift(); setOffline(false); if (b.accepted) cb.current(b); }
        catch (x) { if ((x as ApiError).code === "NETWORK") { setOffline(true); break; } queue.shift(); }
      }
      busy = false;
    };
    return {
      start: (t: number) => { from = t; },
      cut: (t: number, keep: boolean) => { if (from === null) return; const s = Math.floor(from), e = Math.min(Math.round(t), duration); from = keep ? e : null; if (e > s) { queue.push([s, e]); void flush(); } store.set(`akra.pos.${version}`, JSON.stringify([Math.round(t), Date.now()])); },
      flush,
      /** Дождаться, пока сервер примет все просмотренные отрезки (не дольше 6 секунд). */
      settle: async () => { for (let i = 0; i < 60 && (busy || queue.length); i++) { if (!busy) void flush(); await new Promise((r) => setTimeout(r, 100)); } } };
  }, [version, lang, duration]);
  useEffect(() => { addEventListener("online", api.flush); return () => removeEventListener("online", api.flush); }, [api]);
  return { ...api, offline };
}
/** С какой секунды продолжить: позиция с сервера или с этого устройства — та, что новее. */
export function resumeAt(version: string, pos: number, at: string | null, duration: number) {
  try { const l = JSON.parse(store.get(`akra.pos.${version}`) ?? "null") as [number, number] | null; if (l && l[1] > (at ? new Date(at).getTime() : 0)) pos = l[0]; } catch { /* запись повреждена — берём серверную */ }
  return pos > 5 && pos < duration - 10 ? pos : 0;
}
