// TechLab 1.4 · Рентген страницы: лупа показывает код под страницей. Найдите скрытую скидку и подмените цену только у себя.
import { useRef, useState, type CSSProperties } from "react";
import { RotateCw, Search } from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { field } from "@/shared/ui/kit";
import { cn } from "@/lib/cn";
import { Mission, Say, Shell, useSmall } from "./kit";
type El = { id: string; tag: string; x: number; y: number; w: number; h: number; code: string; say: string; c: string; hidden?: boolean };
// Координаты — в процентах страницы: верхний слой и рентген совпадают точка в точку
const ELS: El[] = [
  { id: "logo", tag: "a", x: 5, y: 5, w: 34, h: 9, c: "#8FB4E8", code: '<a class="logo">Кофейня «Утро»</a>', say: "Ссылка. Логотип почти всегда ведёт на главную страницу." },
  { id: "nav", tag: "nav", x: 60, y: 5, w: 35, h: 9, c: "#8FB4E8", code: "<nav>Меню · Адрес</nav>", say: "Навигация: ссылки на разделы сайта." },
  { id: "h1", tag: "h1", x: 5, y: 21, w: 56, h: 20, c: "#FFE3A3", code: "<h1>Завтрак дня</h1>", say: "Главный заголовок. Он на странице один." },
  { id: "img", tag: "img", x: 65, y: 21, w: 30, h: 41, c: "#E6A6B8", code: '<img src="zavtrak.jpg" alt="Омлет и кофе">', say: "Картинка. Если она не загрузится, вместо неё прочитают описание из alt." },
  { id: "p", tag: "p", x: 5, y: 44, w: 56, h: 16, c: "#A9D3B0", code: "<p>Омлет, тост и кофе до полудня</p>", say: "Обычный абзац." },
  { id: "price", tag: "span", x: 5, y: 66, w: 30, h: 14, c: "#C9B8F0", code: '<span class="price">2 400 ₸</span>', say: "Цена. На экране это просто текст, и его можно поменять в своей копии." },
  { id: "sale", tag: "div", x: 38, y: 66, w: 57, h: 14, c: "#FF9B8A", hidden: true, code: '<div style="display: none">УТРО-15</div>', say: "Нашли! Скидка есть в коде, но стиль display: none спрятал её от глаз. Видимо, акция ещё не началась." },
  { id: "btn", tag: "button", x: 5, y: 85, w: 90, h: 11, c: "#A9D3B0", code: "<button>Заказать</button>", say: "Кнопка. Что будет после нажатия, решает JavaScript." },
];
const box = (e: El): CSSProperties => ({ left: `${e.x}%`, top: `${e.y}%`, width: `${e.w}%`, height: `${e.h}%` }), PRICE = "2 400 ₸";
export default function Lab() {
  const small = useSmall(), [pos, setPos] = useState({ x: 22, y: 30 }), [price, setPrice] = useState(PRICE), [found, setFound] = useState(false), [edited, setEdited] = useState(false), [back, setBack] = useState(false), box0 = useRef<HTMLDivElement>(null), R = small ? 62 : 84;
  const cur = ELS.find((e) => pos.x >= e.x && pos.x <= e.x + e.w && pos.y >= e.y && pos.y <= e.y + e.h);
  const move = (x: number, y: number) => { const p = { x: Math.min(98, Math.max(2, x)), y: Math.min(98, Math.max(2, y)) }; setPos(p); if (p.x >= 38 && p.x <= 95 && p.y >= 66 && p.y <= 80) setFound(true); };
  const at = (e: React.PointerEvent) => { const r = box0.current!.getBoundingClientRect(); move(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100); };
  const code = cur?.id === "price" ? `<span class="price">${price}</span>` : cur?.code;
  return <Shell title="Рентген страницы" lead="Перед вами сайт кофейни. Водите лупой: под ней видно, из чего он сделан. На странице спрятано то, чего глазами не увидеть." note="Сайт учебный. Настоящие инструменты разработчика открываются клавишей F12 и показывают то же самое на любом сайте.">
    <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
      <div ref={box0} role="application" tabIndex={0} aria-label="Страница кофейни. Двигайте лупу стрелками" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => { if (e.pointerType === "mouse" || e.buttons) at(e); }}
        onKeyDown={(e) => { const d = ({ ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] } as Record<string, [number, number]>)[e.key]; if (d) { e.preventDefault(); move(pos.x + d[0], pos.y + d[1]); } }}
        className="relative aspect-[5/4] w-full cursor-none touch-none select-none overflow-hidden rounded-card border-2 border-line bg-[#FBF6EC] text-[#2B211A] outline-offset-4">
        <div aria-hidden className="absolute inset-0">
          <b className="absolute flex items-center text-[13px] font-semibold sm:text-base" style={box(ELS[0]!)}>Кофейня «Утро»</b><span className="absolute flex items-center justify-end text-[12px] sm:text-sm" style={box(ELS[1]!)}>Меню · Адрес</span>
          <span className="absolute flex items-center font-display text-[clamp(1.35rem,4.6vw,2.1rem)] font-semibold leading-none" style={box(ELS[2]!)}>Завтрак дня</span><span className="absolute text-[13px] leading-snug sm:text-base" style={box(ELS[4]!)}>Омлет, тост и кофе до полудня</span>
          <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="absolute rounded-lg" style={box(ELS[3]!)}><rect width="100" height="100" fill="#D9A15F" /><circle cx="46" cy="54" r="34" fill="#FFFDF8" /><path d="M24 56c2-20 40-24 44-4 3 16-42 24-44 4Z" fill="#F3C64B" /><path d="M34 52c8-5 16 5 26-2" stroke="#D98E2B" strokeWidth="3" fill="none" strokeLinecap="round" /><circle cx="82" cy="24" r="14" fill="#FFFDF8" /><circle cx="82" cy="24" r="9" fill="#6B3F22" /></svg>
          <b className={cn("absolute flex items-center text-lg font-semibold tabular-nums sm:text-2xl", price !== PRICE && "text-[#6A3FB5]")} style={box(ELS[5]!)}><span className="truncate">{price || "0 ₸"}</span></b><span className="absolute grid place-items-center rounded-lg bg-[#2B211A] text-sm font-semibold text-[#FBF6EC] sm:text-base" style={box(ELS[7]!)}>Заказать</span></div>
        <div aria-hidden className="absolute inset-0 bg-[#111C1A]" style={{ clipPath: `circle(${R}px at ${pos.x}% ${pos.y}%)` }}>{ELS.map((e) => <span key={e.id} className={cn("absolute overflow-hidden rounded border-2 px-1 font-mono text-[11px] leading-tight sm:text-[12.5px]", e.hidden && "flex items-center justify-center border-dashed", cur?.id === e.id && "bg-white/12")} style={{ ...box(e), borderColor: e.c, color: e.c }}>{e.hidden ? "УТРО-15" : `<${e.tag}>`}</span>)}</div>
        <span aria-hidden className="pointer-events-none absolute rounded-full border-[5px] border-[#2B211A] shadow-[0_8px_24px_rgb(0_0_0/.35),inset_0_0_0_2px_#FFE3A3]" style={{ width: R * 2 + 6, height: R * 2 + 6, left: `${pos.x}%`, top: `${pos.y}%`, translate: "-50% -50%" }} /></div>
      <div className="space-y-4"><div className="min-h-[92px] rounded-card bg-[#111C1A] p-4 font-mono text-[13.5px] leading-relaxed text-[#DDE8E1] sm:text-sm"><p className="mb-1.5 flex items-center gap-2 font-sans text-[13px] text-[#A9BBB2]"><Search className="size-4" />Элементы</p><code className="break-words" style={{ color: cur?.c }}>{code ?? '<body class="page">'}</code></div>
        <Say k={cur?.id ?? "none"}>{cur?.say ?? "Это фон страницы, тег body. Внутри него лежит всё остальное."}</Say>
        <label className="block text-[15px] text-ink">Цена в вашей копии страницы<input value={price} maxLength={12} onChange={(e) => { setPrice(e.target.value); setEdited(e.target.value !== PRICE); setBack(false); }} className={cn(field, "mt-1.5 font-mono")} /></label>
        <dl className="grid grid-cols-2 gap-3 text-[15px]"><div className="rounded-control border border-line p-3"><dt className="text-sm text-ink-muted">Видите вы</dt><dd className="truncate font-semibold tabular-nums text-ink">{price || "0 ₸"}</dd></div><div className="rounded-control border border-line p-3"><dt className="text-sm text-ink-muted">Видят все и касса</dt><dd className="font-semibold tabular-nums text-ink">{PRICE}</dd></div></dl>
        <Button variant="secondary" disabled={!edited} onClick={() => { setPrice(PRICE); setEdited(false); setBack(true); }}><RotateCw className="size-4" />Обновить страницу</Button></div></div>
    {(edited || back) && <Say k={back ? "back" : "edit"}>{back ? "Приехала новая копия, и цена снова настоящая. Правки жили только у вас." : "Теперь у вас своя цена. На кассе она прежняя: сервер о вашей правке не знает. Обновите страницу и проверьте."}</Say>}
    <Mission ok={found && back} text="Найдите лупой скрытую скидку, поменяйте цену в своей копии и обновите страницу." done="В коде видно больше, чем на экране, а ваши правки видите только вы. Поэтому снимок экрана ничего не доказывает." hint={`${found ? "Скидка найдена. " : "Посмотрите лупой рядом с ценой. "}${edited ? "Теперь обновите страницу." : ""}`} /></Shell>;
}
