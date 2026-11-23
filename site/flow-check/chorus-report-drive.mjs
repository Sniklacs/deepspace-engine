// chorus-report-drive.mjs — CHORUS REPORT crew (Nov 23 2026).
//
// The owner finished a battle with the Chorus on a real account and
// got NO after-action report. This drive reproduces the player's road
// on glass, DESKTOP viewport (1280×800, the owner's laptop class),
// mouse only: seed the real-account shape (veteran Watchers colony,
// alliance founded days ago, chorus-site rally called/pledged/
// launched through the real record-writing functions, battle ending
// ~240 s after the seed) → log in → open the Battles window → JOIN
// the chorus battle → stand in the battle as it resolves → record
// what the battle's end presents (a report? a door? nothing?) → walk
// to the World desk and read the after-action shelf → dump the saved
// state for the filing ground truth.
//
// Own loopback 127.0.0.171 · CDP 9802 · dist port 4878. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9802";
process.env.FLOW_BIND_IP = "127.0.0.171";
const { launchChrome, CDP, attachPage, evaluate, click } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-chorus-report/", import.meta.url).pathname;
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
  console.log(`[cr] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: false, detail: `NOT REACHED — ${detail}` });
  console.log(`[cr] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  console.log(`[cr] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await click(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[cr] shot ${p}`);
  return p;
}

// ---------- login (the chat drive's proven road, mouse clicks) ----------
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

// Dismiss the cards that stand between login and the doors (prologue
// layer, adjutant meet/appoint/watch, beat cards) by their own exits.
async function dismissCards(rounds = 6) {
  for (let i = 0; i < rounds; i++) {
    const hit = await evaluate(page, `(() => {
      const ids = ["adjutant-meet-skip-text", "adjutant-meet-skip", "adjutant-watch-good", "adjutant-appoint-later", "door-prologue-skip"];
      for (const id of ids) {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (el && el.offsetParent) { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id }; }
      }
      const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^(Not now|Later|Skip|I'm good)$/i.test(x.textContent.trim()));
      if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: b.textContent.trim() }; }
      return null;
    })()`).catch(() => null);
    if (!hit) return;
    console.log(`[cr] dismissing card via ${hit.id}`);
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
  console.log(`[cr] building the current tree (bun x vite build, watchers env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[cr] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
    console.log(`[cr] LIVE-EXC: ${text}`);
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

// Open the Battles window: hunt its door by label.
let battlesBtn = await findBtn(/^Battles$/i).catch(() => null) || await findBtn(/Battles/i).catch(() => null);
if (battlesBtn) { await T(battlesBtn.x, battlesBtn.y); await sleep(2000); }
const battlesOpen = await waitFor(async () => (await testIdPresent("battles-window-body")) ? true : null, 30000, "battles window");
check("Battles window opens", !!battlesOpen, battlesBtn ? `door: "${battlesBtn.text}"` : "no Battles door found by label");
await shot("battles-window");
let t = await bodyText();
const rowVisible = /Chorus/i.test(t);
check("the Chorus battle stands in the Battles window", rowVisible);

// JOIN the fight (the row's door) — stand in the battle as it ends.
const joinBtn = await findBtn(/Join the fight|JOIN|Enter battle/i).catch(() => null);
if (joinBtn) {
  await T(joinBtn.x, joinBtn.y);
  await sleep(4000);
  await shot("in-battle");
  check("JOIN walks into the battle", true, `door: "${joinBtn.text}"`);
} else {
  note("JOIN the chorus battle", "no join door found in the Battles window");
  await shot("no-join-door");
}

// Wait out the battle: it ends ~240 s after the seed; poll the page
// for decided language / a report surface, up to ~6 minutes.
const deadline = SEED_AT + 240_000 + 180_000;
let endSeen = null;
while (Date.now() < deadline) {
  t = await bodyText().catch(() => "");
  if (/After-action|after-action report/i.test(t) && await evaluate(page, `!!document.querySelector('[class*="window"], [data-testid*="report"]')`).catch(() => false)) { endSeen = "report-surface"; break; }
  if (/is decided|holds the ground|breaks the line|both sides break off|Victory|Defeat|Standoff/i.test(t)) { endSeen = "decided-language"; break; }
  await sleep(5000);
}
console.log(`[cr] battle-end watch: ${endSeen ?? "nothing presented before the deadline"}`);
await shot("battle-end-moment");
t = await bodyText();
check("the battle's end presents a report or a door to it", !!endSeen, endSeen ?? "no report surface, no decided language found on the page");
const reportWindowOpen = await evaluate(page, `(() => {
  const els = [...document.querySelectorAll('body *')].filter(e => e.offsetParent && /After-action report/i.test(e.textContent || '') && e.children.length < 30);
  return els.length > 0;
})()`).catch(() => false);
console.log(`[cr] after-action report window present at battle end: ${reportWindowOpen}`);

// Give the server a beat to file, then walk to the World desk shelf.
await sleep(6000);
const worldBtn = await findBtn("World", true).catch(() => null);
if (worldBtn) { await T(worldBtn.x, worldBtn.y); await sleep(3000); }
await dismissCards(3);
await shot("world-desk");
t = await bodyText();
const shelfHit = await evaluate(page, `(() => {
  const txt = document.body.innerText;
  const m = txt.match(/After-action[\\s\\S]{0,400}/);
  return m ? m[0].slice(0, 400) : null;
})()`).catch(() => null);
console.log(`[cr] shelf region text: ${JSON.stringify(shelfHit)}`);
check("the World desk shelf carries the Chorus battle report", !!shelfHit && /Chorus/i.test(shelfHit), shelfHit ? "" : "no after-action shelf text found");
await shot("shelf");

console.log(`[cr] page exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`[cr]   exc: ${e}`);
console.log(JSON.stringify(results, null, 1));
process.exit(0);
