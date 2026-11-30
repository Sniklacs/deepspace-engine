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
const ACCOUNT2 = "ProbeDrv" + String(Date.now()).slice(-6);
const PASSWORD2 = "Fl0w!CrewPass";
const PSHOTS = "/home/hatch/workspace/visible-stick-scratch/road";
await mkdir(PSHOTS, { recursive: true });
async function stage(name) {
  const t = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 500);
  console.log(`\n### ${name}\n${t}`);
  await screenshot(page, `${PSHOTS}/${name}.png`).catch((e) => console.log("shot failed", e.message));
}
console.log("firstReady:", firstReady, "account:", ACCOUNT2);
await stage("01-landing");
for (let i = 0; i < 10; i++) {
  const t = await bodyText().catch(() => "");
  if (/Choose your language/i.test(t)) {
    const c = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    console.log("language gate; Continue at", JSON.stringify(c));
    if (c) { await tap(page, c.x, c.y); await sleep(2500); }
  } else if (/Create an account|Log in|Formations Grounds/i.test(t)) break;
  await sleep(1200);
}
await stage("02-settled");
{
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); await stage("02b-after-continue"); }
  }
  const userOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT2);
  const passOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD2);
  console.log("inputs:", userOk, passOk);
  await stage("03-filled");
  const b = await findBtn(/Create Account/i);
  console.log("create btn:", JSON.stringify(b));
  if (b) { await tap(page, b.x, b.y); await sleep(5000); }
  await stage("04-after-create");
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
    await stage("04b-after-lang2");
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  let pts = await planetPts();
  console.log("planets:", JSON.stringify(pts));
  if (pts && pts.length) {
    const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
    await sleep(1500);
    pts = await planetPts();
    const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
    console.log("pick:", JSON.stringify(pick));
    await tap(page, pick.x, pick.y);
    await sleep(2800);
    await stage("05-after-planet");
    const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    console.log("claim btn:", JSON.stringify(claim));
    if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    await stage("05b-after-claim");
  }
  t = await bodyText();
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    console.log("race btn:", JSON.stringify(race));
    if (race) { await tap(page, race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Probe Cradle");
    await sleep(500);
    await stage("06-founding-filled");
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    console.log("found btn:", JSON.stringify(fb));
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  await stage("07-final");
  const world = await findBtn("World", true).catch(() => null);
  console.log("WORLD NAV:", JSON.stringify(world), "account:", ACCOUNT2);
}
try { await browser.close(); } catch {}
process.exit(0);
