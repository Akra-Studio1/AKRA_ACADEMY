// Ссылки на файлы. «storage:бакет/путь» — закрытое хранилище: база проверяет доступ к курсу и выдаёт временную ссылку на 3 часа.
import { supabase } from "./supabase";
import { ApiError } from "./api";
export async function fileUrl(ref: string): Promise<string> {
  const m = /^storage:([^/]+)\/(.+)$/.exec(ref); if (!m) return ref;
  const { data, error } = await supabase!.storage.from(m[1]!).createSignedUrl(m[2]!, 10800);
  if (error || !data) throw new ApiError("NO_ACCESS", error?.message);
  return data.signedUrl;
}
