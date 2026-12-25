// Клиент Supabase. В браузере — только публичные URL и anon-ключ из переменных окружения (SEC: ключи не в коде).
// PKCE: письма подтверждения и сброса пароля возвращают одноразовый код, а не готовый токен в адресе.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { flowType: "pkce" } }) : null;
export const isSupabaseConfigured = supabase !== null;
/** Полный адрес страницы сайта для ссылок в письмах. */
export const siteUrl = (path: string) => location.origin + (import.meta.env.VITE_HASH ? location.pathname + "#" : import.meta.env.BASE_URL.replace(/\/$/, "")) + path;
