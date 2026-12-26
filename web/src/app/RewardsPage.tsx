import { useRef, useState } from "react";
import { Flame, Gift, Lock, Trophy, type LucideIcon } from "lucide-react";
import { useApp } from "@/i18n/app";
import { rpc, useRpc, type ApiError } from "@/lib/api";
import { Medal } from "@/shared/ui/Medal";
import { Button } from "@/shared/ui/Button";
import { Badge, Bar, Card, Load, Note, PageHead, useToast, type Tone } from "@/shared/ui/kit";
import { prefersReducedMotion } from "@/shared/motion/reduced";
import { MaterialModal } from "./Material";
import type { Ach, Dashboard, Material } from "./types";
export default function RewardsPage() {
  const { a, msg } = useApp(), d = useRpc<Dashboard>("my_dashboard"), q = useRpc<Ach[]>("my_achievements"), toast = useToast(), [m, setM] = useState<Material | null>(null), [busy, setBusy] = useState(""), box = useRef<HTMLUListElement>(null);
  async function claim(x: Ach) {
    setBusy(x.id!);
    try {
      const r = await rpc<Material>("claim_mythic_reward", { p_achievement: x.id });
      const el = box.current?.querySelector(`[data-id="${x.id}"]`);
      if (el && !x.claimed && !prefersReducedMotion()) { const { animate } = await import("animejs"); await animate(el, { rotateY: [0, 90], duration: 220, ease: "inQuad" }); animate(el, { rotateY: [90, 0], duration: 320, ease: "outBack" }); }
      setM(r); void q.reload();
    } catch (e) { toast(msg((e as ApiError).code), true); } finally { setBusy(""); }
  }
  return <Load q={d} retry={a.retry} message={msg}>{(x) => <Load q={q} retry={a.retry} message={msg}>{(all) => {
    const has = (k: string) => x.discounts.find((y) => y.kind === k), s1 = has("streak_50"), s2 = has("all_achievements"), set = all.filter((y) => y.for_discount), n = set.filter((y) => y.at).length, now = x.discounts.filter((y) => !y.used).reduce((s, y) => s + y.percent, 0);
    const C = ({ icon: I, title, text, dsc, v, max }: { icon: LucideIcon; title: string; text: string; dsc?: Dashboard["discounts"][number]; v: number; max: number }) => { const st: [string, Tone] = dsc ? (dsc.used ? [a.d_used, "neutral"] : [a.d_ready, "ok"]) : [a.d_progress, "info"]; return <Card className="flex flex-col"><div className="flex items-start justify-between"><span className="grid size-11 place-items-center rounded-control bg-sage/15 text-sage-800"><I className="size-5" /></span><Badge tone={st[1]}>{st[0]}</Badge></div><p className="mt-4 text-3xl font-semibold tabular-nums text-ink">{dsc?.percent ?? 10}%</p><h3 className="mt-1 font-semibold text-ink">{title}</h3><p className="mt-1.5 flex-1 text-[15px] leading-relaxed text-ink-muted">{text}</p><div className="mt-5 flex items-center gap-3"><Bar value={dsc ? 100 : (v / Math.max(1, max)) * 100} className="flex-1" label={title} /><span className="text-sm tabular-nums text-ink-muted">{dsc ? max : Math.min(v, max)} {a.of} {max}</span></div></Card>; };
    return <><PageHead title={a.rewards} />{now > 0 && <Note tone="ok" className="mb-5">{a.d_now}: <b className="font-semibold">{now}%</b></Note>}
      <h2 className="mb-3 text-xl font-semibold text-ink">{a.d_title}</h2><div className="grid gap-4 md:grid-cols-2"><C icon={Flame} title={a.d_streak} text={a.d_streak_t.replace("{n}", String(x.streak_goal))} dsc={s1} v={x.streak} max={x.streak_goal} /><C icon={Trophy} title={a.d_set} text={a.d_set_t} dsc={s2} v={n} max={set.length} /></div><p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-muted">{a.d_note}</p>
      <h2 className="mb-1 mt-10 text-xl font-semibold text-ink">{a.m_title}</h2><p className="mb-4 max-w-2xl text-[15px] leading-relaxed text-ink-muted">{a.m_text}</p>
      <ul ref={box} className="grid gap-3 [perspective:1200px] md:grid-cols-2">{all.filter((y) => y.rarity === "mythic").map((y) => <li key={y.no} data-id={y.id} className="flex items-center gap-4 card-face rounded-card border border-line p-4"><Medal icon={y.icon} no={y.no} rarity="mythic" locked={!y.at} live className="size-24 shrink-0" /><div className="min-w-0 flex-1"><p className="font-semibold text-ink">{y.name}</p><p className="text-sm leading-snug text-ink-muted">{y.at && !y.reward_ready ? a.m_wait : y.at ? y.text : `${a.m_locked}. ${y.text}`}</p></div>{y.at ? y.reward_ready && <Button size="sm" disabled={busy === y.id} variant={y.claimed ? "secondary" : "primary"} onClick={() => void claim(y)}>{!y.claimed && <Gift className="size-4" />}{y.claimed ? a.m_open : a.m_get}</Button> : <Lock className="size-5 shrink-0 text-border-input" aria-hidden />}</li>)}</ul><MaterialModal m={m} onClose={() => setM(null)} /></>;
  }}</Load>}</Load>;
}
