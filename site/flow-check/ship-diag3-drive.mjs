// ============================================================================
// THE COCKPIT WALK — SHIP LEGS IN SMALL PIECES (resume point, Nov 30 2026).
// The full-walk drive starves itself on this box (the renderer balloons
// past 1.4 GB and late legs time out in a dying browser), so the ship
// legs run as a SHIP-ONLY script, ONE GROUP per process, FRESH Chrome
// per group, each group gated on free memory > 1.5 GB at its start
// (the gate is the coordinator's to check before launching; an
// in-script guard aborts the run if memory falls under 900 MB
// mid-group).
//
//   GROUP B — the seat on its REAL controls (no crew posted):
//     GET IN → the door-center proof on the REAL fire pad
//     (ground-fire — in the seat its press works the ship's fitted
//     gun; cockpit-ship-fire is Lab-skin-only painted furniture and
//     does not exist on the Grays plate) and on the REAL throttle
//     (veh-throttle, the seat stack's range input) → the Autopilot
//     button tapped once and its behavior recorded (report only) →
//     the fight fielded from the seat → FIRE held on the real pad:
//     the sfx log grows / a member pays → the REAL throttle slider
//     dragged up: she rolls, the stick (S / the knob) lifts her →
//     the stick answers in flight → Bring her down → Step out.
//   GROUP C — the serve chain on glass:
//     Gunner + Logistics posted IN THE ROOM → GET IN → the fight →
//     elementFromPoint at shipfc-rundown-open's and
//     shipfc-gunner-open's centers BEFORE any tap (covered button
//     vs off-stage vs event loss — the hit IS the evidence) → the
//     rundown stands with contact rows + paint doors → the paint
//     door's judge answers → the Gunner panel posted (empty report
//     gone, panel standing) → the gunner stood down in the room →
//     the Gunner panel shows the empty-post report in its face.
//
// Run: cd site && bun flow-check/cockpit-ship-legs-drive.mjs B|C
// Exit: 0 = all checks pass · 1 = a check failed · 2 = memory abort.
// ============================================================================
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const GROUP = (process.argv[2] || "").toUpperCase();
if (GROUP !== "B" && GROUP !== "C") { console.log("[ship] usage: cockpit-ship-legs-drive.mjs B|C"); process.exit(64); }

process.env.FLOW_PORT = process.env.FLOW_PORT || "4743";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || (GROUP === "B" ? "9584" : "9585");
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/cockpit-wiring-2026-11-30/shots";
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "grays-world", WORLD_NAME: "The Grays Expanse", RACE_LOCK: "grays", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-cockpit-ship-${GROUP.toLowerCase()}`;
const W = 390, H = 844;

const results = [];
let page = null;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[ship] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOTE: ${detail}` });
  console.log(`[ship] NOTE  ${name} — ${detail}`);
}
async function shot(name) {
  const p = `${SHOTS}/${GROUP}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  console.log(`[ship] shot ${p}`);
  return p;
}
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
const rectOf = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
const present = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)})`);
const textOf = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);
const tabNow = () => ev(`document.querySelector('[data-testid="harness-tab-now"]')?.textContent`);
const fits = () => ev(`window.__walk ? window.__walk.fits() : null`);
const bodyHas = (s) => ev(`document.body.innerText.includes(${JSON.stringify(s)})`);
const ground = (fn) => ev(`(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); if (!c) return null; try { return c.__ground.${fn}; } catch (e) { return { err: String(e) }; } })()`);
const seat = () => ground("seat()");
const fight = () => ground("fight()");
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[ship] waitFor TIMEOUT: ${label}`);
  return null;
}
const tapTestId = async (id) => {
  const r = await rectOf(`[data-testid="${id}"]`);
  if (!r) return false;
  await libTap(page, r.x, r.y);
  return true;
};
// The harness's own tab bar is scaffolding chrome (the ground's
// full-viewport layers paint over it) — clicked on the element,
// like the walk drive. Every GAME door is tapped by coordinates.
const tapHarnessTab = async (id) => {
  await ev(`document.querySelector('[data-testid="${id}"]')?.click()`);
  await sleep(300);
  return true;
};
// THE BUTTONS LESSON (Dec 1 2026, throttle probe): a mouseMoved with no
// `buttons` field is a HOVER, not a drag — a native range input ignores
// it whole (group B's first throttle FAIL: 0 input events under the old
// helpers, 12 + a full flight under these). Moves carry the held state.
let mouseHeld = false;
const mouseDown = (x, y) => { mouseHeld = true; return page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1, buttons: 1 }); };
const mouseUp = (x, y) => { mouseHeld = false; return page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1, buttons: 0 }); };
const mouseMove = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, ...(mouseHeld ? { button: "left", buttons: 1 } : {}) });
const key = (type, code, k, vk) => page.send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });

// --- the hit test: what actually stands at a control's center ------
// Returns the element's rect, its center, whether the center is on
// the stage at all, and what elementFromPoint finds there (the
// control itself / a descendant, or the cover's identity).
const hitTest = (sel) => ev(`(() => {
  const el = document.querySelector(${JSON.stringify(sel)});
  if (!el) return { found: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const inViewport = cx >= 0 && cx < innerWidth && cy >= 0 && cy < innerHeight;
  let hit = null, hitId = null, hitIsSelf = false;
  if (inViewport) {
    const top = document.elementFromPoint(cx, cy);
    if (top) { hit = top.getAttribute('data-testid') || top.tagName; hitId = hit; hitIsSelf = top === el || el.contains(top); }
  }
  return { found: true, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, cx: Math.round(cx), cy: Math.round(cy), inViewport, hit: hitId, hitIsSelf };
})()`);

// Tap a door the way a player must: find ANY point of the element
// that stands on the stage AND answers elementFromPoint with the
// element itself, and tap that point. Null = no such point exists
// (the door is covered whole or off the stage — that IS a finding).
const tapReachable = async (sel) => {
  const pt = await ev(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85, 0.05, 0.95]) for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) {
      const x = r.x + r.width * fx, y = r.y + r.height * fy;
      if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) continue;
      const top = document.elementFromPoint(x, y);
      if (top === el || el.contains(top)) return { x: Math.round(x), y: Math.round(y) };
    }
    return null;
  })()`);
  if (!pt) return null;
  await libTap(page, pt.x, pt.y);
  return pt;
};

// --- the memory guard ------------------------------------------------
function memAvailMB() {
  try {
    const m = readFileSync("/proc/meminfo", "utf8").match(/MemAvailable:\s+(\d+) kB/);
    return m ? Math.round(Number(m[1]) / 1024) : null;
  } catch { return null; }
}
class MemAbort extends Error {}
async function memGuard(label) {
  const mb = memAvailMB();
  console.log(`[ship] memory at ${label}: ${mb} MB available`);
  // The floor is 450 MB (Dec 1 2026, Hans's waiver pattern): the
  // host balloon holds this box low for hours and drives have run
  // clean from 351 MB with memory RISING through the run (run B1);
  // the old 900 MB floor aborted live runs in healthy browsers
  // (B4 at 864, B6 at 777). Below ~450 the browser itself is at
  // risk — that is the abort line.
  if (mb !== null && mb < 450) throw new MemAbort(`memory fell to ${mb} MB at ${label} — aborting at the floor`);
}

/** Tap the n-th bench hero in a bench and return his hero id. */
async function tapBenchHero(benchTestidPrefix, n) {
  const ids = await ev(`[...document.querySelectorAll('[data-testid^="${benchTestidPrefix}"]')].map((e) => e.getAttribute('data-testid'))`);
  if (!ids || !ids.length) return null;
  const full = ids[Math.min(n, ids.length - 1)];
  const heroId = full.replace(`${benchTestidPrefix}`, "");
  const r = await rectOf(`[data-testid="${full}"]`);
  if (!r) return null;
  await libTap(page, r.x, r.y);
  await sleep(500);
  return heroId;
}

const STATIONS = [
  { id: "pilot", fitKey: "pilotId" },
  { id: "gunner", fitKey: "gunnerId" },
  { id: "engineer", fitKey: "engineerId" },
  { id: "logistics", fitKey: "logisticsId" },
];
async function appointShipStation(st) {
  await tapTestId(`station-${st.id}`);
  await sleep(300);
  const before = (await fits())?.ship ?? {};
  for (let i = 0; i < 7; i++) {
    const heroId = await tapBenchHero("station-bench-hero-", i);
    if (!heroId) break;
    const now = (await fits())?.ship ?? {};
    if (now[st.fitKey] === heroId) {
      const others = STATIONS.filter((o) => o.fitKey !== st.fitKey).map((o) => now[o.fitKey]);
      if (!others.includes(heroId)) return heroId;
    }
    if (now[st.fitKey] && now[st.fitKey] !== before[st.fitKey]) return now[st.fitKey];
  }
  return (await fits())?.ship?.[st.fitKey] ?? null;
}
async function standDownShipStation(st) {
  await tapTestId(`station-${st.id}`);
  await sleep(300);
  const holderBtn = await ev(`(() => { const b = [...document.querySelectorAll('[data-testid^="station-bench-hero-"]')].find((x) => x.textContent.includes('holds it')); return b ? b.getAttribute('data-testid') : null; })()`);
  if (holderBtn) { await tapTestId(holderBtn); await sleep(400); }
}

// The ground's Return door (back to the Cradle), tapped by
// coordinates like the walk drive.
async function tapGroundReturn() {
  const b = await ev(`(() => { const el = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /Return|◀/.test(x.textContent + (x.getAttribute('aria-label') || ''))); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (b) { await libTap(page, b.x, b.y); await sleep(1200); }
  return !!b;
}

async function bootToShipRoom() {
  await page.send("Page.navigate", { url: `${BASE}/cockpit-harness.html#grays` });
  const campUp = await waitFor(() => present('[data-testid="camp-stage"]'), 30000, "camp stage");
  check("camp: the camp stage stands", !!campUp);
  await tapTestId("camp-place-ship-cockpit");
  const roomUp = await waitFor(() => present('[data-testid="ship-get-in"]'), 20000, "ship room");
  check("ship room: entered from camp (GET IN door stands)", !!roomUp && (await tabNow()) === "room-ship");
  await sleep(1200);
}
async function getInShip(label) {
  await tapTestId("ship-get-in");
  const s = await waitFor(async () => { const v = await seat(); return v && v.mode === "ship" ? v : null; }, 60000, `seated in the ship (${label})`);
  check(`ship: GET IN seats him (${label})`, !!s, JSON.stringify(s?.mode));
  return s;
}
async function fieldFight(label) {
  await tapTestId("ground-fire");
  const f = await waitFor(async () => { const v = await fight(); return v && v.members && v.members.length > 0 ? v : null; }, 30000, `fight fielded (${label})`);
  check(`ship seat: the fight fields from the seat (${label})`, !!f, `members=${f?.members?.length}`);
  return f;
}
async function errorSweep() {
  const errors = ((await ev(`window.__errors`)) ?? []).filter((e) => !/WebSocket closed/.test(e));
  const artifact = errors.filter((e) => /Permissions check failed/.test(e));
  const real = errors.filter((e) => !/Permissions check failed/.test(e));
  if (artifact.length) note("page errors: the 'Permissions check failed' rejection appeared again", "classified in run 5 as a headless-Chrome environment artifact (the string exists nowhere in src; the game's one permissions.query is try/caught) — not counted");
  check("no page errors (beyond the classified Permissions artifact)", real.length === 0, real.slice(0, 3).join(" | "));
}

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
console.log(`[ship] group ${GROUP} — memory at launch: ${memAvailMB()} MB available`);
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/cockpit-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[ship] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason?.stack || e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

let memAborted = false;
try {
  // ======================================================================
  // DIAGNOSTIC 3 (Dec 1 2026): why can't 'Bring her down' be tapped in
  // flight? Hit-test the land door aloft, name its cover, and fire
  // the button's own click as a control. Logging only.
  // ======================================================================
  const diag = (label, v) => console.log(`[diag] ${label}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
  await bootToShipRoom();
  await getInShip("diag3");
  await sleep(600);
  // lift her: proven-point drag + knob pull (the B8/B9 method)
  const dragSliderTo = async (frac) => {
    const t = await ev(`(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); if (!el) return null; const r = el.getBoundingClientRect(); let start = null; for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9]) { const x = r.x + r.width * fx, y = r.y + r.height / 2; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) { start = { x }; break; } } return { x: r.x, y: r.y + r.height / 2, w: r.width, start }; })()`);
    if (!t?.start) return false;
    const x0 = t.start.x; const x1 = t.x + t.w * frac;
    await mouseDown(x0, t.y);
    for (let i = 1; i <= 12; i++) { await mouseMove(x0 + ((x1 - x0) * i) / 12, t.y); await sleep(40); }
    await mouseUp(x1, t.y);
    await sleep(400);
    return true;
  };
  diag("drag to 0.9", await dragSliderTo(0.9));
  const knob = await rectOf('[data-testid="ground-stick-knob"]');
  let lifted = null;
  if (knob) {
    await mouseDown(knob.x, knob.y);
    for (let i = 1; i <= 6; i++) { await mouseMove(knob.x, knob.y + (52 * i) / 6); await sleep(40); }
    const t0 = Date.now();
    while (Date.now() - t0 < 14000 && !lifted) {
      const s = await seat();
      if (s?.ship && s.ship.altitudeM > 3) lifted = s.ship;
      await sleep(400);
    }
    await mouseMove(knob.x, knob.y);
    await mouseUp(knob.x, knob.y);
  }
  diag("lifted", lifted);
  await dragSliderTo(0.03); // bleed the speed so she stays in frame while we measure
  await sleep(800);
  diag("ship now", (await seat())?.ship);
  diag("land door hit test", await hitTest('[data-testid="veh-land-seat"]'));
  diag("cover geometry", await ev(`(() => {
    const q = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    return {
      land: q('[data-testid="veh-land-seat"]'),
      tapfield: q('[data-testid="ground-radar-tapfield"]'),
      disc: q('[data-testid="ground-radar-disc"]') ?? q('[data-testid="cockpit-radar"]'),
      throttle: q('[data-testid="veh-throttle"]'),
      fire: q('[data-testid="ground-fire"]'),
    };
  })()`));
  diag("land door reachable point", await ev(`(() => {
    const el = document.querySelector('[data-testid="veh-land-seat"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const hits = [];
    for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85, 0.05, 0.95]) for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) {
      const x = r.x + r.width * fx, y = r.y + r.height * fy;
      if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) continue;
      const top = document.elementFromPoint(x, y);
      hits.push({ fx, fy, top: top ? (top.getAttribute('data-testid') || top.tagName) : null, self: top === el || el.contains(top) });
    }
    return hits;
  })()`));
  // THE CONTROL: the button's own DOM click — does the verb itself land her?
  diag("dom click fired", await ev(`(() => { const el = document.querySelector('[data-testid="veh-land-seat"]'); if (!el) return false; el.click(); return true; })()`));
  const lt0 = Date.now();
  let landed = null;
  while (Date.now() - lt0 < 20000 && !landed) {
    const s = await seat();
    if (s?.ship && (s.ship.mode === "landing" || s.ship.mode === "parked")) landed = s.ship;
    await sleep(600);
  }
  diag("after the DOM click", landed ?? (await seat())?.ship);
  await errorSweep();
} catch (e) {
  if (e instanceof MemAbort) {
    memAborted = true;
    console.log(`[ship] MEMORY ABORT: ${e.message}`);
  } else {
    console.log(`[ship] ABORTED: ${e?.stack ?? String(e)}`);
  }
} finally {
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n[ship] group ${GROUP}: ${results.length - failed}/${results.length} checks passed`);
  for (const r of results.filter((r) => !r.ok)) console.log(`[ship] FAILED: ${r.name} — ${r.detail}`);
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(memAborted ? 2 : failed ? 1 : 0);
}
