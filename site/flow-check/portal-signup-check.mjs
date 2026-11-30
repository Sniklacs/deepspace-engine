// ===========================================================================
// PORTAL SIGNUP + DOOR-LAW CHECK (Nov 12 2026, finisher crew).
//
// The egress-dependent half of portal-check.mjs, split out so it can be
// driven on its own when the bench is loaded: portal-check runs 1–2
// proved P1–P6 (health identity, collage, picker, TEST badge, /play
// gate) while their browser sessions' loopback egress forwarders were
// dead or mid-pour; the legs below are the ones that need live
// cross-origin reads. Same bench discipline: FLOW_BIND_IP=127.0.0.91,
// health asserts serverBuild == HEAD on the portal dist build.
//
//   S0  health identifies the portal build (worldId + surface + sha).
//   S1  egress assurance: relaunch (≤4 launches) until this browser
//       session can read production's health UP — per-launch forwarder
//       flakiness is bench weather, field-logged, not product signal.
//   S2  beta panel: with egress live, production's probe answers UP, so
//       the form is OFFERED (no "being reconnected" degrade). One panel
//       remount is allowed (the probe latches per mount — field-logged).
//   S3  a malformed email is refused by the panel's own shape check.
//   S4  a well-formed submit against TODAY's production lands in the
//       panel's honest ERROR state: production does not yet carry this
//       branch's CORS allowlist (pre-merge OPTIONS answer recorded by
//       curl: 405, no access-control-allow-origin), so the browser
//       blocks the POST at preflight — never a fake "done". The success
//       path becomes provable only after the merged pour carries the
//       allowlist to production; the endpoint half is unit-pinned in
//       beta-signup.test.ts.
//   S5  the door law end-to-end: claim the TEST world on the hub and
//       the browser lands on that world's own origin.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.91 FLOW_CDP_PORT=9695 FLOW_PORT=4792 bun flow-check/portal-signup-check.mjs
// Exit code 0 = every leg passed.
// ===========================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-portal/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4792);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "portal.theunboundgame.com";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = {
  WORLD_ID: "portal",
  WORLD_NAME: "The Portal",
  RACE_LOCK: "null",
  WORLD_TAGLINE: "The Unbound: Shatterlands — six live worlds, one war. Pick a world and claim your colony on its own ground.",
  DEBUG_WORLD: "false",
};
const PROFILE = "/home/hatch/workspace/.flow-profile-portal-signup";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

let failures = 0;
function leg(name, ok, detail = "") {
  if (!ok) failures += 1;
  console.log(`[portal-signup] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  try { await screenshot(page, `${SHOTS}s${String(shotIdx).padStart(2, "0")}-${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, Math.round(x), Math.round(y)); } catch {} };
const byText = (re) => `[...document.querySelectorAll('button')].find(b => ${re}.test(b.textContent || ''))`;
const present = (testid) => evaluate(page, `!!document.querySelector('[data-testid="${testid}"]')`).catch(() => false);
async function waitFor(predicate, tries = 24, ms = 500) {
  for (let i = 0; i < tries; i++) {
    if (await evaluate(page, predicate).catch(() => false)) return true;
    await sleep(ms);
  }
  return false;
}
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width, h: r.height }; })()`).catch(() => null);
const tapTestId = async (testid, tries = 4) => {
  for (let i = 0; i < tries; i++) {
    const r = await rectOf(testid);
    if (r && r.w > 1 && r.h > 1) {
      const onIt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!hit && (hit === el || el.contains(hit) || hit.closest('[data-testid="${testid}"]')); })()`).catch(() => false);
      if (onIt) { await T(r.cx, r.cy); return true; }
    }
    await sleep(700);
  }
  return false;
};
async function planetCenters() {
  return evaluate(page, `(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas || !canvas.__planets) return null;
    const rect = canvas.getBoundingClientRect();
    const dpr = rect.width ? canvas.width / rect.width : 1;
    const out = {};
    for (const [id, p] of canvas.__planets) out[id] = { x: p.x / dpr, y: p.y / dpr, r: p.r / dpr };
    return out;
  })()`).catch(() => null);
}
async function pickWorld(id) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const centers = await planetCenters();
    const p = centers && centers[id];
    if (!p) { await sleep(600); continue; }
    await T(p.x, p.y);
    if (await waitFor(`!!(${byText("/claim colony here/i")})`, 8, 250)) return true;
    const checking = await evaluate(page, `/still checking/i.test(document.body.innerText)`).catch(() => false);
    await sleep(checking ? 2500 : 800);
  }
  return false;
}
async function driveToStarMap() {
  for (let i = 0; i < 45; i++) {
    const there = await evaluate(page, `!!document.querySelector('canvas') && !!document.querySelector('[data-testid="beta-signup-show"]')`).catch(() => false);
    if (there) return true;
    await evaluate(page, `(() => {
      const by = (re) => [...document.querySelectorAll('button')].find(b => re.test(b.textContent || ''));
      const cont = by(/^\\s*Continue\\s*$/);
      if (cont) { cont.click(); return 'continue'; }
      const gate = by(/tap to enter/i);
      if (gate) { gate.click(); return 'gate'; }
      const skip = by(/skip/i);
      if (skip) { skip.click(); return 'skip'; }
      return 'none';
    })()`).catch(() => null);
    await sleep(900);
  }
  return false;
}
const navTo = async (url) => { await evaluate(page, `location.href = ${JSON.stringify(url)}`).catch(() => null); await sleep(1400); };
const setEmail = (value) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="beta-signup-email"]');
  if (!el) return false;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return el.value === ${JSON.stringify(value)};
})()`).catch(() => false);

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 40 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/api/health`); up = r.status === 200; } catch { await sleep(500); }
}
if (!up) { console.error("[portal-signup] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.91" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(800);

// ---------- S0: health ----------
const health = await fetch(`${LOCAL_BASE}/api/health`).then((r) => r.json()).catch(() => null);
leg("S0 health: the portal build identifies itself distinctly",
  !!health && health.status === "up" && health.worldId === "portal" && health.surface === "portal" && health.serverBuild === HEAD,
  JSON.stringify({ worldId: health?.worldId, surface: health?.surface, serverBuild: health?.serverBuild, HEAD }));
if (!health || health.serverBuild !== HEAD) {
  try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {}
  process.exit(2);
}

// ---------- S1: egress assurance ----------
let chrome = null;
async function bootBrowser(tag) {
  chrome = await launchChrome(`${PROFILE}-${tag}`, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(chrome.wsUrl);
  page = await attachPage(browser, `${BASE}/`);
  page.onException = (e) => exceptions.push(String(e));
  await emulate(page, { width: W, height: H, dpr: 2, mobile: true });
  await sleep(1800);
}
async function egressOk() {
  await evaluate(page, `(() => {
    window.__egress = null;
    fetch('https://theunboundgame.com/api/health')
      .then(async (r) => { const j = await r.json().catch(() => null); window.__egress = { ok: r.ok, status: j && j.status }; })
      .catch((e) => { window.__egress = { error: String(e) }; });
    return 'fired';
  })()`).catch(() => null);
  for (let i = 0; i < 24; i++) {
    const v = await evaluate(page, `window.__egress`).catch(() => null);
    if (v) return !!(v.ok && v.status === "up");
    await sleep(500);
  }
  return false;
}
await bootBrowser("a");
let atMap = await driveToStarMap();
let egress = atMap && (await egressOk());
let launches = 1;
while (!egress && launches < 4) {
  try { chrome.proc.kill("SIGKILL"); } catch {}
  await sleep(800);
  launches += 1;
  await bootBrowser(`r${launches}`);
  atMap = await driveToStarMap();
  egress = atMap && (await egressOk());
}
leg("S1 bench egress: a browser session that can read the live fleet", !!egress, `live on launch ${launches}`);
await shot("picker-egress-live");

// ---------- S2: form offered ----------
let formOffered = false;
let reconnecting = true;
let remounts = 0;
if (atMap) {
  await sleep(6500);
  await tapTestId("beta-signup-show");
  formOffered = await waitFor(`!!document.querySelector('[data-testid="beta-signup-email"]') && !!document.querySelector('[data-testid="beta-signup-submit"]')`, 10);
  reconnecting = await present("beta-signup-reconnecting");
  if (!formOffered || reconnecting) {
    remounts += 1;
    await navTo(`${BASE}/`);
    if (await driveToStarMap()) {
      await sleep(6500);
      await tapTestId("beta-signup-show");
      formOffered = await waitFor(`!!document.querySelector('[data-testid="beta-signup-email"]') && !!document.querySelector('[data-testid="beta-signup-submit"]')`, 10);
      reconnecting = await present("beta-signup-reconnecting");
    }
  }
}
leg("S2 signup: production probe answers UP — the form is offered, no degrade state", !!(formOffered && !reconnecting),
  `formOffered=${formOffered} reconnecting=${reconnecting} remounts=${remounts}`);
await shot("signup-form-offered");

// ---------- S3: malformed refused ----------
if (formOffered) {
  await setEmail("not-an-email");
  await tapTestId("beta-signup-submit");
  const errShown = await waitFor(`!!document.querySelector('[data-testid="beta-signup-error"]')`, 10);
  const doneShown = await present("beta-signup-done");
  leg("S3 signup: a malformed email is refused in plain words, nothing posted", errShown && !doneShown);
  await shot("signup-malformed-refused");
} else {
  leg("S3 signup: a malformed email is refused in plain words, nothing posted", false, "form never offered — S2 failed");
}

// ---------- S4: well-formed submit vs today's production ----------
if (formOffered) {
  await setEmail("portal-drive-check@example.com");
  await tapTestId("beta-signup-submit");
  const settled = await waitFor(`!!document.querySelector('[data-testid="beta-signup-error"]') || !!document.querySelector('[data-testid="beta-signup-done"]')`, 30, 400);
  const errShown = await present("beta-signup-error");
  const doneShown = await present("beta-signup-done");
  leg("S4 signup: submit against pre-merge production lands in the honest error state (preflight-blocked), never a fake 'done'",
    settled && errShown && !doneShown, `error=${errShown} done=${doneShown}`);
  await shot("signup-preflight-blocked");
} else {
  leg("S4 signup: submit against pre-merge production lands in the honest error state", false, "form never offered — S2 failed");
}

// ---------- S5: door law end-to-end ----------
await navTo(`${BASE}/`);
const atMap2 = await driveToStarMap();
let away = false;
let landedUrl = "";
if (atMap2) {
  const picked = await pickWorld("draconians-world");
  if (picked) {
    await evaluate(page, `(() => { const b = ${byText("/claim colony here/i")}; if (b) b.scrollIntoView({ block: 'center' }); return !!b; })()`).catch(() => null);
    await sleep(600);
    await waitFor(`document.body.innerText.includes('Online')`, 90, 700).catch(() => false);
    const claimRect = await evaluate(page, `(() => { const b = ${byText("/claim colony here/i")}; if (!b) return null; const r = b.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
    if (claimRect) await T(claimRect.cx, claimRect.cy);
    away = await waitFor(`location.href.startsWith('https://the-unbound-draconians.vercel.app')`, 30);
    landedUrl = await evaluate(page, `location.href`).catch(() => "");
  }
}
leg("S5 door law: claiming the TEST world on the hub carries the browser to that world's own origin", away, landedUrl);
await sleep(1200);
await shot("away-on-test-world");

leg("no JS exceptions across the walk", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));

try { tlsProc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
console.log(`[portal-signup] ${failures === 0 ? "ALL LEGS PASS" : failures + " LEG(S) FAILED"}`);
process.exit(failures === 0 ? 0 : 1);
