// Столбики за 30 дней: один показатель — один график, одна шкала. Подсказка — по наведению, касанию и с клавиатуры; числа есть и таблицей.
import { useState } from "react";
import { date } from "@/lib/format";
import { cn } from "@/lib/cn";
export function DayBars({ title, data, fmt = String, total }: { title: string; data: { d: string; v: number }[]; fmt?: (v: number) => string; total: string }) {
  const [at, setAt] = useState<number | null>(null), max = Math.max(...data.map((x) => x.v), 1), cur = at === null ? null : data[at]!;
  return (
    <figure className="rounded-card border border-line bg-white p-5"><figcaption className="flex items-baseline justify-between gap-3"><span className="text-sm text-ink-muted">{title}</span><span className="text-right text-lg font-semibold tabular-nums text-ink">{cur ? fmt(cur.v) : total}</span></figcaption>
      <p className="h-5 text-right text-xs text-ink-muted">{cur ? date(cur.d, "ru", { day: "numeric", month: "long" }) : "за 30 дней"}</p>
      <div className="mt-2 flex h-24 items-end gap-0.5 border-b border-line" onMouseLeave={() => setAt(null)}>{data.map((x, i) => <button key={x.d} type="button" aria-label={`${date(x.d, "ru", { day: "numeric", month: "long" })}: ${fmt(x.v)}`} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)} className="flex h-full flex-1 items-end outline-offset-0">
        <span className={cn("block w-full rounded-t-[4px] transition-colors", x.v ? (at === i ? "bg-sage-800" : "bg-sage-700") : "bg-charcoal/6")} style={{ height: x.v ? `${Math.max(4, (x.v / max) * 100)}%` : "2px" }} /></button>)}</div>
      <div className="mt-1.5 flex justify-between text-[11px] text-ink-muted"><span>{date(data[0]?.d, "ru", { day: "numeric", month: "short" })}</span><span>{date(data.at(-1)?.d, "ru", { day: "numeric", month: "short" })}</span></div>
    </figure>);
}
