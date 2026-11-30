// ============================================================================
// PROLOGUE-EVERY-LOGIN CHECK — the owner's Nov 8 2026 ruling, driven at
// phone size (412×915, touch) against a local build of THIS tree:
//
//   "I don't want to prolong it — if I wanna skip the prologue, I'll
//    skip it myself. I want to see the prologue every time I log in."
//
//   P0 · FIRST LOGIN — a direct signup (no door claim) is served the
//        film at the shell's first clear moment of the first login.
//   A  · SEEN IS NO GATE — the seen flag stands at "1"; log out, log
//        in: the film serves again.
//   B  · SKIP, OUT, IN — skip the film, log out, log in: it serves
//        again (skipping is the player's tap, not a lifetime mute).
//   C  · THE TOGGLE STILL RULES — toggle OFF: a login serves nothing.
//        Toggle back ON: the next login serves.
//   E  · THE REPLAY DOORS — the Cradle menu row and the Settings Watch
//        button still stand the film up on request.
//   D  · THE DOOR, ONCE — a fresh claim serves the film at the door;
//        signup + founding into the same session's shell does NOT
//        serve it a second time.
//
// Per-crew loopback isolation: FLOW_PORT=4741, FLOW_CDP_PORT=9731,
// FLOW_BIND_IP=127.0.0.31 (export NO_PROXY to match). No shared 443.
// Run: cd site && FLOW_CDP_PORT=9731 FLOW_BIND_IP=127.0.0.31 \
//   NO_PROXY=127.0.0.1,127.0.0.31,localhost \
//   bun flow-check/prologue-every-login-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-prologue-every-login/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4741);
const BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.31";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILES = {
  shell: process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-prologue-login-shell",
  door: "/home/hatch/workspace/.flow-profile-prologue-login-door",
};
const STAMP = String(Date.now()).slice(-6);
const ACCOUNT = "LoginCrew" + STAMP;
const DOOR_ACCOUNT = "DoorCrew" + STAMP;
const GOOD_PW = "Prologue!Pass2026x";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[prologue-login] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from prologue-package-check) ----------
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
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
const lsGet = (key) => evaluate(page, `(() => { try { return localStorage.getItem(${JSON.stringify(key)}); } catch { return null; } })()`).catch(() => null);
const ssGet = (key) => evaluate(page, `(() => { try { return sessionStorage.getItem(${JSON.stringify(key)}); } catch { return null; } })()`).catch(() => null);
const segSelected = (testid) => evaluate(page, `(() => {
  const box = document.querySelector('[data-testid="${testid}"]');
  if (!box) return null;
  const sel = box.querySelector('[role="tab"][aria-selected="true"]');
  return sel ? sel.textContent.trim() : null;
})()`);
const segTap = (testid, label) => evaluate(page, `(() => {
  const box = document.querySelector('[data-testid="${testid}"]');
  if (!box) return null;
  const b = [...box.querySelectorAll('[role="tab"], button')].find(x => x.textContent.trim() === ${JSON.stringify(label)});
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
const scrollToBtn = (text) => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => (x.innerText || "").trim().startsWith(${JSON.stringify(text)}));
  if (!b) return false;
  b.scrollIntoView({ block: "center" });
  return true;
})()`).catch(() => false);
const scrollToTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return false;
  el.scrollIntoView({ block: "center" });
  return true;
})()`).catch(() => false);
const btnPoint = (text) => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => (x.innerText || "").trim().startsWith(${JSON.stringify(text)}));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`).catch(() => null);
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
      // The SMALLEST matching div: textContent is recursive, so the
      // first match in document order can be the app root — whose
      // first ✕ belongs to something else entirely (run 4's leg-A
      // anomaly: a sheet stood open over the served film).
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
  const sheetOpen = !!document.querySelector('[data-testid="cradle-sheet-change-avatar"]');
  if (!skip) return JSON.stringify({ skip: false, sheetOpen });
  const r = skip.getBoundingClientRect();
  let top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const chain = [];
  for (let i = 0; i < 4 && top; i++) { chain.push(top.getAttribute && (top.getAttribute('data-testid') || top.className.toString().slice(0, 40) || top.tagName)); top = top.parentElement; }
  return JSON.stringify({ skip: true, covered: !(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === skip || skip.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))), sheetOpen, chain });
})()`).catch(() => "cover-report-err");
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await T(x.x, x.y);
    await sleep(1200);
  }
};

// ---------- boot (isolated ports: NO fuser, NO shared 443) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") {
  for (const p of Object.values(PROFILES)) await rm(p, { recursive: true, force: true });
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[prologue-login] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[prologue-login] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND_IP } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, BIND_IP); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[prologue-login] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[prologue-login] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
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
  await emulate(page, { width: 412, height: 915, dpr: 2 });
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
  if (!skip) return false;
  // Never tap THROUGH a covering surface and call it a skip: a
  // covered Skip is a finding, not a pass (run 4, leg A).
  if (skip.covered) return false;
  await T(skip.x, skip.y);
  await sleep(1600);
  return !(await filmUp());
};
// After a FIRST serving on a device that has never met the adjutant,
// the MEET follows the film (its own once-rule). A probe that forgets
// it aims every later tap at the meet's overlay — dismiss it by its
// own Skip, as a player would. (Run 1's E/A/B/C reds were exactly
// this probe defect; the door leg, which handled the meet, was green.)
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
// Wait for the film to stand, keeping clear air honest: a FIRST VISIT
// card blocks the serve seam, so dismiss it as a player would; the
// Debrief does not block the seam and is left alone.
const awaitFilm = async (ms = 45000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await filmUp()) return true;
    await dismissCard();
    await sleep(900);
  }
  return filmUp();
};
// Wait to be SURE the film never stands (the toggle-off / no-double
// legs): poll the whole window, dismissing walkthrough cards so the
// seam always has its clear air.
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

// ---------- shared flows ----------
async function foundFromAuth(account, colonyName) {
  // Assumes the AuthScreen is up (signed out, /play). Signs up, picks
  // the world if a star map stands, walks the founding sheet.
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
    // The server-select map TURNS: a point read once is stale by the
    // time the tap lands (runs 2–3 died here — the planet had swung
    // away). Aim like claimRoad: only tap a planet whose measured
    // position is STABLE across two reads. Then wait out the world
    // check ("Still checking… — one moment.") for the founding sheet.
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

async function openCradleSheet() {
  const idn = await byTestId("ribbon-identity").catch(() => null);
  if (idn) await T(idn.x, idn.y);
  await sleep(1200);
  return !!idn;
}

// Close whatever sheet stands open (a player taps its ✕ before doing
// anything else). Leg C flips the toggle INSIDE Settings and then
// logs out — a probe that aims at the ribbon through the open sheet
// fails its own navigation, not the product (run 6).
const closeSheets = async () => {
  for (let i = 0; i < 3; i++) {
    const pt = await evaluate(page, `(() => {
      const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.getAttribute('aria-label') === 'Close');
      const b = bs[bs.length - 1];
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!pt) return;
    await T(pt.x, pt.y);
    await sleep(700);
  }
};

async function logOut() {
  await closeSheets();
  if (!(await openCradleSheet())) return false;
  await scrollToBtn("Log Out");
  await sleep(500);
  await scrollToBtn("Log Out");
  await sleep(600);
  const row = await btnPoint("Log Out");
  if (!row) return false;
  await T(row.x, row.y);
  await sleep(2500);
  const t = await bodyText().catch(() => "");
  return /Create an account|Log In/i.test(t);
}

async function logIn(account) {
  // The AuthScreen's Log In tab first, then the form's own submit —
  // the submit is the "Log In" button BELOW the password field.
  const tab = await findBtn("Log In", true).catch(() => null);
  if (tab) { await T(tab.x, tab.y); await sleep(1200); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const submit = await evaluate(page, `(() => {
    const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password');
    if (!pw) return null;
    const pwY = pw.getBoundingClientRect().y;
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Log In' && x.getBoundingClientRect().y > pwY);
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  await sleep(5000);
  return true;
}

const openSettings = async () => {
  // The direct door first (settings-door build, Nov 8 2026): the
  // ribbon's labeled ⚙ Settings pill. The old road (identity tile →
  // Cradle sheet → the Settings row) is the map that door replaced —
  // aiming there on the merged tree reads as a false product red.
  const door = await byTestId("settings-door").catch(() => null);
  if (door) {
    await T(door.x, door.y);
    await sleep(1300);
    await scrollToTestId("settings-prologue-autoplay");
    await sleep(400);
    if (await byTestId("settings-watch-prologue").catch(() => null)) return true;
  }
  if (!(await openCradleSheet())) return false;
  await scrollToBtn("Settings");
  await sleep(500);
  await scrollToBtn("Settings");
  await sleep(600);
  const row = await btnPoint("Settings");
  if (!row) return false;
  await T(row.x, row.y);
  await sleep(1300);
  await scrollToTestId("settings-prologue-autoplay");
  await sleep(400);
  return !!(await byTestId("settings-watch-prologue").catch(() => null));
};

// ============================================================================
// PART 1 — THE SHELL: one account, four logins
// ============================================================================
await withBrowser(PROFILES.shell, async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const firstReady = await waitReady(180000);
  let founded = false;
  if (firstReady) founded = await foundFromAuth(ACCOUNT, "Login Cradle");
  leg("shell: account founded and in game", founded, `account=${ACCOUNT} serverBuild=${shellHealth?.serverBuild ?? "?"}`);
  if (!founded) { await shot("p0-not-founded"); return; }

  // ---- P0: the first login serves (direct signup, no door claim) ----
  const served0 = await awaitFilm(45000);
  const seen0 = await lsGet("unbound-door-prologue-seen");
  const sess0 = await ssGet("unbound-prologue-served-session");
  leg("P0 first login: the film serves at the shell's first clear moment", served0);
  leg("P0 first login: the serving wrote BOTH records (seen + this-session)", seen0 != null && sess0 != null, `seen=${seen0} session=${sess0}`);
  await shot("p0-first-login-film");
  if (served0) await skipFilm();
  await dismissMeet();
  await dismissDebrief();
  await dismissCard();

  // ---- E: both replay doors still stand ----
  {
    await openCradleSheet();
    const row = await findBtn(/Watch the Prologue/i).catch(() => null);
    leg("E cradle door: the Watch the Prologue row stands in the Cradle menu", !!row, row ? row.text : "row not found");
    await shot("e1-cradle-menu");
    if (row) await T(row.x, row.y);
    await sleep(1800);
    const upNow = await filmUp();
    const skip = await byTestId("door-prologue-skip").catch(() => null);
    leg("E cradle door: the film stands, its Skip uncovered", upNow && !!skip && !skip.covered, `film=${upNow} skipCovered=${skip?.covered}`);
    await shot("e1-film-from-cradle");
    const back = upNow ? await skipFilm() : false;
    leg("E cradle door: Skip returns the player to his shell surface", back && !!(await byTestId("ribbon-identity").catch(() => null)));
  }
  {
    const opened = await openSettings();
    const sel = opened ? await segSelected("settings-prologue-autoplay").catch(() => null) : null;
    leg("E settings: the Prologue section stands — Watch button + toggle reading ON", opened && sel === "On", `opened=${opened} selected=${sel}`);
    await shot("e2-settings-prologue");
    if (opened) {
      await scrollToTestId("settings-watch-prologue");
      await sleep(400);
      const btn = await byTestId("settings-watch-prologue");
      if (btn) await T(btn.x, btn.y);
      await sleep(1800);
      const upNow = await filmUp();
      leg("E settings door: the Watch button plays the film", upNow);
      await shot("e2-film-from-settings");
      const back = upNow ? await skipFilm() : false;
      leg("E settings door: Skip returns the player to his shell surface", back && !!(await byTestId("ribbon-identity").catch(() => null)));
    }
  }

  // ---- A: seen flag set — a fresh login serves anyway ----
  const seenBefore = await lsGet("unbound-door-prologue-seen");
  const outA = await logOut();
  const inA = outA ? await logIn(ACCOUNT) : false;
  const servedA = inA ? await awaitFilm(45000) : false;
  const coverA = servedA ? await coverReport() : "n/a";
  // The serve must be SEEN, not just raised: runs 4–5 convicted the
  // Cradle sheet standing over the film at this exact moment (its
  // open state outlived the sign-out). Uncovered Skip + no sheet is
  // part of this leg's pass, permanently.
  const cleanA = /"covered":false/.test(coverA) && /"sheetOpen":false/.test(coverA);
  leg("A seen is no gate: log out + log in serves the film, Skip uncovered, with the seen flag set", servedA && seenBefore != null && cleanA, `seenBefore=${seenBefore} logout=${outA} login=${inA} cover=${coverA}`);
  await shot("a-second-login-film");
  if (servedA) { await skipFilm(); await dismissMeet(); }

  // ---- B: skip, out, in — serves again ----
  const outB = await logOut();
  const inB = outB ? await logIn(ACCOUNT) : false;
  const servedB = inB ? await awaitFilm(45000) : false;
  const coverB = servedB ? await coverReport() : "n/a";
  leg("B skip is not a mute: after skipping, the next login serves again", servedB, `logout=${outB} login=${inB} cover=${coverB}`);
  await shot("b-third-login-film");
  if (servedB) { await skipFilm(); await dismissMeet(); }

  // ---- C: toggle OFF serves nothing; back ON serves at the next login ----
  {
    const opened = await openSettings();
    let off = false;
    if (opened) {
      const offPt = await segTap("settings-prologue-autoplay", "Off").catch(() => null);
      if (offPt) { await T(offPt.x, offPt.y); await sleep(500); off = (await segSelected("settings-prologue-autoplay")) === "Off"; }
    }
    leg("C setup: the toggle flips OFF in Settings", off);
    const outC = await logOut();
    const inC = outC ? await logIn(ACCOUNT) : false;
    const noneC = inC ? await awaitNoFilm(25000) : false;
    leg("C toggle OFF: the login serves NOTHING (25s of clear air)", noneC && inC, `logout=${outC} login=${inC}`);
    await shot("c-login-no-film");
    const opened2 = await openSettings();
    let on = false;
    if (opened2) {
      const onPt = await segTap("settings-prologue-autoplay", "On").catch(() => null);
      if (onPt) { await T(onPt.x, onPt.y); await sleep(500); on = (await segSelected("settings-prologue-autoplay")) === "On"; }
    }
    leg("C setup: the toggle flips back ON", on);
    const outC2 = await logOut();
    const inC2 = outC2 ? await logIn(ACCOUNT) : false;
    const servedC = inC2 ? await awaitFilm(45000) : false;
    leg("C toggle back ON: the next login serves again", servedC, `logout=${outC2} login=${inC2}`);
    await shot("c-login-film-again");
    if (servedC) { await skipFilm(); await dismissMeet(); }
  }
});

// ============================================================================
// PART 2 — THE DOOR: a fresh claim serves once, the shell does not double
// ============================================================================
async function claimRoad() {
  await page.send("Page.navigate", { url: `${BASE}/` });
  const languageGateUp = () => evaluate(page, `(() => {
    const t = document.body.innerText || '';
    if (!/Choose your language/i.test(t)) return false;
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue');
    if (!b) return false;
    const r = b.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!(top && (top === b || b.contains(top)));
  })()`).catch(() => false);
  for (let i = 0; i < 40; i++) {
    if (await languageGateUp()) {
      const en = await findBtn(/English/i);
      if (en) { await T(en.x, en.y); await sleep(500); }
      const cont = await findBtn(/^Continue$/i);
      if (cont) { await T(cont.x, cont.y); }
      await sleep(1800);
      break;
    }
    const t = await bodyText().catch(() => "");
    if (/TAP TO ENTER/i.test(t) && t.length > 40) break;
    await sleep(700);
  }
  let entered = false;
  for (let attempt = 1; attempt <= 4 && !entered; attempt++) {
    const enter = await findBtn(/tap to enter/i) || await findBtn(/enter/i);
    if (enter) await T(enter.x, enter.y); else await T(206, 458);
    const waitT0 = Date.now();
    while (Date.now() - waitT0 < 6000 && !entered) {
      const sk = await findBtn(/Skip intro/i).catch(() => null);
      const pts = await planetPoints().catch(() => null);
      if (sk || (pts && pts.length)) entered = true;
      else await sleep(500);
    }
  }
  if (!entered) return false;
  let skippedIntro = false;
  const introT0 = Date.now();
  while (Date.now() - introT0 < 90000) {
    const pts = await planetPoints().catch(() => null);
    if (pts && pts.length) break;
    if (!skippedIntro) {
      const sk = await findBtn(/Skip intro/i).catch(() => null);
      if (sk) { await T(sk.x, sk.y); skippedIntro = true; }
    }
    await sleep(600);
  }
  const stablePick = async () => {
    let prev = null;
    for (let i = 0; i < 16; i++) {
      const pts = await planetPoints().catch(() => null);
      const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
      if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 3) return cur;
      if (cur) prev = cur;
      await sleep(800);
    }
    return prev;
  };
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const claimLanded = () => evaluate(page, `(() => {
    try { if (sessionStorage.getItem('unbound-door-world')) return true; } catch {}
    return location.pathname.includes('/play');
  })()`).catch(() => false);
  let picked = false;
  for (let attempt = 0; attempt < 5 && !picked; attempt++) {
    const pick = await stablePick();
    if (!pick) { await sleep(1200); continue; }
    await T(pick.x, pick.y);
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (!present) continue;
    const sheetBtn = await findBtn(/Claim Colony Here/i);
    if (!sheetBtn) continue;
    await sleep(500);
    if (sheetBtn.y < 0 || sheetBtn.y > 915) continue;
    await T(sheetBtn.x, sheetBtn.y);
    for (let i = 0; i < 16 && !picked; i++) { await sleep(500); picked = await claimLanded(); }
  }
  return picked;
}

await withBrowser(PROFILES.door, async () => {
  const claimed = await claimRoad();
  leg("D door: world claimed, door road taken", claimed);
  let prologueAt = null, meetAt = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 60000 && !(prologueAt && meetAt)) {
    if (!prologueAt && (await filmUp())) {
      prologueAt = Date.now();
      await shot("d1-prologue-at-door");
      await skipFilm();
      continue;
    }
    if (prologueAt && !meetAt && (await byTestId("adjutant-meet").catch(() => null))) { meetAt = Date.now(); break; }
    await sleep(700);
  }
  leg("D door: the film serves at the door, the meet follows", !!prologueAt && !!meetAt);
  const sessD = await ssGet("unbound-prologue-served-session");
  leg("D door: the door serving marked this session served", sessD != null, `session=${sessD}`);
  // Through the meet and the battle to the account.
  const meetSkip = await byTestId("adjutant-meet-skip").catch(() => null);
  if (meetSkip) { await T(meetSkip.x, meetSkip.y); await sleep(1800); }
  let battleAt = null;
  const bT0 = Date.now();
  while (Date.now() - bT0 < 45000 && !battleAt) {
    if (await byTestId("battle-scene-close").catch(() => null)) { battleAt = Date.now(); break; }
    await sleep(700);
  }
  leg("D door: the battle mounts after the story", !!battleAt);
  const closeBtn = await byTestId("battle-scene-close").catch(() => null);
  if (closeBtn) { await T(closeBtn.x, closeBtn.y); await sleep(2500); }
  const tAuth = await bodyText().catch(() => "");
  leg("D door: the account follows the battle exit", /Create an account|Log In/i.test(tAuth));
  await shot("d2-auth-after-door");
  // Sign up + found, into the same session's shell — no second serving.
  const foundedD = await foundFromAuth(DOOR_ACCOUNT, "Door Cradle");
  leg("D door: signed up and founded into the shell", foundedD, `account=${DOOR_ACCOUNT}`);
  const noDouble = foundedD ? await awaitNoFilm(30000) : false;
  leg("D door: NO second serving in the shell this session (30s of clear air)", noDouble);
  await shot("d3-shell-no-double");
});

leg("no page exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
console.log(`[prologue-login] ${results.filter((r) => r.ok).length}/${results.length} legs PASS`);
serverProc.kill("SIGKILL");
tlsProc.kill("SIGKILL");
process.exit(failures ? 1 : 0);
