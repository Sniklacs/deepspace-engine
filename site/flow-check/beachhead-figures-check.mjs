// BEACHHEAD FIGURES DRIVE — audit + proof for the beachhead figure-art
// parity build (owner, Nov 1 2026: "I'm really happy with your graphics
// down on the ground… if we can have those in the beachfront I'd be
// ecstatic" + the scan-camera, layers-menu, thousand-player breakdown,
// one-ladder camera, move-your-men, and bunker tactical map steers).
//
// PHASE=audit  — the pristine b8cdfd9 truth: wide view carries NO
//                figures (frames + resource census), ground view framed
//                point-blank for its painted bodies.
// PHASE=proof  — the branch build: fixture-seeded state (own garrisons,
//                a turreted fortress, an FOB with staged troops, Ohya on
//                the Beachhead post) driven through scan/sector/tactical/
//                ground, the layers menu, and a real reposition order
//                whose state is read back from the persisted save.
//
// Boot = the house pattern (local dist server, file saves — DATABASE_URL
// blanked), founding through the DOOR shortcut: claim → guided battle →
// the scene's own close → signup → founding. Fixture seeding writes the
// local save file directly (the ground-grade pattern) with the exact
// fields the game's own verbs write.
// Run: FLOW_CDP_PORT=9581 bun flow-check/beachhead-figures-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
// A UNIQUE CDP port per run, set BEFORE lib.mjs reads it: 9581 is a
// house-wide convention in drive headers, and when a sibling crew's
// Chrome already holds the debugging port, launchChrome's version
// probe answers from THEIR browser — the drive then founds its
// account on the sibling's server, in the sibling's data dir, and
// every local readback misses (runs 7–8 of this drive, ghost
// accounts FigCrew895201 / FigCrew223916).
if (!process.env.FLOW_CDP_PORT) {
  process.env.FLOW_CDP_PORT = String(9600 + (Date.now() % 350));
}
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PHASE = process.env.PHASE || "proof";
const FIXTURE = process.env.FIXTURE === "1";
const SHOTS = new URL(`./shots-beachfigures-${PHASE}/`, import.meta.url).pathname;
// A UNIQUE port per run: port 4553 is the house default every crew
// reaches for, and a leftover server from an aborted run answers
// health checks happily while writing its saves to ITS data dir —
// run 7 founded an account the fixture could never find. A random
// high port makes the drive's server the only one it can meet.
const PORT = Number(process.env.FLOW_PORT || 0) || (4600 + (Date.now() % 350));
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || `/home/hatch/workspace/.flow-profile-beachfig-${PHASE}`;
const USER = "FigCrew" + String(Date.now()).slice(-6);
const PASS = "Pan!Pass2026x";

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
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
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
/** Click the view's Zoom in button through its own DOM handler,
 *  reporting what actually sits at its center point. Coordinate taps
 *  on this control never fired it in runs 14–16 — the readout names
 *  the covering element if there is one. */
const clickZoomIn = () => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="beachhead-view"]');
  if (!root) return { clicked: false, why: "no view" };
  const b = [...root.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === "Zoom in");
  if (!b) return { clicked: false, why: "no button in view" };
  const r = b.getBoundingClientRect();
  const cover = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const coveredBy = cover ? (cover === b ? "itself" : (cover.tagName + "." + (cover.className || "").toString().slice(0, 40) + " testid=" + (cover.getAttribute("data-testid") || ""))) : "nothing";
  b.click();
  return { clicked: true, coveredBy };
})()`);
/** A button finder SCOPED to the beachhead view: the /play shell
 *  keeps other scenes mounted (Cradle, Alliance) whose controls carry
 *  the same "Zoom in" text — the global findBtn tapped a stranger's
 *  button all night and the beachhead camera never moved (runs 14/15). */
const findBtnInView = (text) => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="beachhead-view"]');
  if (!root) return null;
  const b = [...root.querySelectorAll('button, [role="button"], a')].find(x => x.offsetParent && x.textContent.trim() === ${JSON.stringify(text)});
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 300), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => { const pt = await byTestId(id); if (!pt) return false; await tap(page, pt.x, pt.y); return true; };
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const resources = (frag) => evaluate(page, `performance.getEntriesByType('resource').map(e => e.name).filter(n => n.includes(${JSON.stringify(frag)}))`);
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
async function dismissDebrief() {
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
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
}
async function dismissCard() {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1000);
  }
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
// Port 443 is shared by every crew's tls-front: wait for it to free
// (the beachground preamble) rather than dying on EADDRINUSE.
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 15 * 60 * 1000) {
    console.log("[figdrive] port 443 held by another probe run — waiting…");
    await sleep(20000);
  }
  if (await held()) { console.error("[figdrive] port 443 never freed"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[figdrive] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[figdrive] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[figdrive] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// GATE ZERO (the door-drive's name): a first-run device meets the
// full-screen "Choose your language" card OVER the landing before
// anything can be touched. English arrives pre-selected; the drive's
// first run sat on the card through five minutes of timeouts — a
// probe defect, not a game defect. Dismiss it the player's way.
async function dismissLanguageGate() {
  const t = await bodyText().catch(() => "");
  if (!/Choose your language/i.test(t)) return false;
  const en = await findBtn(/English/i).catch(() => null);
  if (en) { await tap(page, en.x, en.y); await sleep(600); }
  const cont = await findBtn(/Continue/i).catch(() => null);
  if (!cont) throw new Error("language gate is up but has no Continue");
  await tap(page, cont.x, cont.y);
  await sleep(2500);
  return true;
}

// ---------- founding (the door shortcut) ----------
await step("0.1", "found a colony (the /play road first, the door road as fallback)", async () => {
  // Shared tail: the signup form (SSR inputs — set, wait, READ BACK,
  // the slice2 lesson) and the founding form.
  const fillSignup = async () => {
    const tab = await findBtn("Sign Up", true).catch(() => null);
    if (tab) { await tap(page, tab.x, tab.y); await sleep(800); }
    let stuck = false;
    for (let a = 0; a < 6 && !stuck; a++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, USER);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASS);
      await sleep(900);
      stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(USER)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return false;
    // The submit tap can die in a jank frame under load (run 11's
    // road-1 frame: form filled, valid, button still standing after
    // the whole wait). Tap, verify the form actually left, re-tap.
    for (let tapN = 0; tapN < 3; tapN++) {
      const b = await findBtn(/Create Account/i);
      if (!b) return tapN > 0; // the form left — the submit went through
      await tap(page, b.x, b.y);
      await sleep(5000);
      if (await inGame().catch(() => false)) return true;
      const still = await findBtn(/Create Account/i).catch(() => null);
      if (!still) return true;
    }
    return true;
  };
  const foundingForm = async () => {
    let t = await bodyText().catch(() => "");
    if (/Choose your language/i.test(t)) {
      const en = await findBtn(/English/i); if (en) { await tap(page, en.x, en.y); await sleep(600); }
      const cont = await findBtn(/Continue/i); if (cont) { await tap(page, cont.x, cont.y); await sleep(2500); }
      t = await bodyText().catch(() => "");
    }
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 6; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(800); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Fig Cradle");
      await sleep(500);
      const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (!fb) return false;
      await tap(page, fb.x, fb.y);
      await sleep(6000);
    }
    return true;
  };
  const planetPtsShared = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__planets); if (!c) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`).catch(() => null);

  // ---- ROAD 1: /play direct (the slice drives' standard road in —
  // the signup form is served at /play; no landing gauntlet). ----
  await page.send("Page.navigate", { url: `${BASE}/play` });
  for (let i = 0; i < 30; i++) {
    const t = await bodyText().catch(() => "");
    if (/Create an account/i.test(t) || (await inGame().catch(() => false))) break;
    await sleep(1200);
  }
  {
    let t = await bodyText().catch(() => "");
    if (/Create an account/i.test(t)) {
      const cont = await findBtn(/continue/i).catch(() => null);
      if (cont && !/Create Account/i.test(t)) { await tap(page, cont.x, cont.y); await sleep(1500); }
      if (!(await fillSignup())) console.log("[figdrive] road 1: signup fill failed — falling through to the door road");
    }
    await dismissLanguageGate().catch(() => {});
    // The world pick / founding sequence can miss on timing — twice
    // before declaring the road broken (slice2's pattern).
    for (let attempt = 0; attempt < 2 && !(await inGame().catch(() => false)); attempt++) {
      const pts = await planetPtsShared();
      if (pts && pts.length) {
        const geo = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__planets); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`).catch(() => null);
        if (geo) {
          await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53, 12);
          await sleep(1500);
          const pts2 = await planetPtsShared();
          const pick = (pts2 || pts).find((p) => /dracon/i.test(p.id)) || (pts2 || pts)[0];
          if (pick) {
            await tap(page, pick.x, pick.y);
            await sleep(2800);
            const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i).catch(() => null);
            if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
          }
        }
      }
      await foundingForm().catch(() => {});
      if (await inGame().catch(() => false)) break;
      await sleep(3000);
    }
  }
  if (await inGame().catch(() => false)) {
    await closeGuidedBattle().catch(() => {});
    await dismissDebrief(); await dismissCard();
    return pass(`account ${USER} founded via the /play road; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
  }
  console.log("[figdrive] road 1 did not land — taking the door road");
  await screenshot(page, `${SHOTS}/00-road1-miss.png`).catch(() => {});
  await evaluate(page, `(() => { window.__figRoad1 = document.body.innerText.slice(0, 400); return 1; })()`).catch(() => {});

  // ---- ROAD 2: the door (landing → claim → battle → signup). ----
  await page.send("Page.navigate", { url: `${BASE}/` });
  await dismissLanguageGate();
  // Landing: enter, skip intro, pick the draconians planet, claim.
  let entered = false;
  for (let a = 0; a < 4 && !entered; a++) {
    await dismissLanguageGate().catch(() => {});
    for (let i = 0; i < 30 && !entered; i++) {
      const pts = await evaluate(page, `(() => { const c = document.querySelector('canvas'); return c && c.__planets ? c.__planets.size : 0; })()`).catch(() => 0);
      if (pts > 0) { entered = true; break; }
      const sk = await findBtn(/Skip intro/i).catch(() => null);
      if (sk) { await tap(page, sk.x, sk.y); await sleep(800); continue; }
      const door = await findBtn(/Tap to enter|TAP TO ENTER/i).catch(() => null);
      if (door) { await tap(page, door.x, door.y); }
      await sleep(1200);
    }
  }
  if (!entered) return fail("landing never reached the star map");
  // The BETA signup card stands over the lower half of the star map —
  // it swallows planet taps and hides the detail sheet's claim button.
  // A player folds it away with its own HIDE door; so does the probe.
  {
    const hide = await findBtn("HIDE", true).catch(() => null);
    if (hide) { await tap(page, hide.x, hide.y); await sleep(800); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__planets); if (!c) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  let picked = false;
  for (let attempt = 0; attempt < 4 && !picked; attempt++) {
    let prev = null, pick = null;
    for (let i = 0; i < 14; i++) {
      const pts = await planetPts();
      const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
      if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 3) { pick = cur; break; }
      if (cur) prev = cur;
      await sleep(700);
    }
    if (!pick) pick = prev; // door-drive's fallback: the worlds keep
    // drifting (orbital motion) — tap the last seen point rather than
    // burning the attempt unstabbed.
    if (!pick) { console.log(`[figdrive] claim attempt ${attempt + 1}: no planet point at all`); continue; }
    console.log(`[figdrive] claim attempt ${attempt + 1}: tapping planet ${pick.id} at ${Math.round(pick.x)},${Math.round(pick.y)}`);
    await tap(page, pick.x, pick.y);
    let claim = null;
    for (let i = 0; i < 10 && !claim; i++) { await sleep(500); claim = await findBtn(/Claim Colony Here/i).catch(() => null); }
    console.log(`[figdrive] claim attempt ${attempt + 1}: claim button ${claim ? "FOUND" : "absent"}`);
    if (claim) { await tap(page, claim.x, claim.y); picked = true; }
  }
  if (!picked) return fail("planet claim never landed");
  // The door battle mounts pre-account; leave by its own close.
  let sawBattle = false;
  for (let i = 0; i < 30; i++) {
    const scene = await evaluate(page, `(() => window.__unboundBattleProbe ? window.__unboundBattleProbe.sceneId : null)()`).catch(() => null);
    if (scene) { sawBattle = true; break; }
    const t = await bodyText().catch(() => "");
    if (/Create an account/i.test(t)) break;
    await sleep(1000);
  }
  if (sawBattle) {
    let closed = false;
    for (let i = 0; i < 10 && !closed; i++) {
      const c = await byTestId("battle-scene-close");
      if (c) { await tap(page, c.x, c.y); }
      await sleep(1200);
      closed = !(await evaluate(page, `(() => !!window.__unboundBattleProbe)()`).catch(() => false));
    }
    if (!closed) return fail("door battle would not close");
  }
  // Signup form.
  let formUp = false;
  for (let i = 0; i < 20 && !formUp; i++) {
    const t = await bodyText().catch(() => "");
    formUp = /Create an account/i.test(t);
    if (!formUp) await sleep(1000);
  }
  if (!formUp) return fail("signup form never surfaced after the battle");
  const tab = await findBtn("Sign Up", true).catch(() => null);
  if (tab) { await tap(page, tab.x, tab.y); await sleep(800); }
  let stuck = false;
  for (let a = 0; a < 6 && !stuck; a++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, USER);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASS);
    await sleep(700);
    stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(USER)} && !!p && p.value.length >= 4; })()`).catch(() => false);
  }
  if (!stuck) return fail("signup inputs never stuck");
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
  // Founding.
  let t = await bodyText().catch(() => "");
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i); if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i); if (cont) { await tap(page, cont.x, cont.y); await sleep(2500); }
    t = await bodyText().catch(() => "");
  }
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 6; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await tap(page, race.x, race.y); await sleep(800); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Fig Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (!fb) return fail("no Found The Cradle button");
    await tap(page, fb.x, fb.y);
    await sleep(6000);
  }
  if (!(await inGame())) return fail("never reached the in-game shell");
  await closeGuidedBattle().catch(() => {});
  await dismissDebrief(); await dismissCard();
  return pass(`account ${USER} founded; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- fixture ----------
let FIX = null;
if (FIXTURE) {
  await step("0.2", "fixture seed — garrisons, turreted fortress, FOB staging, Ohya posted (local save)", async () => {
    const savePath = `${SITE_DIR}data/saves/${USER.toLowerCase()}.json`;
    // The save file can lag the founding by a beat — wait for it to
    // exist before reading (a missing file after 20 s is a server
    // identity problem, and the error should say so).
    {
      const { existsSync } = await import("node:fs");
      let waited = 0;
      while (!existsSync(savePath) && waited < 20000) { await sleep(1000); waited += 1000; }
      if (!existsSync(savePath)) return fail(`save file never appeared at ${savePath} — the server on port ${PORT} is not writing this tree's data dir`);
    }
    // Beachheads seed LAZILY: a fresh save carries none until the
    // first beachhead read materializes them server-side. Visit the
    // view once (the player's own first look) so the seeded front
    // exists in the file before the fixture writes into it.
    // (Inlined: the gotoBeachhead helper is declared below this step.)
    for (let i = 0; i < 10; i++) {
      const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
      if (el) { await tap(page, el.x, el.y); await sleep(2000); }
      if (await byTestId("beachhead-view")) break;
      await sleep(1000);
    }
    // PARK THE PAGE while the fixture writes: the live client polls
    // its state from this very file, and a poll landing mid-write can
    // read a torn save and grind the renderer (runs 9/13's wedge).
    // Writes below are atomic (tmp + rename) for the same reason.
    await page.send("Page.navigate", { url: "about:blank" }).catch(() => {});
    await sleep(800);
    const writeSaveAtomic = async () => {
      const { rename } = await import("node:fs/promises");
      await writeFile(`${savePath}.tmp`, JSON.stringify(raw));
      await rename(`${savePath}.tmp`, savePath);
    };
    // The seed lands in the SAVE only when an ACT persists it (reads
    // advance a copy). Give a real act a short grace to write it,
    // then perform the ensureBeachheads write fixture-side (below).
    let raw = null;
    let game = null;
    let bh = null;
    for (let i = 0; i < 5 && !bh; i++) {
      raw = JSON.parse(await readFile(savePath, "utf8"));
      game = raw.games[raw.activeGameId];
      bh = game ? (game.beachheads || [])[0] : null;
      if (!bh) await sleep(3000);
    }
    if (!game) return fail("no active game in save");
    if (!bh) {
      // READS ADVANCE A COPY; ONLY ACTS PERSIST (api.ts loadActiveState
      // vs saveActiveState). A read-only founding therefore leaves the
      // file without the beachhead the client already sees — the seed
      // exists in every state read but is never written back until the
      // player's first act. The fixture performs ensureBeachheads'
      // exact write itself, with the game's OWN seed function (bun
      // imports the TS source): same id, same name source, same world.
      const { seedFirstStripBeachhead } = await import("../src/game/war/beachheads.ts");
      const { freshSiteName } = await import("../src/game/war/beachhead-names.ts");
      const worldId = game.gameId ?? "home";
      game.beachheads = [
        seedFirstStripBeachhead({ id: "bh-1", name: freshSiteName(worldId).name, worldId, now: Date.now() }),
      ];
      await writeSaveAtomic();
      bh = game.beachheads[0];
      console.log("[figdrive] fixture seeded bh-1 via the game's own seedFirstStripBeachhead (the act-persistence gap, drive-side)");
    }
    if (!bh) return fail("no beachhead in save after polling + the ensureBeachheads write");
    const viewer = { colonyId: game.gameId, colonyName: game.playerName, worldId: game.gameId };
    const now = Date.now();
    const parts = (m) => Object.entries(m).filter(([, c]) => c > 0).map(([type, count]) => ({ type, tier: 1, count }));
    // My fortress: a shore bunker in the western half.
    const shore = bh.bunkers.filter((b) => b.depth === "shore" && b.x < 0.45 && !b.garrison);
    const bA = shore[0] || bh.bunkers.find((b) => !b.garrison);
    bA.garrison = { owner: { ...viewer }, parts: parts({ bulwark: 10, reaver: 8, longeye: 5, warden: 3, thunder: 2 }), committedAt: now };
    bA.controller = { ...viewer };
    bA.emplaced = [
      { kind: "chaingun", name: "Chaingun" },
      { kind: "trebuchet", name: "Trebuchet" },
    ];
    bA.depot = 40;
    // My neighbour garrison (the flank the men march FROM is bA; bB is a second held bunker).
    const near = bh.bunkers
      .filter((b) => b.id !== bA.id && !b.garrison)
      .sort((p, q) => Math.hypot(p.x - bA.x, p.y - bA.y) - Math.hypot(q.x - bA.x, q.y - bA.y));
    const bB = near[0];
    bB.garrison = { owner: { ...viewer }, parts: parts({ reaver: 4 }), committedAt: now };
    bB.controller = { ...viewer };
    // The move destination: the empty bunker nearest bA after bB.
    const bC = near[1];
    // The FOB, planted behind bA.
    const fob = {
      id: "fbs-fig1", beachheadId: bh.id, name: "Fig Forward Base",
      x: Math.min(0.98, bA.x + 0.04), y: 0.93, plantedAt: now, depot: 60,
      staged: { bulwark: 4, reaver: 3, longeye: 2, thunder: 0, warden: 1 },
      buildQueue: [], ship: null, deliveries: 0, unfed: false, lastTickAt: now,
    };
    game.forwardBaseSites = [...(game.forwardBaseSites || []), fob];
    game.escortAssignments = { ...(game.escortAssignments || {}), beachhead: "ohya" };
    game.earnedHeroes = Array.from(new Set([...(game.earnedHeroes || []), "ohya"]));
    // THE SWAP FIXTURE (Nov 2 2026): Defense Systems 2 unlocks the
    // rocket-turret and fields up to 3 packs; one rocket pack rides
    // in inventory — the tactical swap spends it, and the chaingun
    // kit it replaces must come back AS a pack.
    game.defenseSystemsLevel = 2;
    game.turretPacks = { packs: { "rocket-turret": 1 }, building: [], fielded: [] };
    // THE ORDNANCE FIXTURE (Nov 2 2026): a Chorus bunker within siege
    // range of B (and CLEAR of C, so step 1.5's counts stay true)
    // gets a fed Thunder Turret — when step 1.7's column arrives at
    // B, the toll fires and the judge records a real shell in flight.
    let toll = null;
    {
      const myId = game.gameId; // the fixture's own viewer stamp (line: viewer)
      const gun = bh.bunkers
        .filter((b) => b.garrison && b.garrison.owner?.colonyId !== myId)
        .map((b) => ({ b, dB: Math.hypot(b.x - bB.x, b.y - bB.y), dC: Math.hypot(b.x - bC.x, b.y - bC.y) }))
        .filter((g) => g.dB <= 0.16 && g.dC > 0.19)
        .sort((p, q) => p.dB - q.dB)[0]?.b;
      if (gun) {
        gun.emplaced = [...(gun.emplaced || []).filter((e) => e.kind !== "thunder-turret"), { kind: "thunder-turret", name: "Thunder Turret" }];
        gun.depot = Math.max(gun.depot ?? 0, 40);
        toll = { gunId: gun.id, destId: bB.id };
      }
    }
    await writeSaveAtomic();
    FIX = { bhId: bh.id, bA: bA.id, bB: bB.id, bC: bC.id, bAx: bA.x, bAy: bA.y, bCx: bC.x, bCy: bC.y, fobId: fob.id, toll };
    await page.send("Page.navigate", { url: `${BASE}/play` });
    for (let i = 0; i < 40; i++) { if (await inGame()) break; await sleep(1500); }
    await dismissDebrief(); await dismissCard();
    return pass(`bh=${bh.id} A=${bA.id}@${bA.x.toFixed(2)},${bA.y.toFixed(2)} B=${bB.id} C=${bC.id} fob=${fob.id}`);
  });
}

// The guided battle can be standing open over the shell for a fresh
// account (the door puts the first fight after founding on the /play
// road). Close it by its own door before any beachhead work — the
// act stays resumable; the drive is not the lesson's student.
async function closeGuidedBattle() {
  for (let i = 0; i < 10; i++) {
    const up = await evaluate(page, `(() => !!window.__unboundBattleProbe)()`).catch(() => false);
    if (!up) return true;
    const c = await byTestId("battle-scene-close");
    if (c) { await tap(page, c.x, c.y); }
    await sleep(1200);
  }
  return !(await evaluate(page, `(() => !!window.__unboundBattleProbe)()`).catch(() => false));
}

// ---------- beachhead helpers ----------
/** DOM-click a control by testid \u2014 the card/window buttons die
 *  under coordinate taps the same way Zoom in did (runs 17/18). */
const clickTestId = (id) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return false; el.click(); return true; })()`).catch(() => false);
/** Send the Move window to the map: its own TO THE MAP door. Without
 *  it the window stands over the canvas and the destination tap
 *  lands on the window, not the bunker (runs 17/18, both move steps). */
const toTheMap = () => evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /TO THE MAP/i.test(x.textContent || '')); if (!b) return false; b.click(); return true; })()`).catch(() => false);
/** Close the Move Troops window by its own \u2715 and disarm the
 *  banner. A failed move left it open + armed through a whole step
 *  in run 17, shadowing every later interaction. */
const closeMoveWindow = () => evaluate(page, `(() => {
  const heads = [...document.querySelectorAll('div')].filter(d => /MOVE TROOPS/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200 && d.getBoundingClientRect().width < 700);
  for (const h of heads) {
    let box = h;
    while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '\u2715')) box = box.parentElement;
    if (box) { const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '\u2715'); b.click(); return true; }
  }
  return false;
})()`).catch(() => false);
/** FLUSH THE ADVANCE with a real act: the save file only persists
 *  on a successful act, and the act's opening advance resolves every
 *  due arrival before the save (withColony). One reaver marches from
 *  the fortress to B \u2014 a genuine order through the real door \u2014 and
 *  the whole world's due events land in the file behind it. */
const flushAdvance = async () => {
  const flushT0 = Date.now() - 5000;
  await evaluate(page, `(() => { const root = document.querySelector('[data-testid="beachhead-view"]'); const b = root && [...root.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Reset view'); if (b) b.click(); return !!b; })()`).catch(() => {});
  await sleep(1200);
  const rect = await beachRect();
  const a = await bhProbe(`p.bunkerScreen(${JSON.stringify(FIX.bA)})`);
  if (!a || !rect) { console.log("[flush] no probe/rect"); return false; }
  await tap(page, rect.x + a[0], rect.y + a[1]);
  await sleep(900);
  if (!(await tapTestId("beachhead-move-open"))) { console.log("[flush] move-open not found after tapping A"); return false; }
  await sleep(700);
  for (const [kind, val] of [["bulwark", "0"], ["longeye", "0"], ["warden", "0"], ["thunder", "0"], ["reaver", "1"]]) {
    await setInput(`document.querySelector('[data-testid="beachhead-move-count-${kind}"]')`, val);
  }
  await sleep(400);
  if (!(await toTheMap())) { console.log("[flush] TO THE MAP door missing"); return false; }
  await sleep(600);
  // The destination must be ground a REPOSITION accepts: C is the
  // empty (later: my) flank bunker. B is Chorus-held \u2014 a reposition
  // rightly refuses it, which silently starved the first flush design.
  const bp = await bhProbe(`p.bunkerScreen(${JSON.stringify(FIX.bC)})`);
  if (!bp) { console.log("[flush] no C probe"); return false; }
  await tap(page, rect.x + bp[0], rect.y + bp[1]);
  await sleep(3000);
  await closeMoveWindow();
  let bhCols = [];
  try {
    const rawF = JSON.parse(await readFile(`${SITE_DIR}data/saves/${USER.toLowerCase()}.json`, "utf8"));
    const gF = rawF.games[rawF.activeGameId];
    bhCols = (gF?.beachheads || []).find((x) => x.id === FIX.bhId)?.columns || [];
  } catch { /* torn read — the log below will say no column */ }
  const launched = bhCols.some((c) => c.toBunkerId === FIX.bC && c.departAt >= flushT0);
  console.log(launched ? "[flush] 1-reaver flush marched A to C (column in the file)" : "[flush] destination tap produced NO column \u2014 flush failed");
  return launched;
};
/** Clear every overlay that eats map taps — the Daily Debrief above
 *  all: it RE-PRESENTS after a state reload (run 14's frames: the
 *  debrief standing over the map through steps 1.2–1.6, eating the
 *  zoom buttons, the layers door and the bunker taps). Verified gone
 *  before returning. */
async function clearOverlays() {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    const debrief = /THE DAILY DEBRIEF/i.test(t);
    const card = /FIRST VISIT/i.test(t);
    const battle = await evaluate(page, `(() => !!window.__unboundBattleProbe)()`).catch(() => false);
    if (!debrief && !card && !battle) return true;
    if (debrief) await dismissDebrief().catch(() => {});
    if (card) await dismissCard().catch(() => {});
    if (battle) await closeGuidedBattle().catch(() => {});
    await sleep(600);
  }
  const t = await bodyText().catch(() => "");
  return !/THE DAILY DEBRIEF/i.test(t);
}
const gotoBeachhead = async () => {
  await closeGuidedBattle().catch(() => {});
  for (let i = 0; i < 12; i++) {
    const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (el) { await tap(page, el.x, el.y); await sleep(2000); }
    if (await byTestId("beachhead-view")) { await dismissCard().catch(() => {}); await clearOverlays().catch(() => {}); return true; }
    await sleep(1000);
  }
  return false;
};
const beachRect = () => evaluate(page, `(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
const canvasShot = async (name) => {
  const data = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); return c ? c.toDataURL('image/png') : null; })()`);
  if (data) await writeFile(`${SHOTS}/${name}.png`, Buffer.from(data.split(",")[1], "base64"));
  return !!data;
};
const bhProbe = (expr) => evaluate(page, `(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); const p = c && c.__bhProbe; return p ? (${expr}) : null; })()`).catch(() => null);
const waitPlate = async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    const ok = await evaluate(page, `performance.getEntriesByType('resource').some((e) => e.name.includes('terrain-ash-plate') && e.responseEnd > 0)`).catch(() => false);
    if (ok) break;
    await sleep(1000);
  }
  await sleep(1800);
};

// ---------- wide view ----------
await step("1.1", "beachhead wide view — default scan framing (phone 390×844)", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead view never mounted");
  await waitPlate();
  await canvasShot("01-scan-phone");
  await screenshot(page, `${SHOTS}/01-scan-phone-page.png`);
  const units = await resources("/art/battle/units/");
  const bodies = await resources("/art/troops/bodies/");
  if (PHASE === "audit") {
    return units.length === 0
      ? pass(`AUDIT TRUTH: wide view fetched ZERO battle-unit sprites (figures absent by design); bodies=${bodies.length}`)
      : fail(`audit expected no unit sprites on the wide view, saw ${units.length}`);
  }
  return units.length > 0
    ? pass(`wide view fetched ${units.length} unit sprites, ${bodies.length} ground bodies`)
    : fail("no unit sprites fetched on the wide view — figures cannot be painted");
});

if (PHASE === "proof") {
  await step("1.2", "layers menu — filters on the map (enemy off calms the field)", async () => {
    if (!(await tapTestId("beachhead-layers-open"))) return fail("no Layers door on the map");
    await sleep(700);
    await screenshot(page, `${SHOTS}/02-layers-open.png`);
    const win = await byTestId("beachhead-layers-window");
    if (!win) return fail("layers window never opened");
    if (!(await tapTestId("beachhead-layer-enemy"))) return fail("no Enemy troops toggle");
    await sleep(900);
    await canvasShot("03-layers-enemy-off");
    await screenshot(page, `${SHOTS}/03-layers-enemy-off-page.png`);
    if (!(await tapTestId("beachhead-layer-enemy"))) return fail("enemy toggle would not flip back");
    await sleep(600);
    if (!(await tapTestId("beachhead-layer-mine"))) return fail("no My troops toggle");
    await sleep(900);
    await canvasShot("04-layers-mine-off");
    await tapTestId("beachhead-layer-mine");
    await sleep(500);
    const close = await evaluate(page, `(() => { const w = document.querySelector('[data-testid="beachhead-layers-window"]'); if (!w) return null; const b = [...w.querySelectorAll('button')].find(y => (y.getAttribute('aria-label') || '') === 'Close window'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (close) await tap(page, close.x, close.y);
    await sleep(500);
    return pass("layers window opened; enemy + mine toggles flipped and restored; window closed");
  });

  await step("1.3", "zoom ride — sector altitude frame", async () => {
    // Center my fortress via the probe, then ride the ladder.
    const c = await bhProbe(`p.bunkerScreen(${JSON.stringify(FIX.bA)})`);
    const rect = await beachRect();
    if (!c || !rect) return fail("probe cannot place the fortress");
    await drag(page, rect.x + c[0], rect.y + c[1], rect.x + rect.w / 2, rect.y + rect.h / 2, 14);
    await sleep(900);
    for (let i = 0; i < 3; i++) { const r = await clickZoomIn(); if (!r || !r.clicked) return fail("no Zoom in control in the view"); await sleep(750); }
    await canvasShot("05-sector");
    const cam = await bhProbe(`p.cam()`);
    return pass(`sector frame saved; cam=${JSON.stringify(cam)}`);
  });

  await step("1.4", "tactical map — the fortress framed, placements + troops + honest arcs", async () => {
    await clearOverlays().catch(() => {});
    // Ride in; verify the scale actually moved (run 14: the Debrief
    // ate every tap and the cam never left fit). Re-find the button
    // per tap, clear overlays and retry once if the ladder stalls.
    const rideIn = async (n) => {
      for (let i = 0; i < n; i++) { const r = await clickZoomIn(); if (i === 0) console.log(`[figdrive] zoom click: ${JSON.stringify(r)}`); if (!r || !r.clicked) return false; await sleep(750); }
      return true;
    };
    await rideIn(5);
    let camNow = await bhProbe(`p.cam()`);
    if (!camNow || camNow.zoomRatio <= 1.05) {
      await clearOverlays().catch(() => {});
      await rideIn(5);
      camNow = await bhProbe(`p.cam()`);
    }
    await sleep(600);
    await canvasShot("06-tactical");
    await screenshot(page, `${SHOTS}/06-tactical-page.png`);
    const cam = await bhProbe(`p.cam()`);
    const focus = await bhProbe(`p.tactical()`);
    if (!focus) return fail(`tactical frame never engaged (cam=${JSON.stringify(cam)})`);
    // Pan around the bunker at tactical altitude — the working pan.
    const rect = await beachRect();
    await drag(page, rect.x + rect.w * 0.6, rect.y + rect.h * 0.5, rect.x + rect.w * 0.3, rect.y + rect.h * 0.5, 14);
    await sleep(900);
    await canvasShot("07-tactical-panned");
    return pass(`tactical engaged on ${focus.bunkerId}; rings=${(focus.rings || []).join(",")}; pan frame saved`);
  });

  await step("1.5", "move your men — reposition 4 bulwarks to the flank bunker (real march, save readback)", async () => {
    await clearOverlays().catch(() => {});
    // Select the fortress at tactical altitude (tap = select here).
    const a = await bhProbe(`p.bunkerScreen(${JSON.stringify(FIX.bA)})`);
    const rect = await beachRect();
    if (!a) return fail("fortress not on screen at tactical altitude");
    await tap(page, rect.x + a[0], rect.y + a[1]);
    await sleep(900);
    if (!(await tapTestId("beachhead-move-open"))) return fail("no Move troops door in the bunker panel");
    await sleep(700);
    // Set the moving counts: bulwark 4, everything else 0.
    for (const [kind, val] of [["reaver", "0"], ["longeye", "0"], ["warden", "0"], ["thunder", "0"], ["bulwark", "4"]]) {
      await setInput(`document.querySelector('[data-testid="beachhead-move-count-${kind}"]')`, val);
    }
    await sleep(400);
    if (!(await toTheMap())) return fail("the Move window has no TO THE MAP door");
    await sleep(600);
    const banner = await byTestId("beachhead-move-banner");
    if (!banner) return fail("move banner never armed — the tap did not answer");
    // Tap the destination bunker on the map — FROM SCAN ALTITUDE.
    // At tactical the destination sits off-frame, and panning with a
    // move armed never took (runs 17–19: the camera stayed on the
    // fortress). The scan-altitude march is the proven road (1.7,
    // run 18): reset to fit, the whole front on canvas, tap C.
    await evaluate(page, `(() => { const root = document.querySelector('[data-testid="beachhead-view"]'); const b = root && [...root.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Reset view'); if (b) b.click(); return !!b; })()`).catch(() => {});
    await sleep(1200);
    const rect2 = await beachRect();
    const cDest = await bhProbe(`p.bunkerScreen(${JSON.stringify(FIX.bC)})`);
    if (!cDest || !rect2) return fail("destination bunker not on screen at scan altitude");
    await tap(page, rect2.x + cDest[0], rect2.y + cDest[1]);
    await sleep(2500);
    await closeMoveWindow();
    // Read the persisted save: source drawn down, a column on the road.
    const savePath = `${SITE_DIR}data/saves/${USER.toLowerCase()}.json`;
    const raw = JSON.parse(await readFile(savePath, "utf8"));
    const game = raw.games[raw.activeGameId];
    const bh = game.beachheads.find((x) => x.id === FIX.bhId);
    const src = bh.bunkers.find((x) => x.id === FIX.bA);
    const srcBulwark = (src.garrison?.parts || []).filter((p) => p.type === "bulwark").reduce((n, p) => n + p.count, 0);
    const col = (bh.columns || []).find((x) => x.toBunkerId === FIX.bC);
    await canvasShot("08-move-marching");
    if (srcBulwark !== 6) return fail(`source garrison bulwark=${srcBulwark}, expected 6 after drawing 4`);
    if (!col) return fail("no column on the road to the destination in the persisted state");
    const colBulwark = (col.parts || []).filter((p) => p.type === "bulwark").reduce((n, p) => n + p.count, 0);
    if (colBulwark !== 4) return fail(`column carries ${colBulwark} bulwarks, expected 4`);
    // Wait out the march (30 s floor for a hop) and read the arrival.
    let arrived = false;
    let flushed = false;
    for (let i = 0; i < 100 && !arrived; i++) {
      await sleep(3000);
      const raw2 = JSON.parse(await readFile(savePath, "utf8"));
      const bh2 = raw2.games[raw2.activeGameId].beachheads.find((x) => x.id === FIX.bhId);
      const colC = (bh2.columns || []).find((x) => x.toBunkerId === FIX.bC);
      if (!flushed && colC && Date.now() > colC.arriveAt + 5000) { await flushAdvance(); flushed = true; }
      const dst = bh2.bunkers.find((x) => x.id === FIX.bC);
      const dstBulwark = (dst.garrison?.parts || []).filter((p) => p.type === "bulwark").reduce((n, p) => n + p.count, 0);
      // Arrived = the 4 bulwarks stand at C and no BULWARK-carrying
      // column is still bound for C. (The flush's own 1-reaver column
      // also targets C and lingers in the ledger until a later act
      // persists its arrival \u2014 it must not poison this check.)
      const bulwarkColumnGone = !(bh2.columns || []).some((x) => x.toBunkerId === FIX.bC && (x.parts || []).some((p) => p.type === "bulwark" && p.count > 0));
      if (dstBulwark === 4 && bulwarkColumnGone) arrived = true;
    }
    await sleep(800);
    await canvasShot("09-move-arrived");
    return arrived
      ? pass("4 bulwarks marched and arrived; destination garrison in the persisted save carries them")
      : fail("column never arrived into the destination garrison (save readback)");
  });

  await step("1.6", "tactical swap — chaingun kit replaced by a rocket pack FROM THE MAP (save readback)", async () => {
    await clearOverlays().catch(() => {});
    await closeMoveWindow();
    await sleep(500);
    // Re-ride to tactical altitude over the fortress.
    const c = await bhProbe(`p.bunkerScreen(${JSON.stringify(FIX.bA)})`);
    const rect = await beachRect();
    if (!c || !rect) return fail("probe cannot place the fortress");
    await drag(page, rect.x + c[0], rect.y + c[1], rect.x + rect.w / 2, rect.y + rect.h / 2, 14);
    await sleep(800);
    let focus = await bhProbe(`p.tactical()`);
    for (let i = 0; i < 8 && !focus; i++) {
      const r = await clickZoomIn();
      if (!r || !r.clicked) return fail("no Zoom in control in the view");
      await sleep(700);
      focus = await bhProbe(`p.tactical()`);
    }
    if (!focus) return fail("tactical frame never engaged for the swap");
    // SPACING, MEASURED: the fortress's two kits stand on ring slots —
    // their tap points must be a real distance apart, never a clump.
    const gChain = await bhProbe(`p.gunAt(${JSON.stringify(FIX.bA)}, "chaingun")`);
    const gTreb = await bhProbe(`p.gunAt(${JSON.stringify(FIX.bA)}, "trebuchet")`);
    if (!gChain || !gTreb) {
      const diag = await bhProbe(`p.tactical()`);
      await shot(page, "14b-guns-miss").catch(() => {});
      return fail("fortress guns are not hittable at tactical altitude; tac=" + JSON.stringify(diag) + " cg=" + JSON.stringify(gChain) + " tb=" + JSON.stringify(gTreb));
    }
    const spread = Math.hypot(gChain[0] - gTreb[0], gChain[1] - gTreb[1]);
    if (spread < 24) return fail(`guns clumped: ring tap points only ${spread.toFixed(1)}px apart`);
    // Tap the chaingun ON THE MAP — its card must open here, and the
    // big picture must NOT (the map is the working surface now).
    await tap(page, rect.x + gChain[0], rect.y + gChain[1]);
    await sleep(900);
    if (await byTestId("big-bunker")) return fail("the gun tap opened the big picture — the swap is not workable from the map");
    const card = await byTestId("beachhead-gun-card");
    if (!card) return fail("no map gun card at tactical altitude");
    await screenshot(page, `${SHOTS}/14-gun-card.png`);
    if (!(await clickTestId("beachhead-gun-replace"))) return fail("gun card has no Replace door");
    await sleep(700);
    if (!(await clickTestId("beachhead-gun-pick-pack-rocket-turret"))) return fail("replace picker offers no rocket-turret pack");
    await canvasShot("15-swapped");
    // READ BACK the persisted save — POLLED: the swap is a chained
    // pair of server acts (take-off, then deploy); a single read at
    // +4 s raced it in run 17.
    const savePath = `${SITE_DIR}data/saves/${USER.toLowerCase()}.json`;
    let raw = null, game = null, bh = null, bA = null, kits = [];
    for (let i = 0; i < 15; i++) {
      await sleep(2000);
      raw = JSON.parse(await readFile(savePath, "utf8"));
      game = raw.games[raw.activeGameId];
      bh = game.beachheads.find((x) => x.id === FIX.bhId);
      bA = bh.bunkers.find((x) => x.id === FIX.bA);
      kits = (bA.emplaced || []).map((k) => k.kind);
      if (!kits.includes("chaingun")) break;
    }
    if (kits.includes("chaingun")) {
      const note = await evaluate(page, `(() => document.querySelector('[data-testid="beachhead-gun-note"]')?.textContent || document.querySelector('[data-testid="beachhead-gun-card"]')?.textContent?.slice(0, 160) || "card gone")()`).catch(() => "?");
      return fail(`chaingun kit still emplaced after the swap (${kits.join(",")}); card says: ${note}`);
    }
    if (!kits.includes("trebuchet")) return fail("the trebuchet kit was disturbed by the swap");
    const packs = game.turretPacks || { packs: {}, fielded: [] };
    if ((packs.packs || {})["chaingun"] !== 1) return fail(`chaingun pack not credited (packs=${JSON.stringify(packs.packs)})`);
    if ((packs.packs || {})["rocket-turret"]) return fail("rocket-turret pack was not spent");
    const rocket = (packs.fielded || []).find((f) => f.kind === "rocket-turret" && f.spotId === FIX.bA);
    if (!rocket) return fail("no rocket-turret fielded on the fortress in the persisted save");
    return pass(`swap landed: chaingun off + credited as a pack; rocket-turret ${rocket.status} on the fortress; ring spread ${spread.toFixed(0)}px at tactical`);
  });

  await step("1.7", "ordnance in flight — a real toll shell on the tactical map (judge record + framed track)", async () => {
    await clearOverlays().catch(() => {});
    await closeMoveWindow();
    { const gc = await byTestId("beachhead-gun-close"); if (gc) await tap(page, gc.x, gc.y); await sleep(400); }
    const savePath = `${SITE_DIR}data/saves/${USER.toLowerCase()}.json`;
    const readBh = async () => {
      const raw = JSON.parse(await readFile(savePath, "utf8"));
      const g = raw.games[raw.activeGameId];
      return { raw, game: g, bh: (g?.beachheads || []).find((x) => x.id === FIX.bhId) };
    };
    let toll = FIX.toll;
    if (!toll) {
      // EASTERN SHADOW: this seed's Chorus guns stand far from B and
      // C — pick the pair (Chorus gun G, EMPTY bunker D in its siege
      // shadow) with the shortest march from the fortress, and arm G
      // with a fed Thunder Turret by live save surgery.
      const { raw, game, bh } = await readBh();
      if (!bh) return fail("no beachhead in save (1.7)");
      const myId = game.gameId;
      const bA = bh.bunkers.find((x) => x.id === FIX.bA);
      let best = null;
      for (const g of bh.bunkers) {
        if (!g.garrison || g.garrison.owner?.colonyId === myId) continue;
        for (const d of bh.bunkers) {
          if (d.garrison || d.conversion || d.id === g.id) continue;
          const dg = Math.hypot(d.x - g.x, d.y - g.y);
          if (dg > 0.17) continue;
          const march = Math.hypot(d.x - bA.x, d.y - bA.y);
          if (!best || march < best.march) best = { gun: g, dest: d, march };
        }
      }
      if (!best) return fail("fixture geography: no empty bunker stands in any Chorus gun's siege shadow on this seed");
      best.gun.emplaced = [...(best.gun.emplaced || []).filter((e) => e.kind !== "thunder-turret"), { kind: "thunder-turret", name: "Thunder Turret" }];
      best.gun.depot = Math.max(best.gun.depot ?? 0, 40);
      toll = { gunId: best.gun.id, destId: best.dest.id };
      await page.send("Page.navigate", { url: "about:blank" }).catch(() => {});
      await sleep(800);
      const { rename } = await import("node:fs/promises");
      await writeFile(`${savePath}.tmp`, JSON.stringify(raw));
      await rename(`${savePath}.tmp`, savePath);
      await page.send("Page.navigate", { url: `${BASE}/play` });
      for (let i = 0; i < 40; i++) { if (await inGame()) break; await sleep(1500); }
      if (!(await gotoBeachhead())) return fail("beachhead never remounted after the live arming");
    }
    const dest = toll.destId;
    // March 4 reavers from the fortress into the thunder's shadow —
    // at scan altitude the whole front (and the far destination) is
    // on the canvas.
    const rect = await beachRect();
    const a = await bhProbe(`p.bunkerScreen(${JSON.stringify(FIX.bA)})`);
    if (!a || !rect) return fail("fortress not on screen (1.7)");
    await tap(page, rect.x + a[0], rect.y + a[1]);
    await sleep(900);
    if (!(await tapTestId("beachhead-move-open"))) return fail("no Move troops door (1.7)");
    await sleep(700);
    for (const [kind, val] of [["bulwark", "0"], ["longeye", "0"], ["warden", "0"], ["thunder", "0"], ["reaver", "4"]]) {
      await setInput(`document.querySelector('[data-testid="beachhead-move-count-${kind}"]')`, val);
    }
    await sleep(400);
    if (!(await toTheMap())) return fail("the Move window has no TO THE MAP door (1.7)");
    await sleep(600);
    if (!(await byTestId("beachhead-move-banner"))) return fail("move banner never armed (1.7)");
    const dp = await bhProbe(`p.bunkerScreen(${JSON.stringify(dest)})`);
    if (!dp) return fail("destination not placeable (1.7)");
    await tap(page, rect.x + dp[0], rect.y + dp[1]);
    await sleep(1500);
    // Pre-center on the destination while the column marches, so the
    // frame is composed when the shell is dealt at arrival.
    for (let k = 0; k < 3; k++) {
      const p2 = await bhProbe(`p.bunkerScreen(${JSON.stringify(dest)})`);
      if (!p2) break;
      await drag(page, rect.x + p2[0], rect.y + p2[1], rect.x + rect.w / 2, rect.y + rect.h / 2, 12);
      await sleep(600);
    }
    for (let i = 0; i < 3; i++) { const r = await clickZoomIn(); if (!r || !r.clicked) break; await sleep(500); }
    // The judge records the shell when the column arrives (the toll).
    // Poll long (an eastern march runs minutes by the travel law) and
    // nudge the canvas periodically — a quiet page's client polls
    // slower, and the server only advances state on requests.
    let rec = null;
    let flushed = false;
    for (let k = 0; k < 400 && !rec; k++) {
      const { bh } = await readBh();
      rec = (bh?.ordnance || []).find((o) => o.toBunkerId === dest) || null;
      if (!rec) {
        const colD = (bh?.columns || []).find((c) => c.toBunkerId === dest);
        if (!flushed && colD && Date.now() > colD.arriveAt + 5000) { await flushAdvance(); flushed = true; }
        if (k % 20 === 19) { const r2 = await beachRect(); if (r2) await drag(page, r2.x + r2.w - 60, r2.y + 60, r2.x + r2.w - 40, r2.y + 60, 6).catch(() => {}); }
        await sleep(1500);
      }
    }
    if (!rec) {
      const { bh } = await readBh();
      const cols = (bh?.columns || []).map((c) => `${c.id}->${c.toBunkerId} arrIn${Math.round(((c.arriveAt ?? 0) - Date.now()) / 1000)}s`);
      const gunB = bh?.bunkers.find((x) => x.id === toll.gunId);
      const dstB = bh?.bunkers.find((x) => x.id === dest);
      await canvasShot("16-ordnance-missed");
      return fail(`the judge recorded no shell for the tolled arrival; columns=${JSON.stringify(cols)}; gun emplaced=${JSON.stringify((gunB?.emplaced || []).map((e) => e.kind))} depot=${gunB?.depot}; dest garrison=${dstB?.garrison ? dstB.garrison.owner?.colonyId : "none"}`);
    }
    if (rec.fromBunkerId !== toll.gunId) return fail(`shell launched from ${rec.fromBunkerId}, expected the thunder bunker ${toll.gunId}`);
    if (rec.kind !== "thunder-turret") return fail(`shell kind ${rec.kind}, expected thunder-turret (the fed gun)`);
    const sky = await bhProbe(`p.ordnance()`);
    await canvasShot("16-ordnance-track");
    await screenshot(page, `${SHOTS}/16-ordnance-track-page.png`);
    const carried = Array.isArray(sky) && sky.some((o) => o.id === rec.id);
    return pass(`judge record ${rec.id}: ${rec.fromBunkerId} → ${dest} (${rec.kind}), flight ${((rec.landAt - rec.firedAt) / 1000).toFixed(1)}s; painter carries it: ${carried}; track framed over the destination`);
  });
}

// ---------- desktop scan ----------
await step("2.1", "desktop wide scan (1280×800)", async () => {
  await emulate(page, { width: 1280, height: 800, dpr: 1 });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  for (let i = 0; i < 40; i++) { if (await inGame()) break; await sleep(1500); }
  await dismissDebrief(); await dismissCard();
  if (!(await gotoBeachhead())) return fail("beachhead never remounted at desktop size");
  await waitPlate();
  await canvasShot("10-scan-desktop");
  await screenshot(page, `${SHOTS}/10-scan-desktop-page.png`);
  return pass("desktop scan frame saved");
});

// ---------- ground ----------
await step("3.1", "ground view — painted bodies point-blank (party at the bunker line)", async () => {
  await emulate(page, { width: 390, height: 844, dpr: 2 });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  for (let i = 0; i < 40; i++) { if (await inGame()) break; await sleep(1500); }
  await dismissDebrief(); await dismissCard();
  if (!(await byTestId("beachhead-view"))) { if (!(await gotoBeachhead())) return fail("beachhead view not open for the ground leg"); }
  const door = await findBtn(/Take the ground/i).catch(() => null);
  if (!door) return fail("no 'Take the ground' door");
  await tap(page, door.x, door.y);
  let gv = null;
  for (let i = 0; i < 24 && !gv; i++) { gv = await byTestId("ground-view"); if (!gv) await sleep(1000); }
  if (!gv) return fail("ground-view never mounted");
  await sleep(3000);
  await screenshot(page, `${SHOTS}/11-ground-spawn.png`);
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no ground cam toggle");
  await sleep(2500);
  await screenshot(page, `${SHOTS}/12-ground-third.png`);
  // Walk shoreward a few seconds (left-stick push), then frame again —
  // the party follows and covers, framed against the bunker line.
  await drag(page, 70, 660, 70, 540, 26);
  await sleep(1500);
  await screenshot(page, `${SHOTS}/13-ground-advanced.png`);
  const bodies = await resources("/art/troops/bodies/");
  const heroArt = await resources("/art/heroes/bodies/");
  const note = `bodies fetched=${bodies.length} (e.g. ${(bodies[0] || "").split("/").slice(-2).join("/")}); hero bodies=${heroArt.length}`;
  if (PHASE === "audit") {
    return bodies.length > 0 ? pass(`AUDIT TRUTH: ground party wears painted bodies — ${note}`) : fail(`AUDIT: no troop body art fetched on the ground — ${note}`);
  }
  return bodies.length > 0 ? pass(note) : fail(`no troop body art fetched on the ground — ${note}`);
});

// ---------- flow sanity ----------
await step("4.1", "practice flow — beachhead → big bunker → exit (0 exceptions)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  for (let i = 0; i < 40; i++) { if (await inGame()) break; await sleep(1500); }
  await dismissDebrief(); await dismissCard();
  if (!(await gotoBeachhead())) return fail("beachhead never remounted");
  await waitPlate();
  // Tap a bunker at scan altitude → the big picture; close it → map.
  const rect = await beachRect();
  const target = FIX ? await bhProbe(`p.bunkerScreen(${JSON.stringify(FIX.bA)})`) : null;
  const pt = target || [rect.w * 0.3, rect.h * 0.45];
  await tap(page, rect.x + pt[0], rect.y + pt[1]);
  await sleep(1500);
  const big = await byTestId("big-bunker");
  if (!big) return fail("big bunker picture never opened");
  if (!(await tapTestId("big-bunker-close"))) return fail("big bunker has no close door");
  await sleep(800);
  const back = await byTestId("beachhead-view");
  return back && !(await byTestId("big-bunker")) ? pass("big bunker opened and closed back to the map") : fail("did not return cleanly to the map");
});

record("Z", "JS exceptions", exceptions.length === 0 ? "PASS" : "FAIL", exceptions.slice(0, 3).join(" ;; "));
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n=== beachhead-figures ${PHASE}: ${results.length - fails}/${results.length} PASS · build=${shellHealth?.serverBuild ?? "?"} ===`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails ? 1 : 0);
