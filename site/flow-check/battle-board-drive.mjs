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

const LEG = process.argv[2] || "720";
const SIZES = {
  "720": { w: 720, h: 1640, dpr: 1, mobile: true },
  "390": { w: 390, h: 844, dpr: 2, mobile: true },
  wide: { w: 1180, h: 820, dpr: 1, mobile: true },
  desktop: { w: 1440, h: 900, dpr: 1, mobile: false },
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

// ---------- in-battle measures ----------
await sleep(2500);
await shot("battle-mount");
const lay0 = await layoutMeasure().catch((e) => ({ err: String(e) }));
console.log(`[bb-${LEG}] LAYOUT@mount: ${JSON.stringify(lay0)}`);
const prof0 = await canvasProfile().catch((e) => ({ err: String(e) }));
console.log(`[bb-${LEG}] CANVAS@mount: ${JSON.stringify(prof0)}`);
const pov0 = await battleProbe(`p.pov()`).catch(() => null);
const cam0 = await battleProbe(`p.cam()`).catch(() => null);
console.log(`[bb-${LEG}] POV@mount: ${JSON.stringify(pov0)} CAM: ${JSON.stringify(cam0)}`);

// Wait for FIRST CONTACT (Hans's shot-2 moment), then re-measure.
const contact = await waitFor(async () => {
  const t = await bodyText().catch(() => "");
  return /FIRST CONTACT/i.test(t) ? t : null;
}, 120000, "first contact phase");
note("first-contact-reached", contact ? "yes" : "no (timeout — shooting anyway)");
await shot("battle-contact");
const lay1 = await layoutMeasure().catch((e) => ({ err: String(e) }));
console.log(`[bb-${LEG}] LAYOUT@contact: ${JSON.stringify(lay1)}`);
const prof1 = await canvasProfile().catch((e) => ({ err: String(e) }));
console.log(`[bb-${LEG}] CANVAS@contact: ${JSON.stringify(prof1)}`);
const pov1 = await battleProbe(`p.pov()`).catch(() => null);
console.log(`[bb-${LEG}] POV@contact: ${JSON.stringify(pov1)}`);

// ---------- desktop mouse audit ----------
if (LEG === "desktop") {
  const mouse = async (type, x, y, opts = {}) => {
    await page.send("Input.dispatchMouseEvent", { type, x, y, button: opts.button || "none", buttons: opts.buttons || 0, clickCount: opts.clickCount || 0, deltaX: opts.deltaX || 0, deltaY: opts.deltaY || 0 });
  };
  const pov = () => battleProbe(`p.pov()`).catch(() => null);
  const cam = () => battleProbe(`p.cam()`).catch(() => null);
  const ui = () => battleProbe(`p.ui()`).catch(() => null);
  const before = { pov: await pov(), cam: await cam(), ui: await ui() };
  console.log(`[bb-desktop] MOUSE before: ${JSON.stringify(before)}`);
  // wheel zoom
  await libWheel(page, W / 2, H / 2, -240, 4);
  await sleep(700);
  const afterWheel = { pov: await pov(), cam: await cam() };
  console.log(`[bb-desktop] MOUSE after wheel(-240x4): ${JSON.stringify(afterWheel)}`);
  // left-drag (pan / move)
  await mouse("mousePressed", 620, 460, { button: "left", buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", 620 + i * 10, 460, { buttons: 1 }); await sleep(30); }
  await mouse("mouseReleased", 720, 460, { button: "left", clickCount: 1 });
  await sleep(700);
  const afterLDrag = { pov: await pov(), cam: await cam() };
  console.log(`[bb-desktop] MOUSE after left-drag(+100,0): ${JSON.stringify(afterLDrag)}`);
  // right-drag (orbit: tilt + rotate)
  await mouse("mousePressed", 720, 450, { button: "right", buttons: 2, clickCount: 1 });
  for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", 720 + i * 6, 450 - i * 4, { buttons: 2 }); await sleep(30); }
  await mouse("mouseReleased", 780, 410, { button: "right", clickCount: 1 });
  await sleep(700);
  const afterRDrag = { pov: await pov(), cam: await cam() };
  console.log(`[bb-desktop] MOUSE after right-drag(+60,-40): ${JSON.stringify(afterRDrag)}`);
  await shot("desktop-after-mouse");
}

check("zero-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok);
console.log(`\n[bb-${LEG}] ===== ${results.length - failed.length}/${results.length} PASS · exceptions=${exceptions.length} =====`);
process.exit(failed.length ? 1 : 0);
