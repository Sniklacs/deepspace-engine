// ============================================================================
// THROTTLE PROBE — a diagnosis drive, not a grading drive (Dec 1 2026).
// Group B's throttle FAIL: a CDP drag on veh-throttle never set the lever.
// The group B drag sent mouseMoved events with NO buttons field — a hover,
// not a drag, to a native range input. This probe runs the SAME drag twice:
//   DRAG A — group B's exact method (moves without buttons) — the control.
//   DRAG B — a proper drag (moves carry buttons: 1) — the treatment.
// In-page listeners count the slider's input/change events and record the
// values they carry; an element-identity check catches a mid-drag remount.
// If A starves and B sets the lever and she answers, the group B FAIL was a
// probe defect. If B also starves, the instrumentation says where it dies.
// Run: cd site && bun flow-check/ship-throttle-probe.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4743";
process.env.FLOW_CDP_PORT = "9586";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/cockpit-wiring-2026-11-30/shots";
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "grays-world", WORLD_NAME: "The Grays Expanse", RACE_LOCK: "grays", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-throttle-probe";
const W = 390, H = 844;

let page = null;
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
const present = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)})`);
const ground = (fn) => ev(`(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); if (!c) return null; try { return c.__ground.${fn}; } catch (e) { return { err: String(e) }; } })()`);
const seat = () => ground("seat()");
function memAvailMB() {
  try { const m = readFileSync("/proc/meminfo", "utf8").match(/MemAvailable:\s+(\d+) kB/); return m ? Math.round(Number(m[1]) / 1024) : null; } catch { return null; }
}
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) { const v = await fn().catch(() => null); if (v) return v; await sleep(400); }
  console.log(`[probe] waitFor TIMEOUT: ${label}`); return null;
}
const rectOf = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
const tapTestId = async (id) => { const r = await rectOf(`[data-testid="${id}"]`); if (!r) return false; await libTap(page, r.x, r.y); return true; };
const mouseDown = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1, buttons: 1 });
const mouseUp = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1, buttons: 0 });
const mouseMoveHover = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
const mouseMoveDrag = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "left", buttons: 1 });
const key = (type, code, k, vk) => page.send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
async function shot(name) { const p = `${SHOTS}/probe-${name}.png`; try { await screenshot(page, p); } catch {} console.log(`[probe] shot ${p}`); }

const readThr = () => ev(`(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); const p = window.__thr; if (!el || !p) return null;
  return { inputEvents: p.input, changeEvents: p.change, valuesSeen: p.values.slice(-6), domValue: Number(el.value), sameEl: p.el === el,
    label: el.closest('label')?.textContent.replace(/\\s+/g, ' ').trim() ?? null }; })()`);
const resetThr = () => ev(`(() => { if (window.__thr) { window.__thr.input = 0; window.__thr.change = 0; window.__thr.values = []; } return true; })()`);

await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
console.log(`[probe] memory at launch: ${memAvailMB()} MB available`);
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/cockpit-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[probe] FAIL — vite never came up"); vite.kill(); process.exit(1); }
const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason?.stack || e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

try {
  await page.send("Page.navigate", { url: `${BASE}/cockpit-harness.html#grays` });
  await waitFor(() => present('[data-testid="camp-stage"]'), 30000, "camp stage");
  await tapTestId("camp-place-ship-cockpit");
  await waitFor(() => present('[data-testid="ship-get-in"]'), 20000, "ship room");
  await sleep(1200);
  await tapTestId("ship-get-in");
  const s0 = await waitFor(async () => { const v = await seat(); return v && v.mode === "ship" ? v : null; }, 60000, "seated in the ship");
  console.log(`[probe] seated: ${JSON.stringify(s0?.ship)}`);
  await waitFor(() => present('[data-testid="veh-throttle"]'), 20000, "throttle slider");

  // Instrument the slider.
  const geom = await ev(`(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); if (!el) return null;
    window.__thr = { input: 0, change: 0, values: [], el };
    el.addEventListener('input', () => { window.__thr.input++; window.__thr.values.push(Number(el.value)); });
    el.addEventListener('change', () => { window.__thr.change++; });
    const r = el.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width, value: Number(el.value) }; })()`);
  console.log(`[probe] slider geometry: ${JSON.stringify(geom)}`);
  if (!geom) throw new Error("no slider");

  // --- DRAG A: group B's exact method (moves carry NO buttons) --------------
  {
    const x0 = geom.x + geom.w * 0.02, x1 = geom.x + geom.w * 0.92, y = geom.y;
    await mouseDown(x0, y);
    for (let i = 1; i <= 12; i++) { await mouseMoveHover(x0 + ((x1 - x0) * i) / 12, y); await sleep(40); }
    await mouseUp(x1, y);
    await sleep(700);
    console.log(`[probe] DRAG A (no buttons on moves): ${JSON.stringify(await readThr())}`);
  }
  await resetThr();

  // --- DRAG B: a proper drag (moves carry buttons: 1) ------------------------
  let dragB = null;
  {
    const g2 = await ev(`(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); const r = el.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width, value: Number(el.value) }; })()`);
    const x0 = g2.x + g2.w * Math.max(0.02, (g2.value ?? 0) / 100), x1 = g2.x + g2.w * 0.92, y = g2.y;
    await mouseDown(x0, y);
    const midSamples = [];
    for (let i = 1; i <= 12; i++) {
      await mouseMoveDrag(x0 + ((x1 - x0) * i) / 12, y); await sleep(60);
      if (i === 4 || i === 8 || i === 12) midSamples.push(await ev(`document.querySelector('[data-testid="veh-throttle"]')?.value ?? null`));
    }
    await mouseMoveDrag(x1, y); await sleep(800); // hold at the top, as a hand does
    await mouseUp(x1, y);
    await sleep(700);
    dragB = await readThr();
    console.log(`[probe] DRAG B (buttons:1 on moves): mid-drag values=${JSON.stringify(midSamples)} after=${JSON.stringify(dragB)}`);
  }

  // --- Does she answer? -------------------------------------------------------
  let seen = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 12000 && !seen) {
    const s = await seat();
    if (s?.ship && (s.ship.speed > 0.5 || s.ship.altitudeM > 0.5)) seen = { ...s.ship, via: "throttle alone" };
    await sleep(500);
  }
  if (!seen) {
    await key("keyDown", "KeyS", "s", 83);
    const t1 = Date.now();
    while (Date.now() - t1 < 12000 && !seen) {
      const s = await seat();
      if (s?.ship && s.ship.altitudeM > 0.5) seen = { ...s.ship, via: "throttle + KeyS pull" };
      await sleep(500);
    }
    await key("keyUp", "KeyS", "s", 83);
  }
  console.log(`[probe] flight answer: ${JSON.stringify(seen ?? (await seat())?.ship)}`);
  await shot("flight");

  // --- Bring her down ----------------------------------------------------------
  if (seen && seen.altitudeM > 0.5) {
    await tapTestId("veh-land");
    let landed = null;
    const t2 = Date.now();
    while (Date.now() - t2 < 40000 && !landed) {
      const s = await seat();
      if (s?.ship && s.ship.mode === "parked" && s.ship.altitudeM <= 0.05) landed = s.ship;
      await sleep(600);
    }
    console.log(`[probe] bring-her-down: ${JSON.stringify(landed ?? (await seat())?.ship)}`);
    await shot("landed");
  }
  const errors = ((await ev(`window.__errors`)) ?? []).filter((e) => !/Permissions check failed|WebSocket closed/.test(e));
  console.log(`[probe] page errors (unclassified): ${JSON.stringify(errors.slice(0, 3))}`);
  console.log(`[probe] memory at end: ${memAvailMB()} MB available`);
} finally {
  try { chromeProc.kill(); } catch {}
  try { vite.kill(); } catch {}
}
console.log("[probe] done");
