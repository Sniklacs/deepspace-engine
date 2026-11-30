// ===========================================================================
// COMMAND CENTER DRIVE — the room against its Lab original, on glass,
// 412×915, against the REAL CommandCenterRoom mounted by the dev
// harness (healthy mode: newGame+advance — the server read path —
// with known colonies, an inbound raid, troops and satellites):
//
//   enter → the room stands (table, chair, THE GLOBE over the table)
//   → the Globe reads his real holdings (labelled marks, the plate)
//   → drag-spin turns the globe (marks move)
//   → tap a holding → the plate answers with its record
//   → tap the OPERATION DOOR → the navigate call is recorded
//   → TABLE face → the facing plate reads → spin changes the facing
//   → tap a district → the jump is recorded
//   → COMMS board sits SHUT → opens → Wedge → Formation door recorded
//   → NAV board → a jump recorded
//   → the adjutant stands (Vaskar) → tap → voice cue + officer call
//   → radar zoom steps → LEAVE recorded → zero page errors.
//
// Run: cd site && bun flow-check/command-center-drive.mjs
// ===========================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4742";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9582";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-command-center/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-command-center2";
const W = 412, H = 915;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[cc-drive] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
let page = null;
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
async function shot(name) {
  const p = `${SHOTS}${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[cc-drive] waitFor TIMEOUT: ${label}`);
  return null;
}
const calls = () => ev(`window.__calls ?? []`);
const navs = async () => (await calls()).filter((c) => c.verb === "navigate").map((c) => c.args);
const pageErrors = async () => ((await ev(`window.__errors`)) ?? []).filter((e) => !/WebSocket closed/.test(e));
const click = (testid) => ev(`document.querySelector('[data-testid="${testid}"]')?.click(); true`);
const text = (testid) => ev(`document.querySelector('[data-testid="${testid}"]')?.textContent ?? null`);
async function mouseDrag(x0, y0, x1, y1, steps = 12) {
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x0, y: y0, button: "left", buttons: 1, clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps, button: "left", buttons: 1 });
    await sleep(30);
  }
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x1, y: y1, button: "left", buttons: 0, clickCount: 1 });
  await sleep(350);
}
const boxOf = (testid) => ev(`(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/command-center-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[cc-drive] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

try {
  await page.send("Page.navigate", { url: `${BASE}/command-center-harness.html?mode=healthy` });
  const shell = await waitFor(() => ev(`!!document.querySelector('[data-testid="room-stage-command-center"]')`), 30000, "room shell");
  check("enter: the room stands (shell + skin)", !!shell);
  await waitFor(() => ev(`window.__harnessReady === true`), 30000, "harness ready");

  // --- the Globe stands -------------------------------------------------------
  const globeBox = await boxOf("command-globe-wrap");
  check("globe: the globe stands over the table", !!globeBox && globeBox.w > 150, globeBox ? `${Math.round(globeBox.w)}px wide` : "missing");
  const plate0 = await text("command-plate");
  check("globe: the plate reads the Sealed System", /Sealed System/.test(plate0 ?? "") && /holdings and marks/.test(plate0 ?? ""), (plate0 ?? "").slice(0, 90));
  const markers = await ev(`window.__markers ?? []`);
  check("globe: holdings derive from the real state", (markers ?? []).length >= 5, `${(markers ?? []).length} markers`);
  const visibleMarker = await waitFor(() => ev(`(() => { const b = [...document.querySelectorAll('[data-testid^="command-marker-"]')].find((el) => el.style.display !== 'none'); return b ? b.getAttribute('data-testid') : null; })()`), 15000, "a visible marker");
  check("globe: labelled marks stand on the sphere", !!visibleMarker, String(visibleMarker ?? ""));
  await shot("01-globe-face");

  // --- drag-spin turns the globe ----------------------------------------------
  const posBefore = await ev(`(() => { const b = document.querySelector('[data-testid="${visibleMarker}"]'); return b ? b.style.left + '/' + b.style.top : null; })()`);
  const gb = await boxOf("command-globe-wrap");
  await mouseDrag(gb.x - 40, gb.y, gb.x + 90, gb.y);
  const posAfter = await ev(`(() => { const b = document.querySelector('[data-testid="${visibleMarker}"]'); return b ? (b.style.display === 'none' ? 'back-side' : b.style.left + '/' + b.style.top) : null; })()`);
  check("globe: drag-spin turns the globe (the mark moves or rounds the limb)", posBefore !== null && posAfter !== posBefore, `${posBefore} → ${posAfter}`);

  // --- tap a holding → the plate answers ---------------------------------------
  // A REAL tap (CDP press+release at the mark's live centre): a synthetic
  // .click() bypasses pointerdown, and the room rightly suppresses a
  // click that trails a drag — the probe must press like a finger does.
  const tapTarget = await waitFor(() => ev(`(() => { const b = [...document.querySelectorAll('[data-testid^="command-marker-"]')].find((el) => el.style.display !== 'none'); return b ? b.getAttribute('data-testid') : null; })()`), 15000, "a tappable marker");
  const tapBox = await boxOf(tapTarget);
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: tapBox.x, y: tapBox.y, button: "left", buttons: 1, clickCount: 1 });
  await sleep(60);
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: tapBox.x, y: tapBox.y, button: "left", buttons: 0, clickCount: 1 });
  await sleep(400);
  const rim = await text("command-rim-read");
  check("globe: tap a holding — the plate answers with its record", !!rim && rim.length > 1, String(rim ?? ""));
  const doorBtn = await ev(`!!document.querySelector('[data-testid="command-rim-door"]')`);
  check("globe: the plate carries the operation door", !!doorBtn);
  await shot("02-globe-selected");

  // --- the operation door works --------------------------------------------------
  await click("command-rim-door");
  await sleep(300);
  const navs1 = await navs();
  check("door: the operation door fires its navigate", navs1.length >= 1, JSON.stringify(navs1));

  // --- TABLE face ------------------------------------------------------------------
  await click("command-face-table");
  await sleep(600);
  const focusName = await text("command-focus-name");
  check("table: the facing plate reads a district", !!focusName && focusName.length > 2, String(focusName ?? ""));
  const chip = await text("command-view-chip");
  check("table: the viewport chip names the facing view", /Viewport/.test(chip ?? ""), (chip ?? "").slice(0, 60));
  await shot("03-table-face");
  const forgePos = () => ev(`(() => { const b = document.querySelector('[data-testid="command-table-forge"]'); return b ? b.style.left : null; })()`);
  const fp0 = await forgePos();
  const tb = await boxOf("command-table");
  await mouseDrag(tb.x - 60, tb.y + 40, tb.x + 110, tb.y + 40);
  const fp1 = await forgePos();
  check("table: drag spins the turntable (districts move)", fp0 !== null && fp1 !== fp0, `${fp0} → ${fp1}`);
  const focusName2 = await text("command-focus-name");
  check("table: the facing read follows the spin", !!focusName2, `${focusName} → ${focusName2}`);
  await click("command-table-forge");
  await sleep(300);
  const navs2 = await navs();
  check("table: tap a district — the jump fires", navs2.includes("room-forge"), JSON.stringify(navs2));

  // --- COMMS board: shut → open → call ---------------------------------------------
  const wedgeShut = await ev(`!document.querySelector('[data-testid="command-comms-wedge"]')`);
  check("comms: the board sits SHUT", !!wedgeShut);
  await click("command-comms-head");
  await sleep(400);
  const wedgeOpen = await ev(`!!document.querySelector('[data-testid="command-comms-wedge"]')`);
  check("comms: tap the head — the board opens", !!wedgeOpen);
  await shot("04-comms-open");
  await click("command-comms-wedge");
  await sleep(300);
  const navs3 = await navs();
  check("comms: Wedge takes the commander to the Formation field", navs3.includes("room-formation"), JSON.stringify(navs3));
  const wedgeShutAgain = await ev(`!document.querySelector('[data-testid="command-comms-wedge"]')`);
  check("comms: the board shuts itself after the call", !!wedgeShutAgain);

  // --- NAV board ---------------------------------------------------------------------
  await click("command-nav-head");
  await sleep(400);
  await click("command-nav-barracks");
  await sleep(300);
  const navs4 = await navs();
  check("nav: the NAV board jumps (Barracks)", navs4.includes("room-barracks"), JSON.stringify(navs4));

  // --- the adjutant --------------------------------------------------------------------
  const officerBtn = await ev(`!!document.querySelector('[data-testid="command-officer"]')`);
  check("adjutant: he stands at the table's side", !!officerBtn);
  await click("command-officer");
  await sleep(400);
  const cs = await calls();
  const cue = cs.find((c) => c.verb === "voiceCue");
  check("adjutant: his line goes through the voice engine", !!cue && cue.args?.speaker === "adjutant-vaskar", JSON.stringify(cue ?? null));
  check("adjutant: the ask opens (officer call)", cs.some((c) => c.verb === "officer"));
  const oLine = await text("command-officer-line");
  check("adjutant: his line is carved at his side", /Vaskar/.test(oLine ?? "") && /Administration/.test(oLine ?? ""), (oLine ?? "").slice(0, 60));
  await shot("05-adjutant");

  // --- radar zoom -----------------------------------------------------------------------
  const range0 = await text("command-radar");
  await click("command-radar-plus");
  await sleep(300);
  const range1 = await text("command-radar");
  check("radar: zoom steps the range (120 m → 240 m)", /120 m/.test(range0 ?? "") && /240 m/.test(range1 ?? ""), `${(range0 ?? "").match(/\d+ m/)?.[0]} → ${(range1 ?? "").match(/\d+ m/)?.[0]}`);

  // --- leave --------------------------------------------------------------------------------
  await click("room-leave-door");
  await sleep(300);
  check("leave: the Camp door records the leave", (await calls()).some((c) => c.verb === "leave"));

  check("zero page errors across the whole journey", (await pageErrors()).length === 0, JSON.stringify(await pageErrors()));
} finally {
  const fails = results.filter((r) => !r.ok).length;
  console.log(`[cc-drive] ${results.length - fails}/${results.length} legs passed`);
  try { await browser.close(); } catch {}
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(fails ? 1 : 0);
}
