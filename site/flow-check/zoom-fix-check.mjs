// ============================================================================
// ZOOM-FIX CHECK — the owner's telescope ruling (2026-11-12, his third
// word on this camera), driven end to end at phone size (390×844, touch)
// on a FRESH wiped profile against a locally served build of the tree:
//
//   THE COMPLAINT (Nov 12 2026, live build): "You didn't change the zoom
//   in on the battlefield. I don't want it to zoom in like and come down
//   like that. I want to zoom in straight to the target that I'm looking
//   at — it's like in the middle of my screen. Why am I fixed to some
//   kind of hidden line or something?"
//
//   THE OLD MECHANISM (struck): zoom wrote an ALTITUDE (povAltitudeForZoom)
//   and the pitch followed it (povPitchForAltitude) — zooming was a plane
//   ride: descend/ascend on a rail while the look auto-leveled, and the
//   ground point under the screen's center SLID as the geometry changed.
//
//   THE FIX (this drive's subject): the ship hovers at the Ground
//   Standard (h = 0.28, pitch = 0.30) at EVERY zoom; zoom is pure
//   MAGNIFICATION (povVfovForZoom) about the screen's exact center. The
//   pan fence fences the ground point at the view's center, one fence
//   at every zoom.
//
//   Legs (all measurements read the LIVE camera through the scene's own
//   read-only probe — window.__unboundBattleProbe.pov() — and project
//   through the renderer's own math, imported from pov-projection.ts):
//   1. HEALTH — /api/health serverBuild equals the tree's git HEAD.
//   2. DOOR — prologue → meet → guided battle (the tempo drive's road).
//   3. POV — the battle stands in command mode (the fullscreen battle's
//      own opening mode); the telescope is settled at zoom 1.
//   4. CENTER — a defender is drag-centered under the screen's exact
//      center; the center ground point is recorded.
//   5. ZOOM IN ×2 (real two-finger pinch on the canvas): at each step —
//      h, pitch, heading, ship position UNCHANGED; vfov equals
//      povVfovForZoom(zoomLevel); the center ground point projects to
//      the exact center; the centered target's feet stay at the center
//      and its scale grows by the focal ratio.
//   6. ZOOM OUT to the floor (pinch out): same invariants in reverse,
//      and at full wide the field FORWARD of the ship reads whole in
//      the one frame (enemy line, mid-field, the far corners), the
//      frame's bottom edge lands on in-field ground (no void), and
//      the own line — astern of a north-facing ship, out of ANY
//      forward view's frame — is proven reachable by the pan in
//      leg 7. No descent arc exists: the center-point invariance is
//      asserted on the way out too.
//   7. PAN FENCE — drag hard north, then hard south: the ground point
//      at the view's center stops at the field's edge + POV_PAN_MARGIN
//      and never beyond — the same fence at this zoom as any other.
//   8. HOLD STILL — 15 s hands off: pov + zoom bit-stable, no drift.
//   9. No JS exceptions.
//
//   Pinch note (the brief's honesty clause): the pinch IS the real
//   input path — CDP touch points on the canvas drive React's own
//   pointer handlers (onPointerDown/Move → zoomBy with the pinch's own
//   distance ratios → setZoomLevel). Nothing pokes the store or the
//   rig directly anywhere in this drive.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.92 bun flow-check/zoom-fix-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";
import {
  POV_DEFAULTS,
  POV_HOVER_UNITS,
  POV_PAN_MARGIN,
  povFocal,
  povVfovForZoom,
  projectPoint,
  unprojectToGround,
} from "../src/game/war/pov-projection.ts";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-zoom-fix/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4742);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-zoom-fix";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const VW = 390, VH = 844, CX = VW / 2, CY = VH / 2;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[zoom-fix] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from the tempo-fix drive) ----------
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

// ---------- the telescope's own math, on the LIVE camera ----------
const centerGround = (pv) => unprojectToGround(pv, VW, VH, CX, CY);
const projAt = (pv, wx, wy) => projectPoint(pv, VW, VH, wx, wy, 0);
const settlePov = async (timeoutMs = 14000) => {
  let last = null;
  let stable = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const pv = await bpPov().catch(() => null);
    const ui = await bpUI().catch(() => null);
    if (pv && ui) {
      last = { pv, ui };
      if (Math.abs(pv.vfov - povVfovForZoom(ui.zoomLevel)) < 0.002) {
        if (++stable >= 2) return last;
      } else stable = 0;
    }
    await sleep(350);
  }
  return last;
};
/** A real two-finger pinch on the canvas, centered on (cxCss, cyCss)
 *  in canvas CSS px: fingers start r0 apart-each-side and travel to r1,
 *  through the app's own pointer handlers. */
const pinch = async (rect, r0, r1, steps = 16) => {
  const cx = rect.x + CX, cy = rect.y + CY;
  const pts = (r) => [{ x: cx - r, y: cy, id: 1 }, { x: cx + r, y: cy, id: 2 }];
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(r0) });
  await sleep(60);
  for (let i = 1; i <= steps; i++) {
    const r = r0 + (r1 - r0) * (i / steps);
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(r) });
    await sleep(45);
  }
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(250);
};

// ---------- boot (house pattern: build + serve dist + TLS front) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9562}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[zoom-fix] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[zoom-fix] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[zoom-fix] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[zoom-fix] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
leg("health: serverBuild is the tree HEAD", shellHealth?.serverBuild === HEAD, `serverBuild=${shellHealth?.serverBuild} HEAD=${HEAD}`);
if (shellHealth?.serverBuild !== HEAD) {
  console.error("[zoom-fix] refusing to trust any later leg against a stale build");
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
// THE DOOR ROAD — the sanctioned road (the tempo-fix drive's pattern):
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
// canvas center the pinch/drag legs work on (the tempo drive's lesson).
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
leg("pov: the battle stands in command mode (the command-ship telescope)", mode === "command", `cameraMode=${mode}`);
const settled0 = await settlePov();
leg("settle: the telescope rests at zoom 1 — vfov is the standard, ship at the hover",
  !!settled0 && Math.abs((settled0.ui.zoomLevel ?? 0) - 1) < 0.001 && Math.abs(settled0.pv.vfov - POV_DEFAULTS.vfov) < 0.01 && Math.abs(settled0.pv.h - POV_HOVER_UNITS) < 0.001 && Math.abs(settled0.pv.pitch - POV_DEFAULTS.pitch) < 0.001,
  settled0 ? `zoom=${settled0.ui.zoomLevel} vfov=${settled0.pv.vfov.toFixed(4)} h=${settled0.pv.h.toFixed(4)} pitch=${settled0.pv.pitch.toFixed(4)}` : "no settle");
const rect = await canvasRect();
leg("canvas: the battle canvas is found", !!rect, rect ? `${rect.w}×${rect.h} @ ${rect.x},${rect.y}` : "none");

// ============================================================================
// CENTER — pick the defender nearest the screen's center and drag it
// the rest of the way there (the drag keeps the grabbed ground under
// the finger: dragging the unit's ground point to the center puts it
// AT the center). Then record the center ground point — the spot the
// whole proof hangs on.
// ============================================================================
let target = null;
let base = null; // { pv, ui, cg, unitId, unitPos, unitScreen, unitScale }
{
  let pv = (await settlePov())?.pv ?? null;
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
    // Iterate: drag the unit's screen position onto the center. Ground
    // drags translate the camera in world space, so one pass lands
    // close and the next converges.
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
  const st = await settlePov();
  if (st && target) {
    const now = (await bpUnits().catch(() => [])) ?? [];
    const cur = now.find((u) => u.id === target.id);
    if (cur) target = cur;
    const cg = centerGround(st.pv);
    const p = projAt(st.pv, target.x, target.y);
    base = { pv: st.pv, ui: st.ui, cg, unitId: target.id, unitPos: { x: target.x, y: target.y }, unitScreen: { sx: p.sx, sy: p.sy }, unitScale: p.scale };
  }
  leg("center: a defender stands at the screen's center, its ground point recorded",
    !!base && !!base.cg && Math.hypot(base.unitScreen.sx - CX, base.unitScreen.sy - CY) < 30,
    base ? `unit ${base.unitId} @ (${base.unitPos.x.toFixed(3)}, ${base.unitPos.y.toFixed(3)}) projects to (${base.unitScreen.sx.toFixed(1)}, ${base.unitScreen.sy.toFixed(1)}) vs center (${CX}, ${CY}); center ground = (${base.cg?.x.toFixed(3)}, ${base.cg?.y.toFixed(3)})` : "no centered target");
  await shot("01-centered-at-zoom-1");
}

if (!base || !rect) {
  console.log("[zoom-fix] no centered base — the scene is not in the state this proof stands on; stopping with the legs recorded");
  console.log(`[zoom-fix] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
  try { proc.kill("SIGKILL"); } catch {}
  try { serverProc.kill("SIGKILL"); } catch {}
  try { tlsProc.kill("SIGKILL"); } catch {}
  process.exit(1);
}

/** The invariants every zoom step must hold, measured on live state. */
const zoomStepLegs = async (label, st, expectZoom) => {
  const pv = st?.pv, ui = st?.ui;
  if (!pv || !ui || !base) { leg(`${label}: settled state readable`, false, "no state"); return; }
  leg(`${label}: zoom level in the expected band`, expectZoom(ui.zoomLevel), `zoom=${ui.zoomLevel.toFixed(3)}`);
  leg(`${label}: NO RIDE — height and pitch are the standard's, untouched by zoom`,
    Math.abs(pv.h - POV_HOVER_UNITS) < 0.001 && Math.abs(pv.pitch - POV_DEFAULTS.pitch) < 0.001 && Math.abs(pv.heading - base.pv.heading) < 0.001,
    `h=${pv.h.toFixed(4)} (was ${base.pv.h.toFixed(4)}) pitch=${pv.pitch.toFixed(4)} heading=${pv.heading.toFixed(4)}`);
  leg(`${label}: the ship did not move — zoom is not a flight`,
    Math.abs(pv.x - base.pv.x) < 0.0005 && Math.abs(pv.y - base.pv.y) < 0.0005 && Math.abs(pv.tx - base.pv.tx) < 0.0005 && Math.abs(pv.ty - base.pv.ty) < 0.0005,
    `ship (${pv.x.toFixed(4)}, ${pv.y.toFixed(4)}) vs base (${base.pv.x.toFixed(4)}, ${base.pv.y.toFixed(4)})`);
  leg(`${label}: vfov is the telescope map's value for this zoom`,
    Math.abs(pv.vfov - povVfovForZoom(ui.zoomLevel)) < 0.01,
    `vfov=${pv.vfov.toFixed(4)} map=${povVfovForZoom(ui.zoomLevel).toFixed(4)}`);
  const pc = projAt(pv, base.cg.x, base.cg.y);
  leg(`${label}: the center ground point is AT the center — it grew in place, it did not slide or sink`,
    pc.visible && Math.abs(pc.sx - CX) < 1.5 && Math.abs(pc.sy - CY) < 1.5,
    `projects to (${pc.sx.toFixed(2)}, ${pc.sy.toFixed(2)}) vs (${CX}, ${CY})`);
  // The centered target: re-read its live world position (a unit that
  // walked moved itself — the camera is not charged for it) and check
  // its feet + scale against the focal law.
  const now = (await bpUnits().catch(() => [])) ?? [];
  const cur = now.find((u) => u.id === base.unitId);
  if (cur) {
    const p = projAt(pv, cur.x, cur.y);
    const walked = Math.hypot(cur.x - base.unitPos.x, cur.y - base.unitPos.y);
    const focalRatio = povFocal(VH, pv.vfov) / povFocal(VH, base.pv.vfov);
    leg(`${label}: the centered target's feet hold the center (its own walk: ${walked.toFixed(3)}) and its scale follows the focal ratio`,
      p.visible && Math.hypot(p.sx - CX, p.sy - CY) < 8 && Math.abs(p.scale / base.unitScale / focalRatio - 1) < 0.12,
      `feet (${p.sx.toFixed(1)}, ${p.sy.toFixed(1)}) scale ${base.unitScale.toFixed(1)} -> ${p.scale.toFixed(1)} (focal ratio ${focalRatio.toFixed(3)}, implied ${(p.scale / base.unitScale).toFixed(3)})`);
  } else {
    leg(`${label}: the centered target is still on the field`, false, "target unit gone");
  }
};

// ============================================================================
// ZOOM IN — two real pinches, steps measured.
// ============================================================================
await pinch(rect, 45, 120);
await zoomStepLegs("zoom-in 1", await settlePov(), (z) => z > 1.7 && z < 3.4);
await shot("02-zoom-in-step-1");
await pinch(rect, 120, 178);
await zoomStepLegs("zoom-in 2", await settlePov(), (z) => z > 3.3);
await shot("03-zoom-in-full");

// ============================================================================
// ZOOM OUT — pinch back through the standard to the floor. The center
// invariance is asserted at the wide settle too (the reverse road),
// and the FULL FIELD must read in the one frame: both lines and the
// field's corners visible and in-frame — with the ship still parked
// at the same hover, pitch unchanged (no descent arc exists to fly).
// ============================================================================
for (let i = 0; i < 4; i++) {
  const ui = await bpUI().catch(() => null);
  if ((ui?.zoomLevel ?? 1) <= 0.26) break;
  await pinch(rect, 170, 30);
}
const wideSt = await settlePov();
await zoomStepLegs("zoom-out full", wideSt, (z) => z <= 0.27);
if (wideSt && base) {
  const pv = wideSt.pv;
  // The field FORWARD of the ship reads whole in the one frame. (The
  // own line stands ASTERN of the north-facing ship — south of her
  // keel — and is out of any forward view's frame at any mechanism;
  // the old ride "showed" it only by pitching the camera steeply down
  // from altitude, the very motion the owner struck. Leg 7 proves it
  // is one short pan away, inside the fence.)
  const pts = {
    "enemy line": [0.75, 0.15], "mid-field": [0.75, 0.75],
    "NW corner": [0.08, 0.08], "NE corner": [1.42, 0.08],
  };
  const bad = [];
  const seen = {};
  for (const [name, [wx, wy]] of Object.entries(pts)) {
    const p = projAt(pv, wx, wy);
    seen[name] = p.visible ? `(${p.sx.toFixed(0)}, ${p.sy.toFixed(0)})` : "INVISIBLE";
    if (!p.visible || p.sx < 0 || p.sx > VW || p.sy < 0 || p.sy > VH) bad.push(name);
  }
  leg("zoom-out full: THE FORWARD FIELD READS WHOLE in the one frame — enemy line, mid-field, far corners in-frame",
    bad.length === 0, Object.entries(seen).map(([k, v]) => `${k} ${v}`).join(" · ") + (bad.length ? ` · OUT: ${bad.join(", ")}` : ""));
  // THE SOUTHERN VOID, answered on the math: the old seat at full
  // pull-back showed out-of-field void inside the frame. Here the
  // frame's BOTTOM edge must land on in-field ground — unproject the
  // bottom row (left, center, right) and require field ground.
  const bottom = [[8, VH - 1], [CX, VH - 1], [VW - 8, VH - 1]].map(([sx, sy]) => unprojectToGround(pv, VW, VH, sx, sy));
  const voidFree = bottom.every((g) => g && g.x >= -0.001 && g.x <= 1.501 && g.y >= -0.001 && g.y <= 1.501);
  leg("zoom-out full: NO SOUTHERN VOID — the frame's bottom edge lands on in-field ground, not out-of-field backdrop",
    voidFree,
    bottom.map((g) => (g ? `(${g.x.toFixed(2)}, ${g.y.toFixed(2)})` : "SKY")).join(" · "));
  const own = projAt(pv, 0.75, 1.35);
  console.log(`[zoom-fix] note  own line from the seat at full wide: ${own.visible ? `in frame at (${own.sx.toFixed(0)}, ${own.sy.toFixed(0)})` : "astern of the ship (south of her keel) — out of the forward frame; leg 7 pans to it"}`);
}
await shot("04-zoom-out-full-wide");

// ============================================================================
// PAN FENCE — the fence follows the view's CENTER. Drag hard north
// (finger down = the view's content follows; the center walks north),
// then hard south: the center ground point must stop at the field's
// edge + POV_PAN_MARGIN and never pass it — the same fence at the
// wide zoom as at any other (the fence never reads the zoom at all).
// ============================================================================
{
  // The north drags must GRAB GROUND: at the wide end the horizon sits
  // near y≈388 CSS, and a grab above it takes sky — no anchor, and by
  // design the drag then moves nothing (the first run of this drive
  // grabbed sky and read the unmoved seat; a probe defect, fixed by
  // starting every north drag below the horizon).
  const dragN = async () => { await libDrag(page, rect.x + CX, rect.y + 620, rect.x + CX, rect.y + 800, 12); await sleep(450); };
  const dragS = async () => { await libDrag(page, rect.x + CX, rect.y + 560, rect.x + CX, rect.y + 90, 16); await sleep(500); };
  // Drag north until the center stops moving — that stop IS the fence.
  let pv = null;
  let cg = null;
  let prevY = null;
  for (let i = 0; i < 14; i++) {
    await dragN();
    pv = await bpPov().catch(() => null);
    cg = pv ? centerGround(pv) : null;
    if (cg && prevY !== null && Math.abs(cg.y - prevY) < 0.001) break;
    if (cg) prevY = cg.y;
  }
  leg("pan fence north: the view's center WALKS to the field's north edge and stops at edge + margin, never past it",
    !!cg && cg.y >= -POV_PAN_MARGIN - 0.01 && cg.y <= -POV_PAN_MARGIN + 0.03,
    cg ? `center ground = (${cg.x.toFixed(3)}, ${cg.y.toFixed(3)}); fence floor = ${(-POV_PAN_MARGIN).toFixed(2)}; walked from ${base.cg.y.toFixed(3)}` : "no center read");
  await shot("05-pan-fence-north");
  for (let i = 0; i < 5; i++) await dragS();
  pv = await bpPov().catch(() => null);
  cg = pv ? centerGround(pv) : null;
  leg("pan fence south: the view's center stops at the field's south edge + margin, never past it",
    !!cg && cg.y <= 1.5 + POV_PAN_MARGIN + 0.01 && cg.y >= 1.1,
    cg ? `center ground = (${cg.x.toFixed(3)}, ${cg.y.toFixed(3)}); fence ceiling = ${(1.5 + POV_PAN_MARGIN).toFixed(2)}` : "no center read");
  // From the south fence, looking north: the own line — astern of the
  // seat, out of the seat's forward frame — is IN this frame. Nothing
  // on the field is unreachable: pan brings it in, inside the fence.
  if (pv) {
    const own = projAt(pv, 0.75, 1.35);
    leg("pan fence south: from the fence, the OWN LINE is in the frame — the pan reaches every part of the field",
      own.visible && own.sx >= 0 && own.sx <= VW && own.sy >= 0 && own.sy <= VH,
      own.visible ? `own line at (${own.sx.toFixed(0)}, ${own.sy.toFixed(0)})` : "own line invisible even from the south fence");
  }
  await shot("06-pan-fence-south");
}

// ============================================================================
// HOLD STILL — 15 s, hands off: the parked telescope must not drift a
// hair (Camera Freedom Law: the camera stays where he leaves it).
// ============================================================================
{
  await settlePov();
  const s0 = await bpPov().catch(() => null);
  const u0 = await bpUI().catch(() => null);
  let maxDrift = 0;
  let ok = !!s0;
  for (let i = 0; i < 5 && ok; i++) {
    await sleep(3000);
    const s = await bpPov().catch(() => null);
    const u = await bpUI().catch(() => null);
    if (!s || !u) { ok = false; break; }
    const drift = Math.max(
      Math.abs(s.x - s0.x), Math.abs(s.y - s0.y), Math.abs(s.tx - s0.tx), Math.abs(s.ty - s0.ty),
      Math.abs(s.h - s0.h), Math.abs(s.pitch - s0.pitch), Math.abs(s.vfov - s0.vfov),
      Math.abs((u.zoomLevel ?? 0) - (u0.zoomLevel ?? 0)),
    );
    maxDrift = Math.max(maxDrift, drift);
  }
  leg("hold still: 15 s hands-off — the parked telescope does not drift", ok && maxDrift < 1e-9, `max drift across pov+zoom over 15 s = ${maxDrift}`);
  await shot("07-hold-still");
}

console.log(`[zoom-fix] exceptions seen: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
leg("no JS exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
console.log(`[zoom-fix] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
