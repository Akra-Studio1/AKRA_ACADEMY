import { useState } from "react";
import { Link } from "react-router";
import { Award, BookOpenCheck, History as HistoryIcon, MousePointerClick, PencilLine, Play, SlidersHorizontal } from "lucide-react";
import { useApp } from "@/i18n/app";
import { useI18n } from "@/i18n/I18n";
import { rpc, useRpc, type ApiError } from "@/lib/api";
import { date, dateTime } from "@/lib/format";
import { Button, button } from "@/shared/ui/Button";
import { Card, Empty, Load, PageHead, useToast } from "@/shared/ui/kit";
import { cn } from "@/lib/cn";
import type { HistoryData } from "./types";

const KIND = { video: Play, interactive: MousePointerClick, practice: PencilLine, recap: BookOpenCheck };
export default function History() {
  const { a, ui, msg } = useApp(), { t } = useI18n(), toast = useToast(), q = useRpc<HistoryData>("my_history"), [older, setOlder] = useState<HistoryData["events"]>([]), [end, setEnd] = useState(false);
  const label = { video: t.ap_video, interactive: t.step_inter, practice: t.step_practice, recap: t.step_recap };
  const more = async (before: string) => { try { const r = await rpc<HistoryData>("my_history", { p_before: before }); setOlder((o) => [...o, ...r.events]); if (r.events.length < 40) setEnd(true); } catch (e) { toast(msg((e as ApiError).code), true); } };
  return <><PageHead title={a.history} /><Load q={q} retry={a.retry} message={msg}>{(d) => { const ev = [...d.events, ...older], now = new Date(), days = Array.from({ length: 84 }, (_, i) => new Date(now.getTime() - (83 - i) * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Almaty" }));
    return ev.length ? <div className="space-y-5"><Card><div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-1 sm:gap-1.5">{days.map((x) => { const n = d.days[x] ?? 0; return <span key={x} title={`${date(x, ui, { day: "numeric", month: "long" })}: ${n}`} className={cn("size-4 rounded-[4px] sm:size-5", n === 0 ? "bg-charcoal/6" : n < 3 ? "bg-sage/45" : n < 6 ? "bg-sage" : "bg-sage-800")} />; })}</div></Card>
      <Card className="p-0 sm:p-0"><ul className="divide-y divide-line">{ev.map((e, i) => { const I = e.source === "achievement" ? Award : e.source === "manual" ? SlidersHorizontal : KIND[e.kind ?? "video"]; return <li key={i} className="flex items-center gap-3.5 px-4 py-3.5 sm:px-6"><span className={cn("grid size-9 shrink-0 place-items-center rounded-control", e.source === "achievement" ? "bg-lavender/15 text-lavender-700" : "bg-sage/15 text-sage-800")}><I className="size-[18px]" /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] text-ink">{e.source === "task" ? label[e.kind ?? "video"] : e.name ?? e.note}</span><span className="block truncate text-sm text-ink-muted">{dateTime(e.at, ui)}{e.lesson && <> · {e.lesson.n} {e.lesson.title}</>}</span></span><span className={cn("text-[15px] font-semibold tabular-nums", e.amount < 0 ? "text-error-700" : "text-sage-800")}>{e.amount > 0 ? "+" : ""}{e.amount} AP</span></li>; })}</ul></Card>
      {!end && d.events.length >= 40 && <Button variant="secondary" onClick={() => void more(ev.at(-1)!.at)}>{a.see_all}</Button>}</div>
      : <Empty icon={HistoryIcon} title={a.streak_start}><Link to="/app/courses" className={button({})}>{a.courses}</Link></Empty>; }}</Load></>;
}
