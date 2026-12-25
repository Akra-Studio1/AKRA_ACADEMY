// Структура курса: разделы, модули и уроки. Названия на трёх языках, порядок — стрелками, новые элементы — в конец.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import { rpc } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { Button } from "@/shared/ui/Button";
import { Field, field, Modal, Skeleton, useToast } from "@/shared/ui/kit";
import { HoldButton } from "@/shared/ui/kokonut/hold-button";
import { cn } from "@/lib/cn";
import type { Lang } from "@/i18n/strings";

type Tr = { lang: Lang; title: string; goal?: string | null; description?: string | null };
type Les = { id: string; position: number; lesson_versions: { id: string; version_no: number; publication: string; lesson_version_translations: Tr[] }[] };
type Mod = { id: string; position: number; module_translations: Tr[]; lessons: Les[] };
type Sec = { id: string; position: number; section_translations: Tr[]; modules: Mod[] };
type Dlg = { kind: "section" | "module" | "lesson"; id?: string; parent: string; pos: number; tr: Tr[]; empty?: boolean; version?: string } | null;
const L3: [Lang, string][] = [["ru", "Русский"], ["kk", "Казахский"], ["en", "Английский"]], by = <T extends { position: number }>(l: T[]) => [...l].sort((a, b) => a.position - b.position), ru = (t: Tr[]) => t.find((x) => x.lang === "ru")?.title ?? "Без названия";
const lastV = (l: Les) => [...l.lesson_versions].sort((a, b) => b.version_no - a.version_no)[0];
const NAME = { section: "раздел", module: "модуль", lesson: "урок" };
export function Structure({ courseId, onChange }: { courseId: string; onChange: () => void }) {
  const toast = useToast(), db = supabase!, [secs, setSecs] = useState<Sec[] | null>(null), [dlg, setDlg] = useState<Dlg>(null);
  const load = useCallback(async () => { const { data, error } = await db.from("sections").select("id,position,section_translations(lang,title),modules(id,position,module_translations(lang,title,goal),lessons(id,position,lesson_versions(id,version_no,publication,lesson_version_translations(lang,title))))").eq("course_id", courseId); if (error) toast("Не получилось загрузить структуру.", true); setSecs(by((data as unknown as Sec[]) ?? [])); }, [courseId, db, toast]);
  useEffect(() => { setSecs(null); void load(); }, [load]);
  const after = (e: unknown, ok: string) => { toast(e ? "Не сохранилось. Обновите страницу и повторите." : ok, !!e); if (!e) { setDlg(null); void load(); onChange(); } };
  const swap = async (kind: string, a: string, b: string) => { try { await rpc("owner_swap", { p_kind: kind, p_a: a, p_b: b }); after(null, "Порядок изменён"); } catch (e) { after(e, ""); } };
  async function save(f: FormData) {
    if (!dlg) return; const rows = L3.map(([lang]) => ({ lang, title: String(f.get(lang)).trim(), ...(dlg.kind === "module" && { goal: String(f.get("goal_" + lang)).trim() || null }) }));
    try {
      let id = dlg.id; const must = async (q: PromiseLike<{ data: unknown; error: unknown }>) => { const r = await q; if (r.error) throw r.error; return r.data as { id: string }; };
      if (dlg.kind === "lesson") {
        let ver = dlg.version;
        if (!id) { id = (await must(db.from("lessons").insert({ module_id: dlg.parent, position: dlg.pos }).select("id").single())).id; ver = (await must(db.from("lesson_versions").insert({ lesson_id: id, version_no: 1 }).select("id").single())).id; await must(db.from("tasks").insert({ lesson_id: id, kind: "video", position: 1, ap_value: 20 }).select("id").single()); }
        await must(db.from("lesson_version_translations").upsert(rows.map((r) => ({ ...r, lesson_version_id: ver }))).select("lang"));
      } else {
        const parent = dlg.kind === "section" ? "course_id" : "section_id", table = dlg.kind + "s";
        id ??= (await must(db.from(table).insert({ [parent]: dlg.parent, position: dlg.pos }).select("id").single())).id;
        await must(db.from(dlg.kind + "_translations").upsert(rows.map((r) => ({ ...r, [dlg.kind + "_id"]: id }))).select("lang"));
      }
      after(null, "Сохранено");
    } catch (e) { after(e, ""); }
  }
  if (!secs) return <Skeleton className="h-80 rounded-card" />;
  const Move = ({ kind, list, i }: { kind: string; list: { id: string }[]; i: number }) => <span className="flex shrink-0">{([[-1, ArrowUp, "Выше"], [1, ArrowDown, "Ниже"]] as const).map(([d, I, l]) => <button key={d} type="button" aria-label={l} disabled={!list[i + d]} onClick={() => void swap(kind, list[i]!.id, list[i + d]!.id)} className="rounded-control p-1.5 text-ink-muted hover:bg-charcoal/5 hover:text-ink disabled:opacity-20"><I className="size-4" /></button>)}</span>;
  const Edit = (p: { onClick: () => void }) => <button type="button" aria-label="Переименовать" {...p} className="shrink-0 rounded-control p-1.5 text-ink-muted hover:bg-charcoal/5 hover:text-ink"><Pencil className="size-4" /></button>;
  let no = 0;
  return <><div className="space-y-6">{secs.map((s, si) => <section key={s.id} className="rounded-card border border-line bg-white p-4 sm:p-5"><div className="flex items-center gap-2"><h3 className="min-w-0 flex-1 font-semibold text-lavender-700">Раздел {String.fromCharCode(65 + si)}. {ru(s.section_translations)}</h3><Move kind="section" list={secs} i={si} /><Edit onClick={() => setDlg({ kind: "section", id: s.id, parent: courseId, pos: s.position, tr: s.section_translations, empty: !s.modules.length })} /></div>
    <ul className="mt-3 space-y-3">{by(s.modules).map((m, mi, ml) => { const n = ++no, ls = by(m.lessons); return <li key={m.id} className="rounded-control border border-line"><div className="flex items-center gap-2 bg-ivory/50 px-4 py-2.5"><b className="min-w-0 flex-1 text-[15px] font-semibold text-ink">{n}. {ru(m.module_translations)}</b><Move kind="module" list={ml} i={mi} /><Edit onClick={() => setDlg({ kind: "module", id: m.id, parent: s.id, pos: m.position, tr: m.module_translations, empty: !m.lessons.length })} /></div>
      <ul className="divide-y divide-line">{ls.map((l, li) => { const v = lastV(l); return <li key={l.id} className="flex items-center gap-2 px-4 py-1.5 text-[15px]"><Link to={`/admin/lessons/${l.id}`} className={cn("min-w-0 flex-1 truncate text-ink underline-offset-4 hover:underline")}><span className="mr-2 tabular-nums text-ink-muted">{n}.{l.position}</span>{ru(v?.lesson_version_translations ?? [])}</Link><Move kind="lesson" list={ls} i={li} /><Edit onClick={() => setDlg({ kind: "lesson", id: l.id, parent: m.id, pos: l.position, tr: v?.lesson_version_translations ?? [], version: v?.id })} /></li>; })}</ul>
      {ls.length < 4 && <Button size="sm" variant="ghost" className="m-2" onClick={() => setDlg({ kind: "lesson", parent: m.id, pos: [1, 2, 3, 4].find((x) => !ls.some((l) => l.position === x))!, tr: [] })}><Plus className="size-4" />Урок</Button>}</li>; })}</ul>
    <Button size="sm" variant="ghost" className="mt-2" onClick={() => setDlg({ kind: "module", parent: s.id, pos: Math.max(0, ...s.modules.map((m) => m.position)) + 1, tr: [] })}><Plus className="size-4" />Модуль</Button></section>)}<Button variant="secondary" onClick={() => setDlg({ kind: "section", parent: courseId, pos: Math.max(0, ...secs.map((s) => s.position)) + 1, tr: [] })}><Plus className="size-4" />Раздел</Button></div>
    <Modal open={!!dlg} onClose={() => setDlg(null)} title={dlg ? `${dlg.id ? "Изменить" : "Добавить"} ${NAME[dlg.kind]}` : ""}>{dlg && <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(new FormData(e.currentTarget)); }}>{L3.map(([l, n]) => <div key={l} className="space-y-2.5"><Field label={`Название, ${n.toLowerCase()}`}><input name={l} required maxLength={200} defaultValue={dlg.tr.find((x) => x.lang === l)?.title ?? ""} className={field} /></Field>{dlg.kind === "module" && <Field label="Цель модуля"><input name={"goal_" + l} maxLength={600} defaultValue={dlg.tr.find((x) => x.lang === l)?.goal ?? ""} className={field} /></Field>}</div>)}
      <div className="flex flex-wrap gap-2.5"><Button type="submit">Сохранить</Button>{dlg.id && dlg.empty && <HoldButton tone="bad" ms={1500} holding="Держите…" onHold={() => void db.from(dlg.kind + "s").delete().eq("id", dlg.id!).then((r) => after(r.error, "Удалено"))}>Удалить пустой {NAME[dlg.kind]}</HoldButton>}</div></form>}</Modal></>;
}
export function NewCourse({ onDone }: { onDone: () => void }) {
  const toast = useToast(), [open, setOpen] = useState(false);
  const add = async (f: FormData) => { const db = supabase!, r = await db.from("courses").insert({ slug: String(f.get("slug")).trim().toLowerCase(), price_kzt: Number(f.get("price")), sort_order: 99 }).select("id").single(); if (r.error) return toast(r.error.code === "23505" ? "Курс с таким адресом уже есть." : "Курс не создан: проверьте адрес, в нём латинские буквы, цифры и дефис.", true);
    const t = await db.from("course_translations").insert(L3.map(([lang]) => ({ course_id: r.data.id, lang, title: String(f.get("name")).trim(), description: String(f.get("goal_" + lang)).trim() }))); toast(t.error ? "Курс создан, но описания не сохранились." : "Курс создан. Он скрыт, пока вы его не опубликуете.", !!t.error); setOpen(false); onDone(); };
  return <><Button variant="secondary" onClick={() => setOpen(true)}><Plus className="size-4" />Новый курс</Button><Modal open={open} onClose={() => setOpen(false)} title="Новый курс"><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void add(new FormData(e.currentTarget)); }}><div className="grid gap-4 sm:grid-cols-2"><Field label="Название"><input name="name" required maxLength={80} className={field} /></Field><Field label="Адрес на сайте" hint="Например, design-lab"><input name="slug" required pattern="[A-Za-z0-9\-]+" maxLength={40} className={field} /></Field></div><Field label="Цена, ₸"><input name="price" type="number" min={0} required className={cn(field, "max-w-48")} /></Field>{L3.map(([l, n]) => <Field key={l} label={`Цель курса, ${n.toLowerCase()}`}><textarea name={"goal_" + l} required rows={2} maxLength={1000} className={cn(field, "h-auto py-2.5")} /></Field>)}<Button type="submit">Создать курс</Button></form></Modal></>;
}
