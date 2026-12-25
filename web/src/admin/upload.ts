// Загрузка файла в закрытое хранилище с индикатором. Право на загрузку проверяет база: только владелец со вторым фактором.
import { supabase } from "@/lib/supabase";
export const MAX_MB = 50;      // предел одного файла на бесплатном тарифе Supabase
export async function upload(bucket: string, path: string, file: File, onProgress: (p: number) => void): Promise<string> {
  if (file.size > MAX_MB * 1048576) throw new Error(`Файл ${Math.round(file.size / 1048576)} МБ, а предел ${MAX_MB} МБ. Сожмите видео, например до 720p.`);
  const { data } = await supabase!.auth.getSession(), url = import.meta.env.VITE_SUPABASE_URL as string, key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  await new Promise<void>((ok, no) => {
    const x = new XMLHttpRequest(); x.open("POST", `${url}/storage/v1/object/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`);
    x.setRequestHeader("authorization", `Bearer ${data.session?.access_token}`); x.setRequestHeader("apikey", key); x.setRequestHeader("x-upsert", "true"); x.setRequestHeader("content-type", file.type || "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status < 300 ? ok() : no(new Error(x.status === 413 ? "Файл слишком большой для хранилища." : "Хранилище не приняло файл. Проверьте формат и вход владельца.")));
    x.onerror = () => no(new Error("Связь прервалась. Попробуйте ещё раз.")); x.send(file);
  });
  return `storage:${bucket}/${path}`;
}
/** Длительность видео в секундах по самому файлу. */
export const mediaSeconds = (file: File) => new Promise<number>((ok, no) => { const v = document.createElement("video"), u = URL.createObjectURL(file); v.preload = "metadata"; v.onloadedmetadata = () => { URL.revokeObjectURL(u); if (Number.isFinite(v.duration) && v.duration > 1) ok(Math.floor(v.duration)); else no(new Error("Не удалось узнать длительность видео.")); }; v.onerror = () => { URL.revokeObjectURL(u); no(new Error("Браузер не смог открыть это видео. Нужен MP4 (H.264) или WebM.")); }; v.src = u; });
