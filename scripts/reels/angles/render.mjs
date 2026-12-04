// Compõe o reel em ângulo a partir das tomadas gravadas por capture.mjs.
// Uso: node scripts/reels/angles/render.mjs <projeto> [--preview] [--from s] [--to s]
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { readFileSync, readdirSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const args = process.argv.slice(2);
const slug = args[0];
const opt = (k, d) => (args.includes(k) ? Number(args[args.indexOf(k) + 1]) : d);
const preview = args.includes("--preview");
const cfg = JSON.parse(readFileSync(join(here, `${slug}.json`), "utf8"));
const reel = cfg.reel;
const fps = cfg.fps ?? 30;
const takesDir = join(root, "exports/reels/_takes", slug);
reel.fps = fps;
reel.takes = Object.fromEntries(cfg.takes.map((t) => [t.id, { frames: readdirSync(join(takesDir, t.id)).length }]));
const outDir = join(root, "exports/reels");
const types = { ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("pageerror", e.message));
await page.route("http://reel.local/**", (r) => {
  const p = decodeURIComponent(new URL(r.request().url()).pathname);
  if (p === "/") return r.fulfill({ contentType: "text/html", body: readFileSync(join(here, "reel.html")) });
  const file = p.startsWith("/takes/") ? join(takesDir, p.slice(7)) : join(cfg.assets, p.slice(8));
  try { r.fulfill({ contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) }); }
  catch { r.fulfill({ status: 404 }); }
});
await page.goto("http://reel.local/", { waitUntil: "load" });
// logo: SVG entra inline (herda a cor do tema); imagem entra como <img>
const logo = cfg.logo.endsWith(".svg")
  ? readFileSync(join(cfg.assets, cfg.logo), "utf8").replace(/<\?xml[^>]*>/, "")
  : `<img src="/assets/${cfg.logo}">`;
const info = await page.evaluate(([r, l]) => window.setup(r, l), [reel, logo]);
const cdp = await page.context().newCDPSession(page);
const shot = { clip: { x: 0, y: 0, width: 1080, height: 1920, scale: 1 } };
const t0 = Date.now();

if (preview) {
  const dir = join(outDir, "_preview", `${slug}-angulos`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const step = opt("--step", 0.5);
  for (let t = opt("--from", 0); t < opt("--to", info.duration); t += step) {
    await page.evaluate((x) => window.frame(x), t);
    const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 70, ...shot });
    writeFileSync(join(dir, `${String(Math.round(t * 100)).padStart(5, "0")}.jpg`), Buffer.from(data, "base64"));
  }
  console.log("preview ok", dir);
} else {
  const total = Math.round(info.duration * fps);
  // a capa sai de cover.mjs (modelo padrão), não de um quadro do vídeo
  const file = join(outDir, `${slug}-angulos.mp4`);
  const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
    "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p",
    "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-maxrate", "20M", "-bufsize", "40M",
    "-profile:v", "high", "-level", "4.1", "-g", String(fps), "-bf", "2",
    "-color_range", "tv", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
    "-c:a", "aac", "-b:a", "128k", "-shortest",
    "-r", String(fps), "-movflags", "+faststart", file], { stdio: ["pipe", "inherit", "inherit"] });
  for (let i = 0; i < total; i++) {
    await page.evaluate((x) => window.frame(x), i / fps);
    const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95, ...shot });
    if (!ff.stdin.write(Buffer.from(data, "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
    if (i % 150 === 0) console.log(`${i}/${total}`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log("ok", file, `${info.duration.toFixed(1)} s`, `${((Date.now() - t0) / 1000).toFixed(0)} s de render`);
}
await browser.close();
