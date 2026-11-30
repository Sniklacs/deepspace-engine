// ============================================================================
// BEACHHEAD ROOM DRIVE — the eject hunt on glass, 412×915, against the
// REAL BeachheadRoom mounted by the dev harness
// (src/harness/beachhead-harness.tsx; state built by newGame+advance,
// the server read path itself):
//
//   scar-naked — the convicted scar family injected RAW, the room
//     mounted BARE: the page must show the eject (the room never
//     stands, the throw reaches the window). This is Hans's
//     production symptom, reproduced.
//   scar — the same scarred state, the room inside StageBoundary the
//     way play.tsx mounts it: the fallback face stands, Try Again
//     re-catches, Back fires — the game never falls.
//   healthy — the healed read-path state, the buggy and the ship
//     standing on bh-1 by their real parked records: her state reads
//     (hull / packs / feed), both GET IN doors fire board-requests
//     for bh-1, stage + drag-load by hand + the loaded buggy sends a
//     real garrison order, Enki speaks through the voice engine, the
//     wide-war door and the leave door both fire.
//   away — the buggy's record names the Cradle's ground: no card
//     pretends she is here; the parking stone names her ground and
//     her state, and her door fires for HER ground.
//
// The one-truth leg is in-harness by construction: the order the
// room fires carries the same beachhead/bunker ids the board just
// rendered counts from — one state.beachheads, both faces. The full
// server round-trip (room order → wide war re-render) is NOT driven
// here; the checkpoint names it as where proof stops.
// Run: cd site && bun flow-check/beachhead-room-drive.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4735";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9577";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-beachhead-room/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-beachhead";
const W = 412, H = 915;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[beachhead] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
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
// The rig's vite HMR socket dies through the loopback forwarder on
// every page ("WebSocket closed without opened") — rig noise, not
// the game; filtered everywhere errors are read.
const errors = async () => ((await ev(`window.__errors`)) ?? []).filter((e) => !/WebSocket closed/.test(e));
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[beachhead] waitFor TIMEOUT: ${label}`);
  return null;
}
async function goto(mode) {
  await page.send("Page.navigate", { url: `${BASE}/beachhead-harness.html?mode=${mode}` });
  await sleep(600);
}

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/beachhead-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[beachhead] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

try {
  // --- leg 1: the eject, reproduced naked -----------------------------------
  await goto("scar-naked");
  await sleep(3000);
  const nakedGround = await rectOf('[data-testid="beachhead-ground"]');
  const nakedErrs = await errors();
  const rootChildren = await ev(`document.getElementById('root')?.children.length ?? -1`);
  check("eject repro (naked): the scarred room never stands", !nakedGround);
  check("eject repro (naked): the root stands EMPTY — with no boundary, the throw unmounts the whole app (the eject)", rootChildren === 0, `root children=${rootChildren} · window errors: ${(nakedErrs ?? []).join(" | ").slice(0, 120)}`);
  await shot("scar-naked-eject");

  // --- leg 2: the same scars, the boundary standing --------------------------
  await goto("scar");
  const fb = await waitFor(() => rectOf('[data-testid="stage-boundary-fallback"]'), 30000, "boundary fallback stands");
  check("eject repro (bounded): the fallback face stands where the room fell", !!fb);
  const fbStage = await ev(`document.querySelector('[data-testid="stage-boundary-fallback"]')?.dataset.stage`);
  check("eject repro (bounded): the fallback names its stage", fbStage === "harness-scar", String(fbStage));
  await shot("scar-bounded-fallback");
  await tapTestId("stage-boundary-retry");
  await sleep(1200);
  const fb2 = await rectOf('[data-testid="stage-boundary-fallback"]');
  check("eject repro (bounded): Try Again re-catches — the face stands again, the game never fell", !!fb2);
  await tapTestId("stage-boundary-back");
  await sleep(400);
  const backFired = await ev(`window.__backFired`);
  check("eject repro (bounded): the Back door fires the stage's own leave", backFired === true);

  // --- leg 3: the healthy room, the machine standing real --------------------
  await goto("healthy");
  const ground = await waitFor(() => rectOf('[data-testid="beachhead-ground"]'), 30000, "beachhead ground mounts");
  check("healthy: the room stands on the healed state", !!ground);
  const board = await textOf('[data-testid="beachhead-board"]');
  check("healthy: the board reads the one beachhead truth (50 mounds)", !!board && /mounds 50/.test(board), board?.slice(0, 90) ?? "missing");
  const buggyState = await textOf('[data-testid="buggy-state"]');
  check("machine: the buggy stands on this ground with her real state carved under her", !!buggyState && /standing on this ground/.test(buggyState) && /hull 82%/.test(buggyState) && /fuel 3\.5 of 4 packs/.test(buggyState) && /gun feed aboard: 33/.test(buggyState), buggyState?.slice(0, 140) ?? "missing");
  const shipStone = await textOf('[data-testid="ship-board"]');
  check("machine: the ship standing on this ground is named with her state", !!shipStone && /hull 90%/.test(shipStone), shipStone?.slice(0, 110) ?? "missing");
  await shot("healthy-machine-standing");
  await tapTestId("ship-board");
  await sleep(400);
  await tapTestId("buggy-board");
  await sleep(400);
  let cs = await calls();
  const shipReq = cs.find((c) => c.verb === "board" && c.args.machine === "ship");
  const buggyReq = cs.find((c) => c.verb === "board" && c.args.machine === "buggy");
  check("machine doors: the ship's GET IN fires board-request for this ground", !!shipReq && shipReq.args.groundId === "bh-1", JSON.stringify(shipReq?.args ?? null));
  check("machine doors: the buggy's GET IN fires board-request for this ground", !!buggyReq && buggyReq.args.groundId === "bh-1", JSON.stringify(buggyReq?.args ?? null));

  // stage + load by hand + send
  await tapTestId("stage-warden");
  await sleep(400);
  const apron = await textOf('[data-testid="beachhead-apron"]');
  check("apron: a warden stages off the real roster", !!apron && /staged 1/.test(apron), apron?.slice(0, 120) ?? "missing");
  const fig = await rectOf('[data-testid="apron-figure-warden"]');
  const buggyEl = await rectOf('[data-testid="beachhead-buggy"]');
  if (fig && buggyEl) await libDrag(page, fig.x, fig.y, buggyEl.x, buggyEl.y, 14);
  await sleep(600);
  const buggyBox = await textOf('[data-testid="beachhead-buggy"]');
  check("load by hand: the dragged warden is aboard her", !!buggyBox && /Loaded:/.test(buggyBox) && /Warden ×1/.test(buggyBox), buggyBox?.slice(0, 120) ?? "missing");
  await shot("healthy-loaded-by-hand");
  const emptyMound = await ev(`(() => { const els = [...document.querySelectorAll('[data-testid^="mound-"]')]; const m = els.find((e) => (e.getAttribute('aria-label') || '').includes('empty')); return m ? m.getAttribute('data-testid') : null; })()`);
  check("orders: an empty mound stands to choose", !!emptyMound, String(emptyMound));
  if (emptyMound) await tapTestId(emptyMound);
  await sleep(500);
  const orders = await rectOf('[data-testid="beachhead-orders"]');
  check("orders: the chosen mound's stones stand", !!orders);
  await tapTestId("buggy-send");
  await sleep(500);
  cs = await calls();
  const order = cs.find((c) => c.verb === "order");
  check("one truth: the loaded buggy sends a real garrison order on the board's own record", !!order && order.args.beachheadId === "bh-1" && order.args.bunkerId === String(emptyMound).replace("mound-", "") && order.args.verb === "garrison" && order.args.troops.warden === 1, JSON.stringify(order?.args ?? null).slice(0, 160));

  // Enki through the voice engine
  await tapTestId("enki-speaker");
  await sleep(400);
  cs = await calls();
  const cue = cs.find((c) => c.verb === "voiceCue");
  check("enki: his line is handed to the voice engine as speaker enki (rig runs silent — headless Chrome carries zero speech voices)", !!cue && cue.args.speaker === "enki" && String(cue.args.id).startsWith("beachhead-enki"), JSON.stringify(cue?.args ?? null).slice(0, 120));

  // the two doors out
  await tapTestId("beachhead-room-wide-door");
  await sleep(300);
  await tapTestId("room-leave-door");
  await sleep(300);
  cs = await calls();
  check("doors: the wide-war door fires (the second door, same truth)", cs.some((c) => c.verb === "wideWar"));
  check("doors: the leave door fires back to camp", cs.some((c) => c.verb === "leave"));
  const healthyErrs = await errors();
  check("healthy: zero page errors across the whole journey", Array.isArray(healthyErrs) && healthyErrs.length === 0, (healthyErrs ?? []).join(" | ").slice(0, 140));
  await shot("healthy-room-whole");

  // --- leg 4: the buggy stands elsewhere — no card ---------------------------
  await goto("away");
  const awayGround = await waitFor(() => rectOf('[data-testid="beachhead-ground"]'), 30000, "away-mode ground mounts");
  check("away: the room stands", !!awayGround);
  const awayBuggy = await rectOf('[data-testid="beachhead-buggy"]');
  const awayStone = await textOf('[data-testid="beachhead-buggy-away"]');
  check("away: no buggy card pretends she is here", !awayBuggy);
  check("away: the parking stone names her ground and her state", !!awayStone && /stands on the Cradle's ground/.test(awayStone) && /hull 64%/.test(awayStone), awayStone?.slice(0, 140) ?? "missing");
  await shot("away-parking-stone");
  await tapTestId("buggy-board");
  await sleep(400);
  cs = await calls();
  const awayReq = cs.filter((c) => c.verb === "board" && c.args.machine === "buggy").pop();
  check("away: her door fires board-request for HER ground, not this one", !!awayReq && !!awayReq.args.groundId && awayReq.args.groundId !== "bh-1", JSON.stringify(awayReq?.args ?? null));
} finally {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n[beachhead] ${results.length - failed.length}/${results.length} legs PASS`);
  try { await page.close(); } catch {}
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(failed.length ? 1 : 0);
}
