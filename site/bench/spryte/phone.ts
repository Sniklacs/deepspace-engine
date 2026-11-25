// phone.ts — the self-driving bench page. No CDP driver on the device,
// so the page runs itself. Two staircases, one measurement engine:
//  - PHONE CAP (capBtn): 100 → 200 → 300 → 400 → 600 units, 10 s
//    measured per step, every step runs.
//  - PC LADDER (pcBtn, Hans's order Nov 25): same field, same seed, same
//    math, climbing 100 → 200 → 300 → 400 → 500 → 600 → 800 → 1000 for
//    the Lenovo run, 12 s measured per step, and the climb STOPS at the
//    first step that delivers under 30 fps — JSON carries mode:"pc",
//    bench:"spryte-pc".
// Each run names the largest step that held ≥30 fps delivered
// (capApprox), then a results screen + copyable JSON.
//
// The old RECORD flow (battle 30 s, then the full ~1,680 swarm 30 s)
// is GONE from this page — Hans's order Nov 25 ~01:50 EST: he hit
// RECORD and got ambushed by the swarm when the cap staircase is the
// run he asked for. The desktop harness (main.ts) keeps its swarm
// phase untouched; the phone page runs the staircase only.
//
// Delivered fps is frames ÷ REAL wall time (performance.now at the
// window edges). The desktop harness's first fps formula accumulated
// 0.1 s-clamped rAF deltas and manufactured a fake 10 fps floor — that
// defect is field-logged; it is NOT repeated here. The clamp below is
// only on the SIM accumulator (spiral protection), never on the fps math.
//
// Setup is CHUNKED. The one-shot setup froze the tab behind a static
// "Building the swarm…" chip: entity construction is ~2 ms, but the
// stepTo(75) pre-roll is 4,500 fixed sim steps over the full field
// (measured 135 s for the swarm on the squeezed bench VM). Construction
// now runs one demo copy per frame with an entity counter, and the
// pre-roll steps in 0.25 s slices across frames with a priming % —
// same fixed steps in the same order, so the field at T=75 is
// identical; only the waiting is visible. Build/prime time is never
// inside a measurement window: measure() opens its window itself,
// after warm-up, once the full field is built and rendering.

import {
  loadImages, buildField, buildCountChunked, stepTo, step,
  buildFrame, bakeBackground, snapshot, restore, type Field,
} from "./field";
import { makeCachedArt, makeSpryteRenderer, type BenchRenderer } from "./renderers";

const MEASURE_S = 30;
const WARMUP_S = 2.5;
const CAP_STEPS = [100, 200, 300, 400, 600];
const PC_STEPS = [100, 200, 300, 400, 500, 600, 800, 1000];
const CAP_MEASURE_S = 10;
const PC_MEASURE_S = 12;
const CAP_FPS = 30;

const $ = (id: string) => document.getElementById(id)!;
const canvas = $("cv") as HTMLCanvasElement;
const chip = $("statusChip");
const startPanel = $("startPanel");
const capBtn = $("capBtn") as HTMLButtonElement;
const pcBtn = $("pcBtn") as HTMLButtonElement;
const loadNote = $("loadNote");

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0; };
const p95 = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] ?? 0; };
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

interface DensityResult {
  density: string;
  deliveredFps: number;
  frames: number;
  measuredSeconds: number;
  frameCpuMedianMs: number;
  frameCpuP95Ms: number;
  entitiesMedian: number;
}

interface CapStep {
  entities: number;
  drawnMedian: number;
  deliveredFps: number;
  frames: number;
  measuredSeconds: number;
  frameCpuMedianMs: number;
  frameCpuP95Ms: number;
}

let hiddenCount = 0;
document.addEventListener("visibilitychange", () => { if (document.hidden) hiddenCount++; });

function setChip(s: string) { chip.textContent = s; }

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** Chunked stepTo(f, tEnd, false) — see the header. 0.25 s sim slices,
 *  priming % on the chip between slices. */
async function rollTo(f: Field, tEnd: number, label: string): Promise<void> {
  const dt = 1 / 60;
  while (f.t < tEnd - 1e-9) {
    const slice = Math.min(tEnd, f.t + 0.25);
    while (f.t < slice - 1e-9) step(f, Math.min(dt, slice - f.t), false);
    setChip(`PRIMING ${label} — ${Math.round((f.t / tEnd) * 100)}%`);
    if (f.t < tEnd - 1e-9) await nextFrame();
  }
}

function measure(renderer: BenchRenderer, field: Field, snap: ReturnType<typeof snapshot>, store: Awaited<ReturnType<typeof loadImages>>, label: string, seconds = MEASURE_S): Promise<DensityResult> {
  restore(field, snap);
  return new Promise((resolve) => {
    const cpu: number[] = [];
    const ents: number[] = [];
    let last = performance.now();
    let acc = 0;
    let warmEnd = 0;
    let winStart = 0;
    let frames = 0;
    let lastShown = -1;
    const loop = (now: number) => {
      // Sim advance: fixed steps from real elapsed, debt capped at 0.25 s.
      let el = (now - last) / 1000;
      last = now;
      if (el > 0.25) el = 0.25;
      acc += el;
      while (acc >= 1 / 60) { step(field, 1 / 60, true); acc -= 1 / 60; }
      const frame = buildFrame(field, store);
      const t0 = performance.now();
      renderer.draw(frame);
      const cpuMs = performance.now() - t0;
      if (!winStart) {
        // warm-up phase: render but don't count
        if (!warmEnd) warmEnd = now + WARMUP_S * 1000;
        if (now >= warmEnd) { winStart = now; }
      } else {
        frames++;
        cpu.push(cpuMs);
        ents.push(frame.entities.length);
        const elapsed = (now - winStart) / 1000;
        const left = Math.ceil(seconds - elapsed);
        if (left !== lastShown) { lastShown = left; setChip(`${label} — ${left}s`); }
        if (elapsed >= seconds) {
          const wallS = (now - winStart) / 1000;
          resolve({
            density: label.toLowerCase(),
            deliveredFps: r1(frames / wallS),
            frames,
            measuredSeconds: r1(wallS),
            frameCpuMedianMs: r2(median(cpu)),
            frameCpuP95Ms: r2(p95(cpu)),
            entitiesMedian: median(ents),
          });
          return;
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

async function main() {
  const store = await loadImages();
  const art = makeCachedArt();
  // Still backdrop: the battle field at T=95 (weapons free) behind the button.
  const field = buildField("battle");
  const bg = bakeBackground(field);
  const renderer = await makeSpryteRenderer(canvas, bg, store, art);
  stepTo(field, 95, true);
  renderer.draw(buildFrame(field, store));
  capBtn.disabled = false;
  capBtn.textContent = "PHONE CAP — to 600";
  pcBtn.disabled = false;
  pcBtn.textContent = "PC LADDER — to 1000";
  loadNote.textContent = `Renderer ready (${renderer.backend}). Field loaded.`;

  const deviceInfo = () => ({
    userAgent: navigator.userAgent,
    screen: `${screen.width}×${screen.height}`,
    viewport: `${innerWidth}×${innerHeight}`,
    devicePixelRatio: window.devicePixelRatio,
    canvasBacking: `${canvas.width}×${canvas.height}`,
  });

  async function keepAwake() {
    try {
      const wl = (navigator as unknown as { wakeLock?: { request(t: string): Promise<unknown> } }).wakeLock;
      if (wl) await wl.request("screen").catch(() => undefined);
    } catch { /* best effort */ }
  }

  function showResults(headlineHtml: string, detailHtml: string, full: unknown) {
    $("headline").innerHTML = headlineHtml;
    $("detail").innerHTML = detailHtml;
    $("jsonOut").textContent = JSON.stringify(full, null, 2);
    chip.classList.add("hidden");
    $("results").classList.remove("hidden");

    $("copyBtn").addEventListener("click", async () => {
      const btn = $("copyBtn");
      const text = JSON.stringify(full, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "COPIED ✓ — paste it in chat";
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); btn.textContent = "COPIED ✓ — paste it in chat"; }
        catch { btn.textContent = "COPY FAILED — screenshot this screen"; }
        ta.remove();
      }
    });
    $("againBtn").addEventListener("click", () => location.reload());
  }

  async function runStaircase(stepList: number[], mode: string, benchName: string, measureS: number, stopBelowCap: boolean) {
    startPanel.classList.add("hidden");
    chip.classList.remove("hidden");
    await keepAwake();

    // One renderer for the whole staircase: the baked background is
    // density-independent (same scene, same camera), and re-creating a
    // WebGL renderer per step would burn GL contexts for nothing.
    const steps: CapStep[] = [];
    let rend: BenchRenderer | null = null;
    for (const target of stepList) {
      const f = await buildCountChunked(target, (built, total) => setChip(`BUILDING ${target} — ${built} / ${total}`));
      await nextFrame();
      if (!rend) rend = await makeSpryteRenderer(canvas, bakeBackground(f), store, art);
      await rollTo(f, 75, `${target}`);
      const res = await measure(rend, f, snapshot(f), store, `${target}`, measureS);
      steps.push({
        entities: target,
        drawnMedian: res.entitiesMedian,
        deliveredFps: res.deliveredFps,
        frames: res.frames,
        measuredSeconds: res.measuredSeconds,
        frameCpuMedianMs: res.frameCpuMedianMs,
        frameCpuP95Ms: res.frameCpuP95Ms,
      });
      // PC ladder rule: the climb stops at the first step under the
      // 30 fps line — capApprox is the last step that held.
      if (stopBelowCap && res.deliveredFps < CAP_FPS) break;
    }

    const held = steps.filter((s) => s.deliveredFps >= CAP_FPS);
    const cap = held.length ? held[held.length - 1].entities : null;
    const full = {
      bench: benchName,
      mode,
      when: new Date().toISOString(),
      device: deviceInfo(),
      renderer: renderer.name,
      backend: renderer.backend,
      screenInterruptions: hiddenCount,
      capApprox: cap,
      steps,
    };
    const lines = steps.map((s) => `${s.entities} units → ${s.deliveredFps} fps`).join("<br>");
    showResults(
      cap !== null ? `CAP ≈ ${cap}` : `CAP ≈ under ${stepList[0]}`,
      `${lines}<br>Renderer: ${renderer.backend} · ${measureS}s per step, frames ÷ real time`,
      full,
    );
  }

  capBtn.addEventListener("click", () => runStaircase(CAP_STEPS, "cap-test", "spryte-phone", CAP_MEASURE_S, false));
  pcBtn.addEventListener("click", () => runStaircase(PC_STEPS, "pc", "spryte-pc", PC_MEASURE_S, true));
}

main().catch((e) => {
  loadNote.textContent = `Error: ${e instanceof Error ? e.message : String(e)}`;
  capBtn.textContent = "ERROR";
  pcBtn.textContent = "ERROR";
});
