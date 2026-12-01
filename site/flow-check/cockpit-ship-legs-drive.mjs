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
  if (GROUP === "B") {
    // ========================================================================
    // GROUP B — THE SEAT ON ITS REAL CONTROLS (no crew posted)
    // ========================================================================
    await bootToShipRoom();
    await getInShip("group B");
    const dashUp = await waitFor(() => present('[data-testid="cockpit-dash"]'), 20000, "ship dash");
    check("ship seat: the cockpit dash stands in the seat", !!dashUp);
    // The painted furniture (jet stick / throttle / snapback / FIRE)
    // renders only on the Lab-skin dash — a standing deliberate
    // non-coverage for race paintings (Job 1), NOTEd on the legacy
    // plate exactly as the buggy seat is NOTEd in the walk drive.
    if (await present('[data-testid="cockpit-skin"]')) {
      check("ship seat: jet stick stands", await present('[data-testid="cockpit-jet-stick"]'));
      check("ship seat: throttle stands (painted)", await present('[data-testid="cockpit-throttle"]'));
      check("ship seat: snapback switch stands", await present('[data-testid="cockpit-snapback"]'));
      check("ship seat: FIRE stands (painted)", await present('[data-testid="cockpit-ship-fire"]'));
    } else {
      note("ship seat: painted jet-stick/throttle/snapback/FIRE furniture", "stands only on the Lab-skin dash; a Grays seat wears the legacy plate (named non-coverage, Job 1) — the legs below prove the plate's REAL controls: the ground-fire pad and the veh-throttle slider");
    }
    await sleep(600);
    await shot("seat-dash");
    await memGuard("after GET IN");

    // THE DOOR-CENTER PROOFS — the real controls answer at center.
    const fireHit = await hitTest('[data-testid="ground-fire"]');
    check("ship seat: the REAL FIRE pad's center answers to the pad itself", !!fireHit?.found && fireHit.hitIsSelf, JSON.stringify(fireHit));
    const thrHit = await hitTest('[data-testid="veh-throttle"]');
    check("ship seat: the REAL THROTTLE slider's center answers to the slider itself", !!thrHit?.found && thrHit.hitIsSelf, JSON.stringify(thrHit));

    // AUTOPILOT — what the button does today (report only). Tapped
    // parked, before any fight, so the fewest targets exist; if she
    // starts moving under it, the second tap hands her back at once.
    const apBtn0 = await textOf('[data-testid="veh-autopilot"]');
    const apSeat0 = await seat();
    await tapTestId("veh-autopilot");
    let apMoved = null;
    for (let i = 0; i < 5 && !apMoved; i++) {
      await sleep(400);
      const s = await seat();
      if (s?.ship && (s.ship.speed > 0.5 || s.ship.altitudeM > (apSeat0?.ship?.altitudeM ?? 0) + 0.5)) apMoved = s.ship;
    }
    const apNote = (await textOf('[data-testid="veh-jump-note"]')) ?? (await textOf('[data-testid="veh-note"]'));
    const apBtn1 = await textOf('[data-testid="veh-autopilot"]');
    if (apMoved) {
      await tapTestId("veh-autopilot");
      await sleep(600);
      note("autopilot: tapped in the seat (parked, no fight)", `she STARTED MOVING under it (speed=${apMoved.speed} alt=${apMoved.altitudeM}) — second tap handed her back. note=${JSON.stringify(apNote)} button ${JSON.stringify(apBtn0)} → ${JSON.stringify(apBtn1)}`);
    } else {
      note("autopilot: tapped in the seat (parked, no fight)", `no movement inside 2 s. note=${JSON.stringify(apNote)} button ${JSON.stringify(apBtn0)} → ${JSON.stringify(apBtn1)}`);
    }
    await memGuard("after the autopilot tap");

    // THE FIGHT, CALLED FROM THE SEAT (the pad's idle press is its door in)
    // THE THROTTLE DRAG ON A PROVEN POINT (shared by the FIRE
    // reposition and graded by the throttle leg below): scan the
    // track for a point elementFromPoint answers with the input
    // itself, drag from there to the wanted fraction.
    const dragSliderTo = async (frac) => {
      const t = await ev(`(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); if (!el) return null; const r = el.getBoundingClientRect(); let start = null; for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9]) { const x = r.x + r.width * fx, y = r.y + r.height / 2; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) { start = { x }; break; } } return { x: r.x, y: r.y + r.height / 2, w: r.width, start }; })()`);
      if (!t?.start) return false;
      const x0 = t.start.x;
      const x1 = t.x + t.w * frac;
      await mouseDown(x0, t.y);
      for (let i = 1; i <= 12; i++) { await mouseMove(x0 + ((x1 - x0) * i) / 12, t.y); await sleep(40); }
      await mouseUp(x1, t.y);
      await sleep(400);
      return true;
    };
    // BRING HER DOWN, VERIFIED (Dec 1 2026): the land door tapped at
    // a point elementFromPoint proves is the button itself, the
    // commitment watched on the probe (mode "landing"), retried if
    // a tap does not take — B8's land leg tapped the centre blind
    // and she flew on for the whole 40 s wait, unjudged.
    const landHer = async () => {
      // A window the player left open floats over the stack like
      // any window — the Autopilot refusal opens Navigation on the
      // spot (this run's own NOTE leg), and B12's scans found its
      // coordinate rows lying across the land door. Close it
      // first, as he would, then take the door.
      if (await present('[data-testid="ground-nav-window"]')) {
        await tapTestId("ground-nav-window-close");
        await sleep(300);
      }
      const btn = (await present('[data-testid="veh-land-seat"]')) ? "veh-land-seat" : (await present('[data-testid="veh-land"]')) ? "veh-land" : null;
      if (!btn) return null;
      for (let tap = 1; tap <= 3; tap++) {
        const pt = await tapReachable(`[data-testid="${btn}"]`);
        console.log(`[ship] landHer: tap ${tap} on ${btn} at ${JSON.stringify(pt)}`);
        if (!pt) {
          // NAME THE COVER (diag6 pattern): the button's rect and
          // what elementFromPoint finds across its grid, at the
          // failing moment — B11 read null in states diag6 could
          // not reproduce, so the failing moment names itself.
          const scan = await ev(`(() => { const el = document.querySelector('[data-testid="${btn}"]'); if (!el) return { found: false }; const r = el.getBoundingClientRect(); const hits = []; for (const fx of [0.1, 0.25, 0.5, 0.75, 0.9]) for (const fy of [0.25, 0.5, 0.75]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const top = document.elementFromPoint(x, y); hits.push({ fx, fy, top: top ? (top.getAttribute('data-testid') || top.tagName) : null, self: top === el || el.contains(top) }); } return { rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, hits }; })()`);
          console.log(`[ship] landHer: no reachable point — scan=${JSON.stringify(scan)}`);
          await tapTestId(btn);
        }
        const t0 = Date.now();
        let sawLanding = false;
        while (Date.now() - t0 < 20000) {
          const s = await seat();
          if (s?.ship?.mode === "landing") sawLanding = true;
          if (s?.ship && s.ship.mode === "parked") return s.ship;
          await sleep(700);
        }
        console.log(`[ship] landHer: tap ${tap} settled nothing — landing seen=${sawLanding}, ship=${JSON.stringify((await seat())?.ship ?? null)}`);
      }
      const s = await seat();
      return s?.ship && s.ship.mode === "parked" ? s.ship : null;
    };
    // STEP OUT, RETRIED (Dec 1 2026): a single tap on veh-jump-out
    // is occasionally lost outright (B15's mid-run failure; diag7
    // part 2 and diag8/9 took it on tap 1, diag10-run2's cleanup
    // needed tap 2) — the verb itself is unconditional in code, so
    // the legs carry landHer's own pattern: tap at a proven point,
    // watch the probe, tap again. Three taps or the leg fails.
    const stepOutChecked = async (label) => {
      for (let tap = 1; tap <= 3; tap++) {
        const pt = await tapReachable('[data-testid="veh-jump-out"]');
        console.log(`[ship] stepOut (${label}): tap ${tap} at ${JSON.stringify(pt)}`);
        if (!pt) await tapTestId("veh-jump-out");
        const t0 = Date.now();
        while (Date.now() - t0 < 7000) {
          const s = await seat();
          if (s && s.mode === "foot") return s;
          await sleep(500);
        }
      }
      const s = await seat();
      return s && s.mode === "foot" ? s : null;
    };
    // THROTTLE — drag the REAL slider up; she must answer. The drag
    // starts at a point of the track that answers elementFromPoint
    // with the input itself (diag-run1: the radar tapfield laps the
    // track's right end, and a designation's spoke wheel stands
    // over the seat stack — a drag begun under either is a drag on
    // the cover, and the lever never hears it; group B's drags in
    // runs B3/B4 died exactly there). The wheel is closed first and
    // the start point is PROVEN, not assumed.
    if (await present('[data-testid="spoke-wheel"]')) { await tapTestId("spoke-close"); await sleep(300); }
    const thr = await ev(`(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); if (!el) return null; const r = el.getBoundingClientRect(); let start = null; for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9]) { const x = r.x + r.width * fx, y = r.y + r.height / 2; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) { start = { x, fx }; break; } } return { x: r.x, y: r.y + r.height / 2, w: r.width, value: Number(el.value), start }; })()`);
    check("ship seat: the REAL THROTTLE slider stands for the drag", !!thr, JSON.stringify(thr));
    check("ship seat: a point of the throttle track answers to the slider itself (no cover)", !!thr?.start,
      thr?.start ? `start at ${Math.round(thr.start.fx * 100)}% of the track` : "the slider is covered at every probed point");
    const alt0 = (await seat())?.ship?.altitudeM ?? 0;
    // THE DRAG, VERIFIED (Dec 1 2026): B17's drag travelled
    // short under load and set 54 — a probe loss, not a stiff
    // lever (B16's identical drag set 91). Drag from a proven
    // point, READ the lever, and drag again if it fell short.
    const dragThrottleUp = async () => {
      const t = await ev(`(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); if (!el) return null; const r = el.getBoundingClientRect(); let start = null; for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9]) { const x = r.x + r.width * fx, y = r.y + r.height / 2; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) { start = { x }; break; } } return { x: r.x, y: r.y + r.height / 2, w: r.width, start }; })()`);
      if (!t?.start) return false;
      const x0 = t.start.x;
      const x1 = t.x + t.w * 0.92;
      await mouseDown(x0, t.y);
      for (let i = 1; i <= 12; i++) { await mouseMove(x0 + ((x1 - x0) * i) / 12, t.y); await sleep(40); }
      await mouseUp(x1, t.y);
      await sleep(400);
      return true;
    };
    if (thr?.start) await dragThrottleUp();
    let thrVal = await ev(`document.querySelector('[data-testid="veh-throttle"]')?.value ?? null`);
    if (thrVal !== null && Number(thrVal) <= 60) {
      console.log(`[ship] throttle drag read ${thrVal} — short travel; dragging again from a fresh proven point`);
      await dragThrottleUp();
      thrVal = await ev(`document.querySelector('[data-testid="veh-throttle"]')?.value ?? null`);
    }
    const thrLabel = await ev(`(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); const lab = el?.closest('label'); return lab ? lab.textContent.replace(/\\s+/g, ' ').trim() : null; })()`);
    check("ship seat: the drag sets the throttle (the lever's own read)", thrVal !== null && Number(thrVal) > 60, `value=${thrVal} label=${JSON.stringify(thrLabel)}`);
    // she answers: a takeoff roll first (speed), then the pulled
    // stick (S, the jet's nose-up key) lifts her.
    let rollSeen = null;
    const rt0 = Date.now();
    while (Date.now() - rt0 < 12000 && !rollSeen) {
      const s = await seat();
      if (s?.ship && (s.ship.speed > 0.5 || s.ship.altitudeM > alt0 + 0.5)) rollSeen = s.ship;
      await sleep(500);
    }
    check("ship seat: under the dragged throttle she MOVES (probe speed/altitude answers)", !!rollSeen, rollSeen ? `speed=${rollSeen.speed} alt=${rollSeen.altitudeM}` : "no movement inside 12 s");
    let flightSeen = rollSeen && rollSeen.altitudeM > alt0 + 0.5 ? rollSeen : null;
    if (rollSeen && !flightSeen) {
      // THE PULL IS THE STICK'S (Dec 1 2026): liftoff is a jet's —
      // speed ≥ 12 m/s with the nose up past 0.14 rad. The knob pull
      // is the seat's own stick path (run B2's KeyS hold never
      // pitched her: the key handler stands down while the dragged
      // slider holds focus — the focus guard now names levers as
      // non-typing, and the knob needs no keys at all). Pull and
      // HOLD while she rolls; the nose comes up under the hand.
      const knob = await rectOf('[data-testid="ground-stick-knob"]');
      if (knob) {
        await mouseDown(knob.x, knob.y);
        for (let i = 1; i <= 6; i++) { await mouseMove(knob.x, knob.y + (52 * i) / 6); await sleep(40); }
        const ft0 = Date.now();
        while (Date.now() - ft0 < 12000 && !flightSeen) {
          const s = await seat();
          if (s?.ship && s.ship.altitudeM > alt0 + 0.5) flightSeen = { ...s.ship, via: "knob pull" };
          await sleep(400);
        }
        await mouseMove(knob.x, knob.y);
        await mouseUp(knob.x, knob.y);
      }
    }
    if (rollSeen && !flightSeen) {
      // Fallback: the nose-up key, with focus handed back to the
      // ground first (a plain tap on open sky — the slider's focus
      // is the silence this fallback exists to defeat).
      await libTap(page, 195, 160);
      await sleep(300);
      await key("keyDown", "KeyS", "s", 83);
      const ft0 = Date.now();
      while (Date.now() - ft0 < 12000 && !flightSeen) {
        const s = await seat();
        if (s?.ship && s.ship.altitudeM > alt0 + 0.5) flightSeen = { ...s.ship, via: "KeyS pull" };
        await sleep(500);
      }
      await key("keyUp", "KeyS", "s", 83);
    }
    check("ship seat: the pulled stick lifts her (probe altitude answers)", !!flightSeen, flightSeen ? `alt=${flightSeen.altitudeM} speed=${flightSeen.speed} mode=${flightSeen.mode} via ${flightSeen.via ?? "the roll"}` : `alt stayed ${alt0}`);
    await shot("in-flight");
    await memGuard("after the throttle/flight legs");

    // THE STICK — the knob drag must move pitch or bank.
    const before = (await seat())?.ship;
    const knob = await rectOf('[data-testid="ground-stick-knob"]');
    let stickMoved = null;
    if (knob && before) {
      await mouseDown(knob.x, knob.y);
      await mouseMove(knob.x, knob.y + 45);
      await sleep(1300);
      const mid = (await seat())?.ship;
      await mouseMove(knob.x, knob.y);
      await mouseUp(knob.x, knob.y);
      if (mid && (Math.abs((mid.pitch ?? 0) - (before.pitch ?? 0)) > 0.02 || Math.abs((mid.bank ?? 0) - (before.bank ?? 0)) > 0.02)) stickMoved = mid;
    }
    check("ship seat: the stick answers (pitch/bank moves under the knob drag)", !!stickMoved,
      stickMoved ? `pitch ${before?.pitch}→${stickMoved.pitch} bank ${before?.bank}→${stickMoved.bank} (${flightSeen ? "in flight" : "on the ground"})` : `knob=${JSON.stringify(knob)} pitch ${before?.pitch} bank ${before?.bank}`);


    // BRING HER DOWN + STEP OUT
    if (flightSeen) {
      const landBtn = (await present('[data-testid="veh-land-seat"]')) ? "veh-land-seat" : (await present('[data-testid="veh-land"]')) ? "veh-land" : null;
      check("ship seat: 'Bring her down' stands in the seat", !!landBtn, landBtn ?? "");
      const landedShip = landBtn ? await landHer() : null;
      check("ship: 'Bring her down' lands her (parked, altitude back)", !!landedShip && landedShip.altitudeM <= alt0 + 0.6, `alt=${landedShip?.altitudeM} mode=${landedShip?.mode}`);
    } else {
      note("ship: 'Bring her down'", "not walked — she never lifted in this run, so there was nothing to bring down");
      // SETTLE ANYWAY: if she is still in flying mode at ground
      // level (a roll that never lifted), the landing verb parks
      // her so the step-out below is judged at a parked ship, not
      // refused by a rolling one (run B2's step-out cascade).
      const sNow = await seat();
      if (sNow?.ship && (sNow.ship.mode === "flying" || sNow.ship.mode === "landing")) {
        const landBtn = (await present('[data-testid="veh-land-seat"]')) ? "veh-land-seat" : (await present('[data-testid="veh-land"]')) ? "veh-land" : null;
        if (landBtn) await landHer();
      }
    }
    const stepOutStands = await present('[data-testid="veh-jump-out"]');
    check("ship seat: Step out stands in the seat stack", !!stepOutStands);
    const onFoot = stepOutStands ? await stepOutChecked("after the flight legs") : null;
    check("ship: stepping out leaves him at her side on foot", !!onFoot, `mode=${onFoot?.mode}`);
    await shot("stepped-out");

    // RE-BOARD (the flight legs parked her): step back in at her
    // side — the walk-up BOARD door is the ground's own GET IN.
    const boardPt = await tapReachable('[data-testid="ground-vehicle-board"]');
    check("ship: the walk-up BOARD door answers at her side (re-board)", !!boardPt, boardPt ? `tapped at ${boardPt.x},${boardPt.y}` : "no reachable point on the board door");
    const reseated = boardPt ? await waitFor(async () => { const s = await seat(); return s && s.mode === "ship" ? s : null; }, 20000, "re-seated in the ship") : null;
    check("ship: re-boarded after the flight legs", !!reseated, JSON.stringify(reseated?.mode));

    await fieldFight("group B");
    await shot("fight-fielded");

    // AIM BY THE LOCK (Dec 1 2026): the seat's fire step only shoots
    // at a locked or crosshair-aimed member. A drive has no steering
    // wheel for the crosshair (a mouse look-drag at screen centre
    // never turned the seat's look — run B2's calibration read
    // exactly 0 on both axes, and the point stands under a ground
    // panel besides), so the aim is the commander's own designation
    // key: Tab walks the living enemy onto the designation
    // (kbCycleTarget, seated + fighting) and the frame's lock judge
    // seeds vehLock off it — WHEN SIGHT ALLOWS. The diag runs
    // (7-10) mapped the gate completely: from the camp's stand
    // the ship's own structures screen every lane; from the AIR
    // the lock stands repeatably as the patrol advances into an
    // open lane; a dug-in patrol is answered by repositioning
    // laterally. The trial below flies exactly that shape and
    // judges the locked man's hp against the seat's own shot
    // counter — the full account stands in CHECKPOINT.md.
    const aimSurface = await ev(`(() => { const t = document.elementFromPoint(195, 300); if (!t) return null; return { tag: t.tagName, testid: t.getAttribute('data-testid'), panel: !!t.closest('[data-ground-panel]'), form: !!t.closest('input, textarea, select') }; })()`);
    console.log(`[ship] look-drag surface at (195,300) for the record: ${JSON.stringify(aimSurface)}`);

    // FIRE — hold the REAL pad on a STANDING LOCK.
    const fr = await rectOf('[data-testid="ground-fire"]');
    check("ship seat: the REAL FIRE pad stands for the hold", !!fr);
    await shot("firing");
    const designate = async () => {
      await key("keyDown", "Tab", "Tab", 9);
      await key("keyUp", "Tab", "Tab", 9);
      await sleep(600);
      // A designation raises the target wheel over the seat stack;
      // close it so the pad answers the hold (the designation and
      // the lock stand independent of the wheel).
      if (await present('[data-testid="spoke-wheel"]')) { await tapTestId("spoke-close"); await sleep(300); }
    };
    await designate();
    let aim = null;
    for (let i = 0; i < 25 && !aim?.designation?.memberId; i++) { await sleep(400); aim = await ground("aim()"); }
    check("ship seat: Tab designates a living member (kbCycleTarget)", !!aim?.designation?.memberId, JSON.stringify(aim?.designation ?? null));
    // THE LOCK WAIT — DESIGNATION DISCIPLINE (Dec 1 2026, the
    // diag runs' lesson): the lock forms on the DESIGNATED man
    // when HIS lane clears. Blind Tab-cycling walks past the man
    // whose lane is open (diag10-run2: chorus-4 read all-clear
    // at 137 m and no lock formed — the designation never rested
    // on him). So: read the designee's own sight line; while it
    // reads all-clear, HOLD the designation and let the judge
    // work; only when the designee stays blocked ~8 s, Tab on.
    // The sight line is logged every 15 s — the screen's name
    // is the evidence.
    const waitForLock = async (capMs) => {
      const t0 = Date.now();
      let lastSight = 0;
      let blockedSince = null;
      let cur = await ground("aim()");
      while (Date.now() - t0 < capMs && !cur?.lock) {
        await sleep(1000);
        cur = await ground("aim()");
        if (cur?.lock) break;
        const fNow = await fight();
        if (!fNow || fNow.phase !== "fighting") break;
        // A DEAD designee's lane reads clear forever and the
        // judge never seeds a lock on a corpse (B18: the stall
        // held on chorus-3 long after the ground fight killed
        // him). Tab off a corpse at once.
        const designee = (fNow.members ?? []).find((mm) => mm.id === cur?.designation?.memberId);
        if (designee && designee.state === "dead") { blockedSince = null; await designate(); continue; }
        const s = await ground("sight()");
        const clear = !!s && s.boxesClear && s.terrainClear && s.shooterBoxesClear;
        if (Date.now() - lastSight > 15000) {
          lastSight = Date.now();
          const sh = (await seat())?.ship;
          console.log(`[ship] lock wait ${Math.round((Date.now() - t0) / 1000)} s — sight=${JSON.stringify(s)} alt=${sh?.altitudeM} speed=${sh?.speed}`);
        }
        if (clear) { blockedSince = null; continue; }
        if (blockedSince === null) blockedSince = Date.now();
        if (Date.now() - blockedSince > 8000) { blockedSince = null; await designate(); }
      }
      return cur?.lock ? cur : null;
    };
    // THE FIRE TRIAL FROM THE AIR (Dec 1 2026 — the diag shape,
    // proven across diag7-diag10): the re-boarded seat is flying
    // at ground level inside the camp's own screen (the bunker
    // gb-bk-bh-home-4, the command structure gq-command, and the
    // terrain itself — B7/B8/B11/B13 + every diag sight ledger).
    // She climbs out on the seat's own road, brakes to a near-
    // hover, and takes the lock from altitude, where her eye at
    // alt + 1.5 m clears the boxes (the lock stood from the air
    // in four straight diag runs: chorus-0 at 142-190 m). If the
    // patrol digs in behind the screens (diag10-run2: 330 s, no
    // lane), she REPOSITIONS LATERALLY — the screening is
    // positional, and a flank changes every angle.
    const memberOf = async (id) => ((await fight())?.members ?? []).find((m) => m.id === id) ?? null;
    const climbToHover = async () => {
      const altR = (await seat())?.ship?.altitudeM ?? 0;
      if (!(await dragSliderTo(0.4))) return null;
      const knobR = await rectOf('[data-testid="ground-stick-knob"]');
      let lifted = null;
      if (knobR) {
        await mouseDown(knobR.x, knobR.y);
        for (let i = 1; i <= 6; i++) { await mouseMove(knobR.x, knobR.y + (52 * i) / 6); await sleep(40); }
        const lt0 = Date.now();
        while (Date.now() - lt0 < 14000 && !lifted) {
          const s = await seat();
          if (s?.ship && s.ship.altitudeM > altR + 8) lifted = s.ship;
          await sleep(400);
        }
        await mouseMove(knobR.x, knobR.y);
        await mouseUp(knobR.x, knobR.y);
      }
      if (!lifted) return null;
      await sleep(2500); // the run-out: clear of the camp's boxes
      await dragSliderTo(0.05); // brake to the drift — the fans hold her up
      // The settle is hers to finish: speed bleeds off over
      // seconds (B16 read 19.46 at a flat 1.5 s; diag8's brake
      // read ~7 after its longer run-out). Poll to < 8, cap 12 s.
      const st0 = Date.now();
      let settled = null;
      while (Date.now() - st0 < 12000) {
        const s = (await seat())?.ship;
        if (s && s.speed < 8) { settled = s; break; }
        await sleep(600);
      }
      return settled ?? (await seat())?.ship ?? null;
    };
    const hover = await climbToHover();
    check("ship: she settles to a near-hover for the FIRE trial (the diag shape)",
      !!hover && hover.speed < 8 && hover.altitudeM >= 5,
      hover ? `speed=${hover.speed} alt=${hover.altitudeM} mode=${hover.mode}` : "the climb never lifted her");
    console.log(`[ship] FIRE: hover at ${JSON.stringify(hover)}`);
    let lockAim = aim?.lock ? aim : await waitForLock(120000);
    let repositioned = false;
    if (!lockAim) {
      // THE LATERAL REPOSITION: turn ~70° off the camp bearing,
      // a short run to the flank, brake, and take the lock from
      // the new angle (diag10-run2's dug-in patrol is the case).
      console.log("[ship] FIRE: no lock from the hover inside 120 s — repositioning laterally");
      const s0 = (await seat())?.ship;
      const knobT = await rectOf('[data-testid="ground-stick-knob"]');
      if (s0 && knobT) {
        const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
        const h0 = s0.heading;
        await mouseDown(knobT.x, knobT.y);
        await mouseMove(knobT.x + 45, knobT.y);
        const tt0 = Date.now();
        let turned = 0;
        while (Date.now() - tt0 < 12000) {
          await sleep(400);
          const s2 = (await seat())?.ship;
          if (!s2) break;
          turned = Math.abs(wrap(s2.heading - h0));
          if (turned > 1.2) break;
        }
        await mouseMove(knobT.x, knobT.y);
        await mouseUp(knobT.x, knobT.y);
        console.log(`[ship] FIRE: lateral turn moved her heading ${turned.toFixed(2)} rad`);
        await dragSliderTo(0.4);
        await sleep(4000);
        await dragSliderTo(0.05);
        await sleep(1500);
        repositioned = true;
        console.log(`[ship] FIRE: flank hover at ${JSON.stringify((await seat())?.ship ?? null)}`);
        await designate();
        aim = null;
        for (let i = 0; i < 25 && !aim?.designation?.memberId; i++) { await sleep(400); aim = await ground("aim()"); }
        lockAim = aim?.lock ? aim : await waitForLock(90000);
      }
    }
    const lockMember = lockAim?.lock ? await memberOf(lockAim.lock.targetId) : null;
    check("ship seat: the lock judge seeds vehLock off the designation (sight permitting)",
      !!lockAim?.lock,
      lockAim?.lock
        ? `lock on ${lockAim.lock.targetId} at ${lockMember?.dist ?? "?"} m${repositioned ? " (after the lateral reposition)" : ""}`
        : `no lock — designation=${JSON.stringify(aim?.designation ?? null)}, members=${JSON.stringify(((await fight())?.members ?? []).map((m) => `${m.id}:d=${m.dist}:${m.state}`))}, repositioned=${repositioned}`);
    // THE CLOSE-IN (Dec 1 2026, B16's lesson): the lock judge
    // allows the lock at any sighted range (B16: chorus-3 at
    // 614.7 m over open country), but the gun does not reach
    // that far — B16's hold counted shots=0 at 614.7 m while
    // diag9 paid at 141.9 m. So once the lock stands beyond
    // ~135 m, she FLIES THE LOCK IN: turn onto the locked
    // man's bearing, run at him under the standing lock, and
    // brake inside reach. If cover breaks the lock on the
    // way, the discipline wait re-takes it from the new
    // ground and the close-in resumes — the player's own loop.
    const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const turnOnto = async (bearing) => {
      const knobT = await rectOf('[data-testid="ground-stick-knob"]');
      const sT = (await seat())?.ship;
      if (!knobT || !sT) return false;
      const err0 = wrapA(bearing - sT.heading);
      if (Math.abs(err0) < 0.2) return true;
      const dir = err0 >= 0 ? 1 : -1;
      await mouseDown(knobT.x, knobT.y);
      await mouseMove(knobT.x + dir * 45, knobT.y);
      const tt0 = Date.now();
      let err = err0;
      while (Date.now() - tt0 < 12000 && Math.abs(err) > 0.2) {
        await sleep(400);
        const s2 = (await seat())?.ship;
        if (!s2) break;
        err = wrapA(bearing - s2.heading);
        if (Math.sign(err) !== dir && Math.abs(err0) > 0.3) break; // swung through
      }
      await mouseMove(knobT.x, knobT.y);
      await mouseUp(knobT.x, knobT.y);
      return Math.abs(err) <= 0.35;
    };
    let shotTarget = lockAim?.lock?.targetId ?? null;
    let shotDist = lockMember?.dist ?? null;
    if (fr && lockAim?.lock && (lockMember?.dist ?? 0) > 135) {
      console.log(`[ship] FIRE: the lock stands at ${lockMember.dist} m — beyond the gun's reach; flying to the fight, lock or no lock`);
      // CLOSE-IN v3 (Dec 1 2026): movement never needed the
      // lock — only the shot does. v1 ran under the lock, lost
      // it to terrain mid-run, then waited unstopped while the
      // geometry ran away (B17). v2 braked on the loss but
      // could then only WAIT at range — and at ~640 m no lane
      // ever opened, so it never moved again (B18). v3 flies
      // the DESIGNATED man's bearing in short bursts, reading
      // his true position from the fight record each burst
      // (a standing lock rides along; a broken one is simply
      // re-taken at the end); she brakes inside 135 m, the
      // discipline wait takes the lock from the close hover,
      // and then she shoots. If the chased man falls on the
      // way in, the chase takes the nearest living member.
      const chaseT0 = Date.now();
      let closed = null;
      let chaseId = aim?.designation?.memberId ?? lockAim.lock.targetId;
      while (Date.now() - chaseT0 < 180000 && !closed) {
        const fNow = await fight();
        if (!fNow || fNow.phase !== "fighting") break;
        let m = (fNow.members ?? []).find((mm) => mm.id === chaseId && mm.state !== "dead") ?? null;
        if (!m) {
          const living = (fNow.members ?? []).filter((mm) => mm.state !== "dead");
          if (!living.length) break;
          const s0 = (await seat())?.ship;
          m = living.reduce((a, b) => (Math.hypot(b.x - (s0?.x ?? 0), b.z - (s0?.z ?? 0)) < Math.hypot(a.x - (s0?.x ?? 0), a.z - (s0?.z ?? 0)) ? b : a), living[0]);
          chaseId = m.id;
          console.log(`[ship] FIRE close-in: the chase takes ${chaseId} (the designated man is down or gone)`);
        }
        shotTarget = m.id;
        shotDist = m.dist;
        if (m.dist <= 135) { closed = { targetId: m.id, dist: m.dist }; break; }
        const s = (await seat())?.ship;
        if (!s) break;
        await turnOnto(Math.atan2(m.x - s.x, m.z - s.z));
        await dragSliderTo(0.5);
        await sleep(2500);
      }
      if (closed) {
        await dragSliderTo(0.05);
        await sleep(1200);
        console.log(`[ship] FIRE: closed to ${closed.dist} m of ${closed.targetId} — taking the lock from the close hover`);
        let cur = await ground("aim()");
        if (cur?.lock?.targetId !== closed.targetId) {
          for (let i = 0; i < 6 && (await ground("aim()"))?.designation?.memberId !== closed.targetId; i++) await designate();
          cur = await waitForLock(45000);
        }
        if (cur?.lock) {
          shotTarget = cur.lock.targetId;
          const mm = await memberOf(shotTarget);
          if (mm) shotDist = mm.dist;
          console.log(`[ship] FIRE: the lock stands for the shot — ${shotTarget} at ${shotDist} m`);
        } else closed = null;
      }
      check("ship: the close-in brings the locked man inside the gun's reach (≤135 m)", !!closed,
        closed ? `${closed.targetId} at ${closed.dist} m, the lock re-taken from the close hover` : `still at ${shotDist} m (the cap or the fight's end stopped it)`);
    }
    // THE SHOT — attribution by the seat's OWN counter
    // (ground().shotsFired rises only when the vehicle branch
    // pulls the trigger; his squads' fire never touches it), so
    // a payment is the locked man's hp falling WHILE the counter
    // moves. Two ways in, both the player's own: the held pad
    // (diag9 paid on a hold at 141.9 m), then — if the hold is
    // silent — the pad's double-tap AUTO-FIRE latch (the pad's
    // own law: with autoFire on, wantFire reads the latch, not
    // the held trigger).
    let firePaid = null;
    let fireHow = null;
    if (fr && shotTarget) {
      const targetId = shotTarget;
      const shots0 = (await ground("shotsFired()")) ?? 0;
      const hp0 = (await memberOf(targetId))?.hp01 ?? 1;
      await mouseDown(fr.x, fr.y);
      let holdShots = 0;
      const ht0 = Date.now();
      while (Date.now() - ht0 < 8000 && holdShots === 0) {
        await sleep(1000);
        holdShots = ((await ground("shotsFired()")) ?? 0) - shots0;
      }
      await mouseUp(fr.x, fr.y);
      await sleep(600);
      const hpHold = (await memberOf(targetId))?.hp01 ?? 0;
      console.log(`[ship] FIRE hold on ${targetId}: shots=${holdShots}, hp ${hp0.toFixed(3)}→${hpHold.toFixed(3)}`);
      if (holdShots > 0 && hpHold < hp0 - 0.001) { firePaid = { targetId, hpBefore: hp0, hpAfter: hpHold, shots: holdShots }; fireHow = "the held pad"; }
      if (!firePaid) {
        const tapPad = async () => { await mouseDown(fr.x, fr.y); await sleep(60); await mouseUp(fr.x, fr.y); };
        const doubleTapPad = async () => { await tapPad(); await sleep(220); await tapPad(); };
        if (await ground("autoFire()")) await doubleTapPad(); // start from a known-off latch
        await doubleTapPad();
        await sleep(300);
        const latch = await ground("autoFire()");
        const latchNote = await textOf('[data-testid="veh-jump-note"]');
        console.log(`[ship] FIRE: double-tap set the auto-fire latch to ${latch} — pad note=${JSON.stringify(latchNote)}`);
        const shots1 = (await ground("shotsFired()")) ?? 0;
        const hp1 = (await memberOf(targetId))?.hp01 ?? hpHold;
        const lt0 = Date.now();
        while (Date.now() - lt0 < 12000 && !firePaid) {
          await sleep(1000);
          const sh = ((await ground("shotsFired()")) ?? 0) - shots1;
          const hpN = (await memberOf(targetId))?.hp01 ?? 0;
          if (sh > 0 && hpN < hp1 - 0.001) firePaid = { targetId, hpBefore: hp1, hpAfter: hpN, shots: sh };
        }
        if (firePaid) fireHow = "the auto-fire latch (double-tap)";
        if (await ground("autoFire()")) await doubleTapPad(); // unlatch before landing
      }
    }
    check("ship seat: FIRE on the lock, NO crew posted, actually shoots (the locked member pays)",
      !!firePaid,
      firePaid ? `${fireHow}: ${firePaid.targetId} hp ${firePaid.hpBefore.toFixed(2)}→${firePaid.hpAfter.toFixed(2)} on ${firePaid.shots} counted shot(s)` : `no payment — target ${shotTarget} at ${shotDist} m; the FIRE lines above carry the counters and the lock state`);
    await memGuard("after FIRE");

    // FINAL STEP-OUT — the FIRE sortie ends on foot at her side
    // (the airborne trial settles her first).
    if ((await seat())?.ship?.mode === "flying" || (await seat())?.ship?.mode === "landing") await landHer();
    const outBtn = (await present('[data-testid="veh-jump-out"]')) ? "veh-jump-out" : null;
    check("ship seat: Step out stands after the FIRE sortie", !!outBtn, outBtn ?? "");
    const onFoot2 = outBtn ? await stepOutChecked("after the FIRE sortie") : null;
    check("ship: stepping out after the FIRE sortie leaves him at her side on foot", !!onFoot2, `mode=${onFoot2?.mode}`);
    await errorSweep();
  } else {
    // ========================================================================
    // GROUP C — THE SERVE CHAIN ON GLASS
    // ========================================================================
    await bootToShipRoom();
    const gunnerStation = STATIONS[1];
    const logisticsStation = STATIONS[3];
    const postedGunner = await appointShipStation(gunnerStation);
    const postedLogistics = await appointShipStation(logisticsStation);
    const fServe = await fits();
    check("serve: Gunner + Logistics posted IN THE ROOM stand in the fit record",
      !!postedGunner && fServe?.ship?.gunnerId === postedGunner && !!postedLogistics && fServe?.ship?.logisticsId === postedLogistics,
      `gunner=${postedGunner} logistics=${postedLogistics}`);
    await shot("serve-posts-posted");
    await getInShip("group C");
    await fieldFight("group C");
    await memGuard("seated with the fight fielded");

    // THE HIT TESTS FIRST — covered vs off-stage vs clean, on record
    // BEFORE any tap is attempted.
    const rdHit = await hitTest('[data-testid="shipfc-rundown-open"]');
    const gnHit = await hitTest('[data-testid="shipfc-gunner-open"]');
    check("serve: the Rundown door's center answers to the door itself", !!rdHit?.found && rdHit.hitIsSelf, JSON.stringify(rdHit));
    check("serve: the Gunner door's center answers to the door itself", !!gnHit?.found && gnHit.hitIsSelf, JSON.stringify(gnHit));
    await shot("seat-stack");

    // THE RUNDOWN — rows + paint doors + the judge's answer.
    const rdPt = await tapReachable('[data-testid="shipfc-rundown-open"]');
    check("serve: the Rundown door is reachable by a player's tap", !!rdPt, rdPt ? `tapped at ${rdPt.x},${rdPt.y}` : `no on-stage point answers to the door — hit=${JSON.stringify(rdHit)}`);
    const rdUp = rdPt ? await waitFor(() => present('[data-testid="shipfc-rundown"]'), 15000, "rundown panel") : null;
    check("serve: the Logistics rundown panel stands", !!rdUp);
    if (rdUp) {
      await sleep(1200);
      const rowCount = await ev(`document.querySelectorAll('[data-testid^="shipfc-row-"]').length`);
      const paintCount = await ev(`document.querySelectorAll('[data-testid^="shipfc-paint-"]').length`);
      check("serve: the rundown lists the live contacts as rows", rowCount > 0, `rows=${rowCount}`);
      check("serve: every row carries its paint door", paintCount > 0, `paint doors=${paintCount}`);
      await shot("rundown-contacts");
      if (paintCount > 0) {
        const firstPaint = await ev(`document.querySelector('[data-testid^="shipfc-paint-"]')?.getAttribute('data-testid')`);
        await tapTestId(firstPaint);
        await sleep(1800);
        const judgeSpoke = (await bodyHas("paint cannot be laid from here")) || (await bodyHas("Target painted"));
        check("serve: tapping paint — the judge answers (paint is a server-judged record)", judgeSpoke,
          (await bodyHas("paint cannot be laid from here")) ? "no colony link in this harness: 'the paint cannot be laid from here'" : "painted");
        await shot("paint-judge-answers");
      }
      await tapTestId("shipfc-rundown-close").catch(() => {});
      await sleep(400);
    }

    // THE GUNNER PANEL, POSTED — the empty report must be gone
    // WITH THE PANEL STANDING (run 5's vacuous pass is not repeated).
    const gnPt = await tapReachable('[data-testid="shipfc-gunner-open"]');
    check("serve: the Gunner door is reachable by a player's tap", !!gnPt, gnPt ? `tapped at ${gnPt.x},${gnPt.y}` : `no on-stage point answers to the door — hit=${JSON.stringify(gnHit)}`);
    const gnUp = gnPt ? await waitFor(() => present('[data-testid="shipfc-gunner"]'), 15000, "gunner panel (posted)") : null;
    check("serve: the Gunner panel stands (posted)", !!gnUp);
    if (gnUp) {
      await sleep(800);
      check("serve: with the room's gunner posted, the panel's empty-post report is GONE",
        !(await present('[data-testid="shipfc-gunner-post-empty"]')));
      await shot("gunner-panel-posted");
      await tapTestId("shipfc-gunner-close").catch(() => {});
      await sleep(400);
    }
    await memGuard("after the posted panels");

    // STAND THE GUNNER DOWN IN THE ROOM — the panel must then speak
    // the empty post in its own face.
    await tapTestId("veh-jump-out");
    await waitFor(async () => { const s = await seat(); return s && s.mode === "foot" ? s : null; }, 20000, "on foot (serve session end)");
    await tapGroundReturn();
    await tapHarnessTab("harness-tab-room-ship");
    await waitFor(() => present('[data-testid="ship-get-in"]'), 15000, "ship room (stand the gunner down)");
    await standDownShipStation(gunnerStation);
    const fEmpty = await fits();
    check("serve: the Gunner stood down in the room — the fit post is empty", fEmpty?.ship?.gunnerId == null, `gunner=${fEmpty?.ship?.gunnerId}`);
    await getInShip("group C, empty gunner");
    await fieldFight("group C, empty gunner");
    const gnHit2 = await hitTest('[data-testid="shipfc-gunner-open"]');
    note("serve: the Gunner door's hit test (empty-gunner session)", JSON.stringify(gnHit2));
    const gnPt2 = await tapReachable('[data-testid="shipfc-gunner-open"]');
    const gnUp2 = gnPt2 ? await waitFor(() => present('[data-testid="shipfc-gunner"]'), 15000, "gunner panel (empty)") : null;
    check("serve: the Gunner panel stands (empty post)", !!gnUp2);
    if (gnUp2) {
      await sleep(800);
      const emptyLine = await textOf('[data-testid="shipfc-gunner-post-empty"]');
      check("serve: the empty Gunner post reports plainly IN THE PANEL", !!emptyLine && emptyLine.includes("GUNNER POST IS EMPTY"), (emptyLine ?? "").slice(0, 70));
      await shot("gunner-panel-empty");
      await tapTestId("shipfc-gunner-close").catch(() => {});
    }
    await errorSweep();
  }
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
