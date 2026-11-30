// ============================================================================
// PROLOGUE-SERVE-FIX CHECK — the Nov 8 2026 absence amendment + the
// language-gate clear-air fix, driven at phone size (412×915 @ DSF
// 2.625, touch) against a local build of THIS tree, stamp-asserted
// (/api/health's serverBuild must equal this tree's HEAD or the drive
// refuses to run):
//
// The replication convicted the shipped semantics: the login-serve
// marker lives in sessionStorage, which a phone webview keeps alive
// across the app closes a player counts as logins — one early serve
// silently ate every later "login" that day. And on a fresh device
// the film served UNDER the full-screen language gate, Skip covered,
// marker already burned.
//
//   A  · FIRST LOGIN + RELOAD — a fresh founding is served at the
//        shell; a bare reload inside the absence window does NOT
//        re-serve (the standing rule, preserved).
//   B  · THE HANS LEG, 31 MINUTES — a new profile inheriting ONLY
//        the token, a device record, a session marker set by an
//        earlier serve, and a last-activity stamp 31 minutes old:
//        the marker is expired at load and the film SERVES.
//   C  · THE SAME SITTING, 5 MINUTES — the same inheritance with the
//        stamp 5 minutes old: the marker stands, no film.
//   D  · THE GATE — a new profile inheriting only the token (no
//        device record, so the language gate stands): the film does
//        NOT serve under the gate; the player picks English, the
//        gate clears, and the film serves with its Skip REACHABLE
//        (hit-test, not presence).
//
// Per-crew loopback isolation: FLOW_PORT=4791, FLOW_CDP_PORT=9751,
// FLOW_BIND_IP=127.0.0.41 (export NO_PROXY to match). No shared 443.
// Run: cd site && FLOW_PORT=4791 FLOW_CDP_PORT=9751 \\\
//   FLOW_BIND_IP=127.0.0.41 NO_PROXY=127.0.0.1,127.0.0.41,localhost \\\
//   bun flow-check/prologue-serve-fix-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const REPO_DIR = new URL("../..", import.meta.url).pathname;
const SHOTS = new URL("./shots-prologue-serve-fix/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4791);
const BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.41";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: REPO_DIR }).toString().trim();
const PROFILES = {
  a: "/home/hatch/workspace/.flow-profile-prologue-serve-fix-a",
  b: "/home/hatch/workspace/.flow-profile-prologue-serve-fix-b",
  c: "/home/hatch/workspace/.flow-profile-prologue-serve-fix-c",
  d: "/home/hatch/workspace/.flow-profile-prologue-serve-fix-d",
};
const STAMP = String(Date.now()).slice(-6);
const ACCOUNT = "ServeFix" + STAMP;
const GOOD_PW = "Prologue!Pass2026x";
const SESSION_KEY = "unbound-prologue-served-session";
const TOKEN_KEY = "deepspace_session_token";
const DEVICE_KEY = "dse.device.v1";
const ACTIVITY_KEY = "deepspace_last_activity";
const MIN = 60_000;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[prologue-serve-fix] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from prologue-every-login-check) ----------
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 160) };
})()`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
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
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr }));
})()`);
const lsGet = (key) => evaluate(page, `(() => { try { return localStorage.getItem(${JSON.stringify(key)}); } catch { return null; } })()`).catch(() => null);
const ssGet = (key) => evaluate(page, `(() => { try { return sessionStorage.getItem(${JSON.stringify(key)}); } catch { return null; } })()`).catch(() => null);
async function waitReady(ms = 180000) {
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
      const cards = [...document.querySelectorAll('div')].filter(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      cards.sort((a, b) => (a.getBoundingClientRect().width * a.getBoundingClientRect().height) - (b.getBoundingClientRect().width * b.getBoundingClientRect().height));
      const card = cards[0];
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await T(x.x, x.y);
    await sleep(1000);
  }
};
// What actually stands over the film's Skip, in the page's own words.
const coverReport = () => evaluate(page, `(() => {
  const skip = document.querySelector('[data-testid="door-prologue-skip"]');
  if (!skip) return JSON.stringify({ skip: false });
  const r = skip.getBoundingClientRect();
  const topEl = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const chain = [];
  let top = topEl;
  for (let i = 0; i < 4 && top; i++) { chain.push(top.getAttribute && (top.getAttribute('data-testid') || top.className.toString().slice(0, 40) || top.tagName)); top = top.parentElement; }
  return JSON.stringify({ skip: true, covered: !(topEl === skip || skip.contains(topEl)), chain });
})()`).catch(() => "cover-report-err");

// ---------- boot (isolated ports: NO fuser, NO shared 443) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") {
  for (const p of Object.values(PROFILES)) await rm(p, { recursive: true, force: true });
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[prologue-serve-fix] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[prologue-serve-fix] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND_IP } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, BIND_IP); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[prologue-serve-fix] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
// THE STAMP ASSERTION: the local server must be THIS tree's HEAD.
let health = null;
try { health = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[prologue-serve-fix] /api/health: ${health ? JSON.stringify(health).slice(0, 200) : "UNREACHABLE"} — tree HEAD ${HEAD}`);
if (!health || health.serverBuild !== HEAD) {
  console.error(`[prologue-serve-fix] STAMP MISMATCH: health=${health?.serverBuild} HEAD=${HEAD} — refusing to drive a stranger's build`);
  tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2);
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

async function withBrowser(profile, fn) {
  const { proc, wsUrl } = await launchChrome(profile, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  browser.on((msg) => {
    if (!page || msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
  });
  await emulate(page, { width: 412, height: 915, dpr: 2.625 });
  try { await fn(); } finally {
    try { proc.kill("SIGKILL"); } catch {}
    page = null;
    await sleep(800);
  }
}

// The film stands — or it doesn't. Shared by every leg.
const filmUp = async () => !!(await byTestId("door-prologue").catch(() => null));
const skipFilm = async () => {
  const skip = await byTestId("door-prologue-skip").catch(() => null);
  if (!skip || skip.covered) return false;
  await T(skip.x, skip.y);
  await sleep(1600);
  return !(await filmUp());
};
const dismissMeet = async () => {
  for (let i = 0; i < 10; i++) {
    const skip = await byTestId("adjutant-meet-skip").catch(() => null);
    if (!skip) { await sleep(600); continue; }
    await T(skip.x, skip.y);
    await sleep(1200);
    if (!(await byTestId("adjutant-meet").catch(() => null))) return true;
  }
  return !(await byTestId("adjutant-meet").catch(() => null));
};
const awaitFilm = async (ms = 45000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await filmUp()) return true;
    await dismissCard();
    await sleep(900);
  }
  return filmUp();
};
const awaitNoFilm = async (ms = 25000) => {
  const t0 = Date.now();
  let ever = false;
  while (Date.now() - t0 < ms) {
    if (await filmUp()) ever = true;
    await dismissCard();
    await sleep(900);
  }
  return !ever;
};

// ---------- shared flows (from prologue-every-login-check) ----------
async function foundFromAuth(account, colonyName) {
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (b) { await T(b.x, b.y); await sleep(5000); }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(3000); }
  }
  let pts = await planetPoints().catch(() => null);
  if (pts && pts.length) {
    const stablePick = async () => {
      let prev = null;
      for (let i = 0; i < 24; i++) {
        const cur0 = await planetPoints().catch(() => null);
        const cur = cur0 && cur0.length ? (cur0.find((p) => /dracon/i.test(p.id)) || cur0[0]) : null;
        if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 3) return cur;
        if (cur) prev = cur;
        await sleep(800);
      }
      return prev;
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      const pick = await stablePick();
      if (pick) await T(pick.x, pick.y);
      let moved = false;
      for (let i = 0; i < 20 && !moved; i++) {
        await sleep(1200);
        const tt = await bodyText().catch(() => "");
        moved = /FOUNDING A COLONY|Choose Your Legend/i.test(tt) || (await inGame().catch(() => false));
      }
      if (moved) break;
    }
    const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    if (claim) { await T(claim.x, claim.y); await sleep(3000); }
  }
  t = await bodyText();
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await T(got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await T(race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await T(fb.x, fb.y); await sleep(6000); }
  }
  return inGame();
}

// Seed a fresh profile before the app's first script runs: the token
// (and, per leg, the device record / the inherited session marker /
// the last-activity stamp). This is the replication's Hans leg, made
// local: the ONLY inheritance is what the seed writes.
async function seedAndLoad(seed) {
  const src = `(() => { try {
    localStorage.setItem(${JSON.stringify(TOKEN_KEY)}, ${JSON.stringify(seed.token)});
    ${seed.record != null ? `localStorage.setItem(${JSON.stringify(DEVICE_KEY)}, ${JSON.stringify(seed.record)});` : ""}
    ${seed.activity != null ? `localStorage.setItem(${JSON.stringify(ACTIVITY_KEY)}, ${JSON.stringify(String(seed.activity))});` : ""}
    ${seed.marker ? `sessionStorage.setItem(${JSON.stringify(SESSION_KEY)}, "1");` : ""}
  } catch (e) {} })();`;
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: src });
  await page.send("Page.navigate", { url: `${BASE}/play` });
}

// ============================================================================
// LEG A — first login serves; a bare reload inside the window doesn't
// ============================================================================
let token = null;
let deviceRecord = null;
await withBrowser(PROFILES.a, async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const ready = await waitReady(180000);
  let founded = false;
  if (ready) founded = await foundFromAuth(ACCOUNT, "Serve Fix Cradle");
  leg("A0 founded and in game", founded, `account=${ACCOUNT}`);
  if (!founded) { await shot("a0-not-founded"); return; }
  const served = await awaitFilm(45000);
  leg("A1 first login: the film serves at the shell", served);
  await shot("a1-film-standing");
  if (served) {
    await skipFilm();
    await dismissMeet();
    await dismissCard();
  }
  token = await lsGet(TOKEN_KEY);
  deviceRecord = await lsGet(DEVICE_KEY);
  leg("A2 token + device record captured for the inheritance legs", !!token && !!deviceRecord,
    `token=${token ? token.length + " chars" : "MISSING"} record=${deviceRecord ? "present" : "MISSING"}`);
  // The bare reload: same session, seconds later — NOT a new login.
  await page.send("Page.reload", {});
  await sleep(4000);
  await waitReady(60000);
  const noReserve = await awaitNoFilm(25000);
  leg("A3 bare reload inside the window: no re-serve", noReserve);
});
if (!token) { console.error("[prologue-serve-fix] no token from leg A — legs B/C/D cannot run"); process.exit(2); }

// ============================================================================
// LEG B — the Hans leg, 31 minutes: the inherited marker EXPIRES
// ============================================================================
await withBrowser(PROFILES.b, async () => {
  await seedAndLoad({ token, record: deviceRecord, marker: true, activity: Date.now() - 31 * MIN });
  await sleep(3000);
  const served = await awaitFilm(45000);
  const markerAfter = await ssGet(SESSION_KEY);
  leg("B1 return after 31 min away: the film SERVES (marker expired at load)", served, `marker after=${markerAfter}`);
  await shot("b1-film-standing");
  if (served) { await skipFilm(); await dismissMeet(); }
});

// ============================================================================
// LEG C — the same sitting, 5 minutes: the marker STANDS
// ============================================================================
await withBrowser(PROFILES.c, async () => {
  await seedAndLoad({ token, record: deviceRecord, marker: true, activity: Date.now() - 5 * MIN });
  await sleep(3000);
  const none = await awaitNoFilm(25000);
  const markerAfter = await ssGet(SESSION_KEY);
  leg("C1 return after 5 min away: no serve, marker intact", none && markerAfter === "1", `marker after=${markerAfter}`);
  await shot("c1-no-film");
});

// ============================================================================
// LEG D — the language gate: no serve under it; the pick releases it
// ============================================================================
await withBrowser(PROFILES.d, async () => {
  await seedAndLoad({ token, record: null, marker: false, activity: null });
  // Wait for the gate to stand, then hold: the film must never stand
  // while the gate does.
  let gateUp = false;
  for (let i = 0; i < 30 && !gateUp; i++) {
    gateUp = !!(await byTestId("language-gate").catch(() => null));
    if (!gateUp) await sleep(1000);
  }
  let filmUnderGate = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 12000) {
    if (await filmUp()) { filmUnderGate = true; break; }
    await sleep(800);
  }
  leg("D1 gate standing: the film does NOT serve under it", gateUp && !filmUnderGate, `gate=${gateUp} filmUnderGate=${filmUnderGate}`);
  await shot("d1-gate-standing-no-film");
  // The player answers the gate: English, then Continue.
  const en = await byTestId("lang-option-en").catch(() => null);
  if (en) { await T(en.x, en.y); await sleep(600); }
  const cont = await byTestId("lang-continue").catch(() => null);
  if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  const gateGone = !(await byTestId("language-gate").catch(() => null));
  const served = await awaitFilm(45000);
  const cover = served ? JSON.parse(await coverReport()) : { skip: false };
  leg("D2 gate answered: the film serves, Skip REACHABLE", gateGone && served && cover.skip === true && cover.covered === false,
    `gateGone=${gateGone} served=${served} cover=${JSON.stringify(cover).slice(0, 160)}`);
  await shot("d2-film-after-gate");
  if (served) { await skipFilm(); await dismissMeet(); }
});

leg("Z0 zero JS exceptions across the whole drive", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
console.log(`[prologue-serve-fix] ${results.filter((r) => r.ok).length}/${results.length} legs passed — HEAD ${HEAD}`);
process.exit(failures === 0 ? 0 : 1);
