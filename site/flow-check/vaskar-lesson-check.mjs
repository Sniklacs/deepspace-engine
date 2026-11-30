// TARGETED DRIVE — THE LOADOUT RUN (Vaskar's lesson, Nov 12 2026).
// A fresh player who has "no fucking clue" is walked by the lesson
// card through the whole journey on the REAL controls: Learn → start
// the act → build the extractor pack at the Armory bench → seat the
// crew (with a pilot-only save that must NOT satisfy the step) →
// load the container (with a wrong-kind load that must NOT satisfy
// it) → unload → load back → Circuit → walk a site → plant the
// extractor from the pack → field the chaingun the closing words
// teach → finish the act.
//
// The card is driven the way a player drives it: paged by its big
// red Continue, folded away to work the surfaces underneath (the
// dock's standing law — the lessons continue underneath), reopened
// to read the next step. Every event step is checked for the
// do-it-to-advance law: on its action page there is NO Continue —
// the step stands until the real state changes, and near-miss acts
// (wrong save, wrong tile) leave it standing.
//
// Save staging follows the house pattern (stores, DS 1 for the
// chaingun unlock, a known ace pilot, build-clock time travel — the
// builds, debits, landings, loads and plants all run for real; only
// waiting is staged, and the 4s state poll lands builds in-page, so
// the lesson run is never broken by a reload).
//
// Run: cd site && FLOW_BIND_IP=127.0.0.94 bun flow-check/vaskar-lesson-check.mjs
// Ports are this crew's own (FLOW_PORT 4794 · CDP 9794 · bind .94).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, readdir, stat, writeFile } from "node:fs/promises";

process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9794";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, drag } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = `${SITE_DIR}flow-check/shots-vaskar-lesson`;
const PORT = Number(process.env.FLOW_PORT || 4794);
const BIND = process.env.FLOW_BIND_IP || "127.0.0.94";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-vasklesson";
const W = 390, H = 844;
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

// ---------- generic page helpers (the crew drive's kit) ----------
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
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled, display: el.style.display };
})()`);
const byTestIdInShip = (id) => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="vehicle-fit-ship"]');
  const el = root ? root.querySelector('[data-testid="${id}"]') : null;
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled, display: el.style.display };
})()`);
/** A testid's attribute read — presence in the DOM, no tap needed
 *  (the focus-light assertions read data-tut-lit this way). */
const attrOf = (id, attr, inShip = false) => evaluate(page, `(() => {
  const root = ${inShip ? `document.querySelector('[data-testid="vehicle-fit-ship"]')` : "document"};
  const el = root ? root.querySelector('[data-testid="${id}"]') : null;
  return el ? el.getAttribute('${attr}') : null;
})()`);
const tapInShip = async (id) => {
  if (await hasTestId("adjutant-appointment")) {
    await tapTestId("adjutant-appoint-later-x");
    await sleep(500);
  }
  const first = await byTestIdInShip(id);
  if (!first) return false;
  await sleep(450);
  const el = await byTestIdInShip(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const hasTestId = async (id) => !!(await byTestId(id).catch(() => null));
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const waitTestId = async (id, ms = 25000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const el = await byTestId(id).catch(() => null);
    if (el) return el;
    await sleep(1200);
  }
  return null;
};
const waitInShip = async (id, ms = 25000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const el = await byTestIdInShip(id).catch(() => null);
    if (el) return el;
    await sleep(1200);
  }
  return null;
};
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => (await hasTestId("bottom-nav").catch(() => false)) || !!(await findBtn("World", true).catch(() => null));
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
async function dismissPrologue() {
  for (let i = 0; i < 8; i++) {
    const skip = await byTestId("door-prologue-skip").catch(() => null);
    if (!skip) return true;
    await tap(page, skip.x, skip.y);
    await sleep(1200);
  }
  return !(await byTestId("door-prologue-skip").catch(() => null));
}
async function dismissOverlays() {
  const t0 = await bodyText().catch(() => "");
  if (/tell us what broke/i.test(t0)) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(700); }
  }
  for (let i = 0; i < 8; i++) {
    const hit = await evaluate(page, `(() => {
      const cards = [...document.querySelectorAll('div, section, aside')].filter(el => el.offsetParent && /FIRST VISIT|ONE DUTY REMAINS/i.test(el.textContent || '') && (el.textContent || '').length < 1600);
      cards.sort((a, b) => (a.textContent || '').length - (b.textContent || '').length);
      const card = cards[0];
      if (!card) return null;
      const btns = [...card.querySelectorAll('button')].filter(b => b.offsetParent);
      const x = btns.find(b => ['✕', '×'].includes((b.textContent || '').trim()) || /close/i.test(b.getAttribute('aria-label') || ''));
      const target = x || btns.find(b => /Next|Later/i.test(b.textContent || ''));
      if (!target) return null;
      const r = target.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!hit) return;
    await tap(page, hit.x, hit.y);
    await sleep(800);
  }
}
async function reachCradle() {
  await dismissPrologue();
  await dismissCard();
  await dismissOverlays();
  for (let i = 0; i < 8; i++) {
    const close = await byTestId("battle-scene-close").catch(() => null);
    if (!close) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(600); }
    await tap(page, close.x, close.y);
    await sleep(1500);
  }
  await dismissCard();
  for (let i = 0; i < 4; i++) {
    const meet = await byTestId("adjutant-meet").catch(() => null);
    if (!meet) break;
    await tapTestId("adjutant-meet-next").catch(() => false);
    await sleep(700);
    await tapTestId("adjutant-meet-done").catch(() => false);
    await sleep(1000);
  }
  if (!(await tapTestId("nav-colony"))) {
    const cradle = (await findBtn("Cradle", true).catch(() => null)) || (await findBtn(/Cradle/i).catch(() => null));
    if (cradle) { await tap(page, cradle.x, cradle.y); }
  }
  await sleep(1500);
  await dismissCard();
}

// ---------- ground probe + walking (the site drives' choreography) ----------
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const doorAt = () => probe(`({ x: g.scene.door.x, z: g.scene.door.z })`);
const doorDist = async () => {
  const p = await pose(); const d = await doorAt();
  if (!p || !d) return null;
  return Math.hypot(d.x - p.x, d.z - p.z);
};
const VK = { KeyW: 87, KeyS: 83, Escape: 27, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { KeyW: "w", KeyS: "s", Escape: "Escape", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const TURN_RATE = 0.57;
async function turnToward(tx, tz) {
  const p = await pose();
  if (!p) return false;
  const dyaw = wrapA(Math.atan2(tx - p.x, tz - p.z) - p.yaw);
  if (Math.abs(dyaw) > 0.06) {
    const code = dyaw > 0 ? "ArrowRight" : "ArrowLeft";
    const ms = Math.min(1500, Math.max(120, Math.round((Math.abs(dyaw) / TURN_RATE) * 1000)));
    await keyHold(code, ms);
    await sleep(120);
  }
  return true;
}
async function steerToward(tx, tz, holdMs = 650) {
  if (!(await turnToward(tx, tz))) return false;
  await keyHold("KeyW", holdMs);
  await sleep(150);
  return true;
}
const makeNav = () => {
  let detour = null, stalls = 0, lastD = null, side = 1;
  return async (tx, tz, holdMs = 900) => {
    const p = await pose();
    if (!p) return null;
    const d = Math.hypot(tx - p.x, tz - p.z);
    if (detour && Math.hypot(p.x - detour.fx, p.z - detour.fz) >= 16) detour = null;
    if (detour) { await steerToward(detour.x, detour.z, holdMs); return d; }
    if (lastD !== null && d >= lastD - 0.3) stalls += 1; else stalls = 0;
    lastD = d;
    if (stalls >= 3 && d > 6) {
      const ang = side * 0.95; side = -side;
      const ux = (tx - p.x) / (d || 1), uz = (tz - p.z) / (d || 1);
      const c = Math.cos(ang), s = Math.sin(ang);
      detour = { x: p.x + (ux * c - uz * s) * 40, z: p.z + (ux * s + uz * c) * 40, fx: p.x, fz: p.z };
      stalls = 0; lastD = null;
      await steerToward(detour.x, detour.z, holdMs);
      return d;
    }
    await steerToward(tx, tz, holdMs);
    return d;
  };
};

// ---------- save staging ----------
const SAVES_DIR = `${SITE_DIR}data/saves`;
let saveFile = null;
async function findSave() {
  const files = (await readdir(SAVES_DIR)).filter((f) => f.endsWith(".json"));
  let best = null, bestT = 0;
  for (const f of files) {
    const s = await stat(`${SAVES_DIR}/${f}`);
    if (s.mtimeMs > bestT) { bestT = s.mtimeMs; best = `${SAVES_DIR}/${f}`; }
  }
  saveFile = best;
  return saveFile;
}
async function readGame() {
  const raw = JSON.parse(await readFile(saveFile, "utf8"));
  const gid = raw.activeGameId;
  return { raw, gid, game: raw.games[gid] };
}
async function stageSave(mut) {
  const { raw, gid } = await readGame();
  mut(raw.games[gid]);
  await writeFile(saveFile, JSON.stringify(raw));
  await sleep(400);
}

// ---------- the lesson card ----------
let maxCardH = 0;
const cardInfo = () => evaluate(page, `(() => {
  const c = document.querySelector('[data-testid="tutorial-card"]');
  if (!c) return null;
  const dock = document.querySelector('[data-testid="tutorial-card-float"]');
  const r = dock ? dock.getBoundingClientRect() : null;
  const chunk = document.querySelector('[data-testid="tutorial-chunk"]');
  return {
    act: c.getAttribute('data-tutorial-act'), lesson: c.getAttribute('data-tutorial-lesson'),
    step: c.getAttribute('data-tutorial-step'), page: Number(c.getAttribute('data-page')), pages: Number(c.getAttribute('data-pages')),
    chunk: chunk ? chunk.textContent.trim() : null,
    hasContinue: !!document.querySelector('[data-testid="tutorial-continue"]'),
    hasYourMove: !!document.querySelector('[data-testid="tutorial-your-move"]'),
    complete: !!document.querySelector('[data-testid="tutorial-close"]'),
    cardH: r ? Math.round(r.height) : null,
  };
})()`);
const words = (s) => (s || "").trim().split(/\s+/).filter(Boolean).length;
/** Page the current step's speech by its own Continue. With
 *  action:true the step is an event step and paging must END on its
 *  action page; otherwise paging must END by leaving the step (a
 *  read confirming, a finish completing). Every rendered chunk is
 *  measured against the 40-word cap and the card's height tracked. */
async function pageStep(expectedStep, { action = false } = {}) {
  let maxW = 0, pages = 0;
  for (let i = 0; i < 16; i++) {
    const info = await cardInfo();
    if (!info) return fail(`the lesson card vanished while paging ${expectedStep}`);
    if (info.cardH) maxCardH = Math.max(maxCardH, info.cardH);
    if (info.complete) return pass(`the act completed while paging ${expectedStep}`, { maxW });
    if (info.step !== expectedStep) return pass(`paged through ${expectedStep} (${pages} pages) → ${info.lesson}/${info.step}`, { maxW });
    if (info.chunk) {
      const w = words(info.chunk);
      maxW = Math.max(maxW, w);
      if (w > 40) return fail(`a chunk breaks the 40-word cap (${w}): ${info.chunk.slice(0, 90)}`);
    }
    if (info.hasYourMove) {
      if (!action) return fail(`${expectedStep} unexpectedly stands as an action step`);
      return pass(`${expectedStep}: action page after ${pages} speech pages, max chunk ${maxW} words`, { maxW, actionPage: true });
    }
    if (!info.hasContinue) { await sleep(700); continue; }
    const btn = await byTestId("tutorial-continue");
    if (!btn) return fail(`Continue vanished mid-paging on ${expectedStep}`);
    pages += 1;
    await tap(page, btn.x, btn.y);
    await sleep(700);
  }
  return fail(`paging ${expectedStep} never settled`);
}
/** On an event step's action page: the do-it-to-advance law — no
 *  Continue stands, and waiting changes nothing. */
async function assertActionPage(stepId) {
  const info = await cardInfo();
  if (!info || info.step !== stepId) return fail(`the card does not stand on ${stepId}: ${JSON.stringify(info)}`);
  if (!info.hasYourMove) return fail(`${stepId} shows no Your-move panel`);
  if (info.hasContinue) return fail(`${stepId} offers a Continue on its action page — doing must be the only way through`);
  await sleep(1600);
  const after = await cardInfo();
  if (!after || after.step !== stepId) return fail(`${stepId} advanced on its own while nobody acted`);
  return pass(`${stepId}: no Continue on the action page; the step stands until the real act`);
}
const foldCard = async () => {
  if (await hasTestId("tutorial-card")) {
    await tapTestId("tutorial-fold-close");
    await sleep(700);
  }
  return hasTestId("lesson-card-chip");
};
const openCard = async () => {
  if (await hasTestId("lesson-card-chip")) {
    await tapTestId("lesson-card-chip");
    await sleep(800);
  }
  return hasTestId("tutorial-card");
};
const waitStep = async (lessonId, stepId, ms = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const i = await cardInfo().catch(() => null);
    if (i && i.lesson === lessonId && i.step === stepId) return i;
    await sleep(900);
  }
  return null;
};

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await sleep(1000);
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[vasklesson] ${BIND}:443 is held by another process — aborting`); process.exit(3); }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[vasklesson] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[vasklesson] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, BIND);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[vasklesson] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[vasklesson] shell /api/health: ${JSON.stringify(shellHealth).slice(0, 200)} · tree HEAD ${HEAD}`);
if (!shellHealth || shellHealth.serverBuild !== HEAD) {
  console.error(`[vasklesson] HEALTH MISMATCH — serverBuild=${shellHealth?.serverBuild} HEAD=${HEAD}; refusing to grade a stale build`);
  process.exit(4);
}

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- Journey 0 — found ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "Lesson" + String(Date.now()).slice(-6);
let acePilotId = "";
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!LessonPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 3; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts();
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await tap(page, pick.x, pick.y);
      await sleep(2800);
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Lesson Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    t = await bodyText();
    if (/Settle on the surveyed ground|Found my colony here/i.test(t)) {
      const settle = await findBtn(/Settle on the surveyed ground/i) || await findBtn(/Found my colony here/i);
      if (settle) { await tap(page, settle.x, settle.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await findSave();
  if (!saveFile) return fail("no save file appeared for the new account");
  return pass(`account ${ACCOUNT} founded; health serverBuild=${shellHealth.serverBuild} == HEAD`);
});

await step("0.2", "reach the shell; stage stores + DS 1 + a known ace pilot", async () => {
  await evaluate(page, `(() => { try { localStorage.setItem("unbound-door-first-load", "1"); localStorage.setItem("unbound-door-prologue-seen", "1"); } catch {} return true; })()`).catch(() => {});
  await reachCradle();
  const { game } = await readGame();
  const leaders = (game.leaders ?? []).map((l) => l.id);
  if (leaders.length < 2) return fail(`the founded roster holds ${leaders.length} leaders — too thin for the crew lesson`);
  acePilotId = leaders[leaders.length - 1];
  await stageSave((g) => {
    g.resources.warplate = 24;
    g.resources.plasma = 10;
    g.resources.mechkit = 2;
    g.resources.battery = 12;
    g.defenseSystemsLevel = 1;
    g.pilotSkills = { ...(g.pilotSkills ?? {}), [acePilotId]: { xp: 5000 } };
  });
  return pass(`staged stores + DS 1; ace pilot = ${acePilotId}`);
});

// ---------- Journey 1 — enter the school, start the act ----------
await step("1.0", "Learn lists the Loadout Run; starting it stands the card on its first step", async () => {
  await dismissOverlays();
  if (!(await tapTestId("learn-door"))) return fail("no learn-door in the shell chrome");
  const home = await waitTestId("learn-home", 20000);
  if (!home) return fail("the Learn home never stood");
  const actCard = await byTestId("learn-act-loadout");
  if (!actCard) return fail("no learn-act-loadout in the school list");
  if (!/Loadout/i.test(actCard.text)) return fail(`the act card reads wrong: ${actCard.text.slice(0, 80)}`);
  await screenshot(page, `${SHOTS}/00-learn.png`);
  if (!(await tapTestId("learn-start-loadout"))) return fail("no learn-start-loadout button");
  await sleep(1500);
  const info = await cardInfo();
  if (!info || info.act !== "loadout") return fail(`the card does not stand on the loadout act: ${JSON.stringify(info)}`);
  if (info.lesson !== "build-the-pack" || info.step !== "why-packs") return fail(`the run opens on ${info.lesson}/${info.step}, expected build-the-pack/why-packs`);
  await screenshot(page, `${SHOTS}/01-card-first.png`);
  return pass("act listed with its purpose; the card opens on build-the-pack/why-packs");
});

await step("1.1", "the two reads page in capped chunks (purpose first, then the step)", async () => {
  const a = await pageStep("why-packs");
  if (a.status === "FAIL") return a;
  const b = await pageStep("the-ledger");
  if (b.status === "FAIL") return b;
  const info = await cardInfo();
  if (!info || info.step !== "build-extractor") return fail(`after the reads the card stands on ${info?.step}, expected build-extractor`);
  return pass(`reads paged clean (max chunk ${Math.max(a.value?.maxW ?? 0, b.value?.maxW ?? 0)} words); the build step stands`);
});

// ---------- Journey 2 — build the pack ----------
await step("2.1", "build-extractor is a DO step: no Continue, and waiting does not move it", async () => {
  const p = await pageStep("build-extractor", { action: true });
  if (p.status === "FAIL") return p;
  return assertActionPage("build-extractor");
});

await step("2.2", "at the Armory the extractor card carries his light; both packs build", async () => {
  if (!(await tapTestId("nav-armory"))) return fail("no nav-armory door");
  const card = await waitTestId("packbench-card-extractor", 30000);
  if (!card) return fail("the extractor pack card never stood on the bench");
  const lit = await attrOf("packbench-card-extractor", "data-tut-lit");
  if (lit !== "yes") return fail(`the bench card is not lit for the build step (data-tut-lit=${lit})`);
  if (!(await foldCard())) return fail("the lesson card would not fold away to work");
  if (!(await tapTestId("packbench-build-extractor"))) return fail("no extractor build button");
  const r1 = await waitTestId("packbench-receipt", 20000);
  if (!r1 || !/Extractor/i.test(r1.text)) return fail(`no extractor receipt: ${r1?.text?.slice(0, 80)}`);
  if (!(await tapTestId("packbench-build-chaingun"))) return fail("no chaingun build button");
  await sleep(2500);
  const { game } = await readGame();
  const building = (game.turretPacks?.building ?? []).map((j) => j.kind).sort().join(",");
  if (building !== "chaingun,extractor") return fail(`the save builds ${building}, expected chaingun,extractor`);
  await screenshot(page, `${SHOTS}/02-bench-building.png`);
  return pass("bench card lit (data-tut-lit=yes); extractor + chaingun both building in the save");
});

await step("2.3", "the clocks land (staged); the bench's own read completes the step — no reload, run unbroken", async () => {
  await stageSave((g) => { for (const j of g.turretPacks?.building ?? []) j.readyAt = 1; });
  // the shell polls state every 4s: wait for the bench card itself
  // to read the landed pack — the same read the lesson listens to.
  const t0 = Date.now();
  let held = null;
  while (Date.now() - t0 < 60000) {
    const c = await byTestId("packbench-card-extractor").catch(() => null);
    if (c && /held: 1/i.test(c.text)) { held = c; break; }
    await sleep(1500);
  }
  if (!held) return fail("the bench never read the landed extractor pack within 60s");
  if (!(await openCard())) return fail("the lesson chip would not reopen the card");
  const info = await waitStep("build-the-pack", "turret-packs-too", 20000);
  if (!info) return fail("the build step did not complete when the pack landed in inventory");
  await screenshot(page, `${SHOTS}/03-pack-landed.png`);
  return pass("extractor ×1 held on the bench's read; the step completed on the landing alone");
});

await step("2.4", "the turret read pages; the crew lesson opens", async () => {
  const p = await pageStep("turret-packs-too");
  if (p.status === "FAIL") return p;
  const info = await cardInfo();
  if (!info || info.lesson !== "seat-the-crew" || info.step !== "four-seats") return fail(`the card stands on ${info?.lesson}/${info?.step}, expected seat-the-crew/four-seats`);
  return pass("build-the-pack lesson complete; seat-the-crew opens");
});

// ---------- Journey 3 — seat the crew ----------
let pilotPickId = "";
let engineerPickId = "";
const candidateIds = (seat) => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="vehicle-fit-ship"]');
  return [...root.querySelectorAll('[data-testid^="crew-candidate-${seat}-"]')].map(el => el.getAttribute('data-testid').replace('crew-candidate-${seat}-', ''));
})()`);
await step("3.1", "the crew reads page; seat-and-save stands as a DO step", async () => {
  const a = await pageStep("four-seats");
  if (a.status === "FAIL") return a;
  const b = await pageStep("best-fit-first");
  if (b.status === "FAIL") return b;
  const p = await pageStep("seat-and-save", { action: true });
  if (p.status === "FAIL") return p;
  return assertActionPage("seat-and-save");
});

await step("3.2", "the crew panel carries his light on the Loadout desk", async () => {
  if (!(await tapTestId("nav-loadout"))) return fail("no nav-loadout door");
  await dismissOverlays();
  let panel = await waitInShip("crew-seats", 8000).catch(() => null);
  if (!panel) {
    for (let i = 0; i < 3 && !panel; i++) {
      if (await tapInShip("vehicle-tab-crew")) panel = await waitInShip("crew-seats", 8000).catch(() => null);
    }
  }
  if (!panel) return fail("the crew panel never stood on the desk");
  const lit = await attrOf("crew-seats", "data-tut-lit", true);
  if (lit !== "yes") return fail(`the crew panel is not lit for the crew step (data-tut-lit=${lit})`);
  await screenshot(page, `${SHOTS}/04-crew-lit.png`);
  return pass("crew panel lit (data-tut-lit=yes) inside the ship's desk card");
});

await step("3.3", "a PILOT-ONLY save does NOT satisfy the step (pilot AND engineer is the law)", async () => {
  if (!(await foldCard())) return fail("the card would not fold for the desk work");
  if (!(await tapInShip("crew-seat-pilot"))) return fail("pilot seat card would not tap");
  await sleep(800);
  const order = await candidateIds("pilot");
  if (!order.length) return fail("no pilot candidates stood");
  pilotPickId = order[0];
  if (!(await tapInShip(`crew-candidate-pilot-${pilotPickId}`))) return fail("the pilot pick would not tap");
  await sleep(500);
  if (!(await tapInShip("crew-save"))) return fail("SAVE would not tap");
  const banner = await waitInShip("vehicle-fit-result", 20000);
  if (!banner || !/saved/i.test(banner.text)) return fail(`no saved receipt: ${banner?.text?.slice(0, 80)}`);
  await sleep(1200);
  const { game } = await readGame();
  if (game.vehicleFits?.ship?.pilotId !== pilotPickId) return fail("the save did not write the pilot");
  if (game.vehicleFits?.ship?.engineerId) return fail("an engineer stands saved who was never seated in this leg");
  if (!(await openCard())) return fail("the chip would not reopen");
  const info = await cardInfo();
  if (!info || info.step !== "seat-and-save") return fail(`the pilot-only save MOVED the step to ${info?.step} — the step must wait for both seats`);
  return pass(`pilot-only save written (pilot=${pilotPickId}) and the step honestly still stands`);
});

await step("3.4", "seat the Engineer too, Save — the step completes on the real save", async () => {
  if (!(await foldCard())) return fail("the card would not fold");
  // The second save's honesty depends on the panel standing on the
  // refreshed state (the saved pilot IN the picture, no NOT SAVED) —
  // wait for the state poll to settle it before touching Engineer.
  const t0 = Date.now();
  let settled = false;
  while (Date.now() - t0 < 30000) {
    const txt = await evaluate(page, `(() => { const root = document.querySelector('[data-testid="vehicle-fit-ship"]'); const btn = root ? root.querySelector('[data-testid="crew-seat-pilot"]') : null; return btn && btn.parentElement ? btn.parentElement.textContent : null; })()`).catch(() => null);
    if (txt && !/EMPTY/i.test(txt) && !/Not saved/i.test(txt)) { settled = true; break; }
    await sleep(1200);
  }
  if (!settled) return fail("the panel never settled on the saved pilot — a second save here could fold over stale state");
  if (!(await tapInShip("crew-seat-engineer"))) return fail("engineer seat card would not tap");
  await sleep(800);
  let order = await candidateIds("engineer");
  engineerPickId = order.find((id) => id !== pilotPickId) ?? "";
  if (!engineerPickId && (await tapInShip("crew-page-next"))) {
    await sleep(700);
    order = await candidateIds("engineer");
    engineerPickId = order.find((id) => id !== pilotPickId) ?? "";
  }
  if (!engineerPickId) return fail("no engineer candidate other than the seated pilot stood");
  if (!(await tapInShip(`crew-candidate-engineer-${engineerPickId}`))) return fail("the engineer pick would not tap");
  await sleep(500);
  if (!(await tapInShip("crew-save"))) return fail("SAVE would not tap");
  await sleep(1500);
  const { game } = await readGame();
  const ship = game.vehicleFits?.ship ?? {};
  if (ship.pilotId !== pilotPickId || ship.engineerId !== engineerPickId) return fail(`the save reads pilot=${ship.pilotId} engineer=${ship.engineerId}`);
  if (!(await openCard())) return fail("the chip would not reopen");
  const info = await waitStep("the-container", "a-box", 20000);
  if (!info) return fail("the crew step did not complete on the pilot+engineer save");
  await screenshot(page, `${SHOTS}/05-crew-saved.png`);
  return pass(`pilot=${pilotPickId} + engineer=${engineerPickId} saved through the standing verbs; the container lesson opens`);
});

// ---------- Journey 4 — the container ----------
await step("4.1", "the container read pages; load-extractor stands as a DO step; the container is lit", async () => {
  const a = await pageStep("a-box");
  if (a.status === "FAIL") return a;
  const p = await pageStep("load-extractor", { action: true });
  if (p.status === "FAIL") return p;
  const chk = await assertActionPage("load-extractor");
  if (chk.status === "FAIL") return chk;
  let box = await waitInShip("rack-container", 8000).catch(() => null);
  if (!box) {
    for (let i = 0; i < 3 && !box; i++) {
      if (await tapInShip("vehicle-tab-rack")) box = await waitInShip("rack-container", 8000).catch(() => null);
    }
  }
  if (!box) return fail("the container never stood on the desk");
  const lit = await attrOf("rack-container", "data-tut-lit", true);
  if (lit !== "yes") return fail(`the container is not lit for the load step (data-tut-lit=${lit})`);
  const cap = await byTestIdInShip("rack-capacity");
  if (!cap || !/0 \/ 16/.test(cap.text)) return fail(`capacity does not read 0 / 16 before loading: ${cap?.text}`);
  await screenshot(page, `${SHOTS}/06-container-lit.png`);
  return pass("container lit (data-tut-lit=yes); capacity reads 0 / 16 — the line the lesson reads aloud");
});

await step("4.2", "a WRONG load (a mechanics kit) does NOT satisfy the extractor step", async () => {
  if (!(await foldCard())) return fail("the card would not fold");
  if (!(await tapInShip("rack-tile-resource-mechkit"))) return fail("mechkit tile would not tap");
  await sleep(1200);
  const cap = await byTestIdInShip("rack-capacity");
  if (!cap || !/1 \/ 16/.test(cap.text)) return fail(`the kit did not load (capacity ${cap?.text})`);
  if (!(await openCard())) return fail("the chip would not reopen");
  const info = await cardInfo();
  if (!info || info.step !== "load-extractor") return fail(`loading a kit MOVED the step to ${info?.step} — it must wait for the extractor`);
  return pass("kit aboard (1 / 16) and the step honestly still stands on load-extractor");
});

await step("4.3", "load the extractor (and the chaingun for the site) — the step completes; unload + reload prove the box both ways", async () => {
  if (!(await foldCard())) return fail("the card would not fold");
  if (!(await tapInShip("rack-tile-pack-extractor"))) return fail("extractor tile would not tap");
  await sleep(900);
  if (!(await tapInShip("rack-tile-pack-chaingun"))) return fail("chaingun tile would not tap");
  await sleep(900);
  const cap = await byTestIdInShip("rack-capacity");
  if (!cap || !/3 \/ 16/.test(cap.text)) return fail(`capacity does not read 3 / 16 (kit + extractor + chaingun): ${cap?.text}`);
  if (!(await openCard())) return fail("the chip would not reopen");
  const info = await waitStep("the-container", "turrets-ride-too", 20000);
  if (!info) return fail("the load step did not complete when the extractor went aboard");
  const r = await pageStep("turrets-ride-too");
  if (r.status === "FAIL") return r;
  const p = await pageStep("unload-one", { action: true });
  if (p.status === "FAIL") return p;
  if (!(await foldCard())) return fail("the card would not fold for the unload");
  if (!(await tapInShip("rack-slot-pack-extractor"))) return fail("the extractor slot would not tap to unload");
  await sleep(1000);
  const cap2 = await byTestIdInShip("rack-capacity");
  if (!cap2 || !/2 \/ 16/.test(cap2.text)) return fail(`capacity does not read 2 / 16 after the unload: ${cap2?.text}`);
  if (!(await openCard())) return fail("the chip would not reopen");
  const info2 = await waitStep("the-container", "load-her-back", 20000);
  if (!info2) return fail("the unload step did not complete on the slot tap");
  const p2 = await pageStep("load-her-back", { action: true });
  if (p2.status === "FAIL") return p2;
  if (!(await foldCard())) return fail("the card would not fold for the reload");
  if (!(await tapInShip("rack-tile-pack-extractor"))) return fail("extractor tile gone for the reload");
  await sleep(1000);
  const cap3 = await byTestIdInShip("rack-capacity");
  if (!cap3 || !/3 \/ 16/.test(cap3.text)) return fail(`capacity not back to 3 / 16: ${cap3?.text}`);
  if (!(await openCard())) return fail("the chip would not reopen");
  const info3 = await waitStep("the-road-out", "the-circuit", 20000);
  if (!info3) return fail("the reload step did not complete when the extractor went back aboard");
  await screenshot(page, `${SHOTS}/07-container-loaded.png`);
  return pass("extractor + chaingun + kit aboard (3 / 16); unload → 2 / 16 → reload → 3 / 16, each step completing on its own act");
});

// ---------- Journey 5 — the road out ----------
await step("5.1", "the Circuit read pages; walk-in stands as a DO step; the site door is lit", async () => {
  const a = await pageStep("the-circuit");
  if (a.status === "FAIL") return a;
  const p = await pageStep("walk-in", { action: true });
  if (p.status === "FAIL") return p;
  const chk = await assertActionPage("walk-in");
  if (chk.status === "FAIL") return chk;
  if (!(await tapTestId("nav-circuit"))) {
    const world = await findBtn("World", true).catch(() => null);
    if (world) { await tap(page, world.x, world.y); await sleep(1500); }
    if (!(await tapTestId("nav-circuit"))) return fail("no nav-circuit door");
  }
  await sleep(3000);
  await dismissCard();
  const labels = await evaluate(page, `[...document.querySelectorAll('g.circuit-node')].map(n => n.getAttribute('aria-label') || '')`);
  for (const label of labels) {
    const pt = await evaluate(page, `(() => {
      const g = [...document.querySelectorAll('g.circuit-node')].find(n => (n.getAttribute('aria-label') || '') === ${JSON.stringify(label)});
      if (!g) return null;
      const r = g.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!pt) continue;
    await tap(page, pt.x, pt.y);
    const door = await waitTestId("site-enter-door", 6000);
    if (door) {
      const lit = await attrOf("site-enter-door", "data-tut-lit");
      if (lit !== "yes") return fail(`the site door is not lit for the road step (data-tut-lit=${lit})`);
      await screenshot(page, `${SHOTS}/08-circuit-door.png`);
      return pass(`node "${label}" — its Walk-this-site door stands lit (data-tut-lit=yes)`);
    }
    await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.textContent.trim() === '✕' || /close/i.test(x.getAttribute('aria-label') || ''))); if (b) b.click(); return true; })()`).catch(() => {});
    await sleep(800);
  }
  return fail(`no site node carried the door (tried ${labels.length} nodes)`);
});

await step("5.2", "through the door: the ground stands and the step completes on standing there", async () => {
  if (!(await foldCard())) return fail("the card would not fold for the door");
  await dismissOverlays();
  if (await hasTestId("adjutant-appointment")) { await tapTestId("adjutant-appoint-later-x"); await sleep(500); }
  if (!(await tapTestId("site-enter-door"))) return fail("the door would not tap");
  let pg = await waitTestId("site-ground-page", 30000);
  if (!pg) {
    await dismissOverlays();
    if (!(await tapTestId("site-enter-door"))) return fail("site-ground-page never stood and the door is gone");
    pg = await waitTestId("site-ground-page", 30000);
    if (!pg) return fail("site-ground-page never stood");
  }
  const entering = await waitTestId("site-deposit-list", 45000);
  if (!entering) return fail("the bench never read the deposits");
  const d = await doorDist();
  if (d === null || d > 4) return fail(`spawn not at the pickup point: doorDist=${d}`);
  if (!(await openCard())) return fail("the chip would not reopen over the ground");
  const info = await waitStep("plant-it", "find-a-deposit", 20000);
  if (!info) return fail("the road step did not complete when the player stood on the ground");
  await screenshot(page, `${SHOTS}/09-site-ground.png`);
  return pass(`spawned ${d.toFixed(1)} m from the door; the plant-it lesson opens on the real ground`);
});

// ---------- Journey 6 — plant it ----------
let zoneId = "";
let exDepositIdx = -1;
await step("6.1", "the deposit read pages; plant stands as a DO step; walk to the deposit — the offer is lit", async () => {
  const a = await pageStep("find-a-deposit");
  if (a.status === "FAIL") return a;
  const p = await pageStep("plant", { action: true });
  if (p.status === "FAIL") return p;
  const chk = await assertActionPage("plant");
  if (chk.status === "FAIL") return chk;
  if (!(await foldCard())) return fail("the card would not fold for the walk");
  await dismissOverlays();
  zoneId = (await readGame()).game.siteVisit?.zoneId ?? "";
  if (!zoneId) return fail("no open visit in the save");
  const rows = await evaluate(page, `[...document.querySelectorAll('[data-testid="site-deposit-list"] li')].map(li => li.textContent)`);
  const deps = rows.map((txt, idx) => {
    const m = /(-?\d+)\s*,\s*(-?\d+)\s*$/.exec(txt || "");
    return m ? { idx, x: Number(m[1]), z: Number(m[2]), txt } : null;
  }).filter(Boolean);
  if (!deps.length) return fail("no deposit rows on the bench");
  const door = await doorAt();
  deps.sort((a, b) => Math.hypot(a.x - door.x, a.z - door.z) - Math.hypot(b.x - door.x, b.z - door.z));
  const depPos = deps[0];
  const nav = makeNav();
  let d = Math.hypot(depPos.x - door.x, depPos.z - door.z);
  for (let i = 0; i < 60 && d > 5; i++) { d = await nav(depPos.x, depPos.z, 800); if (d === null) break; }
  if (d === null || d > 8) return fail(`the walk to the deposit stalled at ${d?.toFixed(1)} m`);
  const prompt = await waitTestId("ground-site-plant", 15000);
  if (!prompt || prompt.display === "none") return fail(`the plant offer never stood at the deposit (display=${prompt?.display})`);
  if (!(await openCard())) return fail("the chip would not reopen at the deposit");
  const lit = await attrOf("ground-site-plant", "data-tut-lit");
  if (lit !== "yes") return fail(`the plant offer is not lit for the plant step (data-tut-lit=${lit})`);
  await screenshot(page, `${SHOTS}/10-plant-offer.png`);
  return pass(`walked to the deposit (${d.toFixed(1)} m out); the plant offer stands lit (data-tut-lit=yes)`);
});

await step("6.2", "PLANT FROM THE PACK: the machine stands, the pack is spent, the step completes", async () => {
  if (!(await foldCard())) return fail("the card would not fold for the plant");
  const prompt = await byTestId("ground-site-plant");
  if (!prompt || prompt.display === "none") return fail("the plant offer is gone");
  await tap(page, prompt.x, prompt.y);
  const card = await waitTestId("site-extractor-list", 20000);
  if (!card) return fail("no extractor card on the bench after the plant tap");
  await sleep(2000);
  const { game } = await readGame();
  const exs = game.siteWorks?.[zoneId]?.extractors ?? [];
  if (exs.length !== 1) return fail(`the save holds ${exs.length} extractors after planting`);
  exDepositIdx = exs[0].depositIdx;
  if ((game.turretPacks?.packs?.extractor ?? 0) !== 0) return fail("the extractor pack was NOT spent — it still sits in inventory");
  const rack = game.vehicleFits?.ship?.rack ?? [];
  if (rack.some((e) => e.type === "pack" && e.id === "extractor")) return fail("the extractor pack still rides the rack after planting");
  if (!(await openCard())) return fail("the chip would not reopen");
  const info = await waitStep("plant-it", "guns-beside-her", 20000);
  if (!info) return fail("the plant step did not complete on the verb's ok");
  await screenshot(page, `${SHOTS}/11-planted.png`);
  return pass(`extractor ${exs[0].id} stands at deposit ${exDepositIdx}; pack spent from inventory AND rack; the closing step stands`);
});

await step("6.3", "the closing words are TRUE: field the chaingun beside her through the Build panel", async () => {
  if (!(await foldCard())) return fail("the card would not fold for the build");
  await dismissOverlays();
  const door = await doorAt();
  if (door) {
    const nav = makeNav();
    let d = await doorDist();
    for (let i = 0; i < 60 && d !== null && d > 6; i++) { d = await nav(door.x, door.z, 800); if (d === null) break; }
  }
  await sleep(1000);
  const fieldedOf = async () => ((await readGame()).game.turretPacks?.fielded ?? []).filter((f) => (f.spotId || "").startsWith("section:"));
  if (!(await hasTestId("ground-build-window"))) {
    if (!(await hasTestId("ground-build-open"))) {
      if (!(await tapTestId("ground-controls-open"))) return fail("no controls gateway on the ground");
      await sleep(800);
    }
    if (!(await tapTestId("ground-build-open"))) return fail("no build door on the ground");
    const w = await waitTestId("ground-build-window", 15000);
    if (!w) return fail("the build panel never opened");
  }
  const spots = await waitTestId("ground-build-section-spots", 15000);
  if (!spots) return fail("the panel carries no section spots");
  const idx = [0, 1, 2, 3].find((i) => i !== exDepositIdx) ?? 0;
  if (!(await tapTestId(`ground-build-spot-section:${zoneId}:${idx}`))) return fail(`spot ${idx} not offered`);
  await sleep(600);
  const kindBtn = await byTestId("ground-build-kind-chaingun");
  if (kindBtn) await tap(page, kindBtn.x, kindBtn.y);
  await sleep(600);
  const deployBtn = await byTestId("ground-build-deploy");
  if (!deployBtn) return fail("no deploy button (Button Is Always There)");
  if (deployBtn.disabled) return fail("deploy button disabled");
  await tap(page, deployBtn.x, deployBtn.y);
  await sleep(2500);
  const f = await fieldedOf();
  if (f.length !== 1) return fail(`the save fields ${f.length} section guns, expected the one chaingun`);
  await screenshot(page, `${SHOTS}/12-site-standing.png`);
  return pass(`chaingun fielded at dig ${idx} beside the extractor — the taught choreography is the real one`);
});

// ---------- Journey 7 — finish ----------
await step("7.0", "the closing pages in capped chunks; Finish completes the act and the record keeps it", async () => {
  if (!(await openCard())) return fail("the chip would not reopen for the close");
  const p = await pageStep("guns-beside-her");
  if (p.status === "FAIL") return p;
  const info = await cardInfo();
  if (!info || !info.complete) return fail(`the act did not complete on Finish: ${JSON.stringify(info)}`);
  const raw = await evaluate(page, `localStorage.getItem("unbound-tutorial-progress")`);
  const prog = JSON.parse(raw || "{}");
  const rec = prog.acts?.loadout;
  if (!rec || rec.status !== "done") return fail(`the progress record reads ${JSON.stringify(rec)}, expected the loadout act done`);
  if ((rec.lessons ?? []).length !== 5) return fail(`the record holds ${(rec.lessons ?? []).length} lessons, expected all 5`);
  await screenshot(page, `${SHOTS}/13-act-complete.png`);
  return pass(`act complete on the card; progress record: loadout done, 5/5 lessons; shell card max height ${maxCardH}px of ${H} (${(maxCardH / H).toFixed(2)} of the viewport)`);
});

await step("8.0", "no page exceptions across the whole run", async () => {
  return exceptions.length === 0 ? pass("0 exceptions") : fail(`${exceptions.length} exceptions: ${exceptions.slice(0, 3).join(" | ")}`);
});

console.log("\n===== VASKAR — THE LOADOUT RUN =====");
for (const r of results) console.log(`${r.status.padEnd(12)} ${r.id.padEnd(5)} ${r.name}`);
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\nTOTAL: ${results.length - fails.length}/${results.length} pass · exceptions=${exceptions.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
