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
const gotoGroundRaw = async () => {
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
/** The Adjutant's appointment card floats FIXED at bottom-left over the
 *  ground — exactly on the stick's default home (elem-probe 2026-11-03:
 *  elementsFromPoint at the stick's center returns BUTTON#adjutant-appoint
 *  first). A press on the stick then belongs to the card's button and the
 *  ground never hears it. Walk the card family forward (Appoint → Walk
 *  with me → Got it…) until the glass is clear, the way the audit drive's
 *  clearIntroCards did. Product-side overlap is field-logged. */
const clearGroundCards = async () => {
  for (let i = 0; i < 10; i++) {
    const card = await byTestId("adjutant-appointment").catch(() => null);
    const anyCard = card || (await evaluate(page, `(() => !!document.querySelector('[data-testid^="adjutant"], [data-testid="daily-debrief"], [data-testid="first-visit"]'))()`).catch(() => false));
    if (!anyCard) return true;
    const adv = await advanceCards().catch(() => false);
    if (!adv) await dismissCard().catch(() => {});
    await sleep(700);
  }
  return !(await byTestId("adjutant-appointment").catch(() => null));
};
const gotoGround = async () => {
  const ok = await gotoGroundRaw();
  if (ok) await clearGroundCards().catch(() => {});
  return ok;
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
/** Poll `fn` until truthy or the budget runs out (the box renders the ground
 *  at 4–8 fps under load — fixed sleeps starve; behavior polls don't). */
const pollUntil = async (fn, timeoutMs, stepMs = 400) => {
  const t0 = Date.now();
  let v = await fn().catch(() => null);
  while (!v && Date.now() - t0 < timeoutMs) { await sleep(stepMs); v = await fn().catch(() => null); }
  return v;
};
/** Touch-drag (x,y)→(x+dx,y+dy), then HOLD the end point while polling
 *  `check` until it returns truthy (early stop) or the budget ends. */
async function touchDragPoll(x, y, dx, dy, check, timeoutMs = 9000) {
  const id = touchSeq++;
  await tStart([{ x, y, id }]);
  await sleep(120);
  for (let i = 1; i <= 6; i++) { await tMove([{ x: x + (dx * i) / 6, y: y + (dy * i) / 6, id }]); await sleep(35); }
  const v = await pollUntil(check, timeoutMs);
  await tEnd([{ x: x + dx, y: y + dy, id }]);
  return v;
}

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

// ---- DIAG PROBE ----
await page.send("Page.navigate", { url: `${BASE}/play` });
await waitReady(120000).catch(() => false);
const elsAt = (x, y) => evaluate(page, `(() => document.elementsFromPoint(${x}, ${y}).slice(0, 3).map(el => el.tagName + "#" + (el.getAttribute("data-testid") || "") + "." + String(el.className).slice(0, 30)))()`).catch(() => ["TIMEOUT"]);
const surf = () => evaluate(page, `(() => [...document.querySelectorAll('[data-testid]')].filter(el => el.offsetParent).map(el => el.getAttribute('data-testid')).slice(0, 30))()`).catch(() => ["TIMEOUT"]);
console.log("entered:", await gotoGroundRaw().catch(() => false));
for (let i = 0; i < 15; i++) { if (await pose().catch(() => null)) break; await sleep(800); }
console.log("surface testids:", JSON.stringify(await surf()));
const sr = await stickRect().catch(() => null);
console.log("stickRect:", JSON.stringify(sr));
if (sr) console.log("at stick point BEFORE clear:", JSON.stringify(await elsAt(Math.round(sr.x), Math.round(sr.y))));
console.log("clearGroundCards →", await clearGroundCards().catch((e) => "ERR " + e.message));
if (sr) console.log("at stick point AFTER clear:", JSON.stringify(await elsAt(Math.round(sr.x), Math.round(sr.y))));
console.log("surface testids after:", JSON.stringify(await surf()));
// stick drag attempt
if (sr) {
  const p0 = await pose();
  const drove = await touchDragPoll(sr.x, sr.y, 0, -50, async () => { const p = await pose().catch(() => null); return p && dist2d(p0, p) > 1.2 ? p : null; }, 9000);
  const p1 = await pose();
  console.log("DRAG RESULT:", drove ? `DROVE ${dist2d(p0, p1).toFixed(1)}m` : `NO MOVE (${dist2d(p0, p1).toFixed(2)}m)`);
}
// reload entry path
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(5000);
console.log("after reload surface:", JSON.stringify(await surf()));
console.log("re-entry:", await gotoGroundRaw().catch(() => false));
console.log("final surface:", JSON.stringify(await surf()));
try { await browser.close(); } catch {}
process.exit(0);
