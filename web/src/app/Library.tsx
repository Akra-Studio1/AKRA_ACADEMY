import { useState } from "react";
import { BookMarked, FileText, Film, Link2, ListChecks, Lock, NotebookPen, Sparkles, type LucideIcon } from "lucide-react";
import { useApp } from "@/i18n/app";
import { useRpc } from "@/lib/api";
import { date } from "@/lib/format";
import { Empty, Load, PageHead } from "@/shared/ui/kit";
import { cn } from "@/lib/cn";
import { MaterialModal } from "./Material";
import type { LibraryData, Material } from "./types";
const I: Record<string, LucideIcon> = { cheatsheet: FileText, checklist: ListChecks, template: NotebookPen, glossary: BookMarked, video: Film, video_lesson: Film, link: Link2 }, NAMES: Record<string, string> = { techlab: "TechLab", finwise: "FinWise", bizcore: "BizCore" };
export default function Library() {
  const { a, ui, msg } = useApp(), q = useRpc<LibraryData>("my_library"), [m, setM] = useState<Material | null>(null), kind = (k: string) => (a as unknown as Record<string, string>)[`k_${k}`] ?? k;
  const Item = ({ x, sub, open = true, reward }: { x: Material & { description?: string | null }; sub?: string; open?: boolean; reward?: boolean }) => { const Ic = reward ? Sparkles : I[x.kind] ?? FileText; return <li><button type="button" disabled={!open} onClick={() => setM(x)} className={cn("flex h-full w-full items-start gap-4 rounded-card border border-line bg-surface p-4 text-left transition-colors", open ? "hover:border-border-input" : "cursor-default")}><span className={cn("grid size-11 shrink-0 place-items-center rounded-control", reward ? "bg-warning-700/10 text-warning-700" : open ? "bg-sage/15 text-sage-800" : "bg-ground text-border-input")}>{open ? <Ic className="size-5" /> : <Lock className="size-5" />}</span><span className="min-w-0"><span className="block text-[13px] text-ink-muted">{kind(x.kind)}{sub && ` · ${sub}`}</span><span className={cn("block font-semibold leading-snug", open ? "text-ink" : "text-ink-muted")}>{x.title}</span><span className="mt-1 block text-sm leading-relaxed text-ink-muted">{open ? x.description : a.lib_locked}</span></span></button></li>; };
  return <><PageHead title={a.library} text={a.lib_text} /><Load q={q} retry={a.retry} message={msg}>{(d) => !d.items.length && !d.rewards.length ? <Empty icon={BookMarked} title={a.lib_none} text={a.lib_none_t} /> : <div className="space-y-8">{d.rewards.length > 0 && <section><h2 className="mb-3 text-xl font-semibold text-ink">{a.lib_rewards}</h2><ul className="grid gap-3 md:grid-cols-2">{d.rewards.map((x) => <Item key={x.id} x={x} sub={date(x.at, ui)} reward />)}</ul></section>}
    {[...new Set(d.items.map((x) => x.course))].map((c) => <section key={c ?? "all"}><h2 className="mb-3 text-xl font-semibold text-ink">{c ? NAMES[c] ?? c : a.lib_general}</h2><ul className="grid gap-3 md:grid-cols-2">{d.items.filter((x) => x.course === c).map((x) => <Item key={x.id} x={x} open={x.open} />)}</ul></section>)}</div>}</Load><MaterialModal m={m} onClose={() => setM(null)} /></>;
}
