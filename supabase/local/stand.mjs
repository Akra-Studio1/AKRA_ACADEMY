// Локальный стенд AKRA Academy: PostgreSQL + настоящий сервер авторизации Supabase (GoTrue) + настоящий сервер данных (PostgREST).
// Нужен, чтобы проверять регистрацию, вход, двухфакторную защиту и права до подключения облачного проекта.
// Запуск: node supabase/local/stand.mjs [--reset]   Нужны: psql, бинарники в AKRA_BIN (auth/auth и pgrst/postgrest).
// Все ключи и пароли ниже — только для этого стенда, в облаке они другие.
import { createHmac, randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, createReadStream, statSync } from "node:fs";
import http from "node:http"; import net from "node:net"; import path from "node:path"; import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), BIN = process.env.AKRA_BIN ?? "/home/claude/sb", DATA = process.env.AKRA_DATA ?? "/tmp/akra-stand";
const REST = Number(process.env.AKRA_REST ?? 3000), PORT = 54321, SITE = process.env.AKRA_SITE ?? "http://localhost:5173", SECRET = "akra-local-stand-only-secret-0000000000", PW = "local-only", DB = "akra_local", H = process.env.PGHOST ?? "/var/run/postgresql";
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
const jwt = (role) => { const h = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ role, iss: "akra-local", iat: 1766600000, exp: 2082000000 }); return h + "." + createHmac("sha256", SECRET).update(h).digest("base64url"); };
export const ANON = jwt("anon"), SERVICE = jwt("service_role");
const psql = (db, user, ...a) => execFileSync("psql", ["-v", "ON_ERROR_STOP=1", "-q", "-X", ...(user === "postgres" ? ["-h", H] : ["-h", "127.0.0.1"]), "-U", user, "-d", db, ...a], { env: { ...process.env, PGPASSWORD: PW }, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
mkdirSync(path.join(DATA, "files"), { recursive: true });

if (process.argv.includes("--reset")) {
  psql("postgres", "postgres", "-c", `drop database if exists ${DB} with (force)`, "-c", `do $$ declare r text; begin foreach r in array array['anon','authenticated','service_role','authenticator','supabase_auth_admin','sb_owner'] loop if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I', r); end if; end loop; end $$`,
    "-c", `alter role service_role bypassrls; alter role authenticator login noinherit password '${PW}'; alter role supabase_auth_admin login createrole password '${PW}'; alter role sb_owner login createrole bypassrls password '${PW}'; grant anon, authenticated, service_role to authenticator, sb_owner; alter role supabase_auth_admin set search_path = auth`, "-c", `create database ${DB} owner sb_owner`);
  // Как в Supabase: миграции выполняет не суперпользователь, а новые объекты public по умолчанию открыты ролям API
  psql(DB, "postgres", "-c", `create schema auth authorization supabase_auth_admin; alter schema public owner to sb_owner; grant usage on schema public, auth to anon, authenticated, service_role;
    alter default privileges for role sb_owner in schema public grant all on tables to anon, authenticated, service_role; alter default privileges for role sb_owner in schema public grant all on functions to anon, authenticated, service_role; alter default privileges for role sb_owner in schema public grant all on sequences to anon, authenticated, service_role;
    create schema extensions authorization sb_owner; grant usage on schema extensions to anon, authenticated, service_role; create extension if not exists pg_trgm with schema extensions;
    create schema storage authorization sb_owner; grant usage on schema storage to anon, authenticated, service_role;`);
  execFileSync(path.join(BIN, "auth/auth"), ["migrate"], { env: { ...process.env, ...authEnv() }, cwd: path.join(BIN, "auth"), stdio: "ignore" });
  psql(DB, "postgres", "-c", "grant all on all tables in schema auth to sb_owner; grant usage on schema auth to sb_owner");
  psql(DB, "sb_owner", "-c", `create table storage.buckets(id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, created_at timestamptz default now(), unique (bucket_id, name)); alter table storage.objects enable row level security; grant all on storage.objects, storage.buckets to anon, authenticated, service_role;`);
  for (const d of ["../migrations", "../seed"]) for (const f of readdirSync(path.join(HERE, d)).filter((x) => x.endsWith(".sql")).sort())
    psql(DB, "sb_owner", ...(d === "../migrations" ? ["-1"] : []), "-f", path.join(HERE, d, f));   // каждая миграция — одной транзакцией, как в Supabase
  console.log("База собрана: миграции и наполнение применены");
}
function authEnv() {
  return { GOTRUE_DB_DRIVER: "postgres", DATABASE_URL: `postgres://supabase_auth_admin:${PW}@127.0.0.1:5432/${DB}`, GOTRUE_SITE_URL: SITE, GOTRUE_URI_ALLOW_LIST: SITE + "/**", API_EXTERNAL_URL: `http://localhost:${PORT}/auth/v1`, GOTRUE_API_HOST: "127.0.0.1", PORT: "9999",
    GOTRUE_JWT_SECRET: SECRET, GOTRUE_JWT_EXP: "3600", GOTRUE_JWT_AUD: "authenticated", GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated", GOTRUE_JWT_ADMIN_ROLES: "service_role", GOTRUE_EXTERNAL_EMAIL_ENABLED: "true", GOTRUE_MAILER_AUTOCONFIRM: "false", GOTRUE_SMTP_HOST: "127.0.0.1", GOTRUE_SMTP_PORT: "2500", GOTRUE_SMTP_ADMIN_EMAIL: "noreply@akra.local", GOTRUE_SMTP_MAX_FREQUENCY: "1s",
    GOTRUE_MAILER_URLPATHS_CONFIRMATION: "/auth/v1/verify", GOTRUE_MAILER_URLPATHS_RECOVERY: "/auth/v1/verify", GOTRUE_MAILER_URLPATHS_INVITE: "/auth/v1/verify", GOTRUE_MAILER_URLPATHS_EMAIL_CHANGE: "/auth/v1/verify", GOTRUE_PASSWORD_MIN_LENGTH: "8", GOTRUE_MFA_TOTP_ENROLL_ENABLED: "true", GOTRUE_MFA_TOTP_VERIFY_ENABLED: "true", GOTRUE_RATE_LIMIT_EMAIL_SENT: "1000", GOTRUE_LOG_LEVEL: "warn" };
}

// Почтовый приёмник: письма складываются в DATA/mail.json, наружу ничего не уходит
const mails = []; writeFileSync(path.join(DATA, "mail.json"), "[]");
net.createServer((s) => { let data = false, buf = ""; s.write("220 local\r\n");
  s.on("error", () => {}); s.on("data", (d) => { const t = d.toString("utf8");
    if (data) { buf += t; if (buf.includes("\r\n.\r\n")) { data = false; const body = buf.replace(/=\r\n/g, "").replace(/=3D/g, "="); mails.push({ to: /^To: (.*)$/m.exec(body)?.[1]?.trim(), subject: /^Subject: (.*)$/m.exec(body)?.[1]?.trim(), link: /href="([^"]+)"/.exec(body)?.[1]?.replace(/&amp;/g, "&") }); writeFileSync(path.join(DATA, "mail.json"), JSON.stringify(mails, null, 1)); buf = ""; s.write("250 ok\r\n"); } return; }
    for (const l of t.split("\r\n").filter(Boolean)) { if (/^DATA/i.test(l)) { data = true; s.write("354 go\r\n"); } else if (/^QUIT/i.test(l)) { s.write("221 bye\r\n"); s.end(); } else s.write(/^EHLO/i.test(l) ? "250-local\r\n250 8BITMIME\r\n" : "250 ok\r\n"); } }); }).listen(2500, "127.0.0.1");

const run = (cmd, args, env, cwd) => { const p = spawn(cmd, args, { env: { ...process.env, ...env }, cwd, stdio: ["ignore", "inherit", "inherit"] }); process.on("exit", () => p.kill()); };
run(path.join(BIN, "auth/auth"), ["serve"], authEnv(), path.join(BIN, "auth"));
run(path.join(BIN, "pgrst/postgrest"), [], { PGRST_DB_URI: `postgres://authenticator:${PW}@127.0.0.1:5432/${DB}`, PGRST_DB_SCHEMAS: "public", PGRST_DB_ANON_ROLE: "anon", PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: String(REST), PGRST_SERVER_HOST: "127.0.0.1", PGRST_LOG_LEVEL: "error" }, "/tmp");
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit(0));

// Мини-хранилище: права проверяет та же политика storage.objects, что и в Supabase (запрос к базе от имени пользователя)
const claims = (r) => { try { const [h, p, s] = (r.headers.authorization ?? "").replace("Bearer ", "").split("."); return createHmac("sha256", SECRET).update(h + "." + p).digest("base64url") === s ? JSON.parse(Buffer.from(p, "base64url")) : null; } catch { return null; } };
const asUser = (c, sql) => { const lit = JSON.stringify(c).replace(/'/g, "''"); return psql(DB, "postgres", "-t", "-A", "-c", `begin; select set_config('request.jwt.claims', '${lit}', true); set local role ${c.role === "service_role" ? "service_role" : "authenticated"}; ${sql}; commit;`).trim().split("\n").pop(); };
const signed = new Map(), esc = (x) => x.replace(/'/g, "''"), CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
async function storage(req, res, url) {
  const send = (code, obj) => { res.writeHead(code, { ...CORS, "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  let m = /^\/object\/sign\/([^/]+)\/(.+)$/.exec(url.pathname);
  if (m && req.method === "GET") { const f = signed.get(url.searchParams.get("token")); if (!f || f.until < Date.now()) return send(400, { message: "expired" }); const size = statSync(f.file).size, r = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "");
    const a = r ? +r[1] : 0, b = r && r[2] ? +r[2] : size - 1; res.writeHead(r ? 206 : 200, { ...CORS, "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": b - a + 1, ...(r && { "content-range": `bytes ${a}-${b}/${size}` }) }); return createReadStream(f.file, { start: a, end: b }).pipe(res); }
  const c = claims(req); if (!c) return send(400, { message: "Invalid JWT" });
  if (m) { const n = decodeURIComponent(m[2]); if (asUser(c, `select count(*) from storage.objects where bucket_id = '${esc(m[1])}' and name = '${esc(n)}'`) !== "1") return send(400, { statusCode: "404", error: "not_found", message: "Object not found" });
    const t = randomUUID(); signed.set(t, { file: path.join(DATA, "files", m[1], n), until: Date.now() + 3600e3 }); return send(200, { signedURL: `/object/sign/${m[1]}/${m[2]}?token=${t}` }); }
  m = /^\/object\/([^/]+)\/(.+)$/.exec(url.pathname);
  if (m && (req.method === "POST" || req.method === "PUT")) { const n = decodeURIComponent(m[2]), file = path.join(DATA, "files", m[1], n), chunks = []; for await (const x of req) chunks.push(x); let body = Buffer.concat(chunks);
    const bd = /boundary=(.+)$/.exec(req.headers["content-type"] ?? "")?.[1]; if (bd) { const s = body.lastIndexOf("name=\"\""), a = body.indexOf("\r\n\r\n", s) + 4; body = body.subarray(a, body.indexOf(`\r\n--${bd}`, a)); }
    try { asUser(c, `insert into storage.objects(bucket_id, name) values ('${esc(m[1])}', '${esc(n)}') on conflict (bucket_id, name) do update set created_at = now()`); } catch { return send(400, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" }); }
    mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, body); return send(200, { Key: `${m[1]}/${n}`, Id: randomUUID() }); }
  send(404, { message: "not found" });
}
http.createServer((req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
  const url = new URL(req.url, "http://x"), r = /^\/(auth|rest|storage)\/v1(\/.*)?$/.exec(url.pathname);
  if (!r) { res.writeHead(404); return res.end(); }
  if (r[1] === "storage") { url.pathname = r[2]; return storage(req, res, url).catch((e) => { console.error("storage:", e.message); res.writeHead(500, CORS); res.end("{}"); }); }
  const h = { ...req.headers, host: "localhost" }; if (r[1] === "rest" && !h.authorization && h.apikey) h.authorization = "Bearer " + h.apikey;
  const p = http.request({ host: "127.0.0.1", port: r[1] === "auth" ? 9999 : REST, path: (r[2] ?? "/") + url.search, method: req.method, headers: h }, (q) => { res.writeHead(q.statusCode, { ...q.headers, ...CORS }); q.pipe(res); });
  p.on("error", () => { res.writeHead(502, CORS); res.end("{}"); }); req.pipe(p);
}).listen(PORT, "127.0.0.1", () => { writeFileSync(path.join(DATA, "keys.json"), JSON.stringify({ url: `http://localhost:${PORT}`, anon: ANON, service: SERVICE })); console.log(`Стенд: http://localhost:${PORT}`); });
