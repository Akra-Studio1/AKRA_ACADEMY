// Общее для сквозных проверок: настоящий браузер, настоящие серверы авторизации и данных (supabase/local/stand.mjs).
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
export const SITE = process.env.AKRA_SITE ?? "http://localhost:5173", DATA = process.env.AKRA_DATA ?? "/tmp/akra-stand", SHOTS = process.env.AKRA_SHOTS ?? "/tmp/akra-shots";
mkdirSync(SHOTS, { recursive: true });
export const keys = JSON.parse(readFileSync(`${DATA}/keys.json`, "utf8"));
export const sql = (q) => execFileSync("psql", ["-h", process.env.PGHOST ?? "/var/run/postgresql", "-U", "postgres", "-d", "akra_local", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8" }).trim();
export const mail = async (to, n = 1) => { for (let i = 0; i < 40; i++) { const l = JSON.parse(readFileSync(`${DATA}/mail.json`, "utf8")).filter((m) => m.to?.includes(to)); if (l.length >= n) return l.at(-1); await new Promise((r) => setTimeout(r, 150)); } throw new Error(`Письмо для ${to} не пришло`); };
export function totp(secret) {
  const bits = [...secret.replace(/=+$/, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join(""), key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const t = Buffer.alloc(8); t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = createHmac("sha1", key).update(t).digest(), o = h.at(-1) & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
let pass = 0; const bad = [], pages = [];
/** Снимки всех открытых страниц, если сценарий упал. */
export const snap = async () => { for (const [i, p] of pages.entries()) await p.screenshot({ path: `${SHOTS}/fail-${i}.jpg`, type: "jpeg", quality: 70 }).catch(() => {}); };
export const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { bad.push(name); console.log("FAIL", name, extra); } };
export const done = () => { console.log(`ИТОГО: ${pass + bad.length} проверок, пройдено ${pass}, провалено ${bad.length}`); process.exitCode = bad.length ? 1 : 0; };
export async function browser() {
  const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
  const open = async (o = {}) => { const c = await b.newContext({ locale: "ru-RU", timezoneId: "Asia/Almaty", viewport: { width: 1360, height: 900 }, ...o }), p = await c.newPage(); p.errors = []; pages.push(p);
    p.on("pageerror", (e) => p.errors.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/favicon|40[0134]|Failed to load resource/.test(m.text())) p.errors.push(m.text()); });
    p.shot = async (n, full = true) => { await p.waitForTimeout(450); await p.screenshot({ path: `${SHOTS}/${n}.jpg`, type: "jpeg", quality: 82, fullPage: full }); }; return p; };
  return { b, open, mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } };
}
export async function login(p, email, password, to = "/app") { await p.goto(`${SITE}/login?next=${encodeURIComponent(to)}`); await p.fill("[name=email]", email); await p.fill("[name=password]", password); await p.click("button[type=submit]"); await p.waitForURL(`**${to}`); }
/** Готовый аккаунт с подтверждённой почтой. */
export async function account(email, password, name) {
  const c = createClient(keys.url, keys.anon, { auth: { persistSession: false } }), { error } = await c.auth.signUp({ email, password, options: { data: { display_name: name, consent_version: "e2e" } } }); if (error) throw error;
  await fetch((await mail(email)).link, { redirect: "manual" }); return sql(`select id from auth.users where email = '${email}'`);
}
/** Владелец: роль в базе, вход и подключение второго фактора через интерфейс. */
export async function owner(p, email, password) {
  await account(email, password, "Акрам"); sql("delete from public.user_roles where role = 'owner'"); sql(`insert into public.user_roles select id, 'owner' from auth.users where email = '${email}'`);
  await login(p, email, password, "/admin"); const secret = await p.locator("span.font-mono.select-all").innerText(); await p.fill("[name=code]", totp(secret)); await p.click("button[type=submit]"); await p.waitForSelector("h1:has-text('Сводка')"); return secret;
}
