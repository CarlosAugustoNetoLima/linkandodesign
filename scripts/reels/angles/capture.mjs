// Grava as tomadas do site quadro a quadro (relógio controlado, 2×) para o reel em ângulo.
// Uso: node scripts/reels/angles/capture.mjs <projeto> [tomada…]
import { chromium } from "playwright";
import { readFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const [slug, ...only] = process.argv.slice(2);
const cfg = JSON.parse(readFileSync(join(here, `${slug}.json`), "utf8"));
const fps = cfg.fps ?? 30;
const step = 1000 / fps;
const outRoot = join(root, "exports/reels/_takes", slug);

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: cfg.viewport, deviceScaleFactor: cfg.scale ?? 2 });
// guarda a instância do Lenis criada dentro dos módulos do site, para rolar por ela
await ctx.addInitScript(() => {
  let L;
  Object.defineProperty(window, "Lenis", {
    configurable: true,
    get: () => L,
    set: (v) => { L = class extends v { constructor(...a) { super(...a); window.__lenis = this; } }; },
  });
});
if (cfg.cookies) await ctx.addCookies(cfg.cookies);
// CSS extra do projeto (ex.: esconder preços, chat e aviso de cookies)
if (cfg.css) await ctx.addInitScript((css) => {
  const add = () => { const s = document.createElement("style"); s.textContent = css; document.documentElement.appendChild(s); };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", add) : add();
}, cfg.css);
await ctx.clock.install({ time: new Date("2026-11-30T12:00:00") });
// relógio parado: só anda com runFor, um quadro por vez (sem isso a página corre em tempo real
// durante cada screenshot e tudo sai acelerado)
await ctx.clock.pauseAt(new Date("2026-11-30T12:00:01"));
const page = await ctx.newPage();
page.on("pageerror", (e) => console.error("pageerror", e.message));
await page.goto(cfg.url, { waitUntil: "load" });
if (cfg.init) await page.evaluate(cfg.init);

const scroll = (y, duration) =>
  page.evaluate(([y, d]) => {
    const l = [window.CINNAMON?.lenis, window.lenis, window.__lenis].find((x) => typeof x?.scrollTo === "function");
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    if (!l) return window.scrollTo(0, y);
    l.scrollTo(y, d ? { duration: d, easing: ease, lerp: 0, force: true } : { immediate: true, force: true });
  }, [y, duration]);

// animações CSS e vídeos correm em tempo real; aqui seguem o relógio controlado, quadro a quadro
const sync = () =>
  page.evaluate(async () => {
    const now = performance.now();
    const seen = (window.__syncSeen ??= new WeakMap());
    for (const a of document.getAnimations()) {
      if (!seen.has(a)) seen.set(a, { t0: now, c0: Number(a.currentTime) || 0 });
      const s = seen.get(a);
      a.pause();
      a.currentTime = s.c0 + (now - s.t0) * (a.playbackRate || 1);
    }
    for (const v of document.querySelectorAll("video")) {
      if (!v.readyState || !v.duration) continue;
      const r = v.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth || !r.width) continue;
      if (!seen.has(v)) seen.set(v, { t0: now, c0: v.currentTime, play: !v.paused });
      const s = seen.get(v);
      if (!v.paused) { s.play = true; v.pause(); }
      if (!s.play) continue;
      const target = v.loop ? (s.c0 + (now - s.t0) / 1000) % v.duration : Math.min(v.duration, s.c0 + (now - s.t0) / 1000);
      if (Math.abs(v.currentTime - target) >= 0.004) v.currentTime = target;
    }
  }).then(async () => {
    // o setTimeout da página está parado junto com o relógio: a espera da troca de quadro do vídeo fica no Node
    for (let k = 0; k < 40; k++) {
      const busy = await page.evaluate(() => [...document.querySelectorAll("video")].some((v) => {
        const r = v.getBoundingClientRect();
        const vis = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width;
        return vis && (v.seeking || (v.readyState > 0 && v.readyState < 2));
      }));
      if (!busy) break;
      await new Promise((r) => setTimeout(r, 25));
    }
  });

let t = 0;
for (const take of cfg.takes) {
  const run = !only.length || only.includes(take.id);
  if (take.reload || take.url) await page.goto(take.url ?? cfg.url, { waitUntil: "load" });
  if (take.at !== undefined) await scroll(take.at, 0);
  if (take.settle) await page.clock.runFor(take.settle * 1000);
  if (!run) continue;
  const dir = join(outRoot, take.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const total = Math.round(take.duration * fps);
  let glide = null;
  // "type" vira uma tecla por vez, no ritmo de cps letras por segundo
  const acts = (take.actions ?? [])
    .flatMap((a) => (a.type ? [...a.type].map((ch, k) => ({ t: a.t + k / (a.cps ?? 12), key: ch })) : [a]))
    .sort((a, b) => a.t - b.t);
  for (let i = 0; i < total; i++) {
    t = i / fps;
    while (acts.length && acts[0].t <= t + 1e-6) {
      const a = acts.shift();
      if (a.scroll !== undefined && !a.duration) await scroll(a.scroll, 0);
      if (a.scroll !== undefined && a.duration) glide = { t: a.t, d: a.duration, to: a.scroll, from: await page.evaluate(() => window.scrollY) };
      if (a.eval) await page.evaluate(a.eval);
      if (a.move) await page.mouse.move(a.move[0], a.move[1], { steps: 1 });
      if (a.click) await page.mouse.click(a.click[0], a.click[1]);
      if (a.key) await page.keyboard.type(a.key);
      if (a.down) await page.mouse.down();
      if (a.up) await page.mouse.up();
    }
    // rolagem guiada quadro a quadro (a suavização do site não respeita a duração sob o relógio falso)
    if (glide && t >= glide.t) {
      const k = Math.min(1, (t - glide.t) / glide.d);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      await scroll(glide.from + (glide.to - glide.from) * e, 0);
      if (k >= 1) glide = null;
    }
    for (const d of take.drags ?? []) {
      if (t >= d.t && t <= d.t + d.duration) {
        const k = (t - d.t) / d.duration;
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        await page.mouse.move(d.from[0] + (d.to[0] - d.from[0]) * e, d.from[1] + (d.to[1] - d.from[1]) * e);
      }
    }
    await sync();
    await page.screenshot({ path: join(dir, `${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 90 });
    await page.clock.runFor(step);
  }
  console.log(take.id, total, "quadros");
}
await browser.close();
