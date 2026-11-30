// ============================================================================
// SHIPYARD ROOM DRIVE — the whole journey at phone frame 412×915,
// against the REAL ShipyardRoom mounted by the dev harness
// (src/harness/shipyard-harness.tsx, fabricated state, recorded
// server verbs):
//   enter as NEPHILIM (Hans's black case) → the room stands lit on
//     the labelled cradle holding skin → plate reads the build on
//     the cradle → OHYA tap: line carved + spoken through the voice
//     engine → wheel to Tender (owed plate) → wheel to Frigate
//     (Nephilim hull art owed — plate, no stand-in) → JOIN CREW
//     (contributeShip recorded, crew read lands) → FIT a locker
//     piece (vehicleFit recorded) → clear the book → BUILD a Scout
//     (orderShip recorded, build stands in the book) → Forge door
//   → GRAYS: holding skin again → DRACONIANS: the true Lab
//     painting, no holding plate → Frigate art stands → TOUCH-SPIN
//     drags her around (transform flips past edge-on) → LEAVE door.
// Run: cd site && bun flow-check/shipyard-drive.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4733";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9575";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-shipyard/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-shipyard";
const W = 412, H = 915;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[shipyard] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
let shotIdx = 0;
let page = null;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch { await sleep(1200); await libTap(page, x, y); } };
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
const rectOf = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, top: r.top, left: r.left }; })()`);
const textOf = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return el ? (el.textContent || "").trim() : null; })()`);
const tapTestId = async (id) => { const r = await rectOf(`[data-testid="${id}"]`); if (!r) return false; await T(r.x, r.y); return true; };
const calls = () => ev(`window.__calls`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[shipyard] waitFor TIMEOUT: ${label}`);
  return null;
}

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/shipyard-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[shipyard] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });
await page.send("Page.navigate", { url: `${BASE}/shipyard-harness.html` });

try {
  // --- leg 0: enter as Nephilim — the black case, un-blacked ----------------
  const stage = await waitFor(() => rectOf('[data-testid="room-stage-shipyard"]'), 45000, "shipyard stage mounts");
  check("enter (nephilim): the room mounts", !!stage);
  await sleep(1200);
  const src = await ev(`document.querySelector('[data-testid="room-stage-shipyard"]')?.dataset.skinSource`);
  check("enter (nephilim): skin source is the race-family holding skin", src === "race-family", String(src));
  const skinSrc = await ev(`(() => { const img = document.querySelector('[data-testid="room-stage-shipyard"] img'); return img ? img.getAttribute('src') : null; })()`);
  check("enter (nephilim): a backdrop stands on the stage (not black)", !!skinSrc && skinSrc.includes("/art/cradle/nephilim-skin.webp"), String(skinSrc));
  const holding = await textOf('[data-testid="shipyard-holding-skin"]');
  check("enter (nephilim): the holding skin is labelled, in the open", !!holding && /Holding skin/.test(holding) && /Nephilim/.test(holding), holding?.slice(0, 80) ?? "missing");
  await shot("nephilim-entry");
  const plate = await textOf('[data-testid="shipyard-plate"]');
  check("plate: the build on the cradle reads", !!plate && /On the cradle/.test(plate), plate?.slice(0, 80) ?? "missing");

  // --- leg 1: Ohya ------------------------------------------------------------
  const ohya = await rectOf('[data-testid="shipyard-ohya"]');
  check("ohya: the master of the yard stands at his post", !!ohya);
  await tapTestId("shipyard-ohya");
  await sleep(600);
  const line = await textOf('[data-testid="shipyard-ohya-line"]');
  check("ohya: tap carves his line on the glass", !!line && /stands on her frame/.test(line), line?.slice(0, 80) ?? "missing");
  const cs0 = await calls();
  const cue = cs0.find((c) => c.verb === "voiceCue");
  const stats = await ev(`window.__voiceStats()`);
  check("ohya: the line was handed to the voice engine as speaker ohya (rig runs silent — headless Chrome carries zero speech voices, so the engine lawfully speaks nothing here)", !!cue && cue.args.speaker === "ohya" && String(cue.args.id).startsWith("shipyard-ohya"), `${JSON.stringify(cue?.args ?? null).slice(0, 110)} · engine mode=${stats?.mode}`);
  await shot("ohya-line");

  // --- leg 2: the hull wheel ---------------------------------------------------
  await tapTestId("shipyard-wheel-tender");
  await sleep(500);
  const cradleTender = await textOf('[data-testid="shipyard-cradle"]');
  check("wheel: Tender stands on the cradle by her owed plate (art owed, no stand-in)", !!cradleTender && /portrait is still owed/.test(cradleTender), cradleTender?.slice(0, 90) ?? "missing");
  await tapTestId("shipyard-wheel-frigate");
  await sleep(500);
  const cradleFrig = await textOf('[data-testid="shipyard-cradle"]');
  check("wheel: Nephilim Frigate — hull set owed, the plate stands honest", !!cradleFrig && /portrait is still owed/.test(cradleFrig), cradleFrig?.slice(0, 90) ?? "missing");
  const sel = await textOf('[data-testid="shipyard-selected-line"]');
  check("wheel: the selected line follows the wheel", !!sel && /⚔/.test(sel), sel?.slice(0, 80) ?? "missing");
  await shot("nephilim-frigate-owed");

  // --- leg 3: join the build crew ----------------------------------------------
  const crewBtn = await rectOf('[data-testid="shipyard-crew-sb-rig-1"]');
  check("crew: the standing build offers its crew line", !!crewBtn);
  await tapTestId("shipyard-crew-sb-rig-1");
  await sleep(500);
  let cs = await calls();
  check("crew: contributeShip fired through the room's action plumbing", cs.some((c) => c.verb === "action" && c.args === "contributeShip"), JSON.stringify(cs).slice(0, 160));
  await ev(`window.__applyContribute("sb-rig-1")`);
  await sleep(500);
  const buildCard = await textOf('[data-testid="shipyard-build-sb-rig-1"]');
  check("crew: the yard's book now reads you on her crew", !!buildCard && /on her crew/.test(buildCard), buildCard?.slice(0, 90) ?? "missing");

  // --- leg 4: fit a locker piece -------------------------------------------------
  await tapTestId("shipyard-fit-gear-1");
  await sleep(500);
  cs = await calls();
  const fit = cs.find((c) => c.verb === "vehicleFit");
  check("bench: tapping the locker gun fires the real fit change", !!fit && fit.args.change.type === "fit-gear-gun" && fit.args.change.itemId === "gear-1", JSON.stringify(fit ?? null).slice(0, 140));

  // --- leg 5: build a scout -------------------------------------------------------
  await ev(`window.__clearQueue()`);
  await sleep(500);
  const plate2 = await textOf('[data-testid="shipyard-plate"]');
  check("build: with the book cleared the cradle reads empty", !!plate2 && /Cradle empty/.test(plate2), plate2?.slice(0, 80) ?? "missing");
  await tapTestId("shipyard-wheel-scout");
  await sleep(300);
  await tapTestId("shipyard-build-lever");
  await sleep(500);
  cs = await calls();
  check("build: the BUILD lever fired orderShip", cs.some((c) => c.verb === "action" && c.args === "orderShip"), JSON.stringify(cs).slice(0, 200));
  await ev(`window.__applyBuild("scout")`);
  await sleep(500);
  const queueTxt = await textOf('[data-testid="shipyard-queue"]');
  check("build: the ordered scout stands in the book", !!queueTxt && queueTxt.length > 0, queueTxt?.slice(0, 90) ?? "missing");
  await shot("scout-building");

  // --- leg 6: the Forge door -------------------------------------------------------
  await tapTestId("shipyard-door-forge");
  await sleep(400);
  cs = await calls();
  check("doors: the Forge arch navigates to the Forge room", cs.some((c) => c.verb === "navigate" && c.args === "room-forge"), JSON.stringify(cs.slice(-3)).slice(0, 160));

  // --- leg 7: Grays — second holding-skin world --------------------------------------
  await ev(`window.__setRace("grays")`);
  await sleep(900);
  const gSrc = await ev(`(() => { const img = document.querySelector('[data-testid="room-stage-shipyard"] img'); return img ? img.getAttribute('src') : null; })()`);
  const gHold = await textOf('[data-testid="shipyard-holding-skin"]');
  check("grays: the room stands on the Grays cradle skin, labelled", !!gSrc && gSrc.includes("/art/cradle/grays-skin.webp") && !!gHold && /Grays/.test(gHold), `${gSrc} · ${gHold?.slice(0, 40)}`);
  await shot("grays-entry");

  // --- leg 8: Draconians — the true painting + touch-spin ------------------------------
  await ev(`window.__setRace("draconians")`);
  await sleep(900);
  const dSource = await ev(`document.querySelector('[data-testid="room-stage-shipyard"]')?.dataset.skinSource`);
  const dHold = await textOf('[data-testid="shipyard-holding-skin"]');
  check("draconians: the true Lab painting stands, no holding plate", dSource === "lab-painting" && !dHold, `source=${dSource}`);
  await tapTestId("shipyard-wheel-frigate");
  await sleep(700);
  const hullImg = await ev(`(() => { const img = document.querySelector('[data-testid="shipyard-cradle"] img'); return img ? img.getAttribute('src') : null; })()`);
  check("draconians: the Frigate's real v3 art stands on the cradle", !!hullImg && hullImg.includes("frigate-v3.webp"), String(hullImg));
  await shot("draconian-frigate");
  const cradle = await rectOf('[data-testid="shipyard-cradle"]');
  const t0 = await ev(`document.querySelector('[data-testid="shipyard-cradle"] img')?.style.transform`);
  await libDrag(page, cradle.x - 60, cradle.y, cradle.x + 160, cradle.y, 14);
  await sleep(500);
  const t1 = await ev(`document.querySelector('[data-testid="shipyard-cradle"] img')?.style.transform`);
  check("touch-spin: dragging the hull turns her (transform carries around)", !!t0 && !!t1 && t0 !== t1 && /scaleX\(-/.test(t1), `${t0} → ${t1}`);
  await shot("draconian-frigate-turned");

  // --- leg 9: leave -----------------------------------------------------------------------
  await tapTestId("room-leave-door");
  await sleep(400);
  cs = await calls();
  check("leave: the Camp door fired", cs.some((c) => c.verb === "leave"), JSON.stringify(cs.slice(-3)).slice(0, 140));

  const errs = await ev(`window.__errors`);
  const realErrs = (errs || []).filter((e) => !/websocket|WebSocket|ws:\/\/|HMR/i.test(e));
  check("no page exceptions across the whole journey", Array.isArray(errs) && realErrs.length === 0, realErrs.slice(0, 3).join(" | ") || (errs?.length ? "(only the vite HMR websocket rejection)" : ""));
} catch (err) {
  check("drive completed without a rig fault", false, String(err).slice(0, 200));
  await shot("fault");
} finally {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n[shipyard] ${results.length - failed.length}/${results.length} legs passed`);
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(failed.length ? 1 : 0);
}
