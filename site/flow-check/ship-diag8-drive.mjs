// ============================================================================
// DIAG 8 (Dec 1 2026) — the airborne FIRE, at CLOSE range, with the
// hold watched frame by frame.
//
// Diag7 proved: the fresh seat is flying (boarding lifts her), the
// fight fields from it, and THE LOCK STANDS FROM THE AIR (chorus-3 at
// 190 m, alt 21 m) — the first lock of the rework. But two 6 s holds
// on the pad produced no tracers and no payment, and the post-hold
// shot showed the note "Target lock lost — behind cover": the lock
// broke somewhere around the holds, at long range, from a ship still
// drifting at ~25-37 km/h — and a broken lock with no crosshair body
// means the guns stay silent by design.
//
// Diag8 removes the excuses: climb short, kill her speed, let the
// designated man CLOSE under 130 m, take the lock, then hold FIRE
// while polling the lock + the note + the target's hp every 500 ms —
// the failing moment names itself. If the lock breaks mid-hold,
// re-designate and re-take it (the player's own loop), up to 3
// cycles. A hold that keeps its lock for 8 s and still pays nothing
// convicts the fire step itself, with the note as its words.
//
// Run: cd site && bun flow-check/ship-diag8-drive.mjs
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
  console.log(`[diag8] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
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
  console.log(`[diag8] waitFor TIMEOUT: ${label}`);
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
  console.log(`[diag8] memory at ${label}: ${mb} MB available`);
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
    console.log(`[diag8] landHer: tap ${tap} on ${btn} at ${JSON.stringify(pt)}`);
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
console.log(`[diag8] memory at launch: ${memAvailMB()} MB available`);
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/cockpit-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[diag8] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }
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
  console.log(`[diag8] fresh seat read: ${JSON.stringify(freshSeat?.ship ?? freshSeat)}`);
  check("fresh seat: boarding lifted her (mode flying, not parked)", freshSeat?.ship?.mode === "flying", `mode=${freshSeat?.ship?.mode} alt=${freshSeat?.ship?.altitudeM}`);
  await memGuard("after GET IN");

  // PART 1 — FIELD THE FIGHT FROM THE FRESH SEAT
  await tapTestId("ground-fire");
  const f1 = await waitFor(async () => { const v = await fight(); return v && v.members && v.members.length > 0 ? v : null; }, 30000, "fight fielded (fresh seat)");
  check("fight fields from the FRESH seat (flying at boarding)", !!f1, `members=${f1?.members?.length}`);

  if (f1) {
    // CLIMB SHORT + BRAKE — a short throttle burst and the knob pull
    // to ~12 m, then throttle to a whisper and let her speed die:
    // diag7's long run-out left her drifting 120+ m at 25-37 km/h,
    // and the geometry never settled under the lock.
    await dragSliderTo(0.35);
    const knob = await rectOf('[data-testid="ground-stick-knob"]');
    let lifted = null;
    if (knob) {
      await mouseDown(knob.x, knob.y);
      for (let i = 1; i <= 6; i++) { await mouseMove(knob.x, knob.y + (52 * i) / 6); await sleep(40); }
      const lt0 = Date.now();
      while (Date.now() - lt0 < 16000 && !lifted) {
        const s = await seat();
        if (s?.ship && s.ship.altitudeM >= 10) lifted = s.ship;
        await sleep(400);
      }
      await mouseMove(knob.x, knob.y);
      await mouseUp(knob.x, knob.y);
    }
    console.log(`[diag8] climb: lifted=${JSON.stringify(lifted)}`);
    await dragSliderTo(0.05);
    // BRAKE WATCH: poll until her speed is under 8 m/s (cap 30 s).
    const bt0 = Date.now();
    let brakeRead = null;
    while (Date.now() - bt0 < 30000) {
      const s = await seat();
      brakeRead = s?.ship ?? null;
      if (brakeRead && Math.abs(brakeRead.speed) < 8) break;
      await sleep(600);
    }
    console.log(`[diag8] brake read: ${JSON.stringify(brakeRead)}`);
    check("she settles to a near-hover for the trial (speed < 8, alt >= 5)", !!brakeRead && Math.abs(brakeRead.speed) < 8 && brakeRead.altitudeM >= 5,
      `speed=${brakeRead?.speed} alt=${brakeRead?.altitudeM} mode=${brakeRead?.mode}`);

    // DESIGNATE + WAIT FOR THE LOCK AT CLOSE RANGE
    const designate = async () => {
      await key("keyDown", "Tab", "Tab", 9);
      await key("keyUp", "Tab", "Tab", 9);
      await sleep(600);
      if (await present('[data-testid="spoke-wheel"]')) { await tapTestId("spoke-close"); await sleep(300); }
    };
    const memberOf = async (id) => ((await fight())?.members ?? []).find((m) => m.id === id) ?? null;
    // Wait until: a lock stands AND its member is inside 130 m.
    // Members advance on the ship; re-designate every 20 s.
    const waitForCloseLock = async (capMs) => {
      const t0 = Date.now();
      let lastTab = 0;
      let lastSight = 0;
      while (Date.now() - t0 < capMs) {
        const cur = await ground("aim()");
        if (cur?.lock) {
          const m = await memberOf(cur.lock.targetId);
          if (m && m.dist <= 130) return { aim: cur, member: m };
          if (Math.round((Date.now() - t0) / 1000) % 10 === 0) console.log(`[diag8] lock stands on ${cur.lock.targetId} but range is ${m?.dist} m — waiting for the close`);
        }
        const fNow = await fight();
        if (!fNow || fNow.phase !== "fighting") return null;
        if (Date.now() - lastSight > 15000) {
          lastSight = Date.now();
          const s = await ground("sight()");
          const sh = (await seat())?.ship;
          console.log(`[diag8] close-lock wait ${Math.round((Date.now() - t0) / 1000)} s — sight=${JSON.stringify(s)} alt=${sh?.altitudeM} speed=${sh?.speed}`);
        }
        if (Date.now() - lastTab > 20000) { lastTab = Date.now(); await designate(); }
        await sleep(1000);
      }
      return null;
    };

    // THE WATCHED HOLD — mouse down on the pad; every 500 ms log
    // the lock, the note, the target's hp and the tracer count.
    // Returns { paid, lockHeldS, brokeAtS, notes }.
    const watchedHold = async (fr, targetId, holdMs) => {
      const hp0 = (await memberOf(targetId))?.hp01 ?? 1;
      const sfx0 = await ground("sfx()");
      const tr0 = Array.isArray(sfx0) ? sfx0.filter((e) => e.kind === "tracer").length : 0;
      await mouseDown(fr.x, fr.y);
      const t0 = Date.now();
      let lockHeldS = 0;
      let brokeAtS = null;
      const notes = new Set();
      while (Date.now() - t0 < holdMs) {
        await sleep(500);
        const a = await ground("aim()");
        const note = await ev(`document.querySelector('[data-testid="veh-jump-note"]')?.textContent ?? null`);
        if (note) notes.add(note);
        if (a?.lock?.targetId === targetId) { lockHeldS = (Date.now() - t0) / 1000; brokeAtS = null; }
        else if (brokeAtS === null) {
          brokeAtS = (Date.now() - t0) / 1000;
          const s = await ground("sight()");
          console.log(`[diag8] hold: LOCK BROKE at ${brokeAtS.toFixed(1)} s — aim=${JSON.stringify(a)} sight=${JSON.stringify(s)} note=${JSON.stringify(note)}`);
        }
      }
      await mouseUp(fr.x, fr.y);
      await sleep(600);
      const hp1 = (await memberOf(targetId))?.hp01 ?? 0;
      const sfx1 = await ground("sfx()");
      const tr1 = Array.isArray(sfx1) ? sfx1.filter((e) => e.kind === "tracer").length : 0;
      console.log(`[diag8] hold on ${targetId}: hp ${hp0.toFixed(3)}→${hp1.toFixed(3)}, tracers ${tr0}→${tr1}, lockHeld=${lockHeldS.toFixed(1)} s, notes=${JSON.stringify([...notes])}`);
      return { paid: hp1 < hp0 - 0.001 ? { hp0, hp1 } : null, lockHeldS, brokeAtS, tracers: tr1 - tr0, notes: [...notes] };
    };

    await designate();
    let aim = null;
    for (let i = 0; i < 25 && !aim?.designation?.memberId; i++) { await sleep(400); aim = await ground("aim()"); }
    check("Tab designates a living member", !!aim?.designation?.memberId, JSON.stringify(aim?.designation ?? null));

    const fr = await rectOf('[data-testid="ground-fire"]');
    check("the REAL FIRE pad stands for the hold", !!fr);
    let firePaid = null;
    let lastHold = null;
    for (let cycle = 1; cycle <= 3 && !firePaid && fr; cycle++) {
      const got = await waitForCloseLock(cycle === 1 ? 150000 : 90000);
      if (!got) { console.log(`[diag8] cycle ${cycle}: no close lock inside the cap`); break; }
      console.log(`[diag8] cycle ${cycle}: close lock on ${got.aim.lock.targetId} at ${got.member.dist} m, ship alt=${(await seat())?.ship?.altitudeM}`);
      if (cycle === 1) check("THE LOCK STANDS FROM THE AIR AT CLOSE RANGE", true, `lock on ${got.aim.lock.targetId} at ${got.member.dist} m`);
      lastHold = await watchedHold(fr, got.aim.lock.targetId, 8000);
      if (lastHold.paid) firePaid = { cycle, targetId: got.aim.lock.targetId, ...lastHold.paid };
      else if (lastHold.brokeAtS !== null) { await designate(); }
    }
    check("FIRE ON THE AIRBORNE LOCK PAYS", !!firePaid,
      firePaid ? `cycle ${firePaid.cycle}: ${firePaid.targetId} hp ${firePaid.hp0.toFixed(2)}→${firePaid.hp1.toFixed(2)}` : `no payment — last hold: lockHeld=${lastHold?.lockHeldS?.toFixed(1)} s, tracers=${lastHold?.tracers}, notes=${JSON.stringify(lastHold?.notes ?? [])}`);
    await screenshot(page, `${SHOTS}/D8-firing.png`).catch(() => {});
    await memGuard("after FIRE");
  }

  // CLEANUP — land her and step out (diag7 Part 2 already graded
  // the step-out-after-landing: the tap takes him out; B15's single
  // failure was a one-off tap loss, and the retry below is the
  // landHer-pattern answer the legs script should carry).
  const landedShip = await landHer();
  check("cleanup: landHer parks her", !!landedShip, `mode=${landedShip?.mode} alt=${landedShip?.altitudeM}`);
  let onFoot = null;
  for (let tap = 1; tap <= 3 && !onFoot; tap++) {
    await tapTestId("veh-jump-out");
    const t0 = Date.now();
    while (Date.now() - t0 < 8000 && !onFoot) {
      const s = await seat();
      if (s && s.mode === "foot") onFoot = s;
      await sleep(500);
    }
    console.log(`[diag8] cleanup step-out tap ${tap}: onFoot=${!!onFoot}`);
  }
  check("cleanup: stepping out leaves him at her side on foot", !!onFoot, `mode=${(await seat())?.mode}`);
  await screenshot(page, `${SHOTS}/D8-stepped-out.png`).catch(() => {});
} catch (e) {
  console.log(`[diag8] ABORTED: ${e?.message ?? e}`);
} finally {
  const passed = results.filter((r) => r.ok).length;
  console.log(`[diag8] ${passed}/${results.length} checks passed`);
  try { chromeProc.kill(); } catch {}
  try { vite.kill(); } catch {}
  process.exit(results.some((r) => !r.ok) ? 1 : 0);
}
