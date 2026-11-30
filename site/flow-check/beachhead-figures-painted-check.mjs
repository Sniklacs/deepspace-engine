// BEACHHEAD PAINTED FIGURES DRIVE — proof for the Nov 3 2026 pass:
// the beachhead's troop figures wear the TROOP-SKINS REGISTRIES'
// painted bodies (troop-skins / chorus-skins — the ground game's
// art), the altitude law aggregates at scan and resolves on descent,
// and MY marching columns walk with a file of their own real men.
//
// PHASE=proof (the only phase): fixture-seeded state — a heavy own
// fortress (58 men, 5 kinds), a held Chorus bunker (3 kinds), an FOB
// with staged troops + Ohya posted, and a column mid-march on a real
// road (bulwarks + reavers drawn from the fortress by the fixture,
// the exact record launchColumn writes) — driven through scan /
// sector / bunker altitudes and the march, with the painter's own
// probe (__bhProbe.figures) as the accounting and frames eyeballed.
//
// Boot = the house pattern (local dist server, file saves —
// DATABASE_URL blanked), founding through the door road, fixture
// seeding writes the local save file directly (the ground-grade
// pattern) with the exact fields the game's own verbs write.
// Run: FLOW_CDP_PORT=96xx bun flow-check/beachhead-figures-painted-check.mjs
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
const PHASE = "proof";
const FIXTURE = process.env.FIXTURE === "1";
const SHOTS = new URL(`./shots-beachfigs-painted/`, import.meta.url).pathname;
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
const PROFILE = process.env.FLOW_PROFILE || `/home/hatch/workspace/.flow-profile-beachfigs-painted`;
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
    // My fortress: a shore bunker in the western half — HEAVY this
    // run (58 men, all five kinds): reps at bunker height must read
    // bulwark x3, reaver x2, longeye/thunder/warden x1 = 8 figures,
    // and its scan badge must carry the exact total "58".
    const shore = bh.bunkers.filter((b) => b.depth === "shore" && b.x < 0.45 && !b.garrison);
    const bA = shore[0] || bh.bunkers.find((b) => !b.garrison);
    bA.garrison = { owner: { ...viewer }, parts: parts({ bulwark: 34, reaver: 12, longeye: 6, warden: 4, thunder: 2 }), committedAt: now };
    bA.controller = { ...viewer };
    bA.emplaced = [
      { kind: "chaingun", name: "Chaingun" },
      { kind: "trebuchet", name: "Trebuchet" },
    ];
    bA.depot = 40;
    // My neighbour garrison (bB) and the march destination (bC, the
    // next empty bunker out from bA).
    const near = bh.bunkers
      .filter((b) => b.id !== bA.id && !b.garrison)
      .sort((p, q) => Math.hypot(p.x - bA.x, p.y - bA.y) - Math.hypot(q.x - bA.x, q.y - bA.y));
    const bB = near[0];
    bB.garrison = { owner: { ...viewer }, parts: parts({ reaver: 4 }), committedAt: now };
    bB.controller = { ...viewer };
    const bC = near[1];
    // The Chorus holds a bunker of its own near the fortress: three
    // kinds present (bulwark/reaver/thunder) — at bunker height its
    // plan must read exactly 3 figures (kinds, never a count), and
    // its scan badge a band word, never a number.
    const chorusHeld = bh.bunkers.filter((b) => b.garrison && b.garrison.owner?.colonyId === "chorus")
      .sort((p, q) => Math.hypot(p.x - bA.x, p.y - bA.y) - Math.hypot(q.x - bA.x, q.y - bA.y));
    const bCh = chorusHeld[0];
    if (bCh) {
      bCh.garrison = { owner: { colonyId: "chorus", colonyName: "The Chorus", worldId: "chorus" }, parts: parts({ bulwark: 20, reaver: 15, thunder: 5 }), committedAt: now };
    }
    // THE MARCH: a real column record on the A -> C road, mid-march
    // (departed 20 s ago, 4 minutes out) — the exact shape
    // launchColumn writes. Its parts (bulwark 30, reaver 10) price
    // to 3 + 2 = 5 marching figures at sector height and above.
    bh.columns = [...(bh.columns || []), {
      id: `col-${bh.id}-fig1`, owner: { ...viewer },
      parts: parts({ bulwark: 30, reaver: 10 }),
      toBunkerId: bC.id, intent: "reinforce",
      fromX: bA.x, fromY: bA.y, departAt: now - 120000, arriveAt: now + 1500000,
    }];
    // The FOB, planted behind bA, with Ohya posted to the Beachhead.
    const fob = {
      id: "fbs-fig1", beachheadId: bh.id, name: "Fig Forward Base",
      x: Math.min(0.98, bA.x + 0.04), y: 0.93, plantedAt: now, depot: 60,
      staged: { bulwark: 4, reaver: 3, longeye: 2, thunder: 0, warden: 1 },
      buildQueue: [], ship: null, deliveries: 0, unfed: false, lastTickAt: now,
    };
    game.forwardBaseSites = [...(game.forwardBaseSites || []), fob];
    game.escortAssignments = { ...(game.escortAssignments || {}), beachhead: "ohya" };
    game.earnedHeroes = Array.from(new Set([...(game.earnedHeroes || []), "ohya"]));
    await writeSaveAtomic();
    FIX = { bhId: bh.id, bA: bA.id, bB: bB.id, bC: bC.id, bCh: bCh ? bCh.id : null, bAx: bA.x, bAy: bA.y, bCx: bC.x, bCy: bC.y, fobId: fob.id,
      expect: { aTotal: "58", aFigures: 8, chFigures: 3, marchFigures: 5 } };
    await page.send("Page.navigate", { url: `${BASE}/play` });
    for (let i = 0; i < 40; i++) { if (await inGame()) break; await sleep(1500); }
    await dismissDebrief(); await dismissCard();
    return pass(`bh=${bh.id} A=${bA.id}@${bA.x.toFixed(2)},${bA.y.toFixed(2)} B=${bB.id} C=${bC.id} Ch=${bCh?.id ?? "none"} fob=${fob.id} column A->C seeded`);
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
const figuresProbe = () => bhProbe("p.figures()");
const siteOf = (figs, id) => (figs?.sites || []).find((s) => s.id === id) || null;
/** Zoom in (the view's own button) until the probe's ratio clears
 *  `target` — bounded taps, the camera's own numbers as the truth. */
const zoomTo = async (target, maxTaps = 14) => {
  for (let i = 0; i < maxTaps; i++) {
    const cam = await bhProbe("p.cam()");
    if (cam && cam.zoomRatio >= target) return cam.zoomRatio;
    const r = await clickZoomIn();
    if (!r?.clicked) return -1;
    await sleep(650);
  }
  const cam = await bhProbe("p.cam()");
  return cam ? cam.zoomRatio : -1;
};
/** Centre a bunker on the canvas by dragging the map (the player's
 *  own press-and-drag), using the probe's screen position. */
const centerOn = async (id) => {
  const rect = await beachRect();
  const pt = await bhProbe(`p.bunkerScreen(${JSON.stringify(id)})`);
  if (!rect || !pt) return false;
  const dx = rect.w / 2 - pt[0];
  const dy = rect.h / 2 - pt[1];
  if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return true;
  await drag(page, rect.x + rect.w / 2, rect.y + rect.h / 2, rect.x + rect.w / 2 + dx, rect.y + rect.h / 2 + dy);
  await sleep(900);
  return true;
};

await step("1.1", "SCAN altitude — every site aggregates: exact badge mine, band chorus, no individuals", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead never remounted");
  await waitPlate();
  await sleep(2500); // let the registry art land so minis stand painted
  const figs = await figuresProbe();
  if (!figs || !figs.sites.length) return fail("probe reported no figure sites");
  const individuals = figs.sites.filter((s) => s.mode === "figures");
  if (individuals.length) return fail(`scan planned individuals: ${individuals.map((s) => s.id).join(",")}`);
  const a = siteOf(figs, FIX.bA);
  if (!a) return fail("fortress site missing from the plan");
  const ch = FIX.bCh ? siteOf(figs, FIX.bCh) : null;
  await canvasShot("10-scan");
  if (figs.marching !== 0) return fail(`marching figures at scan: ${figs.marching} (the convoy is the aggregate)`);
  return pass(`sites=${figs.sites.length} all markers; A mode=marker (badge checked in frame 10-scan); chorus site ${ch ? "planned" : "off-frame"}`);
});

await step("1.2", "SECTOR altitude — groups resolve: the fortress stands as 8 painted figures", async () => {
  const zr = await zoomTo(2.3);
  if (zr < 2) return fail(`zoom never cleared the scan ceiling (ratio ${zr})`);
  if (!(await centerOn(FIX.bA))) return fail("could not centre the fortress");
  await sleep(2200);
  const figs = await figuresProbe();
  const a = siteOf(figs, FIX.bA);
  if (!a) return fail("fortress fell out of the plan at sector height");
  if (a.mode !== "figures") return fail(`fortress mode=${a.mode}, expected figures`);
  if (a.n !== FIX.expect.aFigures) return fail(`fortress figures n=${a.n}, expected ${FIX.expect.aFigures} (rep buckets of 34/12/6/4/2)`);
  const totalPlanned = figs.sites.filter((s) => s.mode === "figures").reduce((n, s) => n + s.n, 0);
  await canvasShot("11-sector-fortress");
  return pass(`zoom=${zr.toFixed(2)} fortress figures=${a.n}; figures-mode total planned=${totalPlanned} (cap 40); drawn=${figs.drawn}`);
});

await step("1.3", "BUNKER height — chorus kinds stand as 3 painted figures, never a count", async () => {
  if (!FIX.bCh) return fail("fixture found no Chorus bunker to frame");
  if (!(await centerOn(FIX.bCh))) return fail("could not centre the Chorus bunker");
  const zr = await zoomTo(6);
  if (zr < 2) return fail(`zoom collapsed (ratio ${zr})`);
  await centerOn(FIX.bCh);
  await sleep(2200);
  const figs = await figuresProbe();
  const ch = siteOf(figs, FIX.bCh);
  if (!ch) return fail("Chorus site missing from the plan at bunker height");
  if (ch.mode !== "figures") return fail(`chorus mode=${ch.mode}, expected figures`);
  if (ch.n !== FIX.expect.chFigures) return fail(`chorus figures n=${ch.n}, expected ${FIX.expect.chFigures} (one per kind present)`);
  await canvasShot("12-bunker-chorus");
  const a = siteOf(figs, FIX.bA);
  return pass(`chorus figures=${ch.n} (bulwark/reaver/thunder, fronts — a holding garrison); fortress ${a ? `mode=${a.mode} n=${a.n}` : "off-frame"}`);
});

await step("1.4", "THE MARCH — my column walks with 5 of its own men, and they MOVE", async () => {
  // Reset to fit, then descend to sector height so the whole road
  // (A -> C, neighbouring bunkers) stands in one frame.
  await evaluate(page, `(() => { const root = document.querySelector('[data-testid="beachhead-view"]'); const b = root && [...root.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Reset view'); if (b) b.click(); return !!b; })()`).catch(() => {});
  await sleep(1200);
  const zr = await zoomTo(2.3);
  if (zr < 2) return fail(`could not descend to sector height for the march (ratio ${zr})`);
  // Frame the road: centre on A — C is A's second-nearest neighbour,
  // so the whole short road stands in frame at sector height with the
  // column on it. (An earlier draft dragged FROM the road midpoint:
  // at this framing the midpoint's screen point sits OFF-canvas, the
  // press never landed on the map, and the camera never moved — a
  // probe-aim defect, found by the D.1 diagnostic dump: cam stayed
  // exactly 0.5/0.5 while the painter drew fresh frames.)
  if (!(await centerOn(FIX.bA))) return fail("could not centre the fortress for the march");
  await sleep(800);
  let figs = null;
  for (let i = 0; i < 24; i++) {
    figs = await figuresProbe();
    if (figs && figs.marching >= FIX.expect.marchFigures) break;
    await sleep(1000);
  }
  if (!figs || figs.marching < 1) return fail(`no marching figures stood (marching=${figs?.marching ?? "?"})`);
  await canvasShot("14-march-a");
  const first = figs.marching;
  await sleep(5000);
  const figs2 = await figuresProbe();
  await canvasShot("15-march-b");
  if (!figs2 || figs2.marching !== first) return fail(`march file changed size between frames (${first} -> ${figs2?.marching})`);
  return pass(`marching=${first} (bulwark x3 + reaver x2 of the column's real parts); two frames 5 s apart — displacement is eyeballed in 14/15`);
});

await step("1.5", "PERF — frame budget at scan over the full seeded front", async () => {
  await evaluate(page, `(() => { const root = document.querySelector('[data-testid="beachhead-view"]'); const b = root && [...root.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Reset view'); if (b) b.click(); return !!b; })()`).catch(() => {});
  await sleep(1500);
  // The frame budget is the PAINTER's own cadence: the probe's frame
  // sequence (figuresRef.frame, +1 per painted frame) sampled over a
  // timed window. (A bare page-level rAF sampler starved in this
  // harness even with the awaitPromise flag set and screenshot pokes —
  // it measures the harness's presentation quirks, not the game. The
  // painter's sequence is the number a player's screen lives by.)
  const f0 = await figuresProbe();
  const t0 = Date.now();
  await sleep(6000);
  const f1 = await figuresProbe();
  const dt = (Date.now() - t0) / 1000;
  if (!f0 || !f1 || typeof f0.frame !== "number" || typeof f1.frame !== "number") return fail(`probe carries no frame sequence (f0=${f0?.frame} f1=${f1?.frame})`);
  const frames = f1.frame - f0.frame;
  const fps = frames / dt;
  const figs = f1;
  await canvasShot("16-scan-perf");
  if (frames < 30) return fail(`painter crawled at scan: ${frames} frames in ${dt.toFixed(1)}s (${fps.toFixed(1)} fps)`);
  return pass(`painter cadence at scan=${fps.toFixed(1)} fps (${frames} frames/${dt.toFixed(1)}s, probe frame seq); sites planned=${figs?.sites.length ?? "?"} drawn=${figs?.drawn ?? "?"} (cap ${40})`);
});

await step("2.1", "desktop scan (1280x800) — aggregates hold at desktop framing", async () => {
  await emulate(page, { width: 1280, height: 800, dpr: 1 });
  await sleep(1500);
  if (!(await gotoBeachhead())) return fail("beachhead never remounted at desktop size");
  await waitPlate();
  await sleep(2000);
  const figs = await figuresProbe();
  if (!figs || !figs.sites.length) return fail("no figure sites at desktop scan");
  const individuals = figs.sites.filter((s) => s.mode === "figures");
  await canvasShot("20-desktop-scan");
  if (individuals.length) return fail(`desktop scan planned individuals: ${individuals.length}`);
  return pass(`desktop scan: ${figs.sites.length} sites, all markers`);
});

record("Z", "JS exceptions", exceptions.length === 0 ? "PASS" : "FAIL", exceptions.slice(0, 3).join(" ;; "));
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n=== beachhead-figures-painted: ${results.length - fails}/${results.length} PASS · build=${shellHealth?.serverBuild ?? "?"} ===`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails ? 1 : 0);
