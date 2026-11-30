// ============================================================================
// BATTLE-BOARD DRIVE — repro + proof for the three photographed defects
// (production bc60129, Hans's moto g play 2026 shots, Nov 19 2026).
// One leg per invocation:
//   bun flow-check/battle-board-drive.mjs 720      — 720×1640 phone, touch
//   bun flow-check/battle-board-drive.mjs 390      — 390×844 phone, touch
//   bun flow-check/battle-board-drive.mjs wide     — 1180×820 landscape
//   bun flow-check/battle-board-drive.mjs desktop  — 1440×900 mouse audit
// Each leg: fresh profile → language gate → enter → skip intro → planet →
// Claim Colony Here → guided battle mounts → measures + screenshots.
// Shots land OUTSIDE the git tree (~/workspace/battle-board-shots/).
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, click as libClick, wheel as libWheel, sleep } from "./lib.mjs";

const LEG = process.argv[2] || "cam720";
const SIZES = {
  cam720: { w: 720, h: 1640, dpr: 1, mobile: true },
  comms720: { w: 720, h: 1640, dpr: 1, mobile: true },
  report720: { w: 720, h: 1640, dpr: 1, mobile: true },
  report390: { w: 390, h: 844, dpr: 2, mobile: true },
  desk: { w: 1440, h: 900, dpr: 1, mobile: false },
};
const SIZE = SIZES[LEG];
if (!SIZE) { console.error(`unknown leg ${LEG}`); process.exit(2); }
const { w: W, h: H } = SIZE;

process.env.FLOW_PORT = process.env.FLOW_PORT || "4741";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9769";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.139";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/battle-board-shots";
const PORT = Number(process.env.FLOW_PORT);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-bb-${LEG}`;

const exceptions = [];
const results = [];
let page = null;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[bb-${LEG}] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") { console.log(`[bb-${LEG}] NOTE  ${name}${detail ? " — " + detail : ""}`); }
const T = async (x, y) => {
  try {
    if (SIZE.mobile) await libTap(page, x, y); else await libClick(page, x, y);
  } catch { await sleep(1500); if (SIZE.mobile) await libTap(page, x, y); else await libClick(page, x, y); }
};
async function shot(name) {
  const p = `${SHOTS}/${LEG}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const battleProbe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[bb-${LEG}] waitFor TIMEOUT: ${label}`);
  return null;
}

// ---------- measures ----------
const layoutMeasure = () => evaluate(page, `(() => {
  const iw = window.innerWidth, ih = window.innerHeight;
  const vv = window.visualViewport ? { scale: window.visualViewport.scale, w: window.visualViewport.width, h: window.visualViewport.height, offL: window.visualViewport.offsetLeft, offT: window.visualViewport.offsetTop } : null;
  const wide = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > iw + 1 || r.left < -1)) {
      wide.push({ tag: el.tagName, cls: (el.className && el.className.baseVal !== undefined ? '' : String(el.className || '')).slice(0, 70), testid: el.getAttribute('data-testid') || '', left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
    }
  }
  wide.sort((a, b) => b.right - a.right);
  return {
    iw, ih,
    docSW: document.documentElement.scrollWidth, docSH: document.documentElement.scrollHeight,
    bodySW: document.body ? document.body.scrollWidth : -1,
    vv, wideCount: wide.length, wide: wide.slice(0, 10),
  };
})()`);
const canvasProfile = () => evaluate(page, `(() => {
  const cs = [...document.querySelectorAll('canvas')];
  if (!cs.length) return null;
  cs.sort((a, b) => (b.width * b.height) - (a.width * a.height));
  const c = cs[0];
  const t = document.createElement('canvas');
  t.width = c.width; t.height = c.height;
  const tx = t.getContext('2d');
  tx.drawImage(c, 0, 0);
  let data;
  try { data = tx.getImageData(0, 0, t.width, t.height).data; } catch (e) { return { err: String(e) }; }
  const rows = [];
  const ROWS = 25;
  for (let i = 0; i < ROWS; i++) {
    const y = Math.min(t.height - 1, Math.floor((i + 0.5) * t.height / ROWS));
    let sum = 0, dark = 0, n = 0, rS = 0, gS = 0, bS = 0;
    const lums = [];
    for (let x = 0; x < t.width; x += 7) {
      const o = (y * t.width + x) * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sum += lum; rS += r; gS += g; bS += b; n++;
      if (Math.max(r, g, b) < 12) dark++;
      lums.push(lum);
    }
    const mean = sum / n;
    const varr = lums.reduce((a, v) => a + (v - mean) * (v - mean), 0) / n;
    rows.push({ yPct: Math.round(100 * y / t.height), lum: Math.round(mean), darkPct: Math.round(100 * dark / n), hStd: Math.round(Math.sqrt(varr)), rgb: [Math.round(rS / n), Math.round(gS / n), Math.round(bS / n)] });
  }
  const r0 = c.getBoundingClientRect();
  return { cw: c.width, ch: c.height, cssW: Math.round(r0.width), cssH: Math.round(r0.height), rows };
})()`);

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[bb-${LEG}] building current tree…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, process.env.FLOW_BIND_IP); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
if (SIZE.mobile) {
  await emulate(page, { width: W, height: H, dpr: SIZE.dpr, mobile: true });
} else {
  await page.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false, screenWidth: W, screenHeight: H });
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: false });
}
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[bb-${LEG}] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- journey: landing → claim → guided battle ----------
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
const languageGateUp = () => evaluate(page, `(() => {
  const t = document.body.innerText || '';
  if (!/Choose your language/i.test(t)) return false;
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue');
  if (!b) return false;
  const r = b.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return !!(top && (top === b || b.contains(top)));
})()`).catch(() => false);

// Optional progress seed (named harness seam): BB_SEED=camera parks the
// battle act at the camera lesson; BB_SEED=comms parks it at the comms
// lesson with the voice gate already satisfied. Injected before any page
// script runs, through the game's own persistence key.
const SEEDS = {
  camera: ["vectors"],
  comms: ["vectors", "camera", "tap-move", "entries", "cover", "targeting", "modes", "commitment"],
};
if (SEEDS[process.env.BB_SEED]) {
  const progress = { v: 1, acts: { battle: { status: "skipped", lessons: SEEDS[process.env.BB_SEED] } }, offerDismissed: true, voiceConfigured: true, coach: [], places: [] };
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("unbound-tutorial-progress", ${JSON.stringify(JSON.stringify(progress))}); } catch (e) {}` });
  console.log(`[bb-${LEG}] SEED: battle lessons done = ${SEEDS[process.env.BB_SEED].join(",")}`);
}
// BB_FORCE_FINE=1 (desk leg): headless Chrome reports pointer:none, so
// the card's standard (pointer: fine) read falls back to touch. Shim
// ONLY that media query so the mouse lesson (art + text) renders as it
// does on a real desktop — a named harness shim, not a product path.
if (process.env.BB_FORCE_FINE === "1") {
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const orig = window.matchMedia.bind(window); window.matchMedia = (q) => q.includes("pointer: fine") ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false } : orig(q); })();` });
  console.log(`[bb-${LEG}] SHIM: (pointer: fine) forced for the mouse-lesson render`);
}
await page.send("Page.navigate", { url: `${BASE}/` });
for (let i = 0; i < 40; i++) {
  if (await languageGateUp()) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(500); }
    const cont = await findBtn("Continue", true);
    if (cont) { await T(cont.x, cont.y); }
    await sleep(1800);
    break;
  }
  const t = await bodyText().catch(() => "");
  if (/TAP TO ENTER/i.test(t) && t.length > 40) break;
  await sleep(700);
}
await waitFor(async () => /TAP TO ENTER/i.test(await bodyText().catch(() => "")) || null, 45000, "landing collage");
let entered = false;
for (let attempt = 1; attempt <= 4 && !entered; attempt++) {
  const enter = await findBtn(/tap to enter/i) || await findBtn(/enter/i);
  if (enter) await T(enter.x, enter.y); else await T(W / 2, H / 2);
  const waitT0 = Date.now();
  while (Date.now() - waitT0 < 6000 && !entered) {
    const sk = await findBtn(/Skip intro/i).catch(() => null);
    const pts = await planetPoints().catch(() => null);
    if (sk || (pts && pts.length)) entered = true;
    else await sleep(500);
  }
}
check("landing-entered", entered);
let skipped = false;
const introT0 = Date.now();
while (Date.now() - introT0 < 90000) {
  const pts = await planetPoints().catch(() => null);
  if (pts && pts.length) break;
  if (!skipped) {
    const sk = await findBtn(/Skip intro/i).catch(() => null);
    if (sk) { await T(sk.x, sk.y); skipped = true; }
  }
  await sleep(600);
}
const stablePick = async () => {
  let prev = null;
  for (let i = 0; i < 20; i++) {
    const pts = await planetPoints().catch(() => null);
    const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
    if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 6) return cur;
    if (cur) prev = cur;
    await sleep(600);
  }
  return prev;
};
const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
let picked = false;
for (let attempt = 0; attempt < 10 && !picked; attempt++) {
  let pick = null;
  if (attempt < 3) pick = await stablePick();
  if (!pick) {
    const pts = await planetPoints().catch(() => null);
    pick = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
  }
  if (!pick) { await sleep(1200); continue; }
  await T(pick.x, pick.y);
  let present = false;
  for (let i = 0; i < 8 && !present; i++) { await sleep(400); present = await claimPresent(); }
  if (!present) continue;
  const sheetBtn = await findBtn(/Claim Colony Here/i);
  if (sheetBtn) { await T(sheetBtn.x, sheetBtn.y); picked = true; }
}
check("world-claimed", picked);
// Door order on this build (DoorBattle): PROLOGUE → MEET → battle.
const byTestIdC = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 80) };
})()`).catch(() => null);
const tapTestIdC = async (id) => { const el = await byTestIdC(id); if (!el) return false; await T(el.x, el.y); return true; };
// Prologue: skip stands the whole film.
for (let i = 0; i < 20; i++) {
  if (await battleProbe(`p.sceneId`).catch(() => null)) break;
  if (await byTestIdC("adjutant-meet")) break;
  if (await tapTestIdC("door-prologue-skip")) { await sleep(1200); break; }
  await sleep(700);
}
// Meet: next → done (or skip).
for (let i = 0; i < 12; i++) {
  if (await battleProbe(`p.sceneId`).catch(() => null)) break;
  const meet = await byTestIdC("adjutant-meet");
  if (!meet) { await sleep(700); continue; }
  if (!(await tapTestIdC("adjutant-meet-next"))) {
    if (!(await tapTestIdC("adjutant-meet-done"))) await tapTestIdC("adjutant-meet-skip");
  }
  await sleep(900);
}
const sceneId = await waitFor(() => battleProbe(`p.sceneId`), 150000, "guided battle mount");
check("door-battle-mounted", sceneId === "guided-first-battle", `scene=${sceneId}`);


// ---------- tutorial helpers ----------
const cardState = () => evaluate(page, `(() => {
  const c = document.querySelector('[data-testid="tutorial-card"]');
  if (!c) return null;
  return { act: c.getAttribute('data-tutorial-act'), lesson: c.getAttribute('data-tutorial-lesson'), step: c.getAttribute('data-tutorial-step'), page: c.getAttribute('data-page'), pages: c.getAttribute('data-pages') };
})()`).catch(() => null);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: (el.textContent || '').trim().slice(0, 80) };
})()`).catch(() => null);
const tapTestId = async (id) => { const el = await byTestId(id); if (!el) return false; await T(el.x, el.y); return true; };
async function waitStep(stepId, timeoutMs = 30000) {
  return waitFor(async () => { const s = await cardState(); return s && s.step === stepId ? s : null; }, timeoutMs, `step ${stepId}`);
}
async function waitLesson(lessonId, timeoutMs = 30000) {
  return waitFor(async () => { const s = await cardState(); return s && s.lesson === lessonId ? s : null; }, timeoutMs, `lesson ${lessonId}`);
}
/** Click through a read step's speech pages until the step changes.
 *  Honest entry: if the card is not standing on stepId, this is not
 *  the step we were asked to read — report false rather than coasting.
 *  The sayable/unsayable steps run long (14+ vocab pages), so the
 *  click budget is generous. */
async function readThrough(stepId, maxClicks = 44) {
  const first = await cardState();
  if (!first || first.step !== stepId) return false;
  for (let i = 0; i < maxClicks; i++) {
    const s = await cardState();
    if (!s || s.step !== stepId) return true;
    if (!(await tapTestId("tutorial-continue"))) if (!(await tapTestId("tutorial-demo-play"))) await tapTestId("tutorial-your-move");
    await sleep(700);
  }
  const s = await cardState();
  return !s || s.step !== stepId;
}
// CDP touch gestures (the canvas listens to pointer events; Chrome maps
// touch points onto them).
async function touchGesture(frames) {
  // frames: array of touchPoint arrays [{id,x,y},...]
  for (let i = 0; i < frames.length; i++) {
    const type = i === 0 ? "touchStart" : i === frames.length - 1 ? "touchEnd" : "touchMove";
    await page.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : frames[i] });
    await sleep(45);
  }
  await sleep(600);
}
const twoFingerDrag = async (cx, cy, dx, dy, spread = 120) => {
  const frames = [];
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    frames.push([
      { id: 1, x: cx - spread / 2 + dx * t, y: cy + dy * t },
      { id: 2, x: cx + spread / 2 + dx * t, y: cy + dy * t },
    ]);
  }
  frames.push(frames[frames.length - 1]);
  await touchGesture(frames);
};
const twoFingerTwist = async (cx, cy, r = 95, fromDeg = -35, toDeg = 35) => {
  const frames = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const a = ((fromDeg + (toDeg - fromDeg) * (i / N)) * Math.PI) / 180;
    frames.push([
      { id: 1, x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) },
      { id: 2, x: cx - r * Math.cos(a), y: cy - r * Math.sin(a) },
    ]);
  }
  frames.push(frames[frames.length - 1]);
  await touchGesture(frames);
};
const twoFingerPinch = async (cx, cy, fromSpread, toSpread) => {
  const frames = [];
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const s = fromSpread + (toSpread - fromSpread) * (i / N);
    frames.push([
      { id: 1, x: cx - s / 2, y: cy },
      { id: 2, x: cx + s / 2, y: cy },
    ]);
  }
  frames.push(frames[frames.length - 1]);
  await touchGesture(frames);
};
const oneFingerDrag = async (cx, cy, dx, dy) => {
  const frames = [];
  const N = 12;
  for (let i = 0; i <= N; i++) frames.push([{ id: 1, x: cx + (dx * i) / N, y: cy + (dy * i) / N }]);
  frames.push(frames[frames.length - 1]);
  await touchGesture(frames);
};
const mouseEv = async (type, x, y, opts = {}) => {
  await page.send("Input.dispatchMouseEvent", { type, x, y, button: opts.button || "none", buttons: opts.buttons || 0, clickCount: opts.clickCount || 0, deltaX: opts.deltaX || 0, deltaY: opts.deltaY || 0 });
};
async function mouseDrag(x0, y0, x1, y1, button) {
  const buttons = button === "right" ? 2 : 1;
  await mouseEv("mousePressed", x0, y0, { button, buttons, clickCount: 1 });
  const N = 12;
  for (let i = 1; i <= N; i++) { await mouseEv("mouseMoved", x0 + ((x1 - x0) * i) / N, y0 + ((y1 - y0) * i) / N, { buttons }); await sleep(30); }
  await mouseEv("mouseReleased", x1, y1, { button, clickCount: 1 });
  await sleep(600);
}

// ============================================================================
// LEG cam720 — walk vectors, then the CAMERA lesson by performing it.
// ============================================================================
if (LEG === "cam720") {
  await sleep(2000);
  // vectors: five-jobs (read) → demo-squads (auto) → open-squads → touch-a-squad
  check("vectors-read", await readThrough("five-jobs"), JSON.stringify(await cardState()));
  await readThrough("demo-squads"); // page the demo step's speech — the performance is requested when the speech is done
  const demoDone = await waitStep("open-squads", 60000);
  note("demo-squads-auto", demoDone ? "advanced" : "TIMEOUT");
  if (demoDone) {
    await tapTestId("rail-tab-squads");
    const touchStep = await waitStep("touch-a-squad", 20000);
    note("open-squads", touchStep ? "advanced" : "TIMEOUT");
    if (touchStep) {
      const row = await evaluate(page, `(() => {
        const list = document.querySelector('[data-testid="battle-squads-list"]');
        const b = list ? list.querySelector('button') : null;
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`).catch(() => null);
      if (row) await T(row.x, row.y);
      await sleep(1200);
    }
  }
  const camLesson = await waitLesson("camera", 30000);
  check("camera-lesson-reached", !!camLesson, JSON.stringify(await cardState()));
  if (camLesson) {
    // Close the Squads window from the touch-a-squad step so the
    // gestures land on the canvas, not on glass.
    const squadsOpen = await evaluate(page, `document.querySelector('[data-testid="battle-squads-body"]') ? true : false`).catch(() => false);
    if (squadsOpen) { await tapTestId("rail-tab-squads"); await sleep(900); }
    const CX = 360, CY = 760;
    const steps = [
      ["tilt", () => twoFingerDrag(CX, CY, 0, -170)],
      ["rotate", () => twoFingerTwist(CX, CY)],
      ["zoom", () => twoFingerPinch(CX, CY, 110, 300)],
      ["move", () => oneFingerDrag(CX, CY, 170, 60)],
    ];
    for (const [stepId, perform] of steps) {
      const at = await waitStep(stepId, 20000);
      if (!at) { check(`camera-step-${stepId}`, false, "never stood"); continue; }
      await sleep(700);
      await shot(`cam-${stepId}`);
      const art = await byTestId(`gesture-art-touch-${stepId}`);
      note(`art-${stepId}`, art ? `gesture art mounted (${Math.round(art.w)}x${Math.round(art.h)})` : "NO ART");
      await perform();
      const next = await cardState();
      check(`camera-step-${stepId}`, !!next && next.step !== stepId, `now ${JSON.stringify(next)}`);
    }
    const afterCam = await cardState();
    note("after-camera", JSON.stringify(afterCam));
    // Page-zoom lock: a hard pinch on the canvas must move the CAMERA,
    // never the page — visualViewport scale stays 1.
    const vv0 = await evaluate(page, `window.visualViewport ? window.visualViewport.scale : null`);
    await twoFingerPinch(CX, CY, 120, 320);
    const vv1 = await evaluate(page, `window.visualViewport ? window.visualViewport.scale : null`);
    check("page-zoom-locked", vv0 === 1 && vv1 === 1, `scale ${vv0} -> ${vv1}`);
  }
  const contact = await waitFor(async () => { const t = await bodyText().catch(() => ""); return /FIRST CONTACT/i.test(t) ? t : null; }, 120000, "first contact");
  note("first-contact", contact ? "yes" : "timeout");
  await shot("battle-contact");
  const prof = await canvasProfile().catch((e) => ({ err: String(e) }));
  console.log(`[bb-${LEG}] CANVAS@contact: ${JSON.stringify(prof)}`);
  const lay = await layoutMeasure().catch((e) => ({ err: String(e) }));
  console.log(`[bb-${LEG}] LAYOUT@contact: ${JSON.stringify(lay)}`);
}

// ============================================================================
// LEG comms720 — seeded to the comms lesson; walk it end to end, then
// hunt the battle resolution for the report-window proof.
// ============================================================================
if (LEG === "comms720") {
  await sleep(2000);
  const atComms = await waitLesson("comms", 30000);
  check("comms-lesson-reached", !!atComms, JSON.stringify(await cardState()));
  check("comms-what-read", await readThrough("what-comms-is"), JSON.stringify(await cardState()));
  const wakes = await waitStep("audio-wakes", 15000);
  check("audio-wakes-stands", !!wakes);
  if (wakes) { await sleep(600); await shot("comms-audio-wakes"); }
  check("audio-wakes-read", await readThrough("audio-wakes"), JSON.stringify(await cardState()));
  // demo-open-comms performs once its speech is paged; open-comms-yours
  // may need our own tap after.
  await readThrough("demo-open-comms");
  const yours = await waitStep("open-comms-yours", 60000);
  note("demo-open-comms", yours ? "advanced" : "TIMEOUT");
  if (yours) {
    await sleep(1500);
    let s = await cardState();
    if (s && s.step === "open-comms-yours") { await tapTestId("rail-tab-comms"); await sleep(1500); s = await cardState(); }
    if (s && s.step === "open-comms-yours") { await tapTestId("rail-tab-comms"); await sleep(1500); }
    note("open-comms-yours", JSON.stringify(await cardState()));
  }
  // tutor-order: the adjutant speaks a real order; a squad must move.
  const unitsBefore = await battleProbe(`p.units()`).catch(() => null);
  const tutor = await waitStep("tutor-order", 20000);
  check("tutor-order-stands", !!tutor);
  if (tutor) {
    await readThrough("tutor-order"); // page the speech + press Show me — the performance is the lesson
    await sleep(2500);
    await shot("comms-tutor-order");
    const advanced = await waitFor(async () => { const s = await cardState(); return s && s.step !== "tutor-order" ? s : null; }, 45000, "tutor-order completes");
    check("tutor-order-completed", !!advanced, JSON.stringify(await cardState()));
    const unitsAfter = await battleProbe(`p.units()`).catch(() => null);
    if (unitsBefore && unitsAfter) {
      const moved = unitsAfter.some((u, i) => unitsBefore[i] && Math.hypot(u.x - unitsBefore[i].x, u.y - unitsBefore[i].y) > 0.05);
      note("tutor-order-boots", moved ? "a squad moved" : "no unit displacement seen");
    }
    const feed = await battleProbe(`p.feed()`).catch(() => null);
    note("feed-after-tutor", JSON.stringify(feed).slice(0, 400));
  }
  check("sayable-read", await readThrough("the-sayable"), JSON.stringify(await cardState()));
  check("unsayable-read", await readThrough("the-unsayable"), JSON.stringify(await cardState()));
  check("channel-read", await readThrough("the-channel"), JSON.stringify(await cardState()));
  check("own-words-read", await readThrough("your-own-words"), JSON.stringify(await cardState()));
  await readThrough("demo-commands-config");
  const cfgStep = await waitStep("configure-your-voice", 90000);
  note("at-configure", JSON.stringify(await cardState()));
  if (cfgStep) {
    const past = await waitFor(async () => { const s = await cardState(); return s && s.step !== "configure-your-voice" ? s : null; }, 30000, "configure auto-completes (seeded gate)");
    if (!past) { await shot("comms-configure-stuck"); note("configure", "did NOT auto-complete with seeded voiceConfigured"); }
    else note("configure", "auto-completed (voice gate satisfied by seed)");
  }
  // your-first-order: type the hold through the comms console.
  const firstOrder = await waitStep("your-first-order", 30000);
  check("first-order-stands", !!firstOrder, JSON.stringify(await cardState()));
  if (firstOrder) {
    const inp = await byTestId("voice-input");
    if (inp) {
      await T(inp.x, inp.y);
      await page.send("Input.insertText", { text: "Squad 1 hold" });
      await sleep(400);
      await tapTestId("voice-send");
      const adv = await waitFor(async () => { const s = await cardState(); return s && s.step !== "your-first-order" ? s : null; }, 25000, "first order accepted");
      check("first-order-accepted", !!adv, JSON.stringify(await cardState()));
    } else note("first-order", "voice-input not found (comms window closed?)");
  }
  // speak-charge: prompt → mic paths → two typed misses → tap fallback.
  const speak = await waitStep("speak-charge", 30000);
  check("speak-charge-stands", !!speak, JSON.stringify(await cardState()));
  if (speak) {
    await sleep(600);
    await shot("comms-speak-charge");
    // Mic tap: grant or deny — either rendered path is a proof.
    if (await tapTestId("voice-mic")) {
      await sleep(2500);
      const denied = await byTestId("voice-mic-denied");
      const counting = await byTestId("comms-countdown");
      note("mic-tap", denied ? "DENY path rendered (voice-mic-denied)" : counting ? "GRANT path (comms open, countdown)" : "no visible mic state");
      await shot("comms-mic-path");
      if (counting) { await tapTestId("voice-mic"); await sleep(800); }
    }
    const gibber = async (text) => {
      const inp2 = await byTestId("voice-input");
      if (!inp2) return false;
      await T(inp2.x, inp2.y);
      await page.send("Input.insertText", { text });
      await sleep(300);
      await tapTestId("voice-send");
      await sleep(1800);
      return true;
    };
    await gibber("flibberty gibbet snizzle");
    await gibber("wuzzle frazz narp");
    const chip = await byTestId("tutorial-charge-fallback");
    check("charge-fallback-offered", !!chip, chip ? chip.text : "no chip after two misses");
    if (chip) {
      await shot("comms-charge-fallback");
      await tapTestId("tutorial-charge-tap");
      const done = await waitFor(async () => { const s = await cardState(); return !s || s.lesson !== "comms" ? s ?? "card-gone" : null; }, 30000, "charge completes the lesson");
      check("charge-completes-lesson", !!done, JSON.stringify(await cardState()));
      const feed2 = await battleProbe(`p.feed()`).catch(() => null);
      const chargeHits = (JSON.stringify(feed2).match(/CHARGE THE LINE/g) || []).length;
      note("charge-orders-in-feed", `${chargeHits} CHARGE THE LINE mentions in feed`);
    }
  }
  // ---- report-window hunt: the charged battle resolves in realtime ----
  const ui0 = await battleProbe(`p.ui()`).catch(() => null);
  note("ui-keys", ui0 ? Object.keys(ui0).join(",") : "none");
  const resolved = await waitFor(async () => {
    const el = await evaluate(page, `document.querySelector('[data-testid="window-battle-report"]') ? true : null`).catch(() => null);
    return el;
  }, 480000, "battle resolves + report window opens");
  check("report-window-opens", !!resolved);
  if (resolved) {
    await sleep(1200);
    await shot("report-open");
    const winRect = () => evaluate(page, `(() => {
      const w = document.querySelector('[data-testid="window-battle-report"]');
      if (!w) return null;
      const r = w.getBoundingClientRect();
      const body = w.querySelector('.win-body');
      const sheet = w.querySelector('[data-testid="battle-result-sheet"]');
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bodyScrollH: body ? body.scrollHeight : -1, bodyClientH: body ? body.clientHeight : -1, bodyScrollTop: body ? body.scrollTop : -1, sheetH: sheet ? sheet.scrollHeight : -1, sheetC: sheet ? sheet.clientHeight : -1, sheetTop: sheet ? sheet.scrollTop : -1, id: w.getAttribute('data-window-id') || '' };
    })()`).catch(() => null);
    const r0 = await winRect();
    note("report-rect", JSON.stringify(r0));
    // drag by the titlebar
    if (r0) {
      await mouseDrag(r0.x + r0.w / 2, r0.y + 16, r0.x + r0.w / 2 - 130, r0.y + 110, "left");
      const r1 = await winRect();
      check("report-drags", !!r1 && Math.abs(r1.x - (r0.x - 130)) < 26 && Math.abs(r1.y - (r0.y + 94)) < 26, `${JSON.stringify(r0)} -> ${JSON.stringify(r1)}`);
      await shot("report-dragged");
      // scroll the body: the actions view can fit whole (nothing to
      // scroll — honest), so open the taller Report view; if it still
      // fits, shrink the window by its resize grip first. A body that
      // overflows MUST move under the wheel.
      await tapTestId("battle-report");
      await sleep(900);
      let r2 = await winRect();
      if (r2 && r2.sheetH <= r2.sheetC) {
        const grip = await byTestId(`window-resize-${r0.id}`);
        note("resize-grip", JSON.stringify(grip));
        if (grip) { await mouseDrag(grip.x, grip.y, grip.x - 60, grip.y - 380, "left"); await sleep(700); r2 = await winRect(); note("after-resize", JSON.stringify(r2)); }
      }
      note("report-pre-scroll", JSON.stringify(r2));
      if (r2) await libWheel(page, r2.x + r2.w / 2, r2.y + Math.min(r2.h - 60, 200), 500, 3);
      await sleep(700);
      const r3 = await winRect();
      check("report-scrolls", !!r3 && r3.sheetTop > 0, `sheetScrollTop=${r3 ? r3.sheetTop : "?"} sheetH=${r3 ? r3.sheetH : "?"} sheetC=${r3 ? r3.sheetC : "?"}`);
      // minimize to the tray, reopen, close
      const winId = r0.id;
      if (winId && (await tapTestId(`window-min-${winId}`))) {
        await sleep(800);
        const gone = await evaluate(page, `document.querySelector('[data-testid="window-battle-report"]') ? false : true`);
        check("report-minimizes", gone === true);
        await shot("report-minimized");
        // The tray parks at the lower-left, where the lesson card
        // also lives — fold the card first (a player's own move),
        // then tap the tray chip by its testid.
        await tapTestId("tutorial-fold-min");
        await sleep(700);
        await tapTestId(`window-tray-${winId}`);
        await sleep(900);
        const back = await evaluate(page, `document.querySelector('[data-testid="window-battle-report"]') ? true : false`);
        check("report-reopens", back === true);
        if (back && (await tapTestId(`window-close-${winId}`))) {
          await sleep(800);
          const closedGone = await evaluate(page, `document.querySelector('[data-testid="window-battle-report"]') ? false : true`);
          check("report-closes", closedGone === true);
        }
      } else note("report-min", "min button not tapped");
    }
  }
}

// ============================================================================
// LEG report720 — leave the lessons, charge by the typed comms lane,
// and prove the report window end to end when the battle resolves.
// ============================================================================
if (LEG === "report720" || LEG === "report390") {
  await sleep(2000);
  await waitLesson("comms", 30000);
  // Leave the lessons (the card's ✕ — leaving always works, the battle
  // never waits), then give the wake order through the typed lane.
  await tapTestId("tutorial-fold-close");
  await sleep(1000);
  await tapTestId("rail-tab-comms");
  await sleep(1200);
  const inp = await byTestId("voice-input");
  check("report-leg-comms-open", !!inp);
  if (inp) {
    await T(inp.x, inp.y);
    await page.send("Input.insertText", { text: "All squads, charge the line" });
    await sleep(400);
    await tapTestId("voice-send");
    await sleep(2500);
    const ui = await battleProbe(`p.ui()`).catch(() => null);
    const log = (ui && ui.orderLog) || [];
    note("report-leg-orders", `${log.length} orders; last: ${JSON.stringify(log[log.length - 1] || null)}`);
  }
  const resolved = await waitFor(async () => {
    const el = await evaluate(page, `document.querySelector('[data-testid="window-battle-report"]') ? true : null`).catch(() => null);
    return el;
  }, 480000, "battle resolves + report window opens");
  check("report-window-opens", !!resolved);
  if (resolved) {
    await sleep(1200);
    await shot("report-open");
    const winRect = () => evaluate(page, `(() => {
      const w = document.querySelector('[data-testid="window-battle-report"]');
      if (!w) return null;
      const r = w.getBoundingClientRect();
      const body = w.querySelector('.win-body');
      const sheet = w.querySelector('[data-testid="battle-result-sheet"]');
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bodyScrollH: body ? body.scrollHeight : -1, bodyClientH: body ? body.clientHeight : -1, bodyScrollTop: body ? body.scrollTop : -1, sheetH: sheet ? sheet.scrollHeight : -1, sheetC: sheet ? sheet.clientHeight : -1, sheetTop: sheet ? sheet.scrollTop : -1, id: w.getAttribute('data-window-id') || '' };
    })()`).catch(() => null);
    const r0 = await winRect();
    note("report-rect", JSON.stringify(r0));
    if (r0) {
      await mouseDrag(r0.x + r0.w / 2, r0.y + 16, r0.x + r0.w / 2 - 130, r0.y + 110, "left");
      const r1 = await winRect();
      check("report-drags", !!r1 && Math.abs(r1.x - (r0.x - 130)) < 26 && Math.abs(r1.y - (r0.y + 94)) < 26, `${JSON.stringify(r0)} -> ${JSON.stringify(r1)}`);
      await shot("report-dragged");
      await tapTestId("battle-report");
      await sleep(900);
      let r2 = await winRect();
      if (r2 && r2.sheetH <= r2.sheetC) {
        const grip = await byTestId(`window-resize-${r0.id}`);
        if (grip) { await mouseDrag(grip.x, grip.y, grip.x - 60, grip.y - 380, "left"); await sleep(700); r2 = await winRect(); }
      }
      note("report-pre-scroll", JSON.stringify(r2));
      if (r2) await libWheel(page, r2.x + r2.w / 2, r2.y + Math.min(r2.h - 60, 200), 500, 3);
      await sleep(700);
      const r3 = await winRect();
      check("report-scrolls", !!r3 && r3.sheetTop > 0, `sheetScrollTop=${r3 ? r3.sheetTop : "?"} sheetH=${r3 ? r3.sheetH : "?"} sheetC=${r3 ? r3.sheetC : "?"}`);
      await shot("report-scrolled");
      const winId = r0.id;
      if (winId && (await tapTestId(`window-min-${winId}`))) {
        await sleep(800);
        const gone = await evaluate(page, `document.querySelector('[data-testid="window-battle-report"]') ? false : true`);
        check("report-minimizes", gone === true);
        await shot("report-minimized");
        await tapTestId(`window-tray-${winId}`);
        await sleep(900);
        const back = await evaluate(page, `document.querySelector('[data-testid="window-battle-report"]') ? true : false`);
        check("report-reopens", back === true);
        if (back && (await tapTestId(`window-close-${winId}`))) {
          await sleep(800);
          const closedGone = await evaluate(page, `document.querySelector('[data-testid="window-battle-report"]') ? false : true`);
          check("report-closes", closedGone === true);
        }
      } else note("report-min", "min button not tapped");
    }
  }
}

// ============================================================================
// LEG desk — seeded to the camera lesson; perform it with the mouse.
// ============================================================================
if (LEG === "desk") {
  await sleep(2000);
  const camLesson = await waitLesson("camera", 30000);
  check("desk-camera-lesson", !!camLesson, JSON.stringify(await cardState()));
  if (camLesson) {
    const CX = 720, CY = 470;
    const steps = [
      ["tilt", () => mouseDrag(CX, CY, CX, CY - 170, "right")],
      ["rotate", () => mouseDrag(CX, CY, CX + 190, CY, "right")],
      ["zoom", async () => { await libWheel(page, CX, CY, -260, 4); await sleep(600); }],
      ["move", () => mouseDrag(CX, CY, CX + 170, CY + 60, "left")],
    ];
    for (const [stepId, perform] of steps) {
      const at = await waitStep(stepId, 20000);
      if (!at) { check(`desk-camera-${stepId}`, false, "never stood"); continue; }
      await sleep(700);
      if (stepId === "tilt") await shot("cam-mouse-tilt");
      const art = await byTestId(`gesture-art-mouse-${stepId}`);
      note(`desk-art-${stepId}`, art ? "mouse art mounted" : "NO ART");
      await perform();
      const next = await cardState();
      check(`desk-camera-${stepId}`, !!next && next.step !== stepId, `now ${JSON.stringify(next)}`);
    }
  }
  await shot("desk-final");
}

check("zero-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok);
console.log(`\n[bb-${LEG}] ===== ${results.length - failed.length}/${results.length} PASS · exceptions=${exceptions.length} =====`);
process.exit(failed.length ? 1 : 0);
