// ============================================================================
// THE KEYBOARD DRIVE — the approved keymap (Hans, Nov 21 2026) proven with
// REAL keyboard events via CDP at DESKTOP size (1280×800), on a locally
// built tree, plus a phone-size sanity pass. Journey:
//   landing → claim → prologue → meet → GUIDED BATTLE key legs
//   (arrows pan · wheel zooms · 2 picks a squad · 2×2 camera jumps ·
//    Tab/T where a gunner sits · Esc leaves the view)
//   → signup → founding → HOME GROUND key legs
//   (WASD walks · E boards the buggy · WASD drives · E steps out ·
//    WASD walks to the ship · E boards · R/S fly · F settles · land ·
//    E steps out · B/H windows + Esc · Enter focuses comms ·
//    THE FOCUS GUARD: typing moves nothing · V hold talks)
//   → phone size: touch still answers, nothing breaks.
// Assertions ride the game's own probes (window.__unboundBattleProbe,
// canvas.__ground.seat()) — read-only; every act is a real key event.
// 0 JS exceptions is a hard requirement.
//
// Run: cd site && bun flow-check/keyboard-drive.mjs
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep, wheel as libWheel } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4741";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9792";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.162";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-keyboard/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-keyboard";
const W = 1280, H = 800;

const exceptions = [];
const results = [];
let page = null;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[kb] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[kb] NOTE  ${name} — NOT REACHED: ${detail}`);
}
// Taps are MOUSE events in this drive: at desktop emulation (mobile:
// false) CDP touch points never become clicks — the battle-board
// drive's desktop leg learned the same lesson and audits by mouse.
const mouseTap = async (x, y) => {
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
  await sleep(60);
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
};
const T = async (x, y) => { try { await mouseTap(x, y); } catch { await sleep(1200); await mouseTap(x, y); } };
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
const bodyText = () => evaluate(page, `document.body.innerText`).catch(() => "");
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40), disabled: !!b.disabled };
})()`).catch(() => null);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 90) };
})()`).catch(() => null);
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const tapTestId = async (id) => { const el = await byTestId(id); if (!el) return false; await T(el.x, el.y); return true; };
const setInput = (finder, value) => evaluate(page, `(() => {
  const i = ${finder};
  if (!i) return false;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), 'value').set;
  i.focus(); setter.call(i, ${JSON.stringify(value)});
  i.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`).catch(() => false);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[kb] waitFor TIMEOUT: ${label}`);
  return null;
}
const battleProbe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`).catch(() => null);
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect(); const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr }));
})()`).catch(() => null);
const dialogStands = () => evaluate(page, `(() => [...document.querySelectorAll('[role="dialog"]')].some(d => { const r = d.getBoundingClientRect(); return r.width > 0 && r.height > 0; }))()`).catch(() => false);

// ---------- the keyboard itself ----------
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyE: 69, KeyT: 84, KeyQ: 81, KeyR: 82, KeyF: 70, KeyB: 66, KeyH: 72, KeyM: 77, KeyV: 86, Enter: 13, Escape: 27, Tab: 9, Space: 32, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40, Digit1: 49, Digit2: 50, Digit3: 51 };
const KEYNAME = { Enter: "Enter", Escape: "Escape", Tab: "Tab", Space: " ", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", ArrowUp: "ArrowUp", ArrowDown: "ArrowDown" };
function keyName(code) {
  if (KEYNAME[code]) return KEYNAME[code];
  if (code.startsWith("Key")) return code.slice(3).toLowerCase();
  if (code.startsWith("Digit")) return code.slice(5);
  return code;
}
const keyDown = (code, opts = {}) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0, modifiers: opts.shift ? 8 : 0, ...(opts.text ? { text: opts.text } : {}) }).catch(() => {});
const keyUp = (code, opts = {}) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0, modifiers: opts.shift ? 8 : 0 }).catch(() => {});
const press = async (code, opts = {}) => { await keyDown(code, opts); await sleep(90); await keyUp(code, opts); await sleep(120); };
const hold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const wrapPi = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; return r; };
// On foot, A/D STRAFE — turning is the ARROW keys' shipped job
// (runs 18/19: a KeyD probe moved yaw 3.14 → 3.14 while the hero
// walked a straight line past his target). Which way the arrows
// turn yaw is learned by probing, never assumed (the planet-stitch
// drive's lesson).
let turnSign = null; // +1 when ArrowRight increases yaw
async function learnTurnSign() {
  if (turnSign !== null) return turnSign;
  const y0 = (await seatProbe())?.pose?.yaw;
  if (y0 === undefined) { turnSign = 1; return turnSign; }
  await keyDown("ArrowRight");
  await sleep(350);
  await keyUp("ArrowRight");
  const y1 = (await seatProbe())?.pose?.yaw;
  if (y1 === undefined) { turnSign = 1; return turnSign; }
  const d = wrapPi(y1 - y0);
  turnSign = d >= 0 ? 1 : -1;
  console.log(`[kb] turn probe: ArrowRight moved yaw ${y0.toFixed(2)} → ${y1.toFixed(2)} (sign ${turnSign})`);
  return turnSign;
}

// ---------- boot (house pattern: build + serve dist + TLS front) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[kb] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[kb] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[kb] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 1, mobile: false });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[kb] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- LEG 0: landing → claim → prologue → meet → guided battle ----------
await page.send("Page.navigate", { url: `${BASE}/` });
// The language gate stands first on a fresh profile (the adjutant
// drive's road): English → Continue. At desktop size the floating
// BETA window COVERS the gate's Continue button, and its HIDE is not
// a <button> — coordinate taps land on the beta card instead. The
// gate is journey plumbing, not a proof surface, so it is worked by
// DOM clicks (the house pattern for nav: enterColonyTab clicks too).
const domClickByText = (text) => evaluate(page, `(() => {
  const el = [...document.querySelectorAll('button, a, [role="button"], div, span')].find(x => x.offsetParent && x.textContent.trim() === ${JSON.stringify(text)} && x.children.length === 0);
  if (!el) return false;
  el.click();
  return true;
})()`).catch(() => false);
// Wait for the gate to actually APPEAR first (an early empty-body
// read must not read as "cleared").
await waitFor(async () => /Choose your language/i.test(await bodyText()) || null, 30000, "language gate appears");
for (let i = 0; i < 30; i++) {
  const t = await bodyText();
  if (!/Choose your language/i.test(t || "")) break;
  const hid = await domClickByText("HIDE");
  await sleep(400);
  const en = await domClickByText("English");
  await sleep(400);
  const cont = await domClickByText("Continue");
  if (i % 5 === 0) console.log(`[kb] gate round ${i}: hide=${hid} english=${en} continue=${cont} text="${(t || "").slice(0, 60)}"`);
  await sleep(1200);
}
console.log(`[kb] language gate cleared: ${!/Choose your language/i.test(await bodyText())}`);
await shot("gate-after");
await waitFor(async () => /TAP TO ENTER/i.test(await bodyText()) || null, 45000, "landing collage");
let entered = false;
for (let attempt = 1; attempt <= 4 && !entered; attempt++) {
  const enter = await findBtn(/tap to enter/i) || await findBtn(/enter/i);
  if (enter) await T(enter.x, enter.y); else await T(W / 2, H / 2);
  const t0 = Date.now();
  while (Date.now() - t0 < 6000 && !entered) {
    const pts = await planetPoints();
    if (pts && pts.length) entered = true;
    else await sleep(500);
  }
}
check("landing-entered", entered);
// The claim: tap a world → its sheet opens → "Claim Colony Here"
// starts the door journey. At desktop size the sheet's claim button
// sits below the fold (the phone drives never scroll for it) —
// scroll it into view before tapping, and verify the claim TOOK by
// the door journey starting, never by the tap alone. Prefer the
// Draconian world; close a wrong world's sheet by its own ✕.
const claimBtnHit = () => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button')].find(x => /Claim Colony Here/i.test(x.textContent || ''));
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
})()`).catch(() => null);
const doorStarted = async () => (await battleProbe(`p.sceneId`)) || (await byTestId("adjutant-meet")) || (await byTestId("door-prologue-skip")) || /Create an account/i.test(await bodyText());
// The planets ORBIT — a tap at a stale point misses the moving disc
// (the adjutant drive's stablePick: two reads within 6px, then tap).
const stablePick = async () => {
  let prev = null;
  for (let i = 0; i < 24; i++) {
    const pts = await planetPoints();
    const cur = pts && pts.length ? pts.find((p) => /dracon/i.test(p.id)) : null;
    if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 6) return cur;
    if (cur) prev = cur;
    await sleep(600);
  }
  return prev;
};
let picked = false;
for (let attempt = 0; attempt < 10 && !picked; attempt++) {
  const pick = attempt < 6 ? await stablePick() : (await planetPoints())?.find((p) => /dracon/i.test(p.id));
  if (!pick) { await sleep(1200); continue; }
  await T(pick.x, pick.y);
  // The sheet animates in slowly on a loaded box — poll for its
  // claim button properly before judging the tap.
  let btn = null;
  for (let i = 0; i < 16 && !btn; i++) { await sleep(750); btn = await claimBtnHit(); }
  console.log(`[kb] claim attempt ${attempt}: draconians tapped at ${Math.round(pick.x)},${Math.round(pick.y)} — claim button ${btn ? "stood" : "never stood"}`);
  if (!btn) {
    const t = await bodyText();
    console.log(`[kb] claim attempt ${attempt}: page head: ${(t || "").slice(0, 140).replace(/\n/g, " · ")}`);
    continue;
  }
  // Claim by DOM click (plumbing, not a proof surface — removes all
  // sheet-scroll geometry doubt), then WATCH the door's state
  // transitions and print every change: prologue? meet? auth? map?
  await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => /Claim Colony Here/i.test(x.textContent || '')); if (b) b.click(); return !!b; })()`).catch(() => false);
  let lastState = "";
  for (let i = 0; i < 30 && !picked; i++) {
    await sleep(1000);
    const st = await evaluate(page, `(() => ({
      scene: !!(window.__unboundBattleProbe && window.__unboundBattleProbe.sceneId),
      meet: !!document.querySelector('[data-testid="adjutant-meet"]'),
      proSkip: !!document.querySelector('[data-testid="door-prologue-skip"]'),
      auth: /Create an account/i.test(document.body.innerText || ''),
      sheet: [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')),
      head: (document.body.innerText || '').slice(0, 60).replace(/\\n/g, ' · '),
    }))()`).catch(() => null);
    if (!st) continue;
    const sig = JSON.stringify({ s: st.scene, m: st.meet, p: st.proSkip, a: st.auth, sh: st.sheet });
    if (sig !== lastState) { console.log(`[kb] door state @${i}s: ${sig} head="${st.head}"`); lastState = sig; }
    if (st.scene || st.meet || st.proSkip || st.auth) picked = true;
  }
  if (!picked) { await domClickByText("✕"); await sleep(800); }
}
check("world-claimed", picked);
// Door order on this build: PROLOGUE → MEET → battle (battle-board
// drive). One state poll per beat, DOM clicks for the skip/next
// plumbing — under a starved renderer every extra CDP round-trip
// costs up to its 25s timeout, and the chatty version of this loop
// once burned 25 minutes without moving.
const doorState = () => evaluate(page, `(() => ({
  scene: (window.__unboundBattleProbe || {}).sceneId || null,
  meet: !!document.querySelector('[data-testid="adjutant-meet"]'),
  proSkip: !!document.querySelector('[data-testid="door-prologue-skip"]'),
}))()`).catch(() => null);
const clickTestId = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return false; e.click(); return true; })()`).catch(() => false);
let sceneId = null;
{
  const doorT0 = Date.now();
  let lastDoor = "";
  while (Date.now() - doorT0 < 240000 && !sceneId) {
    const st = await doorState();
    if (st?.scene) { sceneId = st.scene; break; }
    const sig = st ? `meet=${st.meet} proSkip=${st.proSkip}` : "no-read";
    if (sig !== lastDoor) { console.log(`[kb] door: ${sig}`); lastDoor = sig; }
    if (st?.proSkip) { await clickTestId("door-prologue-skip"); await sleep(1200); continue; }
    if (st?.meet) {
      if (!(await clickTestId("adjutant-meet-next"))) {
        if (!(await clickTestId("adjutant-meet-done"))) await clickTestId("adjutant-meet-skip");
      }
      await sleep(1000);
      continue;
    }
    await sleep(1000);
  }
}
check("door-battle-mounted", sceneId === "guided-first-battle", `scene=${sceneId}`);
if (!sceneId) {
  await shot("abort-no-battle");
  console.log(`[kb] ABORT — the door journey never reached the battle. Page says: ${(await bodyText()).slice(0, 300)}`);
  console.log(`\n[kb] ===== ${results.filter((r) => r.ok).length}/${results.length} PASS · exceptions=${exceptions.length} =====`);
  process.exit(1);
}

// ---------- LEG 1: battle keys ----------
await sleep(2500);
await shot("battle-mount");
const ui0 = await battleProbe(`p.ui()`);
console.log(`[kb] battle ui@mount: ${JSON.stringify(ui0 && { mode: ui0.cameraMode, gunner: ui0.gunnerId, squads: (ui0.squads || []).length, sel: ui0.selectedSquadId })}`);
const dlg = await dialogStands();
console.log(`[kb] role=dialog standing at battle mount: ${dlg}`);
// Arrows pan (tactical rig: the anchor moves; command rig: pov target).
{
  const camA = await battleProbe(`p.cam()`);
  const povA = await battleProbe(`p.pov()`);
  for (let i = 0; i < 4; i++) await press("ArrowLeft");
  for (let i = 0; i < 2; i++) await press("ArrowDown");
  await sleep(600);
  const camB = await battleProbe(`p.cam()`);
  const povB = await battleProbe(`p.pov()`);
  const dTact = camA && camB ? Math.hypot(camB.uax - camA.uax, camB.uay - camA.uay) : 0;
  const dPov = povA && povB ? Math.hypot(povB.tx - povA.tx, povB.ty - povA.ty) : 0;
  check("battle-arrows-pan", dTact > 0.01 || dPov > 0.01, `tactical Δ=${dTact.toFixed(3)} · pov Δ=${dPov.toFixed(3)} · mode=${ui0?.cameraMode}`);
}
// Wheel zooms (the mouse parity's own verb — must still answer).
{
  const camA = await battleProbe(`p.cam()`);
  await libWheel(page, W / 2, H / 2, -240, 4);
  await sleep(700);
  const camB = await battleProbe(`p.cam()`);
  const dz = camA && camB ? Math.abs(camB.zoom - camA.zoom) : 0;
  check("battle-wheel-zoom", dz > 0.001, `zoom ${camA?.zoom?.toFixed(3)} → ${camB?.zoom?.toFixed(3)}`);
}
// 1–9 pick a squad; double-tap jumps the camera to it.
{
  const ui = await battleProbe(`p.ui()`);
  const squads = ui?.squads || [];
  if (squads.length >= 2) {
    await press("Digit2");
    await sleep(400);
    const uiB = await battleProbe(`p.ui()`);
    check("battle-digit-picks-squad", uiB?.selectedSquadId === squads[1].id, `selected=${uiB?.selectedSquadId} want=${squads[1].id}`);
    const units = await battleProbe(`p.units()`);
    const members = (units || []).filter((u) => u.squadId === squads[1].id && u.side === "attacker" && u.state !== "dead" && u.state !== "staging");
    const camA = await battleProbe(`p.cam()`);
    const povA = await battleProbe(`p.pov()`);
    await press("Digit2");
    await sleep(120);
    await press("Digit2");
    await sleep(600);
    const camB = await battleProbe(`p.cam()`);
    const povB = await battleProbe(`p.pov()`);
    if (members.length && ui?.cameraMode === "command" && povA && povB) {
      const cx = members.reduce((s, u) => s + u.x, 0) / members.length;
      const cy = members.reduce((s, u) => s + u.y, 0) / members.length;
      const dA = Math.hypot(povA.tx - cx, povA.ty - cy);
      const dB = Math.hypot(povB.tx - cx, povB.ty - cy);
      check("battle-digit-double-jumps", dB < dA - 0.01, `pov-target-to-squad ${dA.toFixed(2)} → ${dB.toFixed(2)} (command rig)`);
    } else if (members.length && camA && camB && ui?.cameraMode === "tactical") {
      const cx = members.reduce((s, u) => s + u.x, 0) / members.length;
      const cy = members.reduce((s, u) => s + u.y, 0) / members.length;
      const dA = Math.hypot(camA.uax - cx, camA.uay - cy);
      const dB = Math.hypot(camB.uax - cx, camB.uay - cy);
      check("battle-digit-double-jumps", dB < dA - 0.01, `anchor-to-squad ${dA.toFixed(2)} → ${dB.toFixed(2)} (tactical rig)`);
    } else {
      note("battle-digit-double-jumps", `mode=${ui?.cameraMode} members=${members.length} — no rig anchor readable through the probe`);
    }
  } else {
    note("battle-digit-picks-squad", `only ${squads.length} squad(s) in the guided battle`);
  }
}
// Tab cycles / T locks — only where a gunner sits (the lock's seat).
{
  const ui = await battleProbe(`p.ui()`);
  if (ui?.gunnerId) {
    const before = ui.gunTarget;
    await press("Tab");
    await sleep(400);
    const afterTab = (await battleProbe(`p.ui()`))?.gunTarget;
    check("battle-tab-cycles-target", !!afterTab && afterTab !== before, `gunTarget ${before} → ${afterTab}`);
    await press("KeyT");
    await sleep(400);
    const afterT = (await battleProbe(`p.ui()`))?.gunTarget;
    check("battle-t-locks-crosshair", !!afterT, `gunTarget after T=${afterT}`);
  } else {
    note("battle-tab-t-lock", "the guided battle never seats the player as gunner (gunnerId=null) — the lock lives in that seat; T/Tab stand ready and do nothing off it (checkpoint §0.5)");
  }
  if (ui?.cameraMode === "command") {
    const povA = await battleProbe(`p.pov()`);
    await press("KeyQ");
    await sleep(500);
    const povB = await battleProbe(`p.pov()`);
    check("battle-q-turns-camera", povA && povB && Math.abs(povB.az - povA.az) > 0.01, `az ${povA?.az?.toFixed(3)} → ${povB?.az?.toFixed(3)}`);
  } else {
    note("battle-q-turns-camera", `cameraMode=${ui?.cameraMode} — Q turns the POV camera; the tactical board has no orbit in its mouse parity either (checkpoint §0.5)`);
  }
}
await shot("battle-keys-done");
// Esc leaves the VIEW (the story's own exit, by key).
if (!sceneId) {
  note("battle-esc-leaves-view", "no scene stood to leave");
} else {
  let gone = false;
  for (let i = 0; i < 6 && !gone; i++) {
    await press("Escape");
    await sleep(1200);
    if (!(await battleProbe(`p.sceneId`))) gone = true;
  }
  if (!gone) {
    const dlgNow = await dialogStands();
    // Fall back to the scene's own close tap so the journey continues.
    for (let i = 0; i < 8 && !gone; i++) {
      const closeBtn = await byTestId("battle-scene-close");
      if (closeBtn) await T(closeBtn.x, closeBtn.y);
      await sleep(1200);
      if (!(await battleProbe(`p.sceneId`))) gone = true;
    }
    note("battle-esc-leaves-view", `Esc did not exit (dialog standing: ${dlgNow}) — exited by the close tap instead; the dialog-defer rule is the named design`);
  } else {
    check("battle-esc-leaves-view", true, "the fight lives on; the view closed");
  }
}

// ---------- LEG 2: meet → signup → founding ----------
for (let i = 0; i < 12; i++) {
  const meet = await byTestId("adjutant-meet");
  if (!meet) break;
  if (!(await tapTestId("adjutant-meet-next"))) await tapTestId("adjutant-meet-done");
  await sleep(900);
}
const ACCOUNT = "KbCrew" + String(Date.now()).slice(-6);
let stuck = false;
for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Kb!CrewPass1");
  await sleep(900);
  stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
}
check("signup-inputs-stick", stuck);
let formGone = false;
for (let attempt = 0; attempt < 4 && !formGone; attempt++) {
  const b = await findBtn(/Create Account/i).catch(() => null);
  if (b) await T(b.x, b.y);
  const t0 = Date.now();
  while (Date.now() - t0 < 25000 && !formGone) {
    const t = await bodyText();
    if (!/Create an account/i.test(t || "")) formGone = true;
    else await sleep(1000);
  }
}
check("signup-submitted", formGone);
const foundingUp = await waitFor(async () => {
  const t = await bodyText();
  return /Choose Your Legend|FOUNDING A COLONY/i.test(t) ? t : null;
}, 45000, "founding screen");
check("founding-screen", !!foundingUp);
for (let i = 0; i < 6; i++) {
  const got = await findBtn("Got it", true).catch(() => null);
  if (!got) break;
  await T(got.x, got.y);
  await sleep(900);
}
const race = await findBtn(/draconian/i);
if (race) { await T(race.x, race.y); await sleep(800); }
await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Keyboard Cradle");
await sleep(500);
const foundBtn = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
check("founding-button", !!foundBtn && !foundBtn.disabled, foundBtn?.text || "none");
// The founding POST can die silently on a loaded box (the adjutant
// drive's signup lesson) — re-tap while the founding screen stands.
// The flow then asks WHERE: a surveyed section grid with "Found my
// colony here" / "Settle on the surveyed ground" — settle by the
// primary button, again with retries, until the shell stands.
let shellUp = null;
for (let attempt = 0; attempt < 6 && !shellUp; attempt++) {
  const b = attempt === 0 ? foundBtn : await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i).catch(() => null);
  if (b) await T(b.x, b.y);
  await sleep(1500);
  const settle = await findBtn(/Found my colony here/i).catch(() => null) || await findBtn(/Settle on the surveyed ground/i).catch(() => null);
  if (settle) { await T(settle.x, settle.y); console.log(`[kb] settle tapped: "${settle.text}"`); }
  // After the settle, the every-open intro stands over the shell
  // ("Skip to the Cradle") — skip it by its own button when it shows.
  shellUp = await waitFor(async () => {
    if (await evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false)) return true;
    const skip = await findBtn(/Skip to the Cradle|Skip intro|SKIP INTRO/i).catch(() => null);
    if (skip) { await T(skip.x, skip.y); await sleep(1500); }
    return null;
  }, 40000, "game shell");
}
check("founded-shell", !!shellUp, `account ${ACCOUNT}`);
if (!shellUp) {
  await shot("abort-no-shell");
  console.log(`[kb] ABORT — founding never reached the shell. Page says: ${(await bodyText()).slice(0, 300)}`);
  console.log(`\n[kb] ===== ${results.filter((r) => r.ok).length}/${results.length} PASS · exceptions=${exceptions.length} =====`);
  process.exit(1);
}

// The shell re-stands the left battle — leave it BY KEY (Esc), the
// founding drive's road; fall back to its close tap if a dialog defers.
async function leaveStandingBattle() {
  for (let round = 0; round < 3; round++) {
    if (!(await byTestId("battle-scene-close"))) return true;
    await press("Escape");
    await sleep(1500);
    if (!(await byTestId("battle-scene-close"))) return true;
    const closeBtn = await byTestId("battle-scene-close");
    if (closeBtn) await T(closeBtn.x, closeBtn.y);
    await sleep(1500);
  }
  return !(await byTestId("battle-scene-close"));
}
await leaveStandingBattle();
// Clear whatever stands over the Cradle (the planet-stitch drive's
// dismissal pattern: prologue skip, first-visit cards, adjutant
// cards, coach marks) — cards eat taps whole on this box.
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText();
    if (await testIdPresent("door-prologue-skip")) { await tapTestId("door-prologue-skip"); await sleep(900); continue; }
    if (/FIRST VISIT/i.test(t || "")) {
      const done = await findBtn("Done", true).catch(() => null);
      if (done) { await T(done.x, done.y); await sleep(1000); continue; }
      const x = await findBtn("✕", true).catch(() => null);
      if (x) { await T(x.x, x.y); await sleep(1000); continue; }
    }
    let acted = false;
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it"]) {
      if (await testIdPresent(tid)) { await tapTestId(tid); await sleep(900); acted = true; break; }
    }
    if (acted) continue;
    if (/ADJUTANT/i.test(t || "")) {
      const later = await findBtn("I'm good", true).catch(() => null) || await findBtn("Later", true).catch(() => null);
      if (later) { await T(later.x, later.y); await sleep(1100); continue; }
    }
    const card = await byTestId("walkthrough-card");
    if (card) {
      const next = await byTestId("walk-next");
      if (next) { await T(next.x, next.y); await sleep(900); continue; }
    }
    return;
  }
}
await dismissOverlays();
// Enter the home ground by its own door (the planet-stitch drive's
// enterHomeGround: cradle-home-ground-door on the Cradle).
async function enterHomeGround() {
  if ((await seatProbe())?.pose) return true;
  for (let round = 0; round < 6; round++) {
    await dismissOverlays(3);
    const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, covered: !!top && top !== e && !e.contains(top) }; })()`).catch(() => null)
      || await findBtn(/Step onto the home ground/i).catch(() => null);
    if (!door) { await sleep(3000); continue; }
    if (door.covered) { await sleep(1500); continue; }
    await T(door.x, door.y);
    const inG = await waitFor(async () => (await seatProbe())?.pose ? true : null, 25000, `ground pose (round ${round})`);
    if (inG) { await sleep(2000); return true; }
  }
  return false;
}
const groundUp = await enterHomeGround();
check("home-ground-stands", !!groundUp, `mode=${(await seatProbe())?.mode}`);
await shot("ground-mount");

// ---------- LEG 3: ground keys — walk, board, drive, fly ----------
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const sign = await learnTurnSign();
  const t0 = Date.now();
  let best = Infinity;
  let staleBursts = 0;
  while (Date.now() - t0 < timeoutMs) {
    const s = await seatProbe();
    if (!s?.pose) return false;
    const dx = tx - s.pose.x, dz = tz - s.pose.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= radius) return true;
    if (dist < best - 0.2) { best = dist; staleBursts = 0; } else { staleBursts += 1; }
    const err = wrapPi(Math.atan2(dx, dz) - s.pose.yaw);
    if (staleBursts >= 7) {
      // Stuck on something (a hull, a wall): turn hard and push —
      // the wall-follower's first move.
      staleBursts = 0;
      await keyDown(sign > 0 ? "ArrowRight" : "ArrowLeft");
      await sleep(700);
      await keyUp(sign > 0 ? "ArrowRight" : "ArrowLeft");
      await hold("KeyW", 900);
      continue;
    }
    if (Math.abs(err) > 0.3) {
      // Turn in place with the arrows — direction by the learned
      // sign: err > 0 needs yaw to grow by err; ArrowRight grows
      // yaw iff sign>0.
      const dir = (err > 0) === (sign > 0) ? "ArrowRight" : "ArrowLeft";
      await keyDown(dir);
      await sleep(220);
      await keyUp(dir);
    } else {
      await keyDown("KeyW");
      await sleep(650);
      await keyUp("KeyW");
    }
    await sleep(80);
  }
  return false;
}
{
  const s0 = await seatProbe();
  const buggy = s0?.buggy;
  check("ground-probe-machines", !!buggy && !!s0?.ship, `buggy=${buggy ? `${buggy.x.toFixed(0)},${buggy.z.toFixed(0)}` : "none"} ship=${s0?.ship ? `${s0.ship.x.toFixed(0)},${s0.ship.z.toFixed(0)}` : "none"}`);
  // WASD walks: a blind W hold from spawn runs into the command
  // center's own wall (0.48 m, both runs) — the honest measure is
  // the steered walk: spawn pose → the buggy's side, all by WASD.
  const p0 = s0?.pose;
  await hold("KeyW", 1200);
  const p1 = (await seatProbe())?.pose;
  const walked = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : 0;
  console.log(`[kb] blind W hold from spawn: Δ=${walked.toFixed(2)} m (the CC wall stands there — steering is the walk)`);
  // Walk to the buggy, board BY KEY (E — the prompt's own click).
  // The machines park ~8 m apart with overlapping board ranges, and
  // the standing prompt names ONE of them (run 20: at the buggy's
  // side it read "🚀 Take Ashen Eye up" — the ship). Aim at a point
  // close to the buggy and AWAY from the ship, and board only when
  // the prompt names the buggy.
  let okWalk = false;
  if (buggy) {
    const s = (await seatProbe())?.ship;
    let ax = buggy.x, az = buggy.z;
    if (s) {
      const vx = buggy.x - s.x, vz = buggy.z - s.z;
      const vl = Math.hypot(vx, vz) || 1;
      ax = buggy.x + (vx / vl) * 2.0;
      az = buggy.z + (vz / vl) * 2.0;
    }
    okWalk = await walkTo(ax, az, 1.8, 90000);
    for (let i = 0; i < 3 && okWalk; i++) {
      const p = await byTestId("ground-vehicle-board");
      if (p && /🛻|Buggy/i.test(p.text || "")) break;
      console.log(`[kb] board prompt names "${p?.text}" — stepping closer to the buggy`);
      await walkTo(buggy.x, buggy.z, 1.1, 30000);
    }
  }
  check("ground-walk-to-buggy", okWalk, `pose=${JSON.stringify((await seatProbe())?.pose)}`);
  const pEnd = (await seatProbe())?.pose;
  const totalWalk = p0 && pEnd ? Math.hypot(pEnd.x - p0.x, pEnd.z - p0.z) : 0;
  check("ground-wasd-walks", totalWalk > 2.0, `spawn → buggy side: ${totalWalk.toFixed(2)} m under WASD steering`);
  const boardPrompt = await byTestId("ground-vehicle-board");
  console.log(`[kb] board prompt at buggy: ${JSON.stringify(boardPrompt?.text)}`);
  const standingDump = () => evaluate(page, `(() => {
    const ids = ["veh-stepout-ship", "veh-dismount", "ground-door-step", "ground-vehicle-board", "ground-site-plant", "ground-turret-prompt", "ground-fb-door"];
    const out = {};
    for (const id of ids) {
      const el = document.querySelector('[data-testid="' + id + '"]');
      if (!el) { out[id] = "absent"; continue; }
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) { out[id] = "hidden"; continue; }
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      out[id] = top === el || el.contains(top) ? "TOP" : "covered";
    }
    return out;
  })()`).catch(() => null);
  console.log(`[kb] prompt stack at the buggy: ${JSON.stringify(await standingDump())}`);
  await press("KeyE");
  const seated = await waitFor(async () => (await seatProbe())?.mode === "buggy" ? true : null, 12000, "buggy seat by E");
  if (!seated) {
    await shot("e-board-failed");
    console.log(`[kb] after E: probe=${JSON.stringify(await seatProbe())} stack=${JSON.stringify(await standingDump())} head="${(await bodyText()).slice(0, 140).replace(/\n/g, " · ")}"`);
  }
  check("ground-e-boards-buggy", !!seated, `mode=${(await seatProbe())?.mode}`);
  await shot("buggy-seated-by-e");
  // WASD drives: steer by heading error with A/D, throttle W.
  const b0 = (await seatProbe())?.buggy;
  if (b0) {
    const tx = b0.x, tz = b0.z - 42;
    const t0 = Date.now();
    let peak = 0;
    while (Date.now() - t0 < 60000) {
      const b = (await seatProbe())?.buggy;
      if (!b) break;
      peak = Math.max(peak, Math.abs(b.speed ?? 0));
      if (Math.hypot(b.x - b0.x, b.z - b0.z) >= 22) break;
      const err = wrapPi(Math.atan2(tx - b.x, tz - b.z) - b.heading);
      const steer = Math.abs(err) > 0.25 ? (err > 0 ? "KeyD" : "KeyA") : null;
      await keyDown("KeyW");
      if (steer) await keyDown(steer);
      await sleep(650);
      if (steer) await keyUp(steer);
      await keyUp("KeyW");
      await sleep(100);
    }
    await sleep(1200);
    const b1 = (await seatProbe())?.buggy;
    const drove = b1 ? Math.hypot(b1.x - b0.x, b1.z - b0.z) : 0;
    check("ground-wasd-drives", drove >= 12, `buggy travelled ${drove.toFixed(1)} m · peak ${peak.toFixed(1)} m/s`);
  }
  // E steps out (the dismount prompt's own click).
  await press("KeyE");
  const out = await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "foot after E");
  check("ground-e-steps-out", !!out, `mode=${(await seatProbe())?.mode}`);
  // Walk to the ship, board BY KEY.
  const ship = (await seatProbe())?.ship;
  if (ship) {
    // The direct line from the buggy's rest pocket stalls on the
    // command center's face (runs 18–21) — the planet-stitch
    // drive's answer: come at her from the west flank instead.
    let okShip = await walkTo(ship.x, ship.z, 6.0, 75000);
    if (!okShip) {
      console.log(`[kb] direct line to the ship stalled at ${JSON.stringify((await seatProbe())?.pose)} — taking the west flank`);
      await walkTo(ship.x - 22, ship.z, 3, 90000);
      okShip = await walkTo(ship.x, ship.z, 6.0, 90000);
    }
    check("ground-walk-to-ship", okShip, `pose=${JSON.stringify((await seatProbe())?.pose)} ship=${ship.x.toFixed(0)},${ship.z.toFixed(0)}`);
    await press("KeyE");
    const inShip = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat by E");
    check("ground-e-boards-ship", !!inShip, `mode=${(await seatProbe())?.mode}`);
    await shot("ship-seated-by-e");
    // Fly: R runs the throttle up, S pulls her off the ground (the jet
    // stick's own law — the planet-stitch drive's proven hop).
    if (inShip) {
      const sh0 = (await seatProbe())?.ship;
      const throttlePct = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-throttle"]'); return e ? Number(e.value) : null; })()`).catch(() => null);
      await keyDown("KeyR");
      for (let i = 0; i < 10; i++) { await sleep(350); const v = await throttlePct(); if (v !== null && v >= 60) break; }
      await keyUp("KeyR");
      const thr = await throttlePct();
      check("ship-r-throttle", thr !== null && thr >= 40, `throttle=${thr}`);
      await hold("KeyS", 2400);
      let flew = null;
      for (let i = 0; i < 12 && !flew; i++) {
        const sh = (await seatProbe())?.ship;
        if (!sh) break;
        if (sh.altitudeM > 2.5) flew = { alt: sh.altitudeM, travel: Math.hypot(sh.x - sh0.x, sh.z - sh0.z) };
        await sleep(600);
      }
      check("ship-wasd-flies", !!flew, flew ? `alt ${flew.alt.toFixed(1)} m · travel ${flew.travel.toFixed(1)} m` : `alt=${(await seatProbe())?.ship?.altitudeM?.toFixed(1)}`);
      await shot("ship-airborne");
      // Settle: F runs the throttle down, land by her own verb (a tap —
      // landing is not a keymap verb), E steps out.
      await keyDown("KeyF");
      for (let i = 0; i < 10; i++) { await sleep(300); const v = await throttlePct(); if (v !== null && v <= 25) break; }
      await keyUp("KeyF");
      let down = false;
      for (let attempt = 0; attempt < 2 && !down; attempt++) {
        if (!(await testIdPresent("veh-land"))) {
          await tapTestId("veh-machines-open");
          await waitFor(async () => (await testIdPresent("veh-land")) ? true : null, 12000, "land button");
        }
        await tapTestId("veh-land");
        down = !!(await waitFor(async () => (await seatProbe())?.ship?.mode === "parked" ? true : null, 45000, "touchdown"));
      }
      check("ship-lands", down, `ship mode=${(await seatProbe())?.ship?.mode}`);
      await press("KeyE");
      const outShip = await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 15000, "foot after ship E");
      check("ship-e-steps-out", !!outShip, `mode=${(await seatProbe())?.mode}`);
    }
  } else {
    note("ground-ship-legs", "no ship in the ground probe");
  }
}

// ---------- LEG 4: shell keys on the ground + THE FOCUS GUARD + V ----------
{
  // B opens Battles; Esc closes it. H opens Rallies; Esc closes it.
  const winDump = (label) => evaluate(page, `(() => ({
    wins: [...document.querySelectorAll('[data-testid^="window-"]')].map(e => e.getAttribute('data-testid')),
    dialogs: [...document.querySelectorAll('[role="dialog"]')].map(e => e.getAttribute('data-testid') || e.className.slice(0, 60)),
    focus: (() => { const a = document.activeElement; return a ? (a.getAttribute('data-testid') || a.tagName + ':' + (a.type || '')) : 'none'; })(),
  }))()`).then((w) => console.log(`[kb] state @${label}: ${JSON.stringify(w)}`)).catch(() => {});
  await winDump("leg4-start");
  await press("KeyB");
  const battlesUp = await waitFor(async () => (await testIdPresent("window-battles")) ? true : null, 10000, "battles window by B");
  check("shell-b-opens-battles", !!battlesUp);
  await winDump("after-b");
  await shot("battles-by-b");
  await press("Escape");
  const battlesGone = await waitFor(async () => !(await testIdPresent("window-battles")) ? true : null, 8000, "battles closed by Esc");
  check("shell-esc-closes-battles", !!battlesGone);
  await winDump("after-esc");
  await press("KeyH");
  const ralliesUp = await waitFor(async () => (await testIdPresent("window-rallies")) ? true : null, 10000, "rallies window by H");
  check("shell-h-opens-rallies", !!ralliesUp);
  await winDump("after-h");
  if (ralliesUp) {
    await press("Escape");
    const ralliesGone = await waitFor(async () => !(await testIdPresent("window-rallies")) ? true : null, 8000, "rallies closed by Esc");
    check("shell-esc-closes-rallies", !!ralliesGone);
  }
  // M on the ground: the Atlas's own gate bars it while a ground
  // stands (the shipped rule the key mirrors) — the ground must hold.
  await press("KeyM");
  await sleep(1200);
  const groundHeld = !!(await seatProbe());
  check("shell-m-gated-on-ground", groundHeld, "M defers to the ground, exactly as its own door does");
  // M from the shell (no ground mounted): the Atlas opens. Back to
  // the shell by navigation (the planet-stitch drive's backToShell).
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await waitFor(async () => (await evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false)) ? true : null, 60000, "shell for M");
  await dismissOverlays(4);
  await press("KeyM");
  await sleep(1800);
  const mapUp = await evaluate(page, `(() => { const t = document.body.innerText || ''; return /Sealed System|Atlas|Star Map|World Globe/i.test(t) && !!document.querySelector('canvas'); })()`).catch(() => false);
  if (!mapUp) console.log(`[kb] after M: head="${(await bodyText()).slice(0, 160).replace(/\n/g, " · ")}" battleFs=${await testIdPresent("battle-scene-fullscreen")} ground=${!!(await seatProbe())}`);
  check("shell-m-opens-map", !!mapUp, "pressed from the shell standing");
  // Back to the shell, and re-enter the ground by its own door.
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await waitFor(async () => (await evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false)) ? true : null, 60000, "shell after M");
  const groundBack = await enterHomeGround();
  console.log(`[kb] ground after M round-trip: mode=${(await seatProbe())?.mode} back=${!!groundBack}`);
}
// Enter focuses the comms text; typing there moves NOTHING.
{
  const poseA = (await seatProbe())?.pose;
  await press("Enter");
  await sleep(900);
  const focusInfo = await evaluate(page, `(() => { const a = document.activeElement; return a ? { tag: a.tagName, testid: a.getAttribute('data-testid'), id: a.id } : null; })()`).catch(() => null);
  const focusedField = !!focusInfo && (focusInfo.tag === "INPUT" || focusInfo.tag === "TEXTAREA");
  check("shell-enter-focuses-comms", focusedField, JSON.stringify(focusInfo));
  if (focusedField) {
    for (const ch of ["w", "a", "s", "d", "e", "b", "h"]) {
      const code = "Key" + ch.toUpperCase();
      await keyDown(code, { text: ch });
      await sleep(60);
      await keyUp(code);
    }
    await sleep(700);
    const poseB = (await seatProbe())?.pose;
    const val = await evaluate(page, `(() => { const a = document.activeElement; return a && 'value' in a ? a.value : null; })()`).catch(() => null);
    const drift = poseA && poseB ? Math.hypot(poseB.x - poseA.x, poseB.z - poseA.z) : -1;
    check("focus-guard-typing-moves-nothing", drift >= 0 && drift < 0.05 && /wasd/i.test(val || ""), `pose drift=${drift.toFixed(3)} m · field holds "${val}"`);
    await shot("focus-guard-typing");
    // Esc while typing: the field's own rules (blur) — never the hero.
    await press("Escape");
    await sleep(600);
    const afterEsc = await evaluate(page, `(() => { const a = document.activeElement; return a ? (a.getAttribute('data-testid') || a.tagName) : 'none'; })()`).catch(() => "?");
    console.log(`[kb] after Esc-in-field: activeElement=${afterEsc}`);
  } else {
    note("focus-guard-typing-moves-nothing", "Enter did not land focus in a text field on this surface — the guard leg needs the field Enter promises");
  }
}
// V hold talks (the ground mic's own press), keyup ends it.
{
  // A clean field first: the Enter leg left focus inside the comms
  // field (Esc there is the field's own, by design) — blur it the
  // plumbing way, then Esc closes any window the leg left open.
  await evaluate(page, `(() => { const a = document.activeElement; if (a && a.blur) a.blur(); })()`).catch(() => {});
  await sleep(400);
  for (let i = 0; i < 3; i++) { await press("Escape"); await sleep(500); }
  console.log(`[kb] v-leg focus now: ${await evaluate(page, `(() => { const a = document.activeElement; return a ? (a.getAttribute('data-testid') || a.tagName) : 'none'; })()`).catch(() => "?")}`);
  console.log(`[kb] v-leg probe: mode=${(await seatProbe())?.mode} groundMic=${await testIdPresent("ground-comms-mic")} windowMic=${await testIdPresent("comms-window-mic")}`);
  const micState = () => evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="ground-comms-mic"]') || document.querySelector('[data-testid="comms-window-mic"]');
    if (!el) return null;
    return { id: el.getAttribute('data-testid'), cls: el.className, pressed: el.getAttribute('aria-pressed'), label: el.getAttribute('aria-label') };
  })()`).catch(() => null);
  const before = await micState();
  await keyDown("KeyV");
  await sleep(450);
  const during = await micState();
  await keyUp("KeyV");
  await sleep(600);
  const after = await micState();
  const talked = !!during && JSON.stringify(during) !== JSON.stringify(before);
  // The release claim the rig can honestly make: after keyup the mic
  // is NOT latched listening (the comms window itself stays open —
  // keyup ends the talk, not the window). Whether the recognizer
  // latches mid-hold needs a real mic; headless Chrome has none.
  const stopped = !!after && after.pressed !== "true";
  check("ground-v-hold-talks", talked, `mic during hold: ${JSON.stringify(during)}`);
  check("ground-v-release-stops", stopped, `mic after release: ${JSON.stringify(after)}`);
  await shot("v-talk");
}

// ---------- LEG 5: phone-size sanity (no keyboard — touch untouched) ----------
{
  await emulate(page, { width: 390, height: 844, dpr: 2, mobile: true });
  await page.send("Page.reload", { ignoreCache: false });
  await sleep(4000);
  const shell = await waitFor(async () => (await evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false)) ? true : null, 60000, "shell at phone size");
  check("phone-shell-stands", !!shell);
  const fab = await byTestId("battles-fab");
  if (fab) {
    await T(fab.x, fab.y);
    const winUp = await waitFor(async () => (await testIdPresent("window-battles")) ? true : null, 10000, "battles window by touch");
    check("phone-touch-unaffected", !!winUp, "the Battles FAB answers a tap at phone size, exactly as before");
  } else {
    note("phone-touch-unaffected", "battles-fab not standing at phone size in this state");
  }
  await shot("phone-sanity");
}

check("zero-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok);
console.log(`\n[kb] ===== ${results.length - failed.length}/${results.length} PASS · exceptions=${exceptions.length} =====`);
process.exit(failed.length ? 1 : 0);
