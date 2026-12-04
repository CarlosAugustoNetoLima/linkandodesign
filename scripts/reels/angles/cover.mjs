// Gera a capa padrão do reel em ângulo (1080×1920) a partir de cover.html e do bloco "cover" do <projeto>.json.
// Uso: node scripts/reels/angles/cover.mjs <projeto> [...]
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const outDir = join(root, "exports/reels");
const types = { ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };

const browser = await chromium.launch({ channel: "chrome" });
for (const slug of process.argv.slice(2)) {
  const cfg = JSON.parse(readFileSync(join(here, `${slug}.json`), "utf8"));
  const takesDir = join(root, "exports/reels/_takes", slug);
  // renderiza em 2× e reduz com lanczos: textos e bordas mais limpos que em 1×
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.error("pageerror", e.message));
  await page.route("http://reel.local/**", (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname);
    if (p === "/") return r.fulfill({ contentType: "text/html", body: readFileSync(join(here, "cover.html")) });
    const file = p.startsWith("/takes/") ? join(takesDir, p.slice(7)) : join(cfg.assets, p.slice(8));
    try { r.fulfill({ contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) }); }
    catch { r.fulfill({ status: 404 }); }
  });
  await page.goto("http://reel.local/", { waitUntil: "load" });
  const logo = cfg.logo.endsWith(".svg")
    ? readFileSync(join(cfg.assets, cfg.logo), "utf8").replace(/<\?xml[^>]*>/, "")
    : `<img src="/assets/${cfg.logo}">`;
  await page.evaluate(([r, c, l]) => window.setup(r, c, l), [cfg.reel, cfg.cover, logo]);
  const tmp = join(outDir, "_preview", `${slug}-capa@2x.png`);
  mkdirSync(dirname(tmp), { recursive: true });
  await page.screenshot({ path: tmp });
  await page.close();
  for (const out of [join(outDir, `${slug}-angulos-capa.jpg`), join(outDir, "instagram", `${slug}-angulos-capa.jpg`)]) {
    mkdirSync(dirname(out), { recursive: true });
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", tmp, "-vf", "scale=1080:1920:flags=lanczos", "-q:v", "1", out]);
  }
  rmSync(tmp);
  console.log("capa ok", slug);
}
await browser.close();
