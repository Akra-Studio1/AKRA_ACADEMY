// Покупка и заказы: цену и скидку считает сервер (quote_order / create_order), доступ открывает владелец после проверки.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, Check, Copy, CreditCard } from "lucide-react";
import { useApp } from "@/i18n/app";
import { rpc, useRpc, type ApiError } from "@/lib/api";
import { date, dateTime, money } from "@/lib/format";
import { button, Button } from "@/shared/ui/Button";
import { Badge, Card, Empty, field, Load, Note, PageHead, Skeleton, useToast, type Tone } from "@/shared/ui/kit";
import { cn } from "@/lib/cn";
import type { Dashboard, Order, Orders, OrderStatus, Quote } from "./types";

export function Buy() {
  const { slug } = useParams(), { a, msg } = useApp(), q = useRpc<Dashboard>("my_dashboard");
  return <><Link to={`/app/courses/${slug}`} className="mb-5 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />{a.back}</Link>
    <Load q={q} retry={a.retry} message={msg}>{(d) => { const c = d.courses.find((x) => x.id === slug); return c ? <Checkout uid={c.uid} name={c.name} /> : <Note tone="bad">{msg("NOT_FOUND")}</Note>; }}</Load></>;
}
function Checkout({ uid, name }: { uid: string; name: string }) {
  const { a, msg, pl } = useApp(), nav = useNavigate(), toast = useToast();
  const [code, setCode] = useState(""), [promo, setPromo] = useState(""), [busy, setBusy] = useState(false), q = useRpc<Quote>("quote_order", { p_course: uid, p_promo: promo || null });
  const d = q.data;
  useEffect(() => { if (d?.promo_used) toast(a.promo_ok); }, [d?.promo_used]); // eslint-disable-line react-hooks/exhaustive-deps
  async function create() {
    setBusy(true);
    try { await rpc("create_order", { p_course: uid, p_promo: d?.promo_used ? promo : null }); nav("/app/payments"); }
    catch (e) { const er = e as ApiError; toast(msg(/orders_one_open/.test(er.detail) ? "ORDER_OPEN" : er.code), true); setBusy(false); }
  }
  if (!d) return q.error ? <Note tone="bad">{msg(q.error.code)}</Note> : <Skeleton className="h-80 max-w-xl rounded-panel" />;
  return (
    <Card className="max-w-xl rounded-panel sm:p-8"><h1 className="text-2xl font-semibold text-ink">{a.order_title}</h1><p className="mt-1 text-ink-muted">{name} · {d.months} {pl(d.months, a.months)}</p>
      <form className="mt-6 flex gap-2.5" onSubmit={(e) => { e.preventDefault(); setPromo(code.trim().toUpperCase()); }}><input value={code} onChange={(e) => setCode(e.target.value)} placeholder={a.promo} aria-label={a.promo} maxLength={32} autoCapitalize="characters" className={cn(field, "uppercase placeholder:normal-case")} /><Button type="submit" variant="secondary" disabled={!code.trim() || q.loading}>{a.promo_apply}</Button></form>
      {d.promo_error && <p role="alert" className="mt-2 text-sm text-error-700">{msg(d.promo_error)}</p>}
      <dl className="mt-6 space-y-2.5 border-t border-line pt-5 text-[15px]"><div className="flex justify-between"><dt className="text-ink-muted">{a.price}</dt><dd className="tabular-nums text-ink">{money(d.base)}</dd></div>
        {d.percent > 0 && <div className="flex justify-between"><dt className="text-ink-muted">{a.discount} {d.percent}%</dt><dd className="tabular-nums text-success-700">−{money(d.base - d.final)}</dd></div>}
        <div className="flex items-baseline justify-between border-t border-line pt-3"><dt className="font-semibold text-ink">{a.to_pay}</dt><dd className="text-2xl font-semibold tabular-nums text-ink">{money(d.final)}</dd></div></dl>
      {d.earned > 0 && <p className="mt-3 text-sm text-ink-muted">{d.earned_used ? a.earned_used : a.earned_kept}</p>}
      {!d.sales_open && <Note tone="warn" className="mt-5">{msg("SALES_CLOSED")}</Note>}
      <Button size="lg" className="mt-6 w-full" disabled={busy || !d.sales_open} onClick={() => void create()}>{a.create_order}</Button><p className="mt-4 text-[13px] leading-relaxed text-ink-muted">{a.refund_policy}</p></Card>
  );
}

const OS: Record<OrderStatus, Tone> = { pending_payment: "info", awaiting_confirmation: "warn", confirmed: "ok", rejected: "bad", cancelled: "neutral" };
export default function Payments() {
  const { a, msg } = useApp(), q = useRpc<Orders>("my_orders", {}, 20000);        // статус обновляется сам: владелец подтвердил — экран это покажет
  return <><PageHead title={a.payments} /><Load q={q} retry={a.retry} message={msg}>{(d) => d.orders.length ? <div className="space-y-4">{d.orders.map((o) => <OrderCard key={o.id} o={o} pay={d.pay} reload={q.reload} />)}</div>
    : <Empty icon={CreditCard} title={a.orders_none} text={a.orders_none_t}><Link to="/app/courses" className={button({})}>{a.choose}</Link></Empty>}</Load></>;
}
function CopyRow({ label, value }: { label: string; value: string }) {
  const { a } = useApp(), [ok, set] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(value); set(true); setTimeout(() => set(false), 2000); } catch { /* буфер недоступен: номер можно выделить вручную */ } };
  return <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface px-4 py-3"><div className="min-w-0"><p className="text-[13px] text-ink-muted">{label}</p><p className="select-all break-words text-lg font-semibold tabular-nums text-ink">{value}</p></div><Button variant="secondary" size="sm" onClick={() => void copy()} aria-label={`${a.copy}: ${label}`}>{ok ? <Check className="size-4" /> : <Copy className="size-4" />}<span className="hidden sm:inline">{ok ? a.copied : a.copy}</span></Button></div>;
}
function OrderCard({ o, pay, reload }: { o: Order; pay: Orders["pay"]; reload: () => void }) {
  const { a, ui, msg } = useApp(), toast = useToast(), [busy, setBusy] = useState(false), open = o.status === "pending_payment" || o.status === "rejected";
  const act = async (fn: string, ok?: string) => { setBusy(true); try { await rpc(fn, { p_order: o.id }); if (ok) toast(ok); reload(); } catch (e) { toast(msg((e as ApiError).code), true); } finally { setBusy(false); } };
  const steps = [a.pay_1.replace("{sum}", money(o.final)), a.pay_2.replace("{code}", o.code), a.pay_3];
  return (
    <Card className={cn(open && "rounded-panel sm:p-8")}><div className="flex flex-wrap items-center gap-3"><h2 className="text-lg font-semibold text-ink">{o.name}</h2><Badge tone={OS[o.status]}>{a[`os_${o.status}`]}</Badge><span className="ml-auto text-lg font-semibold tabular-nums text-ink">{money(o.final)}</span></div>
      <p className="mt-1 text-sm text-ink-muted">{dateTime(o.at, ui)} · {a.pay_code} <span className="font-mono">{o.code}</span>{o.percent > 0 && <> · {a.discount} {o.percent}%</>}</p>
      {o.status === "rejected" && o.reason && <Note tone="bad" className="mt-4">{a.reason}: {o.reason}</Note>}
      {o.status === "awaiting_confirmation" && <Note className="mt-4">{a.paid_wait}</Note>}
      {open && (pay?.phone ? <div className="mt-6 grid gap-6 lg:grid-cols-2"><div><h3 className="font-semibold text-ink">{a.pay_title}</h3><ol className="mt-3 space-y-3">{steps.map((s, i) => <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-ink"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-sage/20 text-xs font-semibold text-sage-800">{i + 1}</span>{s}</li>)}</ol></div>
        <div className="space-y-2.5"><CopyRow label={a.pay_phone} value={pay.phone} />{pay.name && <p className="px-4 text-sm text-ink-muted">{a.pay_name}: <span className="font-medium text-ink">{pay.name}</span></p>}<CopyRow label={a.to_pay} value={String(Math.round(Number(o.final)))} /><CopyRow label={a.pay_code} value={o.code} /></div></div> : <Note tone="warn" className="mt-4">{a.no_requisites}</Note>)}
      {open && <div className="mt-6 flex flex-wrap gap-2.5"><Button disabled={busy || !pay?.phone} onClick={() => void act("mark_order_paid")}>{o.status === "rejected" ? a.again_paid : a.i_paid}</Button><Button variant="ghost" disabled={busy} onClick={() => void act("cancel_order", a.cancelled_ok)}>{a.cancel_order}</Button></div>}
      {o.access && <p className="mt-3 text-[15px] text-ink">{a.access}: {a[`st_${o.access.state}`]}, {a.period_from} {date(o.access.starts_at, ui)} {a.period_to} {date(o.access.ends_at, ui)}</p>}
      {o.refund && <p className="mt-1.5 text-sm text-ink-muted">{a.refund}: {o.refund.percent}% · {money(o.refund.amount)} · {date(o.refund.at, ui)}</p>}
    </Card>
  );
}
