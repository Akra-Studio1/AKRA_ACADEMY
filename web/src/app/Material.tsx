// Окно с материалом: текст из базы или файл из закрытого хранилища по временной ссылке.
import { useState } from "react";
import { FileDown } from "lucide-react";
import { useApp } from "@/i18n/app";
import { fileUrl } from "@/lib/media";
import { Button } from "@/shared/ui/Button";
import { Modal, useToast } from "@/shared/ui/kit";
import { Prose } from "@/shared/ui/Prose";
import type { Material } from "./types";
export function MaterialModal({ m, onClose }: { m: Material | null; onClose: () => void }) {
  const { a, msg } = useApp(), toast = useToast(), [busy, setBusy] = useState(false);
  const open = async () => { setBusy(true); const w = window.open("", "_blank"); try { const u = await fileUrl(m!.resource_ref!); if (w) w.location.href = u; else location.href = u; } catch { w?.close(); toast(msg("NO_ACCESS"), true); } finally { setBusy(false); } };
  return <Modal open={!!m} onClose={onClose} title={m?.title ?? ""} wide>{m && <div className="space-y-5">{m.body && <Prose text={m.body} />}{m.resource_ref && <Button disabled={busy} onClick={() => void open()}><FileDown className="size-4" />{a.lib_file}</Button>}</div>}</Modal>;
}
