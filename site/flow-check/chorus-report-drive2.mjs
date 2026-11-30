// chorus-report-drive2.mjs — CHORUS REPORT crew, drive 2 (Nov 23 2026).
//
// Drive 1 proved the filing on the server (both reports filed with
// correct casualties) but its probe aim missed every player surface
// (the Battles door is a floating button, the shelf stands behind the
// World desk's intel door). This drive walks the player's actual road
// with testid aim: Cradle → Battles fab → Battles window → JOIN
// (fullscreen scene) → stand in the battle as the server resolves it
// → what presents? → exit → Battles tab Battle log → World desk →
// Colonies, raids & intel → the after-action shelf → open the battle
// report and read its facts.
//
// Own loopback 127.0.0.171 · CDP 9802 · dist port 4878. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9802";
process.env.FLOW_BIND_IP = "127.0.0.171";
const { launchChrome, CDP, attachPage, evaluate, click } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-chorus-report2/", import.meta.url).pathname;
const PORT = 4878;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-chi.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "The Watchers debug world — the beta test bed. This world belongs to the Fallen Teachers, and only Watcher colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-chorus-report";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[cr2] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: false, detail: `NOT REACHED — ${detail}` });
  console.log(`[cr2] NOTE  ${name} — NOT REACHED: ${detail}`);
}
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = el.getBoundingClientRect();
  // Fixed-position doors (the Battles fab) have offsetParent === null —
  // judge visibility by the rect, never by offsetParent.
  if (r.width <= 0 || r.height <= 0) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 80) };
})()`);
const byTestIdPrefix = (prefix) => evaluate(page, `(() => {
  const el = [...document.querySelectorAll('[data-testid]')].find(e => {
    if (!e.getAttribute('data-testid').startsWith(${JSON.stringify(prefix)})) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  if (!el) return null;
  el.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, testid: el.getAttribute('data-testid'), text: (el.textContent || '').trim().slice(0, 120) };
})()`);
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[cr2] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await click(page, x, y); } catch {} };
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[cr2] shot ${p}`);
  return p;
}

async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  const ready = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|Cradle|Colony|World/i.test(t) ? true : null;
  }, 240000, "app ready");
  if (!ready) return false;
  if (await findBtn("World", true).catch(() => null)) return true;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); t = await bodyText(); }
    if (await findBtn("World", true).catch(() => null)) return true;
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  for (let i = 0; i < 8; i++) {
    t = await bodyText();
    if (/Return to the Cradle/i.test(t)) break;
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) await T(tab.x, tab.y);
    await sleep(1500);
  }
  for (let i = 0; i < 6; i++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
    await sleep(500);
    const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(uname)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    if (stuck) break;
  }
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  const inShell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    if (/Incorrect password|No colony with that name/.test(tt)) return "bad-creds";
    const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/SKIP INTRO/i).catch(() => null);
    if (skip) { await T(skip.x, skip.y); await sleep(1500); }
    return (await findBtn("World", true).catch(() => null)) ? true : null;
  }, 120000, "shell after login");
  return inShell === true;
}

async function dismissCards(rounds = 6) {
  for (let i = 0; i < rounds; i++) {
    const hit = await evaluate(page, `(() => {
      const ids = ["adjutant-meet-skip-text", "adjutant-meet-skip", "adjutant-watch-good", "adjutant-appoint-later", "door-prologue-skip"];
      for (const id of ids) {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (el && el.offsetParent) { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id }; }
      }
      const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^(Got it|Not now|Later|Skip|I'm good)$/i.test(x.textContent.trim()));
      if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: b.textContent.trim() }; }
      return null;
    })()`).catch(() => null);
    if (!hit) return;
    console.log(`[cr2] dismissing card via ${hit.id}`);
    await T(hit.x, hit.y);
    await sleep(1200);
  }
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
execFileSync("bun", ["flow-check/chorus-report-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "watchers-beta" } });
const SEED_AT = Date.now();
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[cr2] building the current tree… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[cr2] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.171" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 800 }).catch(() => {});
await page.send("Emulation.setTouchEmulationEnabled", { enabled: false }).catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[cr2] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the journey ----------
const loggedIn = await loginAs("chorusvet");
check("login as the veteran (chorusvet)", loggedIn);
if (!loggedIn) { await shot("login-failed"); console.log(JSON.stringify(results, null, 1)); process.exit(1); }
await dismissCards();
await shot("cradle");

// Battles fab → window → the chorus row.
const fab = await byTestId("battles-fab");
check("the Battles floating button stands on the Cradle", !!fab, fab ? `live attr/text: "${fab.text}"` : "no battles-fab");
if (fab) { await T(fab.x, fab.y); await sleep(2000); }
const winOpen = await waitFor(async () => (await testIdPresent("battles-window-body")) ? true : null, 20000, "battles window");
check("Battles window opens", !!winOpen);
const row = await byTestIdPrefix("battles-window-row-");
check("the Chorus battle row stands in the Battles window", !!row, row ? `${row.testid} — "${row.text}"` : "no battle row");
await shot("battles-window");

// JOIN — the fullscreen scene raises.
let inScene = false;
if (row) {
  await T(row.x, row.y);
  await sleep(5000);
  inScene = !!(await byTestId("battle-scene-close").catch(() => null)) || !!(await evaluate(page, `!!document.querySelector('canvas')`).catch(() => false));
  check("JOIN raises the battle scene", inScene);
  await shot("in-battle-scene");
} else {
  note("JOIN the chorus battle", "no row to join");
}

// Stand in the battle until the server resolves it (seed + 240 s),
// plus a margin; sample what the scene presents at the end. If the
// scene leg was not reached, still wait out the fuse on the Cradle —
// the shelf leg must read the desk only after the fight has ended.
{
  const endAt = SEED_AT + 240_000 + 30_000;
  while (Date.now() < endAt) await sleep(5000);
}
if (inScene) {
  await shot("scene-at-battle-end");
  const t = await bodyText().catch(() => "");
  const reportPresented = /After-action report/i.test(t);
  console.log(`[cr2] scene at battle end — after-action language present: ${reportPresented}`);
  console.log(`[cr2] scene text sample: ${JSON.stringify(t.slice(0, 600))}`);
  check("standing in the battle at its end presents the report", reportPresented);
  // Exit the scene by its own door.
  const close = await byTestId("battle-scene-close").catch(() => null) || await findBtn(/^(Exit|Leave|Close|✕)$/i).catch(() => null);
  if (close) { await T(close.x, close.y); await sleep(3000); }
  await shot("after-scene-exit");
}

// The Battles tab's Battle log — the ledger report's home.
await sleep(2000);
let t = await bodyText().catch(() => "");
console.log(`[cr2] post-exit text has Battle log: ${/Battle log/i.test(t)}, Chorus: ${/Chorus Site/i.test(t)}`);
await shot("battles-tab");

// World desk → intel → the shelf.
const worldBtn = await findBtn("World", true).catch(() => null);
if (worldBtn) { await T(worldBtn.x, worldBtn.y); await sleep(3000); }
await dismissCards(4);
// The globe's first-visit card: walk it off (Next through, or its ✕).
for (let i = 0; i < 4; i++) {
  const nxt = await findBtn(/^Next/i).catch(() => null);
  if (!nxt) break;
  await T(nxt.x, nxt.y); await sleep(1200);
}
const intel = await findBtn(/Colonies, raids & intel/i).catch(() => null);
if (intel) { await T(intel.x, intel.y); await sleep(3000); }
const shelf = await waitFor(async () => (await testIdPresent("after-action-shelf")) ? true : null, 20000, "after-action shelf");
check("the after-action shelf stands on the World desk", !!shelf);
await shot("world-desk-shelf");
const aarBattle = await waitFor(async () => byTestIdPrefix("aar-open-aar-battle-"), 60000, "aar-battle row on the shelf");
check("the shelf lists the Chorus battle report", !!aarBattle, aarBattle ? aarBattle.testid : "no aar-battle row");
if (aarBattle) {
  await T(aarBattle.x, aarBattle.y);
  await sleep(1500);
  const body = await evaluate(page, `(() => {
    const el = [...document.querySelectorAll('[data-testid^="aar-body-"]')].find(e => e.offsetParent);
    return el ? el.innerText.slice(0, 500) : null;
  })()`).catch(() => null);
  console.log(`[cr2] battle report body: ${JSON.stringify(body)}`);
  check("the battle report body carries the fight's facts", !!body && /Losses/i.test(body), body ?? "no body");
  await shot("battle-report-open");
}
const aarRally = await waitFor(async () => byTestIdPrefix("aar-open-aar-rally-"), 30000, "aar-rally row on the shelf");
check("the shelf lists the rally report", !!aarRally, aarRally ? aarRally.testid : "no aar-rally row");
if (aarRally) {
  await T(aarRally.x, aarRally.y);
  await sleep(1500);
  const body = await evaluate(page, `(() => {
    const el = [...document.querySelectorAll('[data-testid^="aar-body-"]')].find(e => e.offsetParent && /Rally/i.test(e.innerText));
    return el ? el.innerText.slice(0, 500) : null;
  })()`).catch(() => null);
  console.log(`[cr2] rally report body: ${JSON.stringify(body)}`);
  await shot("rally-report-open");
}

console.log(`[cr2] page exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`[cr2]   exc: ${e}`);
console.log(JSON.stringify(results, null, 1));
process.exit(0);
