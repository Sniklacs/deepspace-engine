// formation-load-drive.mjs — FORMATION LOADING glass proof (Nov 23 2026).
// Hans's live defect: "I can only load Reavers for some reason on my
// ship — I don't have a choice for any others."
// PHONE frame 412×915. Stands the seeded veteran (five kinds at home,
// one standby formation, one reserved empty scout) on the REAL stack:
//   1. login → Cradle → Formations Grounds → the formation's detail
//   2. open the ship's TroopLoader → read the kind <select>: EVERY kind
//      he has standing must stand as a choice, with its real count
//   3. LOAD a non-Reaver kind (10 warden) → the ship's loaded line and
//      the SAVE both move (warden 25 → 15 at home)
//   4. RELOAD the page → the loaded warden still stand on the ship
//   5. control: Reavers still load (5)
// Own loopback 127.0.0.181 · CDP 9811 · dist port 4891. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const UNAME = process.env.LOAD_USER ?? "loadvet";
process.env.FLOW_CDP_PORT = "9823";
process.env.FLOW_BIND_IP = "127.0.0.199";
const { launchChrome, CDP, attachPage, evaluate, click } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-formation-load/", import.meta.url).pathname;
const PORT = 4913;
const WORLD_HOST = "the-unbound-chi.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "drive", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-formation-${UNAME}`;
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[fl] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: false, detail: `NOT REACHED — ${detail}` });
  console.log(`[fl] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  console.log(`[fl] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await click(page, x, y); } catch {} };
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[fl] shot ${p}`);
  return p;
}
function dump() {
  try {
    const out = execFileSync("bun", ["flow-check/formation-load-dump.mjs"], { cwd: SITE_DIR, env: { ...process.env, LOAD_USER: UNAME } }).toString();
    return JSON.parse(out);
  } catch (e) { console.log(`[fl] dump failed: ${e.message}`); return null; }
}

// ---------- login (the proven road, from the chorus drives) ----------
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

async function dismissCards(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const hit = await evaluate(page, `(() => {
      const ids = ["adjutant-meet-skip-text", "adjutant-meet-skip", "adjutant-watch-good", "adjutant-appoint-later", "door-prologue-skip"];
      for (const id of ids) {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (el && el.offsetParent) { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id }; }
      }
      const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^(Not now|Later|Skip|I'm good|Got it)$/i.test(x.textContent.trim()));
      if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: b.textContent.trim() }; }
      // The officer guidance card parks over the page's lower half; its
      // own close is a bare ✕ riding the card's right edge.
      const x = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.textContent.trim() === "✕");
      if (x) { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: "officer-x" }; }
      return null;
    })()`).catch(() => null);
    if (!hit) return;
    console.log(`[fl] dismissing card via ${hit.id}`);
    await T(hit.x, hit.y);
    await sleep(1200);
  }
}
// The formation card's own door: the "View" button standing in the
// card that carries the formation's name.
const viewBtn = (name) => evaluate(page, `(() => {
  const h = [...document.querySelectorAll('h3')].find(el => el.textContent.trim() === ${JSON.stringify(name)});
  if (!h) return null;
  let card = h;
  for (let i = 0; i < 6 && card; i++) { card = card.parentElement; if (card && [...card.querySelectorAll('button')].some(b => b.textContent.trim() === "View")) break; }
  if (!card) return null;
  const b = [...card.querySelectorAll('button')].find(el => el.textContent.trim() === "View");
  if (!b) return null;
  b.scrollIntoView({ block: 'center', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: "View" };
})()`);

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
execFileSync("bun", ["flow-check/formation-load-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "watchers-beta", LOAD_USER: UNAME } });
const seed = JSON.parse(await readFile(`${SHOTS}seed-${UNAME}.json`, "utf-8"));
console.log(`[fl] seeded: ${JSON.stringify(seed)}`);

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[fl] building the current tree (bun x vite build, watchers env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[fl] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1500);
// PRE-FLIGHT LOCALITY: the health answer THROUGH the tls front must be
// the local mirror (this tree's build stamp, counts omitted). A
// production-shaped answer means the front is not ours — abort rather
// than drive against a stranger's server.
{
  let health = "";
  try {
    health = execFileSync("curl", ["-sk", "--noproxy", "*", "--resolve", `${WORLD_HOST}:443:${process.env.FLOW_BIND_IP}`, `https://${WORLD_HOST}/api/health`]).toString();
  } catch (e) { console.log(`[fl] pre-flight curl failed: ${e.message}`); }
  const local = health.includes(`"serverBuild":"${HEAD}"`) && !health.includes("playerCount");
  check("pre-flight: tls front serves THIS tree's local build", local, health.slice(0, 160));
  if (!local) { serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2); }
}
const launched = await launchChrome(PROFILE, { worldHost: WORLD_HOST }).catch((e) => { console.log("[fl] chrome launch failed", e); return null; });
if (!launched) { serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2); }
process.on("exit", () => { try { launched.proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(launched.wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 2, mobile: true }).catch(() => null);

// ---------- 1. login ----------
check("login lands in the shell", await loginAs(UNAME));
await dismissCards();
await shot("shell");

// ---------- 2. to the Formations Grounds ----------
// The Cradle scene carries the Formations Grounds door; reach the
// Cradle first (globe's Enter Cradle / the camp), then the door.
async function gotoFormations() {
  for (let round = 0; round < 10; round++) {
    const t = await bodyText().catch(() => "");
    if (/Load Test Wing/.test(t) && /Formations/.test(t)) return true;
    const door = await findBtn(/Formations Grounds/i).catch(() => null) || await findBtn("Formations", true).catch(() => null);
    if (door) { await T(door.x, door.y); await sleep(2500); await dismissCards(2); continue; }
    const cradle = await findBtn(/Enter Cradle/i).catch(() => null) || await findBtn("Cradle", true).catch(() => null) || await findBtn(/Return to the Cradle/i).catch(() => null);
    if (cradle) { await T(cradle.x, cradle.y); await sleep(2500); await dismissCards(2); continue; }
    const camp = await findBtn("Camp", true).catch(() => null) || await findBtn(/Camp/i).catch(() => null);
    if (camp) { await T(camp.x, camp.y); await sleep(2500); continue; }
    await sleep(1500);
  }
  return /Load Test Wing/.test(await bodyText().catch(() => ""));
}
check("Formations page reached (seeded formation listed)", await gotoFormations());
await shot("formations-list");

// ---------- 3. open the formation detail ----------
await dismissCards();
const card = await viewBtn("Load Test Wing");
if (card) { await T(card.x, card.y); await sleep(2000); }
const inDetail = await waitFor(async () => { const t = await bodyText(); return /Led by/.test(t) && /Ships \(1\)/.test(t) ? true : null; }, 30000, "formation detail");
check("formation detail stands (ship + loader door)", !!inDetail);
await shot("formation-detail");

// ---------- 4. open the TroopLoader, read the kind picker ----------
const loadBtn = await findBtn("Load troops", true);
if (loadBtn) { await T(loadBtn.x, loadBtn.y); await sleep(1200); }
const picker = await evaluate(page, `(() => {
  const sel = document.querySelector('select');
  if (!sel) return null;
  return { options: [...sel.options].map(o => ({ value: o.value, text: o.textContent.trim() })), value: sel.value };
})()`).catch(() => null);
check("kind picker stands", !!picker, picker ? JSON.stringify(picker.options?.map((o) => o.value)) : "no <select> on the page");
if (picker) {
  const vals = picker.options.map((o) => o.value);
  check("ALL five kinds stand as choices", ["bulwark", "reaver", "longeye", "thunder", "warden"].every((k) => vals.includes(k)), vals.join(","));
  const txt = Object.fromEntries(picker.options.map((o) => [o.value, o.text]));
  check("counts are the real home counts", /40 home/.test(txt.bulwark ?? "") && /52 home/.test(txt.reaver ?? "") && /12 home/.test(txt.longeye ?? "") && /6 home/.test(txt.thunder ?? "") && /25 home/.test(txt.warden ?? ""), JSON.stringify(txt));
}
await shot("picker-open");

// ---------- 5. load a NON-REAVER kind: 10 warden ----------
async function loadKind(kind, n) {
  // Work inside the TroopLoader's own container: the <select>'s
  // ancestor that also holds the count input and the Stage button.
  const okSel = await evaluate(page, `(() => {
    const sel = document.querySelector('select');
    if (!sel) return false;
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(sel), 'value');
    p.set.call(sel, ${JSON.stringify(kind)});
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    return sel.value === ${JSON.stringify(kind)};
  })()`).catch(() => false);
  if (!okSel) return false;
  await sleep(400);
  const okN = await evaluate(page, `(() => {
    const sel = document.querySelector('select');
    if (!sel) return false;
    let box = sel;
    for (let i = 0; i < 6 && box; i++) { box = box.parentElement; if (box && box.querySelector('input[type="number"]')) break; }
    const inp = box?.querySelector('input[type="number"]');
    if (!inp) return false;
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
    p.set.call(inp, ${JSON.stringify(String(n))});
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return inp.value === ${JSON.stringify(String(n))};
  })()`).catch(() => false);
  if (!okN) return false;
  await sleep(400);
  const stage = await evaluate(page, `(() => {
    const sel = document.querySelector('select');
    if (!sel) return null;
    let box = sel;
    for (let i = 0; i < 8 && box; i++) { box = box.parentElement; if (box && [...box.querySelectorAll('button')].some(b => /^Stage/.test(b.textContent.trim()))) break; }
    const b = box ? [...box.querySelectorAll('button')].find(el => /^Stage/.test(el.textContent.trim())) : null;
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, disabled: !!b.disabled };
  })()`).catch(() => null);
  if (!stage || stage.disabled) return false;
  await T(stage.x, stage.y);
  await sleep(2500);
  return true;
}
check("load 10 warden onto the ship (picker + Stage verb)", await loadKind("warden", 10));
const afterWarden = await waitFor(async () => {
  const t = await bodyText();
  return /10 warden/.test(t) ? true : null;
}, 20000, "ship shows 10 warden");
check("ship's loaded line shows 10 warden", !!afterWarden);
const d1 = dump();
const shipTroops1 = d1?.formations?.[0]?.ships?.[0]?.troops ?? {};
check("SAVE: warden stand on the ship", (shipTroops1.warden ?? 0) === 10, JSON.stringify(shipTroops1));
check("SAVE: home warden drew down 25 → 15", d1?.homeByType?.warden === 15, JSON.stringify(d1?.homeByType));
await shot("warden-loaded");

// ---------- 6. reload — the load survives ----------
await page.send("Page.reload", {}).catch(() => null);
await sleep(6000);
await dismissCards();
check("after reload: Formations reached again", await gotoFormations());
await dismissCards();
const card2 = await viewBtn("Load Test Wing");
if (card2) { await T(card2.x, card2.y); await sleep(2000); }
const survived = await waitFor(async () => /10 warden/.test(await bodyText()) ? true : null, 30000, "10 warden after reload");
check("10 warden still stand on the ship after reload", !!survived);
await shot("after-reload");

// ---------- 7. control: Reavers still load ----------
const loadBtn2 = await findBtn("Load troops", true);
if (loadBtn2) { await T(loadBtn2.x, loadBtn2.y); await sleep(1200); }
check("control load: 5 reaver", await loadKind("reaver", 5));
const d2 = dump();
const shipTroops2 = d2?.formations?.[0]?.ships?.[0]?.troops ?? {};
check("SAVE: reaver aboard beside the warden", (shipTroops2.reaver ?? 0) === 5 && (shipTroops2.warden ?? 0) === 10, JSON.stringify(shipTroops2));
await shot("reaver-control");

const fails = results.filter((r) => !r.ok).length;
console.log(`[fl] DONE — ${results.length - fails}/${results.length} checks passed`);
try { launched.proc.kill("SIGKILL"); } catch {}
serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL");
process.exit(fails ? 1 : 0);
