// ============================================================================
// DIAG 7 (Dec 1 2026) — two questions B15 left open:
//
// PART 1 — THE FRESH-SEAT AIRBORNE FIRE TRIAL. B15's sortie died of
// ordering: the flight legs PARKED her, and from parked (a) the FIRE
// pad's idle press speaks shipGunRefusal ("She's not flying.") instead
// of fielding the fight — by the code's own design — and (b) throttle
// cannot lift a parked ship (B13's law). But boarding a powered ship
// LIFTS her (vehTakeShip → takeOff): the FRESH seat is already flying.
// So: GET IN → field the fight from the fresh seat → climb a little →
// designate → wait for the lock IN THE AIR → hold FIRE on the lock.
// If the lock stands from altitude and the member pays, FIRE is proven
// and the legs script's sortie simply has to run from the fresh seat
// (or re-board) — never from the post-flight park.
//
// PART 2 — THE STEP-OUT-AFTER-LANDING REPRODUCTION. B15's mid-run
// step-out (single tap on veh-jump-out, seconds after landHer read
// parked) never took him out, though the identical tap at the run's
// end worked. vehShipStepOut at parked is unconditional in code, so
// the tap either missed or was covered AT THAT MOMENT. This part
// lands her and taps with the hit test logged before/after — the
// failing moment names itself (the diag6 pattern).
//
// Run: cd site && bun flow-check/ship-diag7-drive.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4743";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9584";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/cockpit-wiring-2026-11-30/shots";
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "grays-world", WORLD_NAME: "The Grays Expanse", RACE_LOCK: "grays", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-cockpit-ship-b`;
const W = 390, H = 844;

const results = [];
let page = null;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[diag7] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
const rectOf = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
const present = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)})`);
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
  console.log(`[diag7] waitFor TIMEOUT: ${label}`);
  return null;
}
const tapTestId = async (id) => {
  const r = await rectOf(`[data-testid="${id}"]`);
  if (!r) return false;
  await libTap(page, r.x, r.y);
  return true;
};
let mouseHeld = false;
const mouseDown = (x, y) => { mouseHeld = true; return page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1, buttons: 1 }); };
const mouseUp = (x, y) => { mouseHeld = false; return page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1, buttons: 0 }); };
const mouseMove = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, ...(mouseHeld ? { button: "left", buttons: 1 } : {}) });
const key = (type, code, k, vk) => page.send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
const hitTest = (sel) => ev(`(() => {
  const el = document.querySelector(${JSON.stringify(sel)});
  if (!el) return { found: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const inViewport = cx >= 0 && cx < innerWidth && cy >= 0 && cy < innerHeight;
  let hit = null, hitIsSelf = false;
  if (inViewport) {
    const top = document.elementFromPoint(cx, cy);
    if (top) { hit = top.getAttribute('data-testid') || top.tagName; hitIsSelf = top === el || el.contains(top); }
  }
  return { found: true, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, cx: Math.round(cx), cy: Math.round(cy), inViewport, hit, hitIsSelf };
})()`);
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
function memAvailMB() {
  try {
    const m = readFileSync("/proc/meminfo", "utf8").match(/MemAvailable:\s+(\d+) kB/);
    return m ? Math.round(Number(m[1]) / 1024) : null;
  } catch { return null; }
}
class MemAbort extends Error {}
async function memGuard(label) {
  const mb = memAvailMB();
  console.log(`[diag7] memory at ${label}: ${mb} MB available`);
  if (mb !== null && mb < 450) throw new MemAbort(`memory fell to ${mb} MB at ${label}`);
}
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
const landHer = async () => {
  if (await present('[data-testid="ground-nav-window"]')) {
    await tapTestId("ground-nav-window-close");
    await sleep(300);
  }
  const btn = (await present('[data-testid="veh-land-seat"]')) ? "veh-land-seat" : (await present('[data-testid="veh-land"]')) ? "veh-land" : null;
  if (!btn) return null;
  for (let tap = 1; tap <= 3; tap++) {
    const pt = await tapReachable(`[data-testid="${btn}"]`);
    console.log(`[diag7] landHer: tap ${tap} on ${btn} at ${JSON.stringify(pt)}`);
    if (!pt) await tapTestId(btn);
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      const s = await seat();
      if (s?.ship && s.ship.mode === "parked") return s.ship;
      await sleep(700);
    }
  }
  const s = await seat();
  return s?.ship && s.ship.mode === "parked" ? s.ship : null;
};

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
console.log(`[diag7] memory at launch: ${memAvailMB()} MB available`);
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/cockpit-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[diag7] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }
const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason?.stack || e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

try {
  // BOOT → SHIP ROOM → GET IN (the fresh seat)
  await page.send("Page.navigate", { url: `${BASE}/cockpit-harness.html#grays` });
  const campUp = await waitFor(() => present('[data-testid="camp-stage"]'), 30000, "camp stage");
  check("camp: the camp stage stands", !!campUp);
  await tapTestId("camp-place-ship-cockpit");
  const roomUp = await waitFor(() => present('[data-testid="ship-get-in"]'), 20000, "ship room");
  check("ship room: entered from camp", !!roomUp);
  await sleep(1200);
  await tapTestId("ship-get-in");
  const seated = await waitFor(async () => { const v = await seat(); return v && v.mode === "ship" ? v : null; }, 60000, "seated in the ship");
  check("ship: GET IN seats him", !!seated, JSON.stringify(seated?.mode));
  await sleep(1500);
  const freshSeat = await seat();
  console.log(`[diag7] fresh seat read: ${JSON.stringify(freshSeat?.ship ?? freshSeat)}`);
  check("fresh seat: boarding lifted her (mode flying, not parked)", freshSeat?.ship?.mode === "flying", `mode=${freshSeat?.ship?.mode} alt=${freshSeat?.ship?.altitudeM}`);
  await memGuard("after GET IN");

  // PART 1 — FIELD THE FIGHT FROM THE FRESH SEAT
  await tapTestId("ground-fire");
  const f1 = await waitFor(async () => { const v = await fight(); return v && v.members && v.members.length > 0 ? v : null; }, 30000, "fight fielded (fresh seat)");
  check("PART1 fight fields from the FRESH seat (flying at boarding)", !!f1, `members=${f1?.members?.length}`);

  if (f1) {
    // CLIMB A LITTLE — throttle up, knob pull to ~10-20 m, drift.
    await dragSliderTo(0.5);
    const knob = await rectOf('[data-testid="ground-stick-knob"]');
    let lifted = null;
    if (knob) {
      await mouseDown(knob.x, knob.y);
      for (let i = 1; i <= 6; i++) { await mouseMove(knob.x, knob.y + (52 * i) / 6); await sleep(40); }
      const lt0 = Date.now();
      while (Date.now() - lt0 < 16000 && !lifted) {
        const s = await seat();
        if (s?.ship && s.ship.altitudeM >= 8) lifted = s.ship;
        await sleep(400);
      }
      await mouseMove(knob.x, knob.y);
      await mouseUp(knob.x, knob.y);
    }
    console.log(`[diag7] climb: lifted=${JSON.stringify(lifted)}`);
    await dragSliderTo(0.12);
    const airSeat = await seat();
    console.log(`[diag7] airborne drift read: ${JSON.stringify(airSeat?.ship ?? null)}`);
    check("PART1 she holds altitude in a drift (alt >= 4)", (airSeat?.ship?.altitudeM ?? 0) >= 4, `alt=${airSeat?.ship?.altitudeM} mode=${airSeat?.ship?.mode}`);

    // DESIGNATE + THE AIRBORNE LOCK WAIT
    const designate = async () => {
      await key("keyDown", "Tab", "Tab", 9);
      await key("keyUp", "Tab", "Tab", 9);
      await sleep(600);
      if (await present('[data-testid="spoke-wheel"]')) { await tapTestId("spoke-close"); await sleep(300); }
    };
    await designate();
    let aim = null;
    for (let i = 0; i < 25 && !aim?.designation?.memberId; i++) { await sleep(400); aim = await ground("aim()"); }
    check("PART1 Tab designates a living member", !!aim?.designation?.memberId, JSON.stringify(aim?.designation ?? null));
    const waitForLock = async (capMs) => {
      const t0 = Date.now();
      let lastTab = Date.now();
      let lastSight = 0;
      let cur = await ground("aim()");
      while (Date.now() - t0 < capMs && !cur?.lock) {
        await sleep(1000);
        cur = await ground("aim()");
        if (cur?.lock) break;
        const fNow = await fight();
        if (!fNow || fNow.phase !== "fighting") break;
        if (Date.now() - lastSight > 15000) {
          lastSight = Date.now();
          const s = await ground("sight()");
          const sh = (await seat())?.ship;
          console.log(`[diag7] lock wait ${Math.round((Date.now() - t0) / 1000)} s — sight=${JSON.stringify(s)} alt=${sh?.altitudeM}`);
        }
        if (Date.now() - lastTab > 20000) { lastTab = Date.now(); await designate(); }
      }
      return cur?.lock ? cur : null;
    };
    let lockAim = aim?.lock ? aim : await waitForLock(150000);
    const lockMember = lockAim?.lock ? ((await fight())?.members ?? []).find((m) => m.id === lockAim.lock.targetId) : null;
    check("PART1 THE LOCK STANDS FROM THE AIR", !!lockAim?.lock,
      lockAim?.lock ? `lock on ${lockAim.lock.targetId} at ${lockMember?.dist ?? "?"} m, ship alt=${(await seat())?.ship?.altitudeM}` : `no lock — sight=${JSON.stringify(await ground("sight()"))}`);

    // FIRE ON THE LOCK
    let firePaid = null;
    const fr = await rectOf('[data-testid="ground-fire"]');
    if (fr && lockAim?.lock) {
      for (let hold = 1; hold <= 2 && !firePaid; hold++) {
        const targetId = lockAim.lock.targetId;
        const hpBefore = ((await fight())?.members ?? []).find((m) => m.id === targetId)?.hp01 ?? 1;
        const sfxBefore = await ground("sfx()");
        const tracersBefore = Array.isArray(sfxBefore) ? sfxBefore.filter((e) => e.kind === "tracer").length : 0;
        await mouseDown(fr.x, fr.y);
        await sleep(6000);
        await mouseUp(fr.x, fr.y);
        await sleep(600);
        const hpAfter = ((await fight())?.members ?? []).find((m) => m.id === targetId)?.hp01 ?? 0;
        const sfxAfter = await ground("sfx()");
        const tracersAfter = Array.isArray(sfxAfter) ? sfxAfter.filter((e) => e.kind === "tracer").length : 0;
        console.log(`[diag7] FIRE hold ${hold} on lock ${targetId}: hp ${hpBefore.toFixed(3)}→${hpAfter.toFixed(3)}, tracers ${tracersBefore}→${tracersAfter}`);
        if (hpAfter < hpBefore - 0.001) firePaid = { hold, targetId, hpBefore, hpAfter };
        aim = await ground("aim()");
        if (aim?.lock) lockAim = aim;
      }
    }
    check("PART1 FIRE ON THE AIRBORNE LOCK PAYS", !!firePaid,
      firePaid ? `hold ${firePaid.hold}: ${firePaid.targetId} hp ${firePaid.hpBefore.toFixed(2)}→${firePaid.hpAfter.toFixed(2)}` : "no payment across the holds");
    await screenshot(page, `${SHOTS}/D7-firing.png`).catch(() => {});
    await memGuard("after FIRE");
  }

  // PART 2 — STEP OUT AFTER LANDING, THE MOMENT NAMED
  const landedShip = await landHer();
  check("PART2 landHer parks her", !!landedShip, `mode=${landedShip?.mode} alt=${landedShip?.altitudeM}`);
  const hitBefore = await hitTest('[data-testid="veh-jump-out"]');
  const noteBefore = await ev(`document.querySelector('[data-testid="veh-jump-note"]')?.textContent ?? null`);
  console.log(`[diag7] step-out moment: hit=${JSON.stringify(hitBefore)} note=${JSON.stringify(noteBefore)}`);
  await tapTestId("veh-jump-out");
  let onFoot = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 20000 && !onFoot) {
    const s = await seat();
    if (s && s.mode === "foot") onFoot = s;
    await sleep(500);
  }
  check("PART2 step-out tap #1 (right after landing) takes him out", !!onFoot, `mode=${(await seat())?.mode}`);
  if (!onFoot) {
    const hitAfter = await hitTest('[data-testid="veh-jump-out"]');
    const scan = await ev(`(() => { const el = document.querySelector('[data-testid="veh-jump-out"]'); if (!el) return { found: false }; const r = el.getBoundingClientRect(); const hits = []; for (const fx of [0.1, 0.25, 0.5, 0.75, 0.9]) for (const fy of [0.25, 0.5, 0.75]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const top = document.elementFromPoint(x, y); hits.push({ fx, fy, top: top ? (top.getAttribute('data-testid') || top.tagName) : null, self: top === el || el.contains(top) }); } return { rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, hits }; })()`);
    console.log(`[diag7] step-out tap #1 FAILED — hitAfter=${JSON.stringify(hitAfter)} scan=${JSON.stringify(scan)}`);
    const pt = await tapReachable('[data-testid="veh-jump-out"]');
    console.log(`[diag7] step-out tap #2 via tapReachable: ${JSON.stringify(pt)}`);
    const t1 = Date.now();
    while (Date.now() - t1 < 20000 && !onFoot) {
      const s = await seat();
      if (s && s.mode === "foot") onFoot = s;
      await sleep(500);
    }
    check("PART2 step-out tap #2 (reachable point, ~20 s later) takes him out", !!onFoot, `mode=${(await seat())?.mode}`);
  }
  await screenshot(page, `${SHOTS}/D7-stepped-out.png`).catch(() => {});
} catch (e) {
  console.log(`[diag7] ABORTED: ${e?.message ?? e}`);
} finally {
  const passed = results.filter((r) => r.ok).length;
  console.log(`[diag7] ${passed}/${results.length} checks passed`);
  try { chromeProc.kill(); } catch {}
  try { vite.kill(); } catch {}
  process.exit(results.some((r) => !r.ok) ? 1 : 0);
}
