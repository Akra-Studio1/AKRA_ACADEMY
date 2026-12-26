// Отдаёт видео частями (Range → 206): без этого Safari на iPhone не запускает ролик, а перемотка не работает.
// Остальные страницы раздаёт Cloudflare напрямую, минуя этот код (run_worker_first в wrangler.jsonc).
const CHUNK = 4 * 1024 * 1024;
export default {
  async fetch(req, env) {
    const h = new Headers(req.headers), r = /^bytes=(\d*)-(\d*)$/.exec(h.get("range") ?? ""); h.delete("range");
    const res = await env.ASSETS.fetch(new Request(req.url, { method: req.method, headers: h }));
    if (res.status !== 200 || !(res.headers.get("content-type") ?? "").startsWith("video/")) return res;
    const out = new Headers(res.headers); out.set("accept-ranges", "bytes");
    if (!r || (!r[1] && !r[2]) || req.method !== "GET") return new Response(res.body, { status: 200, headers: out });
    const buf = await res.arrayBuffer(), n = buf.byteLength, a = r[1] ? +r[1] : Math.max(0, n - +r[2]);
    if (a >= n) return new Response(null, { status: 416, headers: { "content-range": `bytes */${n}` } });
    const b = Math.min(r[1] && r[2] ? +r[2] : n - 1, a + CHUNK - 1, n - 1);
    out.set("content-range", `bytes ${a}-${b}/${n}`); out.set("content-length", String(b - a + 1)); out.delete("content-encoding");
    return new Response(buf.slice(a, b + 1), { status: 206, headers: out });
  },
};
