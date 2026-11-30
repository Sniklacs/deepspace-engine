// ============================================================================
// DIALS-WIDEN CHECK — the owner's Nov 10 2026 rulings, driven at phone
// size (390x844, touch) against a local build of THIS tree:
//
//   (1) "Go — widen the dials to every surface" (grade-sheet D4).
//   (2) "I wanna be able to go down to a point 2 if I want. Can I
//        just have the decimal range that I can type in myself?"
//
// The legs (every number MEASURED off computed styles / rects — no
// eyeballed screenshots):
//   D0 · FOUNDED + SETTLED — a fresh player founded, the founding
//        placement settled, the shell stands clear.
//   D1 · BASELINE at the shipped dial (1.0): ribbon height, bottom
//        nav height + label font, Cradle panel padding + token/literal
//        word sizes, and per module page (Alliance, Armory, Trading
//        Post) panel padding + word sizes + a primary button height.
//   D2 · THE TYPE-IN — Settings opened by its ribbon door; 0.2 typed
//        into BOTH number boxes (the real fields, real input events).
//        With the sheet still open: the settings sheet's OWN words
//        shrink (it is a widened surface), its panel background is
//        the window tint (opacity/tint reach), and the device record
//        carries 0.2 / 0.2.
//   D3 · THE SHRINK AT THE FLOOR — sheet closed, surfaces re-measured:
//        ribbon + nav heights sit at the 44px floor (56/64 at design),
//        Cradle panel padding 12px -> 2.4px, token words and
//        literal-px words at exactly x0.2, the Cradle banner bleed
//        matches the padding, and the three module pages' panels +
//        words shrunk the same way.
//   D4 · HIT AREAS HOLD at 0.2 — ribbon identity button, a bottom-nav
//        button, and a module page's primary button all >= 44px.
//   D5 · THE SLIDERS GROW — HUD scale -> 1.5, HUD text -> 1.4 by the
//        real sliders: ribbon 84px, nav 96px, words above baseline.
//   D6 · PERSISTENCE — dials set to 0.5 / 0.5, page reloaded: the
//        record still carries them and the surfaces still price at
//        0.5 (panel padding 6px, text-sm 7px) with no Settings visit.
//   D7 · 0 JS exceptions anywhere in the run.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.31 FLOW_TLS_PORT=443 \
//   FLOW_CDP_PORT=9751 FLOW_PORT=4891 NO_PROXY=127.0.0.31,127.0.0.1,localhost \
//   bun flow-check/dials-widen-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-dials-widen/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4891);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const STAMP = String(Date.now()).slice(-6);
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-dials-widen";
const ACCOUNT = `DialsWiden${STAMP}`;
const PW = "Dials!Pass2026x";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[dials-widen] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from battle-settings-door-check) ----------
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
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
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
const setRange = (testid, value) => evaluate(page, `(() => {
  const inp = document.querySelector('[data-testid="${testid}"]');
  if (!inp) return false;
  inp.scrollIntoView({ block: 'center' });
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(String(value))});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
/** Type into a dial's number box: focus, set the value through the
 *  prototype setter (the house way — React hears a real input event),
 *  then blur so the box settles/clamps exactly as a player's would. */
const typeDial = (testid, value) => evaluate(page, `(() => {
  const inp = document.querySelector('[data-testid="${testid}"]');
  if (!inp) return false;
  inp.scrollIntoView({ block: 'center' });
  inp.focus();
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(String(value))});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  inp.blur();
  return true;
})()`);
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`).catch(() => null);
const deviceRec = () => evaluate(page, `(() => { try { return JSON.parse(localStorage.getItem('dse.device.v1') || 'null'); } catch { return null; } })()`).catch(() => null);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[dials-widen] waitFor TIMEOUT: ${label}`);
  return null;
}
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

/** The measured state of the widened surfaces on the CURRENT screen. */
const measure = () => evaluate(page, `(() => {
  const px = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.round(n * 10) / 10 : null; };
  const fs = (el) => el ? px(getComputedStyle(el).fontSize) : null;
  const rect = (el) => el ? { w: px(el.getBoundingClientRect().width), h: px(el.getBoundingClientRect().height) } : null;
  const ribbon = document.querySelector('.ribbon');
  const nav = document.querySelector('[data-testid="bottom-nav"]');
  const navInner = nav ? nav.querySelector('.botnav-scroll') : null;
  const navBtn = nav ? [...nav.querySelectorAll('button')].find(b => b.offsetParent) : null;
  const navLabel = navBtn ? [...navBtn.querySelectorAll('span')].find(s => (s.textContent || '').trim().length > 1) : null;
  const panel = document.querySelector('.shell-body .dial-panel, .shell-body .dial-plate') || document.querySelector('.dial-panel, .dial-plate');
  const inPanel = (sel) => panel ? panel.querySelector(sel) : null;
  const body = document.querySelector('.shell-body') || document;
  const tokWord = inPanel('.text-sm') || body.querySelector('.text-sm');
  const litWord = inPanel('[class~="text-[11px]"]') || body.querySelector('[class~="text-[11px]"]');
  const banner = document.querySelector('.dial-banner-bleed');
  const bigBtn = [...document.querySelectorAll('.shell-body button')].find(b => b.offsetParent && b.getBoundingClientRect().height >= 40);
  const identity = ribbon ? ribbon.querySelector('button') : null;
  return {
    ribbonH: ribbon ? px(ribbon.getBoundingClientRect().height) : null,
    navH: navInner ? px(navInner.getBoundingClientRect().height) : null,
    navLabelFs: fs(navLabel),
    panelPad: panel ? px(getComputedStyle(panel).paddingTop) : null,
    tokFs: fs(tokWord),
    litFs: fs(litWord),
    bannerMargin: banner ? px(getComputedStyle(banner).marginTop) : null,
    bigBtnH: bigBtn ? px(bigBtn.getBoundingClientRect().height) : null,
    identityH: identity ? px(identity.getBoundingClientRect().height) : null,
    navBtnH: navBtn ? px(navBtn.getBoundingClientRect().height) : null,
  };
})()`);
/** The Settings sheet's own measured state (it is a widened surface). */
const sheetMeasure = () => evaluate(page, `(() => {
  const panel = document.querySelector('.sheet-panel');
  if (!panel) return null;
  const label = [...panel.querySelectorAll('span')].find(s => (s.className || '').includes('text-[12px]'));
  return {
    labelFs: label ? Math.round(parseFloat(getComputedStyle(label).fontSize) * 10) / 10 : null,
    bg: panel ? getComputedStyle(panel).backgroundColor : null,
  };
})()`);

// ---------- boot (house pattern; stamp assertion before any leg) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[dials-widen] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[dials-widen] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const bindIp = process.env.FLOW_BIND_IP || "127.0.0.1";
  const tlsPort = Number(process.env.FLOW_TLS_PORT || 443);
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(tlsPort, bindIp); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[dials-widen] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[dials-widen] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
{
  const myHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  if (!shellHealth || shellHealth.serverBuild !== myHead) {
    console.error(`[dials-widen] FATAL: the server on ${LOCAL_BASE} is not this tree (health serverBuild=${shellHealth?.serverBuild ?? "?"} vs HEAD ${myHead}) — port collision; pick free ports and rerun.`);
    serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2);
  }
  console.log(`[dials-widen] stamp verified: the answering server is this tree @ ${myHead}`);
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- the founding choreography (settings-door-check's road) ----------
const languageGateUp = () => evaluate(page, `(() => {
  const t = document.body.innerText || '';
  if (!/Choose your language/i.test(t)) return false;
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue');
  if (!b) return false;
  const r = b.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return !!(top && (top === b || b.contains(top)));
})()`).catch(() => false);
async function clearLanguageGate() {
  for (let i = 0; i < 20; i++) {
    if (await languageGateUp()) {
      const en = await findBtn(/English/i);
      if (en) { await T(en.x, en.y); await sleep(500); }
      const cont = await findBtn("Continue", true);
      if (cont) { await T(cont.x, cont.y); }
      await sleep(1800);
      return true;
    }
    await sleep(700);
  }
  return false;
}
async function foundColony(account, colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const firstReady = await waitReady(180000);
  if (!firstReady) return false;
  // The language gate stands OVER the auth form on a fresh device —
  // clear it first, player-style, or every later tap lands on it.
  await clearLanguageGate();
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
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
  const pts = await planetPoints().catch(() => null);
  console.log(`[dials-widen] founding: planets=${pts ? pts.length : "none"}`);
  if (pts && pts.length) {
    const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
    await T(pick.x, pick.y);
    await sleep(2800);
    const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    console.log(`[dials-widen] founding: claim=${claim ? claim.text : "none"}`);
    if (claim) { await T(claim.x, claim.y); await sleep(3000); }
  }
  t = await bodyText();
  console.log(`[dials-widen] founding: post-claim text head: ${t.slice(0, 120).replace(/\n+/g, " | ")}`);
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await T(got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await T(race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
    await sleep(500);
    for (let attempt = 0; attempt < 3; attempt++) {
      const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
      console.log(`[dials-widen] founding: found-btn attempt ${attempt}: ${fb ? fb.text : "none"}`);
      if (!fb) break;
      await T(fb.x, fb.y); await sleep(6000);
      if (await inGame()) break;
    }
  }
  const endT = await bodyText().catch(() => "");
  console.log(`[dials-widen] founding: end text head: ${endT.slice(0, 160).replace(/\n+/g, " | ")}`);
  // Founded counts when the shell stands OR the founding-placement
  // step stands (settleShell walks that step like a player).
  return (await inGame()) || /Choose your ground/i.test(endT);
}
/** Settle the door sequence (film skip, founding placement, cards)
 *  the way a player would, until the shell stands clear. */
async function settleShell() {
  for (let round = 0; round < 24; round++) {
    const settle = await findBtn(/Settle on the surveyed ground/i).catch(() => null);
    if (settle && !settle.disabled) { await T(settle.x, settle.y); await sleep(2000); continue; }
    const skip = await findBtn(/Skip/i).catch(() => null);
    if (skip && !skip.disabled) { await T(skip.x, skip.y); await sleep(1500); continue; }
    const next = await findBtn(/Next|Continue|Got it/i).catch(() => null);
    if (next && !next.disabled) { await T(next.x, next.y); await sleep(1500); continue; }
    if (await inGame()) {
      await sleep(1200);
      const skipLate = await findBtn(/Skip/i).catch(() => null);
      const settleLate = await findBtn(/Settle on the surveyed ground/i).catch(() => null);
      if (!skipLate && !settleLate && (await inGame())) return true;
    }
    await sleep(1200);
  }
  return inGame();
}
/** The Cradle's business (overview Panel + banner) lives behind the
 *  Great Hall door on the scene — press it like a player. */
async function openGreatHall() {
  // The scene (and its door) mounts async on a return visit — keep
  // pressing the door, player-style, until the overview stands.
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    if (await testIdPresent("cradle-overview")) return true;
    // A corner card may serve late and cover the keep — clear first.
    await clearCornerCards();
    if (await testIdPresent("cradle-overview")) return true;
    const door = await findBtn(/Great Hall/i).catch(() => null);
    if (door && !door.disabled) { await T(door.x, door.y); }
    await sleep(1500);
  }
  return testIdPresent("cradle-overview");
}
/** Clear the corner cards the way a player would — walkthrough
 *  cards advance/close, the feedback card takes its "Got it" — so
 *  they never cover the door being measured. */
async function clearCornerCards() {
  for (let i = 0; i < 8; i++) {
    const beat = await byTestId("settings-beat-float").catch(() => null);
    if (beat) {
      // The beat card's own dismiss is "Not now" (its ✕ is a FAB
      // behind it) — press it like a player.
      const notNow = await findBtn("Not now", true).catch(() => null);
      if (notNow && !notNow.disabled) { await T(notNow.x, notNow.y); await sleep(900); continue; }
      await evaluate(page, `(() => { const f = document.querySelector('[data-testid="settings-beat-float"]'); const b = f && [...f.querySelectorAll('button')].find(x => /close|dismiss|✕|×/i.test(x.getAttribute('aria-label') || '') || /✕|×/.test(x.textContent || '')); if (b) b.click(); })()`).catch(() => {});
      await sleep(900);
      continue;
    }
    const walk = await byTestId("walkthrough-card-float").catch(() => null);
    if (walk) {
      const next = await byTestId("walk-next").catch(() => null);
      if (next && !next.covered) { await T(next.x, next.y); await sleep(900); continue; }
      await evaluate(page, `(() => { const f = document.querySelector('[data-testid="walkthrough-card-float"]'); const b = f && [...f.querySelectorAll('button')].find(x => /close|dismiss|✕|×/i.test(x.getAttribute('aria-label') || '') || /✕|×/.test(x.textContent || '')); if (b) b.click(); })()`).catch(() => {});
      await sleep(900);
      continue;
    }
    const got = await findBtn("Got it", true).catch(() => null);
    if (got && !got.disabled) { await T(got.x, got.y); await sleep(900); continue; }
    break;
  }
}
async function gotoCradleHall() {
  await gotoTab("colony");
  await clearCornerCards();
  if (!(await testIdPresent("cradle-overview"))) await openGreatHall();
}
async function gotoTab(id) {
  const el = await byTestId(`nav-${id}`).catch(() => null);
  if (el && !el.covered) { await T(el.x, el.y); }
  else {
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-${id}"]'); if (b) b.click(); })()`).catch(() => {});
  }
  await sleep(1800);
}
async function openSettings() {
  const door = await byTestId("settings-door").catch(() => null);
  if (door && !door.covered) { await T(door.x, door.y); }
  else {
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="settings-door"]'); if (b) b.click(); })()`).catch(() => {});
  }
  return waitFor(() => testIdPresent("settings-hud-scale"), 12000, "settings sheet");
}
async function closeSettings() {
  // The sheet's own close door (top-right of the panel), player-style.
  const close = await evaluate(page, `(() => {
    const panel = document.querySelector('.sheet-panel');
    if (!panel) return null;
    const b = panel.querySelector('button[aria-label], button');
    const btns = [...panel.querySelectorAll('button')];
    const c = btns.find(x => /close/i.test(x.getAttribute('aria-label') || '') || /✕|×/.test(x.textContent || ''));
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (close) { await T(close.x, close.y); await sleep(1200); }
  if (await testIdPresent("settings-hud-scale")) {
    // Fallback: the backdrop's empty corner closes a sheet.
    await T(20, 120);
    await sleep(1200);
  }
  return !(await testIdPresent("settings-hud-scale"));
}

// ---------- the run ----------
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
});
await emulate(page, { width: 390, height: 844, dpr: 2 });
try {
  const founded = await foundColony(ACCOUNT, "Dials Cradle");
  leg("D0: account founded and in game", founded, `account=${ACCOUNT}`);
  if (!founded) { await shot("d0-not-founded"); throw new Error("founding failed"); }
  const settled = await settleShell();
  leg("D0b: the door sequence settled to the shell", settled);
  if (!settled) await shot("d0b-not-settled");

  // ---- D1: baseline at dial 1.0 ----
  const shellBase = await measure();
  await gotoCradleHall();
  const cradleBase = await measure();
  leg("D1a: baseline shell + Cradle at the shipped dial (ribbon 56, nav 64, panel pad 12, words at design size)",
    shellBase.ribbonH === 56 && shellBase.navH === 64 && cradleBase.panelPad === 12 && cradleBase.tokFs === 14 && cradleBase.litFs === 11,
    `ribbon=${shellBase.ribbonH} nav=${shellBase.navH} cradlePad=${cradleBase.panelPad} tok=${cradleBase.tokFs} lit=${cradleBase.litFs} banner=${cradleBase.bannerMargin}`);
  const moduleBase = {};
  for (const id of ["alliance", "armory", "market"]) {
    await gotoTab(id);
    moduleBase[id] = await measure();
  }
  // Design padding: the shared Panel prices 12px on a phone; the
  // bespoke plates (Alliance, Trading Post) price 16px.
  leg("D1b: baseline module pages (Alliance plate 16, Armory panel 12, Trading Post plate 16)",
    moduleBase.alliance.panelPad === 16 && moduleBase.armory.panelPad === 12 && moduleBase.market.panelPad === 16,
    ["alliance", "armory", "market"].map((id) => `${id}: pad=${moduleBase[id].panelPad} tok=${moduleBase[id].tokFs} lit=${moduleBase[id].litFs}`).join(" · "));

  // ---- D2: the type-in ----
  await gotoCradleHall();
  const sheetOpen = await openSettings();
  leg("D2a: Settings opens by its ribbon door", !!sheetOpen);
  const sheetBase = await sheetMeasure();
  const typedScale = await typeDial("settings-hud-scale-input", "0.2");
  const typedText = await typeDial("settings-hud-text-input", "0.2");
  await sleep(600);
  const recTyped = await deviceRec();
  const sheetSmall = await sheetMeasure();
  leg("D2b: typed 0.2 lands on the record through the real number boxes",
    typedScale && typedText && recTyped?.hudScale === 0.2 && recTyped?.hudText === 0.2,
    `record=${JSON.stringify(recTyped && { hudScale: recTyped.hudScale, hudText: recTyped.hudText })}`);
  leg("D2c: the Settings sheet itself is a widened surface — its words shrink live, and its panel wears the window tint",
    !!sheetSmall && sheetBase && sheetSmall.labelFs < sheetBase.labelFs && sheetSmall.bg === "rgb(22, 29, 38)",
    `labelFs ${sheetBase?.labelFs} -> ${sheetSmall?.labelFs}; bg=${sheetSmall?.bg}`);

  // ---- D3: the shrink at the floor ----
  const closed = await closeSettings();
  leg("D3a: the sheet closes back to the same shell", closed);
  // The Cradle may have flipped from its no-art fallback (business
  // inline) to the scene (business behind the Great Hall door) while
  // the sheet stood — walk back in like a player before measuring.
  await gotoCradleHall();
  const shell02 = await measure();
  const cradle02 = await measure();
  leg("D3b: shell at 0.2 — ribbon + nav sit at the 44px hit-area floor, nav words at x0.2",
    shell02.ribbonH === 44 && shell02.navH === 44 && shell02.navLabelFs !== null && shell02.navLabelFs <= 3,
    `ribbon=${shell02.ribbonH} nav=${shell02.navH} navLabelFs=${shell02.navLabelFs}`);
  leg("D3c: Cradle at 0.2 — panel padding 12 -> 2.4, token words 14 -> 2.8, literal words 11 -> 2.2, banner bleed matches",
    cradle02.panelPad === 2.4 && cradle02.tokFs === 2.8 && cradle02.litFs === 2.2 && cradle02.bannerMargin === -2.4,
    `pad=${cradle02.panelPad} tok=${cradle02.tokFs} lit=${cradle02.litFs} banner=${cradle02.bannerMargin}`);
  await shot("d3-cradle-at-02");
  const module02 = {};
  for (const id of ["alliance", "armory", "market"]) {
    await gotoTab(id);
    module02[id] = await measure();
  }
  leg("D3d: module pages at 0.2 — plates/panels and words shrunk in the same direction",
    module02.alliance.panelPad === 3.2 && module02.armory.panelPad === 2.4 && module02.market.panelPad === 3.2 && ["alliance", "armory", "market"].every((id) => (module02[id].tokFs === null || module02[id].tokFs < (moduleBase[id].tokFs ?? 99)) && (module02[id].litFs === null || module02[id].litFs < (moduleBase[id].litFs ?? 99))),
    ["alliance", "armory", "market"].map((id) => `${id}: pad=${module02[id].panelPad} tok=${moduleBase[id].tokFs}->${module02[id].tokFs} lit=${moduleBase[id].litFs}->${module02[id].litFs}`).join(" · "));

  // ---- D4: hit areas hold at the floor ----
  leg("D4: hit areas >= 44px at dial 0.2 (ribbon identity, bottom nav, module primary button)",
    (shell02.identityH ?? 0) >= 44 && (shell02.navBtnH ?? 0) >= 44 && (module02.market.bigBtnH ?? module02.armory.bigBtnH ?? 0) >= 44,
    `identity=${shell02.identityH} navBtn=${shell02.navBtnH} moduleBtn=${module02.market.bigBtnH ?? module02.armory.bigBtnH}`);

  // ---- D5: the sliders grow ----
  await gotoCradleHall();
  await openSettings();
  await setRange("settings-hud-scale", 1.5);
  await setRange("settings-hud-text", 1.4);
  await sleep(600);
  await closeSettings();
  const shell15 = await measure();
  const cradle15 = await measure();
  leg("D5: sliders at 1.5 / 1.4 grow the widened surfaces live (ribbon 84, nav 96, Cradle words above design)",
    shell15.ribbonH === 84 && shell15.navH === 96 && cradle15.tokFs === 19.6 && cradle15.panelPad === 18,
    `ribbon=${shell15.ribbonH} nav=${shell15.navH} pad=${cradle15.panelPad} tok=${cradle15.tokFs}`);

  // ---- D6: persistence across reload ----
  await openSettings();
  await setRange("settings-hud-scale", 0.5);
  await setRange("settings-hud-text", 0.5);
  await sleep(400);
  await closeSettings();
  await page.send("Page.reload", { ignoreCache: true });
  await sleep(6000);
  const settled2 = await settleShell();
  await gotoCradleHall();
  await shot("d6-after-reload");
  const d6Text = await bodyText().catch(() => "");
  console.log(`[dials-widen] D6 screen head: ${d6Text.slice(0, 200).replace(/\n+/g, " | ")}`);
  const recAfter = await deviceRec();
  const cradle05 = await measure();
  leg("D6: after reload the record still carries 0.5 / 0.5 and the surfaces still price at 0.5 — no Settings visit",
    settled2 && recAfter?.hudScale === 0.5 && recAfter?.hudText === 0.5 && cradle05.panelPad === 6 && cradle05.tokFs === 7,
    `record=${JSON.stringify(recAfter && { hudScale: recAfter.hudScale, hudText: recAfter.hudText })} pad=${cradle05.panelPad} tok=${cradle05.tokFs}`);

  // ---- D7: exceptions ----
  leg("D7: 0 JS exceptions in the whole run", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
} catch (err) {
  leg("drive completed without a fatal", false, String(err?.message || err).slice(0, 200));
  await shot("fatal");
} finally {
  console.log(`\n[dials-widen] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
  try { proc.kill("SIGKILL"); } catch {}
  serverProc.kill("SIGKILL");
  tlsProc.kill("SIGKILL");
  process.exit(failures ? 1 : 0);
}
