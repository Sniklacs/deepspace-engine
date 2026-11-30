// ============================================================================
// ORBIT-CAMERA CHECK — the owner's X-Y-Z ruling (2026-11-12), driven end
// to end at phone size (390×844, touch) on a FRESH wiped profile against
// a locally served build of the tree:
//
//   THE RULING (Nov 12 2026, after the telescope fix was accepted —
//   "the zoom in and out, okay, that's fine"): "the problem is I wanna
//   be able to rotate. Why can't I be on an XY axis, be able to rotate
//   up around? … That would actually be an X Y and Z. Can I have that?
//   Of course I can."
//
//   THE BUILD: the command camera orbits the ground point at the
//   screen's center. Azimuth swings around it through the full 360°,
//   elevation tilts from a 5° grazing read to an 85° near-top-down
//   one, and the telescope (b05ca30) is untouched: zoom is still pure
//   vfov magnification about that same center point, at every angle.
//   The ship's position is DERIVED from the center on the orbit sphere
//   (POV_ORBIT_DIST — the standing seat's own distance from its
//   center), so the opening seat is bit-identical to the graded one.
//
//   GESTURES (the real input path throughout — CDP touch/mouse drive
//   React's own pointer handlers; nothing pokes the store or the rig):
//   one-finger drag pans (unchanged), pinch zooms (unchanged), and the
//   two-finger drag's CENTROID travel orbits while its SPREAD pinches
//   — one decomposition. Right-mouse drag orbits on desktop.
//
//   Legs (measurements read the LIVE camera through the scene's
//   read-only probe — window.__unboundBattleProbe.pov(), extended with
//   az/el/cx/cy — and project through the renderer's own math):
//   1. HEALTH — /api/health serverBuild equals the tree's git HEAD.
//   2. DOOR — prologue → meet → guided battle; command mode; the seat
//      settles EXACTLY as graded (az 0, standard elevation, hover h).
//   3. CENTER — a defender is drag-centered; the probe's orbit center
//      agrees with the unprojected screen center.
//   4. TELESCOPE @ 90° — orbit by gesture to azimuth ≈90°; the center
//      point is unmoved and still projects to the exact center; the
//      ship sits where povOrbitShip derives it; a pinch there keeps
//      the center pixel-fixed and leaves az/el untouched.
//   5. ORBIT @ 180° — the OWN LINE, astern of the north-facing seat,
//      stands in frame face-on; the telescope re-proves there too.
//   6. ORBIT @ 270° — center still unmoved, ship on the sphere.
//   7. SEPARATION — a pure pinch changes zoom only (az/el/center
//      bit-still); a pure one-finger drag pans only; a pure orbit
//      drag turns only its own axis (zoom + center bit-still).
//   8. ELEVATION SWEEP — to the 85° fence (horizon leaves the frame:
//      a top-down read; ground under the whole frame) and to the 5°
//      fence (horizon in frame; ground to the bottom edge); the
//      center never moves; the ship's height follows the sphere.
//   9. COMPASS FRAMES — 8 azimuths × 2 elevations, screenshots; the
//      center projects to the center in every one.
//  10. TAP-SELECT @ 180° — tapping an own squad's sprite selects it
//      (selectedSquadId) through the same projection.
//  11. PAN FENCE @ 180° — drag until the center stops: it stops at the
//      field's south edge + POV_PAN_MARGIN, the same fence.
//  12. HOLD STILL @ 180° — 15 s hands off: zero drift in every field.
//  13. DESKTOP — a right-mouse drag orbits (azimuth turns, nothing
//      else moves).
//  14. No JS exceptions.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.96 bun flow-check/orbit-camera-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";
import {
  POV_DEFAULTS,
  POV_HOVER_UNITS,
  POV_ORBIT_AZ_PER_PX,
  POV_ORBIT_ELEV_MAX,
  POV_ORBIT_ELEV_MIN,
  POV_ORBIT_EL_PER_PX,
  POV_PAN_MARGIN,
  horizonY,
  povOrbitHeight,
  povOrbitShip,
  povVfovForZoom,
  projectPoint,
  unprojectToGround,
  wrapPovAngle,
} from "../src/game/war/pov-projection.ts";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-orbit-camera/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4746);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-orbit";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const VW = 390, VH = 844, CX = VW / 2, CY = VH / 2;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[orbit] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from the zoom-fix drive) ----------
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 160) };
})()`);
const findBtn = (re) => evaluate(page, `(() => {
  const re = ${re};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const battleProbe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`);
const bpUI = () => battleProbe(`p.ui()`);
const bpPov = () => battleProbe(`p.pov()`);
const bpUnits = () => battleProbe(`p.units().map(u => ({ id: u.id, side: u.side, vector: u.vector, squadId: u.squadId, x: u.x, y: u.y, state: u.state, hp01: u.hp01 }))`);
const canvasRect = () => evaluate(page, `(() => {
  const cs = [...document.querySelectorAll('canvas')];
  const c = cs.sort((a, b) => (b.width * b.height) - (a.width * a.height))[0];
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
})()`);

// ---------- the orbit's own math, on the LIVE camera ----------
const centerGround = (pv) => unprojectToGround(pv, VW, VH, CX, CY);
const projAt = (pv, wx, wy, wz = 0) => projectPoint(pv, VW, VH, wx, wy, wz);
const angDiff = (a, b) => Math.abs(wrapPovAngle(a - b));
/** Wait until the eased look has arrived at the orbit targets (and the
 *  telescope at its zoom), twice-stable. */
const settleOrbit = async (timeoutMs = 12000) => {
  let last = null;
  let stable = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const pv = await bpPov().catch(() => null);
    const ui = await bpUI().catch(() => null);
    if (pv && ui) {
      last = { pv, ui };
      const arrived =
        angDiff(pv.heading, pv.az) < 0.004 &&
        Math.abs(pv.pitch - pv.el) < 0.004 &&
        Math.abs(pv.vfov - povVfovForZoom(ui.zoomLevel)) < 0.004;
      if (arrived) { if (++stable >= 2) return last; } else stable = 0;
    }
    await sleep(300);
  }
  return last;
};
/** A real two-finger pinch on the canvas (the zoom drive's helper):
 *  fingers travel radially about the screen center, centroid fixed. */
const pinch = async (rect, r0, r1, steps = 16) => {
  const cx = rect.x + CX, cy = rect.y + CY;
  const pts = (r) => [{ x: cx - r, y: cy, id: 1 }, { x: cx + r, y: cy, id: 2 }];
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(r0) });
  await sleep(60);
  for (let i = 1; i <= steps; i++) {
    const r = r0 + (r1 - r0) * (i / steps);
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(r) });
    await sleep(40);
  }
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(250);
};
/** A real two-finger ORBIT drag: both fingers translate together by
 *  (dxPx, dyPx) — the spread never changes, the centroid travels. The
 *  centroid ALWAYS starts at the screen's dead center and one gesture
 *  travels at most ~150 px: run 1 taught why — a long drag that STARTS
 *  a finger over the bottom HUD pills (or off the canvas edge, or on
 *  the right rail) loses that finger to the DOM, and the surviving
 *  finger's anchored pan slams the center into a fence corner. Short
 *  center-started gestures keep both fingers on clean canvas; orbitTo
 *  chains them to any distance. */
const orbitDrag = async (rect, dxPx, dyPx) => {
  const gx = Math.max(-140, Math.min(140, dxPx));
  const gy = Math.max(-170, Math.min(170, dyPx));
  const steps = Math.max(10, Math.ceil(Math.max(Math.abs(gx), Math.abs(gy)) / 12));
  const sx = rect.x + CX, sy = rect.y + CY;
  const pts = (fx, fy) => [{ x: sx - 40 + fx, y: sy + fy, id: 1 }, { x: sx + 40 + fx, y: sy + fy, id: 2 }];
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(0, 0) });
  await sleep(60);
  for (let i = 1; i <= steps; i++) {
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts((gx * i) / steps, (gy * i) / steps) });
    await sleep(40);
  }
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(250);
};
/** Orbit to an absolute (azimuth, elevation) by gesture: read the live
 *  targets, drag the difference (shortest arc for azimuth) in
 *  center-started capped gestures, repeat until the reducers land on
 *  the mark, then wait out the ease. */
const orbitTo = async (rect, targetAz, targetEl) => {
  for (let i = 0; i < 10; i++) {
    const pv = await bpPov().catch(() => null);
    if (!pv) break;
    const dAz = wrapPovAngle(targetAz - pv.az);
    const dEl = targetEl - pv.el;
    if (Math.abs(dAz) < 0.006 && Math.abs(dEl) < 0.006) break;
    await orbitDrag(rect, dAz / POV_ORBIT_AZ_PER_PX, -dEl / POV_ORBIT_EL_PER_PX);
  }
  return settleOrbit();
};
/** Pinch back to zoom ≈ 1 (helper road used between legs). */
const pinchHome = async (rect) => {
  for (let i = 0; i < 5; i++) {
    const ui = await bpUI().catch(() => null);
    const z = ui?.zoomLevel ?? 1;
    if (Math.abs(z - 1) < 0.04) break;
    if (z > 1) await pinch(rect, 170, 60); else await pinch(rect, 45, 150);
  }
  return settleOrbit();
};

// ---------- boot (house pattern: build + serve dist + TLS front) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9566}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[orbit] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[orbit] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.1";
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, BIND_IP); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[orbit] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[orbit] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
leg("health: serverBuild is the tree HEAD", shellHealth?.serverBuild === HEAD, `serverBuild=${shellHealth?.serverBuild} HEAD=${HEAD}`);
if (shellHealth?.serverBuild !== HEAD) {
  console.error("[orbit] refusing to trust any later leg against a stale build");
  try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {}
  process.exit(2);
}

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
});

// ============================================================================
// THE DOOR ROAD — the sanctioned road (the zoom drive's pattern):
// language gate → seed the door claim stash → /play → prologue → meet →
// guided battle.
// ============================================================================
await emulate(page, { width: 390, height: 844, dpr: 2 });
await page.send("Page.navigate", { url: `${BASE}/` });
await sleep(4000);
{
  const gateText = await bodyText().catch(() => "");
  if (/Choose your language/i.test(gateText || "")) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/^Continue$/i);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
}
await evaluate(page, `(() => { try { sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); sessionStorage.removeItem('unbound-door-spent'); } catch {} return true; })()`);
await page.send("Page.navigate", { url: `${BASE}/play` });
const tapDoor = async (testid) => {
  const r = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`).catch(() => null);
  if (!r) return false;
  await T(r.x, r.y);
  return true;
};
let battleAt = null;
{
  const t0 = Date.now();
  while (Date.now() - t0 < 120000 && !battleAt) {
    const probe = await battleProbe(`p.sceneId`).catch(() => null);
    if (probe) { battleAt = Date.now(); break; }
    if (await tapDoor("door-prologue-skip")) { await sleep(1500); continue; }
    if (await tapDoor("adjutant-meet-next")) { await sleep(900); continue; }
    if (await tapDoor("adjutant-meet-done")) { await sleep(1200); continue; }
    if (await tapDoor("adjutant-meet-skip")) { await sleep(1200); continue; }
    await sleep(800);
  }
  leg("door: the guided battle mounts after prologue + meet", !!battleAt);
}
await sleep(1500);
// Fold the lesson card to its chip if it stands — its card can cover the
// canvas center the gesture legs work on (the tempo drive's lesson).
for (let i = 0; i < 4; i++) {
  const fold = await byTestId("tutorial-fold-min").catch(() => null);
  if (fold && !fold.covered) { await T(fold.x, fold.y); await sleep(900); break; }
  if (!fold) break;
  await sleep(700);
}

// ============================================================================
// POV — the fullscreen battle's own opening mode is the command ship.
// If the scene stands on the holomap, flip through the player's own
// door (Battle controls → 🛸 POV).
// ============================================================================
let mode = (await bpUI().catch(() => null))?.cameraMode ?? null;
if (mode !== "command") {
  const tab = await byTestId("rail-tab-controls").catch(() => null);
  if (tab && !tab.covered) { await T(tab.x, tab.y); await sleep(1200); }
  const povBtn = await byTestId("controls-cam-pov").catch(() => null);
  if (povBtn && !povBtn.covered) { await T(povBtn.x, povBtn.y); await sleep(1200); }
  mode = (await bpUI().catch(() => null))?.cameraMode ?? null;
}
leg("pov: the battle stands in command mode (the command-ship orbit seat)", mode === "command", `cameraMode=${mode}`);
const settled0 = await settleOrbit();
leg("seat: the opening seat is the graded seat — azimuth 0, standard elevation, 140 ft hover, zoom 1",
  !!settled0 && Math.abs(settled0.pv.az) < 0.001 && Math.abs(settled0.pv.el - POV_DEFAULTS.pitch) < 0.002 &&
  angDiff(settled0.pv.heading, 0) < 0.004 && Math.abs(settled0.pv.h - POV_HOVER_UNITS) < 0.002 &&
  Math.abs((settled0.ui.zoomLevel ?? 0) - 1) < 0.001,
  settled0 ? `az=${settled0.pv.az.toFixed(4)} el=${settled0.pv.el.toFixed(4)} heading=${settled0.pv.heading.toFixed(4)} h=${settled0.pv.h.toFixed(4)} zoom=${settled0.ui.zoomLevel}` : "no settle");
const rect = await canvasRect();
leg("canvas: the battle canvas is found", !!rect, rect ? `${rect.w}×${rect.h} @ ${rect.x},${rect.y}` : "none");

// ============================================================================
// CENTER — pick the defender nearest the screen's center and drag it
// the rest of the way there. Record the orbit center two ways: the
// unprojection of the screen's center, and the probe's own (cx, cy) —
// they must agree; the whole proof hangs on this point.
// ============================================================================
let target = null;
let base = null; // { pv, ui, cg, unitId }
{
  let pv = (await settleOrbit())?.pv ?? null;
  const units = (await bpUnits().catch(() => null)) ?? [];
  const cands = units.filter((u) => u.side === "defender" && !["dead", "staging", "descending"].includes(u.state));
  let best = null;
  if (pv) {
    for (const u of cands) {
      const p = projAt(pv, u.x, u.y);
      if (!p.visible) continue;
      const d = Math.hypot(p.sx - CX, p.sy - CY);
      if (!best || d < best.d) best = { u, p, d };
    }
  }
  if (best && rect) {
    target = best.u;
    for (let i = 0; i < 3 && pv; i++) {
      const p = projAt(pv, target.x, target.y);
      if (!p.visible) break;
      if (Math.hypot(p.sx - CX, p.sy - CY) < 4) break;
      await libDrag(page, rect.x + p.sx, rect.y + p.sy, rect.x + CX, rect.y + CY, 14);
      await sleep(600);
      const now = (await bpUnits().catch(() => [])) ?? [];
      const cur = now.find((u) => u.id === target.id);
      if (cur) target = cur;
      pv = await bpPov().catch(() => null);
    }
  }
  const st = await settleOrbit();
  if (st && target) {
    const cg = centerGround(st.pv);
    base = { pv: st.pv, ui: st.ui, cg, unitId: target.id };
  }
  leg("center: a defender stands at the screen's center; the probe's orbit center agrees with the unprojected center",
    !!base && !!base.cg && Math.abs(base.pv.cx - base.cg.x) < 0.01 && Math.abs(base.pv.cy - base.cg.y) < 0.01,
    base ? `center ground = (${base.cg?.x.toFixed(3)}, ${base.cg?.y.toFixed(3)}); probe center = (${base.pv.cx.toFixed(3)}, ${base.pv.cy.toFixed(3)})` : "no centered target");
  await shot("00-centered-seat");
}

if (!base || !rect) {
  console.log("[orbit] no centered base — the scene is not in the state this proof stands on; stopping with the legs recorded");
  console.log(`[orbit] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
  try { proc.kill("SIGKILL"); } catch {}
  try { serverProc.kill("SIGKILL"); } catch {}
  try { tlsProc.kill("SIGKILL"); } catch {}
  process.exit(1);
}

/** The telescope invariants at an orbited settle: the center point is
 *  AT the center, the ship is where the sphere derivation puts her,
 *  and az/el read as the legs left them. */
const orbitSettleLegs = (label, st, cgRef) => {
  const pv = st?.pv;
  if (!pv) { leg(`${label}: settled state readable`, false, "no state"); return; }
  const pc = projAt(pv, cgRef.x, cgRef.y);
  leg(`${label}: the center ground point is AT the screen's center — the swing moved the camera, never the looked-at point`,
    pc.visible && Math.abs(pc.sx - CX) < 2 && Math.abs(pc.sy - CY) < 2,
    `center (${cgRef.x.toFixed(3)}, ${cgRef.y.toFixed(3)}) projects to (${pc.sx.toFixed(2)}, ${pc.sy.toFixed(2)}) vs (${CX}, ${CY}); probe center now (${pv.cx.toFixed(3)}, ${pv.cy.toFixed(3)})`);
  const ship = povOrbitShip(cgRef.x, cgRef.y, pv.heading, pv.pitch);
  leg(`${label}: the ship hangs on the orbit sphere where the derivation puts her`,
    Math.abs(pv.x - ship.x) < 0.01 && Math.abs(pv.y - ship.y) < 0.01 && Math.abs(pv.h - povOrbitHeight(pv.pitch)) < 0.01,
    `ship (${pv.x.toFixed(4)}, ${pv.y.toFixed(4)}, h ${pv.h.toFixed(4)}) vs derived (${ship.x.toFixed(4)}, ${ship.y.toFixed(4)}, h ${povOrbitHeight(pv.pitch).toFixed(4)})`);
};

// ============================================================================
// ORBIT @ 90° — swing east by gesture. Then the TELESCOPE re-proves at
// that azimuth: a pinch keeps the center pixel-fixed and never touches
// az/el (zoom is magnification at every angle, not a ride).
// ============================================================================
{
  const st = await orbitTo(rect, Math.PI / 2, POV_DEFAULTS.pitch);
  leg("orbit @90°: the gesture swung the look to azimuth 90°", !!st && angDiff(st.pv.heading, Math.PI / 2) < 0.02 && angDiff(st.pv.az, Math.PI / 2) < 0.02,
    st ? `heading=${st.pv.heading.toFixed(4)} az=${st.pv.az.toFixed(4)}` : "no settle");
  orbitSettleLegs("orbit @90°", st, base.cg);
  const azBefore = st?.pv.az, elBefore = st?.pv.el;
  await pinch(rect, 45, 130);
  const zp = await settleOrbit();
  const pc = zp ? projAt(zp.pv, base.cg.x, base.cg.y) : null;
  leg("telescope @90°: a pinch magnifies about the SAME center — it does not slide, and az/el never felt it",
    !!zp && (zp.ui.zoomLevel ?? 0) > 1.5 && pc && pc.visible && Math.abs(pc.sx - CX) < 2 && Math.abs(pc.sy - CY) < 2 &&
    Math.abs(zp.pv.az - azBefore) < 1e-9 && Math.abs(zp.pv.el - elBefore) < 1e-9,
    zp ? `zoom=${zp.ui.zoomLevel.toFixed(3)} center projects to (${pc?.sx.toFixed(2)}, ${pc?.sy.toFixed(2)}); az ${azBefore?.toFixed(4)} -> ${zp.pv.az.toFixed(4)}, el ${elBefore?.toFixed(4)} -> ${zp.pv.el.toFixed(4)}` : "no settle");
  await shot("01-az090-telescope-in");
  await pinchHome(rect);
}

// ============================================================================
// ORBIT @ 180° — from behind: the OWN LINE (astern of the north-facing
// seat, out of its frame at every zoom) stands in frame face-on. The
// telescope re-proves at this azimuth too.
// ============================================================================
{
  const st = await orbitTo(rect, Math.PI, POV_DEFAULTS.pitch);
  leg("orbit @180°: the gesture swung the look to azimuth 180°", !!st && angDiff(st.pv.heading, Math.PI) < 0.02,
    st ? `heading=${st.pv.heading.toFixed(4)} az=${st.pv.az.toFixed(4)}` : "no settle");
  orbitSettleLegs("orbit @180°", st, base.cg);
  if (st) {
    const units = (await bpUnits().catch(() => [])) ?? [];
    const attackers = units.filter((u) => u.side === "attacker" && !["dead", "staging", "descending"].includes(u.state));
    const inFrame = attackers.filter((u) => { const p = projAt(st.pv, u.x, u.y); return p.visible && p.sx >= 0 && p.sx <= VW && p.sy >= 0 && p.sy <= VH; });
    leg("orbit @180°: THE OWN LINE STANDS IN FRAME, face-on — the astern defect is closed by the orbit",
      inFrame.length >= 3,
      `${inFrame.length}/${attackers.length} attackers in frame (own line y≈1.35, viewed from the north)`);
  }
  const azBefore = st?.pv.az, elBefore = st?.pv.el;
  await pinch(rect, 45, 130);
  const zp = await settleOrbit();
  const pc = zp ? projAt(zp.pv, base.cg.x, base.cg.y) : null;
  leg("telescope @180°: the center holds under the pinch from behind, too",
    !!zp && (zp.ui.zoomLevel ?? 0) > 1.5 && pc && pc.visible && Math.abs(pc.sx - CX) < 2 && Math.abs(pc.sy - CY) < 2 &&
    Math.abs(zp.pv.az - azBefore) < 1e-9 && Math.abs(zp.pv.el - elBefore) < 1e-9,
    zp ? `zoom=${zp.ui.zoomLevel.toFixed(3)} center projects to (${pc?.sx.toFixed(2)}, ${pc?.sy.toFixed(2)})` : "no settle");
  await shot("02-az180-own-line");
  await pinchHome(rect);
}

// ============================================================================
// ORBIT @ 270° — the third compass quarter: the center is STILL the
// point leg 3 recorded, and the ship rides the same sphere.
// ============================================================================
{
  const st = await orbitTo(rect, -Math.PI / 2, POV_DEFAULTS.pitch);
  leg("orbit @270°: the gesture swung the look to azimuth 270°", !!st && angDiff(st.pv.heading, -Math.PI / 2) < 0.02,
    st ? `heading=${st.pv.heading.toFixed(4)} az=${st.pv.az.toFixed(4)}` : "no settle");
  orbitSettleLegs("orbit @270°", st, base.cg);
  await shot("03-az270");
}

// ============================================================================
// SEPARATION — each gesture moves ONLY its own quantity, measured.
// (az/el are reducer state: a gesture that never writes them leaves
// them bit-identical, which is the strongest form of the proof.)
// ============================================================================
{
  // (i) a pure pinch: zoom moves; az/el/center do not.
  const s0 = await settleOrbit();
  await pinch(rect, 45, 120);
  const s1 = await settleOrbit();
  leg("separation — pinch: zoom moved, azimuth/elevation/center are bit-still",
    !!s0 && !!s1 && (s1.ui.zoomLevel ?? 0) > (s0.ui.zoomLevel ?? 0) + 0.3 &&
    Math.abs(s1.pv.az - s0.pv.az) < 1e-9 && Math.abs(s1.pv.el - s0.pv.el) < 1e-9 &&
    Math.abs(s1.pv.cx - s0.pv.cx) < 0.002 && Math.abs(s1.pv.cy - s0.pv.cy) < 0.002,
    s0 && s1 ? `zoom ${s0.ui.zoomLevel.toFixed(3)} -> ${s1.ui.zoomLevel.toFixed(3)}; Δaz=${Math.abs(s1.pv.az - s0.pv.az)} Δel=${Math.abs(s1.pv.el - s0.pv.el)} Δcenter=(${Math.abs(s1.pv.cx - s0.pv.cx).toFixed(4)}, ${Math.abs(s1.pv.cy - s0.pv.cy).toFixed(4)})` : "no settle");
  await pinchHome(rect);
  // (ii) a pure one-finger drag: the center pans; az/el/zoom do not.
  // Grab GROUND: start below the horizon wherever the look puts it.
  const g0 = await settleOrbit();
  const hz = g0 ? horizonY(g0.pv, VH) : 200;
  const gy = Math.max(120, Math.min(VH - 90, hz + 260));
  await libDrag(page, rect.x + CX, rect.y + gy, rect.x + CX + 130, rect.y + gy + 50, 14);
  await sleep(500);
  const g1 = await settleOrbit();
  leg("separation — one-finger drag: the center PANNED, azimuth/elevation/zoom are still",
    !!g0 && !!g1 && Math.hypot(g1.pv.cx - g0.pv.cx, g1.pv.cy - g0.pv.cy) > 0.02 &&
    Math.abs(g1.pv.az - g0.pv.az) < 1e-9 && Math.abs(g1.pv.el - g0.pv.el) < 1e-9 && Math.abs((g1.ui.zoomLevel ?? 0) - (g0.ui.zoomLevel ?? 0)) < 0.002,
    g0 && g1 ? `center (${g0.pv.cx.toFixed(3)}, ${g0.pv.cy.toFixed(3)}) -> (${g1.pv.cx.toFixed(3)}, ${g1.pv.cy.toFixed(3)}); Δaz=${Math.abs(g1.pv.az - g0.pv.az)} Δzoom=${Math.abs((g1.ui.zoomLevel ?? 0) - (g0.ui.zoomLevel ?? 0)).toFixed(4)}` : "no settle");
  // The pan moved the base point: re-record it (later legs orbit the
  // point he is looking at NOW).
  if (g1) { base.cg = { x: g1.pv.cx, y: g1.pv.cy }; base.pv = g1.pv; }
  // (iii) a pure horizontal orbit drag: azimuth turns by the drag's
  // measure; elevation/zoom/center do not.
  const o0 = await settleOrbit();
  await orbitDrag(rect, 120, 0);
  const o1 = await settleOrbit();
  leg("separation — orbit drag (horizontal): azimuth turned by the drag's measure, elevation/zoom/center are still",
    !!o0 && !!o1 && Math.abs(angDiff(o1.pv.az, o0.pv.az) - 120 * POV_ORBIT_AZ_PER_PX) < 0.05 &&
    Math.abs(o1.pv.el - o0.pv.el) < 1e-9 && Math.abs((o1.ui.zoomLevel ?? 0) - (o0.ui.zoomLevel ?? 0)) < 0.002 &&
    Math.abs(o1.pv.cx - o0.pv.cx) < 0.002 && Math.abs(o1.pv.cy - o0.pv.cy) < 0.002,
    o0 && o1 ? `Δaz=${angDiff(o1.pv.az, o0.pv.az).toFixed(4)} (drag measure ${(120 * POV_ORBIT_AZ_PER_PX).toFixed(4)}); Δel=${Math.abs(o1.pv.el - o0.pv.el)} Δzoom=${Math.abs((o1.ui.zoomLevel ?? 0) - (o0.ui.zoomLevel ?? 0)).toFixed(4)}` : "no settle");
  // (iv) a pure vertical orbit drag: elevation tilts by the drag's
  // measure; azimuth/zoom/center do not.
  const v0 = await settleOrbit();
  await orbitDrag(rect, 0, -120);
  const v1 = await settleOrbit();
  leg("separation — orbit drag (vertical): elevation tilted by the drag's measure, azimuth/zoom/center are still",
    !!v0 && !!v1 && Math.abs((v1.pv.el - v0.pv.el) - 120 * POV_ORBIT_EL_PER_PX) < 0.03 &&
    Math.abs(v1.pv.az - v0.pv.az) < 1e-9 && Math.abs((v1.ui.zoomLevel ?? 0) - (v0.ui.zoomLevel ?? 0)) < 0.002 &&
    Math.abs(v1.pv.cx - v0.pv.cx) < 0.002 && Math.abs(v1.pv.cy - v0.pv.cy) < 0.002,
    v0 && v1 ? `Δel=${(v1.pv.el - v0.pv.el).toFixed(4)} (drag measure ${(120 * POV_ORBIT_EL_PER_PX).toFixed(4)}); Δaz=${Math.abs(v1.pv.az - v0.pv.az)} Δzoom=${Math.abs((v1.ui.zoomLevel ?? 0) - (v0.ui.zoomLevel ?? 0)).toFixed(4)}` : "no settle");
}

// ============================================================================
// ELEVATION SWEEP — from azimuth 180°: climb to the 85° fence (a
// top-down read: the horizon leaves the frame, the ground fills it),
// then sink to the 5° fence (a grazing read: the horizon stands in
// the frame, ground runs to the bottom edge). The center never moves.
// ============================================================================
{
  const sweepBase = await orbitTo(rect, Math.PI, POV_DEFAULTS.pitch);
  leg("sweep base: the orbit stands at 180° / standard elevation before the climb",
    !!sweepBase && angDiff(sweepBase.pv.heading, Math.PI) < 0.02 && Math.abs(sweepBase.pv.el - POV_DEFAULTS.pitch) < 0.003,
    sweepBase ? `heading=${sweepBase.pv.heading.toFixed(4)} az=${sweepBase.pv.az.toFixed(4)} el=${sweepBase.pv.el.toFixed(4)} center=(${sweepBase.pv.cx.toFixed(3)}, ${sweepBase.pv.cy.toFixed(3)})` : "no settle");
  const c1 = sweepBase;
  const cgRef = c1 ? { x: c1.pv.cx, y: c1.pv.cy } : base.cg;
  const hi = await orbitTo(rect, Math.PI, POV_ORBIT_ELEV_MAX);
  const hzHi = hi ? horizonY(hi.pv, VH) : null;
  const botHi = hi ? [[8, VH - 1], [CX, VH - 1], [VW - 8, VH - 1]].map(([sx, sy]) => unprojectToGround(hi.pv, VW, VH, sx, sy)) : [];
  leg("elevation @85°: the top-down read — el at the fence, horizon GONE above the frame, the frame's bottom edge lands on ground, center unmoved",
    !!hi && Math.abs(hi.pv.el - POV_ORBIT_ELEV_MAX) < 0.003 && Math.abs(hi.pv.pitch - POV_ORBIT_ELEV_MAX) < 0.006 &&
    hzHi !== null && hzHi < 0 && botHi.length === 3 && botHi.every((g) => g !== null) &&
    Math.abs(hi.pv.cx - cgRef.x) < 0.005 && Math.abs(hi.pv.cy - cgRef.y) < 0.005 && Math.abs(hi.pv.h - povOrbitHeight(POV_ORBIT_ELEV_MAX)) < 0.01,
    hi ? `el=${hi.pv.el.toFixed(4)} pitch=${hi.pv.pitch.toFixed(4)} horizonY=${hzHi?.toFixed(0)} h=${hi.pv.h.toFixed(3)} (sphere ${povOrbitHeight(POV_ORBIT_ELEV_MAX).toFixed(3)}); bottom: ${botHi.map((g) => (g ? `(${g.x.toFixed(2)}, ${g.y.toFixed(2)})` : "SKY")).join(" · ")}` : "no settle");
  orbitSettleLegs("elevation @85°", hi, cgRef);
  await shot("04-el085-top-down");
  const lo = await orbitTo(rect, Math.PI, POV_ORBIT_ELEV_MIN);
  const hzLo = lo ? horizonY(lo.pv, VH) : null;
  const botLo = lo ? [[8, VH - 1], [CX, VH - 1], [VW - 8, VH - 1]].map(([sx, sy]) => unprojectToGround(lo.pv, VW, VH, sx, sy)) : [];
  leg("elevation @5°: the grazing read — el at the fence, horizon stands IN the frame, ground runs to the bottom edge, center unmoved",
    !!lo && Math.abs(lo.pv.el - POV_ORBIT_ELEV_MIN) < 0.003 && Math.abs(lo.pv.pitch - POV_ORBIT_ELEV_MIN) < 0.006 &&
    hzLo !== null && hzLo > 0 && hzLo < VH && botLo.length === 3 && botLo.every((g) => g && g.x > -0.8 && g.x < 2.3 && g.y > -0.8 && g.y < 2.3) &&
    Math.abs(lo.pv.cx - cgRef.x) < 0.005 && Math.abs(lo.pv.cy - cgRef.y) < 0.005 && Math.abs(lo.pv.h - povOrbitHeight(POV_ORBIT_ELEV_MIN)) < 0.01,
    lo ? `el=${lo.pv.el.toFixed(4)} pitch=${lo.pv.pitch.toFixed(4)} horizonY=${hzLo?.toFixed(0)} h=${lo.pv.h.toFixed(3)} (sphere ${povOrbitHeight(POV_ORBIT_ELEV_MIN).toFixed(3)}); bottom: ${botLo.map((g) => (g ? `(${g.x.toFixed(2)}, ${g.y.toFixed(2)})` : "SKY")).join(" · ")}` : "no settle");
  orbitSettleLegs("elevation @5°", lo, cgRef);
  await shot("05-el005-grazing");
  await orbitTo(rect, Math.PI, POV_DEFAULTS.pitch);
}

// ============================================================================
// COMPASS FRAMES — 8 azimuths × 2 elevations, screenshots for the
// owner's grade; in every frame the center must project to the
// center (the backdrop audit rides on these same frames).
// ============================================================================
{
  let framesOk = true;
  const notes = [];
  for (const [elName, elVal] of [["std", POV_DEFAULTS.pitch], ["high", POV_ORBIT_ELEV_MAX]]) {
    for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const azT = wrapPovAngle((deg * Math.PI) / 180);
      const st = await orbitTo(rect, azT, elVal);
      if (!st) { framesOk = false; notes.push(`az${deg}/el-${elName}: no settle`); continue; }
      const pc = projAt(st.pv, st.pv.cx, st.pv.cy);
      const good = angDiff(st.pv.heading, azT) < 0.03 && pc.visible && Math.abs(pc.sx - CX) < 3 && Math.abs(pc.sy - CY) < 3;
      if (!good) { framesOk = false; notes.push(`az${deg}/el-${elName}: heading=${st.pv.heading.toFixed(3)} center->(${pc.sx.toFixed(0)}, ${pc.sy.toFixed(0)})`); }
      await shot(`compass-az${String(deg).padStart(3, "0")}-el-${elName}`);
    }
  }
  leg("compass frames: 16 frames (8 azimuths × 2 elevations) — the look arrived at every compass point and the center held in each", framesOk, notes.join(" · ") || "all 16 on the mark");
}

// ============================================================================
// TAP-SELECT @ 180° — hit-testing rides the same projection from
// behind: tapping an own squad's sprite selects its squad.
// ============================================================================
{
  const st = await orbitTo(rect, Math.PI, POV_DEFAULTS.pitch);
  let tapped = null;
  if (st && rect) {
    for (let attempt = 0; attempt < 3 && !tapped; attempt++) {
      const pv = (await bpPov().catch(() => null)) ?? st.pv;
      const units = (await bpUnits().catch(() => [])) ?? [];
      const cands = units
        .filter((u) => u.side === "attacker" && !["dead", "staging", "descending"].includes(u.state))
        .map((u) => ({ u, p: projAt(pv, u.x, u.y, 0.02) }))
        .filter(({ p }) => p.visible && p.sx > 30 && p.sx < VW - 30 && p.sy > 30 && p.sy < VH - 30)
        .sort((a, b) => Math.hypot(a.p.sx - CX, a.p.sy - CY) - Math.hypot(b.p.sx - CX, b.p.sy - CY));
      if (!cands.length) break;
      const { u, p } = cands[0];
      await libTap(page, rect.x + p.sx, rect.y + p.sy);
      await sleep(700);
      const ui = await bpUI().catch(() => null);
      if (ui?.selectedSquadId === u.squadId) tapped = { u, p };
      else if (attempt === 2) tapped = { u, p, missed: ui?.selectedSquadId ?? null };
    }
  }
  leg("tap-select @180°: tapping an own squad from behind selects it (the spoke's selection, same projection)",
    !!tapped && !tapped.missed,
    tapped ? `unit ${tapped.u.id} squad ${tapped.u.squadId} tapped at (${tapped.p.sx.toFixed(0)}, ${tapped.p.sy.toFixed(0)}) -> selectedSquadId=${tapped.missed ?? tapped.u.squadId}` : "no tappable attacker in frame");
  await shot("06-az180-tap-select");
}

// ============================================================================
// PAN FENCE @ 180° — looking south, drag the view's center hard
// toward the field's south edge: it stops at edge + POV_PAN_MARGIN,
// the same fence the telescope drive proved at azimuth 0.
// ============================================================================
{
  await orbitTo(rect, Math.PI, POV_DEFAULTS.pitch);
  await settleOrbit();
  const dragDown = async () => { await libDrag(page, rect.x + CX, rect.y + 600, rect.x + CX, rect.y + 790, 12); await sleep(400); };
  let pv = null;
  let cg = null;
  let prevY = null;
  let startX = null;
  for (let i = 0; i < 14; i++) {
    await dragDown();
    pv = await bpPov().catch(() => null);
    cg = pv ? centerGround(pv) : null;
    if (cg && startX === null) startX = cg.x;
    if (cg && prevY !== null && Math.abs(cg.y - prevY) < 0.001) break;
    if (cg) prevY = cg.y;
  }
  leg("pan fence @180°: the view's center walks to the field's SOUTH edge and stops at edge + margin, never past it",
    !!cg && cg.y <= 1.5 + POV_PAN_MARGIN + 0.01 && cg.y >= 1.5 + POV_PAN_MARGIN - 0.03 && (startX === null || Math.abs(cg.x - startX) < 0.08),
    cg ? `center ground = (${cg.x.toFixed(3)}, ${cg.y.toFixed(3)}); fence ceiling = ${(1.5 + POV_PAN_MARGIN).toFixed(2)}` : "no center read");
  await shot("07-az180-south-fence");
}

// ============================================================================
// HOLD STILL @ 180° — 15 s hands off at azimuth π: the parked orbit
// must not drift a hair in ANY field (Camera Freedom Law).
// ============================================================================
{
  await settleOrbit();
  const s0 = await bpPov().catch(() => null);
  const u0 = await bpUI().catch(() => null);
  let maxDrift = 0;
  let ok = !!s0 && angDiff(s0.heading, Math.PI) < 0.05;
  for (let i = 0; i < 5 && ok; i++) {
    await sleep(3000);
    const s = await bpPov().catch(() => null);
    const u = await bpUI().catch(() => null);
    if (!s || !u) { ok = false; break; }
    const drift = Math.max(
      Math.abs(s.x - s0.x), Math.abs(s.y - s0.y), Math.abs(s.tx - s0.tx), Math.abs(s.ty - s0.ty),
      Math.abs(s.h - s0.h), Math.abs(s.pitch - s0.pitch), Math.abs(s.vfov - s0.vfov),
      angDiff(s.heading, s0.heading), Math.abs(s.az - s0.az), Math.abs(s.el - s0.el),
      Math.abs(s.cx - s0.cx), Math.abs(s.cy - s0.cy),
      Math.abs((u.zoomLevel ?? 0) - (u0.zoomLevel ?? 0)),
    );
    maxDrift = Math.max(maxDrift, drift);
  }
  leg("hold still @180°: 15 s hands-off — the parked orbit does not drift", ok && maxDrift < 1e-9, `max drift across pov+orbit+zoom over 15 s = ${maxDrift}`);
  await shot("08-az180-hold-still");
}

// ============================================================================
// DESKTOP — a RIGHT-MOUSE drag orbits: azimuth turns by the drag's
// measure; elevation, zoom and the center never move. (Left-drag pan
// and wheel zoom are the standing desktop paths, unchanged.)
// ============================================================================
{
  const d0 = await settleOrbit();
  const mx = rect.x + CX, my = rect.y + CY;
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: mx, y: my, button: "right", buttons: 2, clickCount: 1 });
  await sleep(80);
  for (let i = 1; i <= 10; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: mx + i * 12, y: my, button: "right", buttons: 2 });
    await sleep(40);
  }
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: mx + 120, y: my, button: "right", buttons: 0, clickCount: 1 });
  await sleep(300);
  const d1 = await settleOrbit();
  leg("desktop: a right-mouse drag orbits — azimuth turned, elevation/zoom/center still",
    !!d0 && !!d1 && Math.abs(angDiff(d1.pv.az, d0.pv.az) - 120 * POV_ORBIT_AZ_PER_PX) < 0.09 &&
    Math.abs(d1.pv.el - d0.pv.el) < 1e-9 && Math.abs((d1.ui.zoomLevel ?? 0) - (d0.ui.zoomLevel ?? 0)) < 0.002 &&
    Math.abs(d1.pv.cx - d0.pv.cx) < 0.003 && Math.abs(d1.pv.cy - d0.pv.cy) < 0.003,
    d0 && d1 ? `Δaz=${angDiff(d1.pv.az, d0.pv.az).toFixed(4)} (drag measure ${(120 * POV_ORBIT_AZ_PER_PX).toFixed(4)}); Δel=${Math.abs(d1.pv.el - d0.pv.el)} Δzoom=${Math.abs((d1.ui.zoomLevel ?? 0) - (d0.ui.zoomLevel ?? 0)).toFixed(4)}` : "no settle");
}

console.log(`[orbit] exceptions seen: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
leg("no JS exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
console.log(`[orbit] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
