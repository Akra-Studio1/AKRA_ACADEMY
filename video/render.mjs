// Сборка видеоурока. Файлы урока лежат вне репозитория: AKRA_CONTENT=<папка с материалами>
//   node render.mjs techlab_1_1 stills 120 900 …   — кадры для проверки (номера кадров или s3b2p50: сцена 3, реплика 2, 50 %)
//   node render.mjs techlab_1_1 video              — видео без звука по сценам (готовые сцены не пересобираются)
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
const [id, mode, ...rest] = process.argv.slice(2), here = import.meta.dirname, content = process.env.AKRA_CONTENT, nm = process.env.LIB ?? path.join(here, "node_modules");
if (!id || !mode || !content) throw new Error("Нужны: AKRA_CONTENT, код урока и режим stills | video");
const own = path.join(content, "video", `${id}.tsx`), lesson = existsSync(own) ? own : path.join(here, "src/auto-lesson.tsx"), work = path.join(content, "video", "build", id), tl = JSON.parse(readFileSync(path.join(work, "timeline.json"), "utf8")); mkdirSync(work, { recursive: true });
const lib = (n) => [path.join(here, "node_modules", n), path.join(nm, n)].find(existsSync) ?? n;
const serveUrl = await bundle({ entryPoint: path.join(here, "src/index.tsx"), enableCaching: false, publicDir: existsSync(path.join(content, "video", "photos")) ? path.join(content, "video", "photos") : null, webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, alias: { ...c.resolve?.alias, "@engine": path.join(here, "src/engine.tsx"), "@art": path.join(here, "src/art.tsx"), "@lesson": lesson, "@data": path.join(work, "lesson.json"), react: path.join(here, "node_modules/react"), remotion: path.join(here, "node_modules/remotion"), "lucide-react": lib("lucide-react"), "@fontsource-variable/inter": lib("@fontsource-variable/inter") } } }) });
const inputProps = { tl }, browserExecutable = process.env.CHROME ?? undefined, chromiumOptions = { gl: process.env.GL ?? "swangle" }, composition = await selectComposition({ serveUrl, id: "Lesson", inputProps, browserExecutable, chromiumOptions });
const at = (s) => { const m = /^s(\d+)b(\d+)p(\d+)$/.exec(s); if (!m) return Number(s); const sc = tl.scenes[+m[1]], b = sc.beats[+m[2]]; return Math.min(tl.total - 1, Math.round(sc.from + b.from + b.dur * (+m[3] / 100))); };
if (mode === "stills") { mkdirSync(path.join(work, "stills"), { recursive: true });
  for (const r of rest) await renderStill({ composition, serveUrl, inputProps, frame: at(r), output: path.join(work, "stills", `${r}.jpg`), imageFormat: "jpeg", jpegQuality: 80, scale: Number(process.env.SCALE ?? 0.5), browserExecutable, chromiumOptions });
} else { const src = readFileSync(lesson, "utf8") + readFileSync(path.join(work, "lesson.json")) + readFileSync(path.join(here, "src/auto.tsx")) + readFileSync(path.join(here, "src/engine.tsx")) + readFileSync(path.join(here, "src/art.tsx")), h = createHash("sha1").update(src).digest("hex").slice(0, 8), parts = [];
  const cuts = tl.scenes.flatMap((s, i) => (i === 1 && tl.title.dur > 1 ? [tl.title.from, s.from] : [s.from])).map((v, i) => (i ? v : 0)).concat(tl.total);
  for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i], b = cuts[i + 1] - 1, f = path.join(work, `part${String(i).padStart(2, "0")}-${a}-${b}-${h}.mp4`); parts.push(f); if (existsSync(f)) continue; const t = Date.now();
    await renderMedia({ composition, serveUrl, inputProps, codec: "h264", muted: true, outputLocation: f, frameRange: [a, b], crf: Number(process.env.CRF ?? 22), pixelFormat: "yuv420p", imageFormat: "jpeg", jpegQuality: 90, x264Preset: "fast", concurrency: Number(process.env.JOBS ?? 2), browserExecutable, chromiumOptions });
    console.log(`часть ${i + 1}/${cuts.length - 1}: ${b - a + 1} кадров за ${Math.round((Date.now() - t) / 1000)} с`); }
  writeFileSync(path.join(work, "parts.txt"), parts.map((p) => `file '${p}'`).join("\n")); }
rmSync(serveUrl, { recursive: true, force: true }); console.log("готово"); process.exit(0);   // временная сборка занимает десятки мегабайт
