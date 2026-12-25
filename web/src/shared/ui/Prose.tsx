// Простой текст с разметкой (## заголовок, - список, 1. список, **жирно**, `код`, ``` блок кода). HTML из текста не исполняется.
import { Fragment, type ReactNode } from "react";
const inline = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((x, i) => x.startsWith("**") ? <b key={i} className="font-semibold text-ink">{x.slice(2, -2)}</b> : x.startsWith("`") && x.length > 1 ? <code key={i} className="rounded-sm bg-charcoal/6 px-1.5 py-0.5 font-mono text-[.9em] text-ink">{x.slice(1, -1)}</code> : <Fragment key={i}>{x}</Fragment>);
export const Code = ({ children }: { children: string }) => <pre className="overflow-x-auto rounded-control bg-charcoal p-4 font-mono text-[13.5px] leading-relaxed text-ivory"><code>{children}</code></pre>;
export function Prose({ text }: { text: string }) {
  const out: ReactNode[] = []; let list: { ol: boolean; items: string[] } | null = null, code: string[] | null = null;
  const flush = () => { if (list) { const L = list.ol ? "ol" : "ul"; out.push(<L key={out.length} className={`space-y-1.5 pl-5 ${list.ol ? "list-decimal" : "list-disc"} marker:text-sage-800`}>{list.items.map((x, i) => <li key={i}>{inline(x)}</li>)}</L>); list = null; } };
  for (const l of text.split("\n")) {
    if (l.startsWith("```")) { if (code) { out.push(<Code key={out.length}>{code.join("\n")}</Code>); code = null; } else { flush(); code = []; } continue; }
    if (code) { code.push(l); continue; }
    const ul = /^[-•] (.+)/.exec(l), ol = /^\d+\. (.+)/.exec(l), h = /^#{2,3} (.+)/.exec(l);
    if (ul || ol) { if (!list || list.ol !== !!ol) { flush(); list = { ol: !!ol, items: [] }; } list.items.push((ul ?? ol)![1]!); continue; }
    flush(); if (h) out.push(<h3 key={out.length} className="pt-2 text-lg font-semibold text-ink">{inline(h[1]!)}</h3>); else if (l.trim()) out.push(<p key={out.length}>{inline(l)}</p>);
  }
  flush(); return <div className="space-y-3.5 text-[16px] leading-[1.7] text-ink/90">{out}</div>;
}
