import { useState } from "react";
import { motion } from "motion/react";
import { BadgePercent, Check, Trophy } from "lucide-react";
import { useApp } from "@/i18n/app";
import { useRpc } from "@/lib/api";
import { date } from "@/lib/format";
import { AchIcon } from "@/shared/ui/AchIcon";
import { Bar, Empty, Load, PageHead } from "@/shared/ui/kit";
import { RarityBadge, type Rarity } from "@/shared/ui/Rarity";
import { cn } from "@/lib/cn";
import type { Ach, RarityId } from "./types";
const ORDER: RarityId[] = ["mythic", "ascended", "epic", "uncommon", "spawn"];
export default function Achievements() {
  const { a, ui, msg } = useApp(), q = useRpc<Ach[]>("my_achievements"), [f, setF] = useState<"all" | "got" | "near">("all");
  return <Load q={q} retry={a.retry} message={msg}>{(all) => {
    const got = all.filter((x) => x.at), pct = (x: Ach) => (x.goal ? ((x.value ?? 0) / x.goal) * 100 : 0), list = f === "got" ? got : f === "near" ? all.filter((x) => !x.at && pct(x) > 0).sort((x, y) => pct(y) - pct(x)) : all;
    return <><PageHead title={a.achievements} text={a.g_text}><div className="text-right"><p className="text-3xl font-semibold tabular-nums text-ink">{got.length}<span className="text-base font-normal text-ink-muted"> {a.of} {all.length}</span></p></div></PageHead>
      <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-5">{[...ORDER].reverse().map((r) => { const l = all.filter((x) => x.rarity === r), n = l.filter((x) => x.at).length; return <div key={r} className="bg-white p-4 last:col-span-2 sm:last:col-span-1"><RarityBadge rarity={r.toUpperCase() as Rarity} /><p className="mt-2.5 text-lg font-semibold tabular-nums text-ink">{n}<span className="text-sm font-normal text-ink-muted"> {a.of} {l.length}</span></p><Bar value={(n / l.length) * 100} className="mt-2 h-1.5" label={r} /></div>; })}</div>
      <div role="tablist" className="mb-5 flex gap-1.5">{([["all", a.g_all], ["got", a.g_got], ["near", a.g_near]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={f === k} onClick={() => setF(k)} className={cn("rounded-full border px-4 py-1.5 text-sm font-medium", f === k ? "border-charcoal bg-charcoal text-ivory" : "border-line bg-white text-ink-muted hover:text-ink")}>{l}</button>)}</div>
      {!list.length ? <Empty icon={Trophy} title={a.g_none} text={a.g_none_t} /> : <ul className="grid gap-3 md:grid-cols-2">{list.map((x) => <motion.li key={x.no} layout="position" className={cn("flex gap-4 rounded-card border bg-white p-4", x.at ? "border-sage-700/35" : "border-line")}>
        <AchIcon icon={x.icon} rarity={x.rarity} locked={!!x.secret} size="lg" /><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><h2 className="font-semibold leading-snug text-ink">{x.secret ? a.g_secret : x.name}</h2>{x.at && <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sage-700 text-white" title={a.g_got_at}><Check className="size-3.5" strokeWidth={3} /></span>}</div>
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">{x.secret ? a.g_secret_t : x.text}</p>
          {!x.at && !x.secret && !!x.goal && <div className="mt-3 flex items-center gap-3"><Bar value={pct(x)} className="h-1.5 flex-1" label={x.name} /><span className="text-[13px] tabular-nums text-ink-muted">{x.value ?? 0} / {x.goal}</span></div>}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-ink-muted"><RarityBadge rarity={x.rarity.toUpperCase() as Rarity} /><b className="font-semibold text-sage-800">{x.rarity === "mythic" ? a.g_material : `+${x.ap} AP`}</b>{x.at && <span>{a.g_got_at} {date(x.at, ui, { day: "numeric", month: "short", year: "numeric" })}</span>}{!x.at && x.three_courses && <span>{a.g_three}</span>}{x.for_discount && <BadgePercent className="size-4 text-lavender-700" aria-label={a.g_set}><title>{a.g_set}</title></BadgePercent>}</div></div></motion.li>)}</ul>}</>;
  }}</Load>;
}
