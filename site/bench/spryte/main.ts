// main.ts — bench page entry. Modes via ?mode=parity|perf|sound.
// Results land on window.__bench (the CDP driver reads them) and are
// POSTed to the bench server for the record.

import {
  VIEW_W, VIEW_H, loadImages, buildField, stepTo, step, buildFrame,
  bakeBackground, snapshot, restore, type Field,
} from "./field";
import { makeCachedArt, makeCanvasRenderer, makeSpryteRenderer, type BenchRenderer } from "./renderers";
import { runSoundcheck } from "./soundcheck";

declare global {
  interface Window { __bench: { mode: string; status: string; done: boolean; results: unknown; error: string | null } }
}
const mode = new URLSearchParams(location.search).get("mode") ?? "parity";
window.__bench = { mode, status: "loading", done: false, results: null, error: null };
const setStatus = (s: string) => { window.__bench.status = s; const el = document.getElementById("status"); if (el) el.textContent = `${mode}: ${s}`; };
const finish = (results: unknown) => { window.__bench.results = results; window.__bench.done = true; setStatus("done"); };
const fail = (e: unknown) => { window.__bench.error = e instanceof Error ? `${e.message}\n${e.stack}` : String(e); window.__bench.done = true; setStatus("error"); };

async function post(name: string, body: BodyInit, type: string) {
  try { await fetch(`/__${type}?name=${encodeURIComponent(name)}`, { method: "POST", body }); } catch { /* record only */ }
}

function canvases() {
  const a = document.getElementById("cv-current") as HTMLCanvasElement;
  const b = document.getElementById("cv-spryte") as HTMLCanvasElement;
  return { a, b };
}

async function parity() {
  const atS = Number(new URLSearchParams(location.search).get("at") ?? 95);
  setStatus("loading images");
  const store = await loadImages();
  const field = buildField("battle");
  const bg = bakeBackground(field);
  const art = makeCachedArt();
  setStatus(`stepping to T=${atS}`);
  stepTo(field, atS, true);
  const frame = buildFrame(field, store);
  const { a, b } = canvases();
  const cur = makeCanvasRenderer(a, bg, store, art);
  cur.draw(frame);
  const spr = await makeSpryteRenderer(b, bg, store, art);
  spr.draw(frame);
  // Capture both into 2D canvases in the same task (WebGL buffer is
  // still valid synchronously after end()).
  const cap = (src: HTMLCanvasElement) => {
    const cv = document.createElement("canvas");
    cv.width = VIEW_W; cv.height = VIEW_H;
    cv.getContext("2d")!.drawImage(src, 0, 0);
    return cv;
  };
  const capA = cap(a), capB = cap(b);
  const da = capA.getContext("2d")!.getImageData(0, 0, VIEW_W, VIEW_H).data;
  const db = capB.getContext("2d")!.getImageData(0, 0, VIEW_W, VIEW_H).data;
  let diffPx = 0, sumDelta = 0, maxDelta = 0;
  const total = VIEW_W * VIEW_H;
  for (let i = 0; i < da.length; i += 4) {
    let pxMax = 0;
    for (let ch = 0; ch < 3; ch++) {
      const d = Math.abs(da[i + ch] - db[i + ch]);
      sumDelta += d;
      if (d > pxMax) pxMax = d;
    }
    if (pxMax > maxDelta) maxDelta = pxMax;
    if (pxMax > 8) diffPx++;
  }
  const results = {
    mode: "parity",
    atS,
    entities: frame.entities.length,
    entitiesWithDomes: frame.entities.filter((e) => e.dome).length,
    tracers: frame.tracers.length,
    scorches: frame.scorches.length,
    spryteBackend: spr.backend,
    pixelsTotal: total,
    pixelsDifferingGt8: diffPx,
    pctDiffering: (diffPx / total) * 100,
    meanChannelDelta: sumDelta / (total * 3),
    maxChannelDelta: maxDelta,
  };
  const blob = (cv: HTMLCanvasElement) => new Promise<Blob | null>((r) => cv.toBlob(r, "image/png"));
  const ba = await blob(capA), bb = await blob(capB);
  const tag = atS === 95 ? "parity" : `parity-at${atS}`;
  if (ba) await post(`${tag}-current`, ba, "shot");
  if (bb) await post(`${tag}-spryte`, bb, "shot");
  await post(tag, JSON.stringify(results, null, 2), "result");
  finish(results);
}

interface ConfigResult {
  renderer: string; backend: string; density: string; round: number;
  frameCpuMedianMs: number; frameCpuP95Ms: number; sustainedFps: number; framesMeasured: number;
  entitiesMedian: number;
}
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0; };
const p95 = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] ?? 0; };

function runConfig(renderer: BenchRenderer, field: Field, snap: ReturnType<typeof snapshot>, store: Awaited<ReturnType<typeof loadImages>>, seconds: number): Promise<Omit<ConfigResult, "renderer" | "backend" | "density" | "round">> {
  restore(field, snap);
  return new Promise((resolve) => {
    const samples: number[] = [];
    const entCounts: number[] = [];
    let last = performance.now();
    const start = last;
    const warmUntil = start + 2000;
    let acc = 0, measFrames = 0, measSecs = 0;
    const loop = (now: number) => {
      const el = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      acc += el;
      while (acc >= 1 / 60) { step(field, 1 / 60, true); acc -= 1 / 60; }
      const frame = buildFrame(field, store);
      const t0 = performance.now();
      renderer.draw(frame);
      const cpu = performance.now() - t0;
      if (now > warmUntil) { samples.push(cpu); entCounts.push(frame.entities.length); measFrames++; measSecs += el; }
      if (now - start < seconds * 1000) requestAnimationFrame(loop);
      else resolve({
        frameCpuMedianMs: median(samples), frameCpuP95Ms: p95(samples),
        sustainedFps: measSecs > 0 ? measFrames / measSecs : 0,
        framesMeasured: measFrames, entitiesMedian: median(entCounts),
      });
    };
    requestAnimationFrame(loop);
  });
}

async function perf() {
  setStatus("loading images");
  const store = await loadImages();
  const art = makeCachedArt();
  const { a, b } = canvases();
  const results: ConfigResult[] = [];
  const densities = ["battle", "swarm"] as const;
  const fields = new Map<string, { field: Field; snap: ReturnType<typeof snapshot>; cur: BenchRenderer; spr: BenchRenderer }>();
  for (const density of densities) {
    setStatus(`preroll ${density} to T=75`);
    // let the driver drop CPU throttle for the pre-roll
    await new Promise((r) => setTimeout(r, 350));
    const field = buildField(density);
    const bg = bakeBackground(field);
    stepTo(field, 75, false);
    const snap = snapshot(field);
    const cur = makeCanvasRenderer(a, bg, store, art);
    const spr = await makeSpryteRenderer(b, bg, store, art);
    fields.set(density, { field, snap, cur, spr });
  }
  setStatus("measuring");
  for (let round = 0; round < 3; round++) {
    for (const density of densities) {
      const { field, snap, cur, spr } = fields.get(density)!;
      for (const renderer of [cur, spr]) {
        setStatus(`measuring ${renderer.name}/${density} round ${round + 1}`);
        const r = await runConfig(renderer, field, snap, store, 12);
        results.push({ renderer: renderer.name, backend: renderer.backend, density, round: round + 1, ...r });
      }
    }
  }
  const summary = { mode: "perf", cpuThrottleRate: (window as unknown as { __throttle?: number }).__throttle ?? null, configs: results };
  await post("perf", JSON.stringify(summary, null, 2), "result");
  finish(summary);
}

async function main() {
  try {
    if (mode === "parity") await parity();
    else if (mode === "perf") await perf();
    else if (mode === "sound") { setStatus("running soundcheck"); const r = await runSoundcheck(); await post("sound", JSON.stringify(r, null, 2), "result"); finish(r); }
    else fail(new Error(`unknown mode ${mode}`));
  } catch (e) { fail(e); }
}
void main();
