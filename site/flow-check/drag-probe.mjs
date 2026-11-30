// DRIVE — THE VISIBLE STICK (owner's ruling, Nov 2 2026) + his added
// instruments (sensitivity span, AUTO FIRE, AUTO RUN).
//
// Proves, on phone 390×844 and tablet 800×1280:
//  · the stick STANDS at rest — visible, full opacity, at its home —
//    before any touch (frames saved for the eye-grade);
//  · a drag OFF the stick turns the look and moves the hero NOT AT ALL;
//  · a press ON the stick drives him;
//  · hold-still picks the stick up, drag sets it down, the home
//    persists across a reload and the hero never moved in the carry;
//  · size/opacity/color from the record render on the stick;
//  · look sensitivity: LOW = a small turn from a full swipe,
//    HIGH = a twirl from the same swipe, persisted through reloads;
//  · AUTO RUN: flick up latches burst → release → he keeps running,
//    steers by camera; flick down stops him dead;
//  · multi-touch: stick drive + fire hold together (shots while moving);
//  · AUTO FIRE: one tap latches continuous fire (also while running),
//    the AUTO lamp shows, a second tap stops it dead;
//  · desktop keys unchanged (W drives; Shift tap = burst latch →
//    auto run; Shift tap again stops).
//
// Settings legs write the REAL device record (dse.device.v1) and
// reload — the ground-controls-supp-check pattern (leg D).
// Probe: canvas.__ground (pose/body/shotsFired/fight).
//
// Run: cd site && FLOW_CDP_PORT=9721 FLOW_PORT=4731 bun flow-check/visible-stick-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-visible-stick/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4731);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-stick";
const PW = 390, PH = 844, TW = 800, TH = 1280;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: b.textContent.trim().slice(0, 40), disabled: !!b.disabled };
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${id}"]');
  if (!b || !b.offsetParent) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: b.textContent.trim().slice(0, 40) };
})()`);
const tapTestId = async (id) => { const b = await byTestId(id); if (!b) return false; await tap(page, b.x, b.y); return true; };
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      let el = b;
      for (let d = 0; d < 6 && el; d++) { el = el.parentElement; if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
const hitTap = async (id) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${id}"]');
  if (!b) return "absent";
  b.scrollIntoView({ block: "center", inline: "center" });
  const r = b.getBoundingClientRect();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  const top = document.elementFromPoint(x, y);
  if (top && (top === b || b.contains(top))) return "clear";
  return "covered:" + (top ? (top.getAttribute("data-testid") || top.tagName + "." + String(top.className).slice(0, 30)) : "?");
})()`);
const tapClear = async (id) => {
  const st = await hitTap(id).catch(() => "absent");
  if (st !== "clear") return st;
  const b = await byTestId(id);
  if (!b) return "absent";
  await tap(page, b.x, b.y);
  return "tapped";
};
const advanceCards = async () => {
  for (const re of [/^Got it$/, /^Next/, /Walk with me/, /^Appoint/, /^Later$/, /^Skip/]) {
    const b = await findBtn(re).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(700); return true; }
  }
  return false;
};
const gotoGround = async () => {
  for (let i = 0; i < 14; i++) {
    if (await byTestId("ground-view")) return true;
    await dismissCard();
    if (await byTestId("beachhead-page")) {
      const st = await tapClear("beachhead-take-ground");
      if (st === "tapped") { await sleep(2200); if (await byTestId("ground-view")) return true; }
      else if (st.startsWith("covered")) await advanceCards();
    } else {
      const st = await tapClear("nav-beachhead");
      if (st.startsWith("covered") || st === "absent") await advanceCards();
      await sleep(1800);
    }
  }
  return !!(await byTestId("ground-view"));
};
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const gbody = () => probe(`g.body()`);
const shots = () => probe(`g.shotsFired()`);
const stickRect = () => byTestId("ground-stick");
const stickStyle = () => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="ground-stick"]');
  if (!b) return null;
  const cs = getComputedStyle(b);
  return { opacity: cs.opacity, borderColor: cs.borderColor, display: cs.display, visibility: cs.visibility };
})()`);
const deviceRec = () => evaluate(page, `(() => { try { return JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); } catch { return {}; } })()`);
const setDevice = async (patch) => {
  await evaluate(page, `(() => {
    const k = 'dse.device.v1';
    let rec = {};
    try { rec = JSON.parse(localStorage.getItem(k) || '{}'); } catch {}
    Object.assign(rec, ${JSON.stringify(patch)});
    localStorage.setItem(k, JSON.stringify(rec));
    return true;
  })()`);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(5000);
  return gotoGround();
};
// raw multi-touch (the audit's proven pattern: touchEnd carries its point)
const tStart = (pts) => page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts });
const tMove = (pts) => page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts });
const tEnd = (pts = []) => page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: pts });
let touchSeq = 40;
const dist2d = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
/** A stepped touch drag with a hold at the end. Returns {p0, p1}. */
async function touchDragHold(x, y, dx, dy, holdMs, steps = 6, stepMs = 30) {
  const id = touchSeq++;
  const p0 = await pose();
  await tStart([{ x, y, id }]);
  await sleep(120);
  for (let i = 1; i <= steps; i++) { await tMove([{ x: x + (dx * i) / steps, y: y + (dy * i) / steps, id }]); await sleep(stepMs); }
  if (holdMs > 0) await sleep(holdMs);
  const p1 = await pose();
  await tEnd([{ x: x + dx, y: y + dy, id }]);
  return { p0, p1, id };
}
/** A fast vertical flick starting ON the stick (release-committed). */
async function flick(x, y, dy) {
  const id = touchSeq++;
  await tStart([{ x, y, id }]);
  await sleep(40);
  await tMove([{ x, y: y + dy * 0.55, id }]);
  await sleep(35);
  await tMove([{ x, y: y + dy, id }]);
  await sleep(30);
  await tEnd([{ x, y: y + dy, id }]);
  await sleep(120);
}
const key = (type, code, k) => page.send("Input.dispatchKeyEvent", { type, code, key: k ?? code });

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9721}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[vs] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[vs] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[vs] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: PW, height: PH, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") { const d = msg.params.exceptionDetails; exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200)); }
  if (msg.method === "Page.javascriptDialogOpening") { exceptions.push(`NATIVE DIALOG (${msg.params.type})`); page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {}); }
});

// ---------- 0 · the road in (resumed session or the full founding road) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
// ---- DRAG PROBE: instrumented replays of legs 2.1 / 3.1 ----
const knobT = () => evaluate(page, `(() => { const k = document.querySelector('[data-testid="ground-stick-knob"]'); return k ? k.style.transform : null; })()`).catch(() => "EVAL-TIMEOUT");
const fps = () => probe(`g.fps()`).catch(() => "FPS-TIMEOUT");
console.log("inGame:", await inGame().catch(() => "TIMEOUT"));
let entered = false;
for (let attempt = 0; attempt < 3 && !entered; attempt++) {
  entered = await gotoGround().catch(() => false);
  if (!entered) { console.log(`entry attempt ${attempt} failed; re-navigating`); await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {}); await sleep(6000); }
}
if (!entered) { console.log("NO GROUND after 3 attempts"); process.exit(1); }
for (let i = 0; i < 20; i++) { if (await pose().catch(() => null)) break; await sleep(1000); }
console.log("pose0:", JSON.stringify(await pose().catch(() => null)), "fps:", await fps());
console.log("stickRect:", JSON.stringify(await stickRect().catch(() => null)));
// --- replay 2.1: look drag at (60,300) dx -44, then HOLD + poll yaw up to 5s ---
{
  const id = 71;
  const yaws = [];
  const yaw0 = (await pose())?.yaw;
  await tStart([{ x: 60, y: 300, id }]);
  await sleep(120);
  for (let i = 1; i <= 6; i++) { await tMove([{ x: 60 - (44 * i) / 6, y: 300, id }]); await sleep(30); }
  for (let s = 0; s < 10; s++) { await sleep(500); const p = await pose().catch(() => null); yaws.push(p ? +(p.yaw - yaw0).toFixed(3) : null); if (p && Math.abs(p.yaw - yaw0) > 0.1) break; }
  await tEnd([{ x: 16, y: 300, id }]);
  console.log("2.1-replay Δyaw polls (0.5s steps, hold after drag):", JSON.stringify(yaws), "fps:", await fps());
}
// --- replay 3.1: stick press at CURRENT home, push up, poll displacement to 6s ---
{
  const sr = await stickRect();
  const cx = sr.x, cy = sr.y; // byTestId already returns the CENTER as x/y
  const id = 72;
  const samples = [];
  const p0 = await pose();
  await tStart([{ x: cx, y: cy, id }]);
  await sleep(120);
  samples.push({ t: "down", knob: await knobT() });
  for (let i = 1; i <= 6; i++) { await tMove([{ x: cx, y: cy - (52 * i) / 6, id }]); await sleep(30); }
  samples.push({ t: "pushed", knob: await knobT(), joy: await probe(`g.joyState()`).catch(() => null) });
  for (let s = 0; s < 12; s++) { await sleep(500); const p = await pose().catch(() => null); const d = p ? +Math.hypot(p.x - p0.x, p.z - p0.z).toFixed(2) : null; samples.push({ t: `hold${s}`, moved: d, joy: await probe(`g.joyState()`).catch(() => null) }); if (d !== null && d > 1.2) break; }
  await tEnd([{ x: cx, y: cy - 52, id }]);
  console.log("3.1-replay (center", cx, cy, ") samples:", JSON.stringify(samples), "fps:", await fps());
}
await screenshot(page, "/home/hatch/workspace/visible-stick-scratch/drag-probe-end.png").catch(() => {});
try { await browser.close(); } catch {}
process.exit(0);
