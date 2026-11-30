// TARGETED DRIVE — CREW SEATS + RACK CONTAINER + THE EXTRACTOR
// PACK JOURNEY (owner, Nov 12 2026). One window for the crew (all
// four seats at once, tap a seat, its ranked fits, one SAVE), the
// rack as a CONTAINER (tiles in, slots out, no scroll lists), and
// Hans's own run as the headline: build an extractor pack in the
// Armory → load it + two turret packs into the ship through the
// container → fly out to a site → plant the extractor from the
// pack and field the turrets beside it.
//
// The road: fresh account → founding → shell. Save staging follows
// the house pattern (the server reads the save per request): stores
// for the builds, line XP for two leaders (so the ranking has a
// KNOWN top fit), a chaingun inventory top-up for the capacity leg,
// and build-clock time travel (readyAt into the past — the builds,
// debits and landings all run for real; only the waiting is staged).
// Everything else is the game's own UI and verbs.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.93 bun flow-check/crew-seats-check.mjs
// Ports are this crew's own (FLOW_PORT 4793 · CDP 9793 · bind .93).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = `${SITE_DIR}flow-check/shots-crew-seats`;
const PORT = Number(process.env.FLOW_PORT || 4793);
const BIND = process.env.FLOW_BIND_IP || "127.0.0.93";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-crewseats";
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
/** Queries scoped inside the SHIP's fit body on the Loadout desk —
 *  the desk renders both machines, and their inner testids repeat. */
const byTestIdInShip = (id) => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="vehicle-fit-ship"]');
  const el = root ? root.querySelector('[data-testid="${id}"]') : null;
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled, display: el.style.display };
})()`);
const tapInShip = async (id) => {
  // The Adjutant's appointment card remounts over the desk and
  // covers the panel's lower half — fold it by its own ✕ first,
  // the player's way, or the tap lands on the card.
  if (await hasTestId("adjutant-appointment")) {
    await tapTestId("adjutant-appoint-later-x");
    await sleep(500);
  }
  // The fit body lives inside nested scrollers: scrollIntoView's
  // motion must SETTLE before the tap, or the tap lands where the
  // element was, not where it is. Locate (scrolls), wait, re-locate
  // (fresh rect), then tap.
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
/** The prologue film plays once per login and COVERS the shell —
 *  taps land on the film while it stands. Skip it the player's own
 *  way (its standing Skip control) whenever it is up. */
async function dismissPrologue() {
  for (let i = 0; i < 8; i++) {
    const skip = await byTestId("door-prologue-skip").catch(() => null);
    if (!skip) return true;
    await tap(page, skip.x, skip.y);
    await sleep(1200);
  }
  return !(await byTestId("door-prologue-skip").catch(() => null));
}
/** First Visit cards QUEUE and present late — one stood over the
 *  fit window's candidate area and ate the taps (the run-4 frame
 *  shows it plainly). Sweep them the player's way: the card's own
 *  ✕, or Next through to its end. Also clear the first-world
 *  feedback toast by its own Got it. */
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
/** The scrollable region wrapping a testid inside the ship's fit
 *  body — the no-scroll proof reads its two heights. */
const scrollMeasureInShip = (innerTestId) => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="vehicle-fit-ship"]');
  const inner = root ? root.querySelector('[data-testid="${innerTestId}"]') : null;
  if (!inner) return null;
  let el = inner.parentElement;
  while (el && el !== root) {
    const oy = getComputedStyle(el).overflowY;
    if (oy === 'auto' || oy === 'scroll') return { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
    el = el.parentElement;
  }
  return null;
})()`);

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
  if (held) { console.error(`[crewseats] ${BIND}:443 is held by another process — aborting`); process.exit(3); }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[crewseats] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[crewseats] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[crewseats] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[crewseats] shell /api/health: ${JSON.stringify(shellHealth).slice(0, 200)} · tree HEAD ${HEAD}`);
if (!shellHealth || shellHealth.serverBuild !== HEAD) {
  console.error(`[crewseats] HEALTH MISMATCH — serverBuild=${shellHealth?.serverBuild} HEAD=${HEAD}; refusing to grade a stale build`);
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
const ACCOUNT = "CrewSeat" + String(Date.now()).slice(-6);
let acePilotId = "";
let gunnerPickId = "";
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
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
      const { drag } = await import("./lib.mjs");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "CrewSeats Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    // The founding's last door (the world-wrap ground choice): the
    // surveyed ground stands offered — settle on it to reach the shell.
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

await step("0.2", "reach the shell; stage stores + a known ace pilot in the save", async () => {
  await evaluate(page, `(() => { try { localStorage.setItem("unbound-door-first-load", "1"); localStorage.setItem("unbound-door-prologue-seen", "1"); } catch {} return true; })()`).catch(() => {});
  await reachCradle();
  const { game } = await readGame();
  const leaders = (game.leaders ?? []).map((l) => l.id);
  if (leaders.length < 2) return fail(`the founded roster holds ${leaders.length} leaders — too thin to prove ranking`);
  acePilotId = leaders[leaders.length - 1];
  await stageSave((g) => {
    g.resources.warplate = 24;
    g.resources.plasma = 10;
    g.resources.mechkit = 2;
    g.resources.battery = 12;
    // Defense Systems 1 — the chaingun pack's unlock (the ladder's
    // own first rung); a fresh colony stands at 0 and the bench
    // honestly locks the kind there.
    g.defenseSystemsLevel = 1;
    // THE KNOWN TOP FIT: the last leader is the colony's ace pilot
    // (5000 pilot XP, everyone else at their founding lines) — the
    // pilot ranking MUST put him first, or the ranking is lying.
    g.pilotSkills = { ...(g.pilotSkills ?? {}), [acePilotId]: { xp: 5000 } };
  });
  await screenshot(page, `${SHOTS}/00-shell.png`);
  return pass(`staged warplate/plasma/mechkit; ace pilot = ${acePilotId} (5000 XP)`);
});

// ---------- Journey 1 — the Armory builds the packs ----------
await step("1.1", "Armory: the extractor pack card stands with its ledger", async () => {
  if (!(await tapTestId("nav-armory"))) return fail("no nav-armory door");
  const card = await waitTestId("packbench-card-extractor", 30000);
  if (!card) return fail("the extractor pack card never stood on the bench");
  if (!/NEED/.test(card.text) || !/120/.test(card.text)) return fail(`the ledger does not read NEED 120 supplies: ${card.text.slice(0, 120)}`);
  await screenshot(page, `${SHOTS}/01-armory-extractor.png`);
  return pass("card + NEED/HAVE/LEFT ledger stand (NEED 120 supplies · 3 warplate)");
});

await step("1.2", "build the extractor pack + a chaingun pack — receipts stand", async () => {
  if (!(await tapTestId("packbench-build-extractor"))) return fail("no extractor build button");
  const r1 = await waitTestId("packbench-receipt", 20000);
  if (!r1 || !/Extractor/i.test(r1.text)) return fail(`no extractor receipt: ${r1?.text?.slice(0, 80)}`);
  if (!(await tapTestId("packbench-build-chaingun"))) return fail("no chaingun build button");
  await sleep(2500);
  const { game } = await readGame();
  const building = game.turretPacks?.building ?? [];
  if (building.length !== 2) return fail(`the save shows ${building.length} packs building, expected 2`);
  const kinds = building.map((j) => j.kind).sort().join(",");
  if (kinds !== "chaingun,extractor") return fail(`building kinds read ${kinds}`);
  return pass("both builds debited + queued in the save (extractor, chaingun)");
});

await step("1.3", "time-travel the clocks; a second chaingun builds; all three packs land", async () => {
  // The bench gates on the CLIENT's slot view: a reload first (the
  // state load runs the engine's advance, resolving the landed
  // builds into the read) so the slots stand free for the next tap.
  await stageSave((g) => { for (const j of g.turretPacks?.building ?? []) j.readyAt = 1; });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(120000);
  await reachCradle();
  if (!(await tapTestId("nav-armory"))) return fail("no nav-armory door after the first reload");
  await waitTestId("packbench-card-extractor", 30000);
  if (!(await tapTestId("packbench-build-chaingun"))) return fail("chaingun build button gone");
  await sleep(2500);
  const mid = (await readGame()).game.turretPacks ?? {};
  if ((mid.building ?? []).length !== 1 || mid.building[0].kind !== "chaingun") return fail(`after the second chaingun order the save builds ${JSON.stringify((mid.building ?? []).map((j) => j.kind))}`);
  if ((mid.packs?.extractor ?? 0) !== 1 || (mid.packs?.chaingun ?? 0) !== 1) return fail(`landed packs wrong in the save: ${JSON.stringify(mid.packs)}`);
  await stageSave((g) => { for (const j of g.turretPacks?.building ?? []) j.readyAt = 1; });
  // A pack verb both resolves the landed chaingun INTO THE FILE and
  // starts another extractor build (a spare — it rides out the run
  // still building; the journey needs only the first).
  if (!(await tapTestId("packbench-build-extractor"))) return fail("extractor build button gone for the resolving tap");
  await sleep(2500);
  const done = (await readGame()).game.turretPacks ?? {};
  if ((done.packs?.chaingun ?? 0) !== 2) return fail(`chaingun packs in the save read ${done.packs?.chaingun}, expected 2 landed`);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(120000);
  await reachCradle();
  if (!(await tapTestId("nav-armory"))) return fail("no nav-armory door after reload");
  const card = await waitTestId("packbench-card-extractor", 30000);
  if (!card || !/held: 1/i.test(card.text)) return fail(`extractor held does not read 1: ${card?.text?.slice(0, 120)}`);
  const cg = await byTestId("packbench-card-chaingun");
  if (!cg || !/In stores: 2/i.test(cg.text)) return fail(`chaingun in stores does not read 2: ${cg?.text?.slice(0, 120)}`);
  await screenshot(page, `${SHOTS}/02-armory-landed.png`);
  return pass("extractor ×1 + chaingun ×2 held in inventory");
});

// ---------- Journey 2 — the crew window ----------
await step("2.1", "Loadout desk, ship, Crew: ALL FOUR seats at once, no scroll in the assignment area", async () => {
  await dismissOverlays();
  if (!(await tapTestId("nav-loadout"))) return fail("no nav-loadout door");
  await dismissOverlays();
  const panel = await waitInShip("crew-seats", 30000).catch(() => null);
  // the desk opens on the gun section — walk to the Crew tab first
  if (!panel) {
    if (!(await tapInShip("vehicle-tab-crew"))) return fail("no crew tab in the ship's fit window");
    const p2 = await waitInShip("crew-seats", 20000);
    if (!p2) return fail("the crew panel never stood");
  }
  for (const seat of ["pilot", "engineer", "gunner", "logistics"]) {
    const card = await byTestIdInShip(`crew-seat-${seat}`);
    if (!card) return fail(`seat card ${seat} missing`);
  }
  const m = await scrollMeasureInShip("crew-seats");
  if (!m) return fail("no scrollable ancestor found to measure (the proof needs one)");
  await screenshot(page, `${SHOTS}/03-crew-seats.png`);
  if (m.scrollHeight > m.clientHeight + 1) return fail(`the assignment area SCROLLS: scrollHeight ${m.scrollHeight} > clientHeight ${m.clientHeight}`);
  return pass(`four seat cards stand; assignment area fits: scrollHeight ${m.scrollHeight} ≤ clientHeight ${m.clientHeight} (390×844, desk card 540px)`);
});

await step("2.2", "tap Pilot: the ranked fits put the staged ace first", async () => {
  if (!(await tapInShip("crew-seat-pilot"))) return fail("pilot seat card would not tap");
  await sleep(800);
  const order = await evaluate(page, `(() => {
    const root = document.querySelector('[data-testid="vehicle-fit-ship"]');
    return [...root.querySelectorAll('[data-testid^="crew-candidate-pilot-"]')].map(el => el.getAttribute('data-testid').replace('crew-candidate-pilot-', ''));
  })()`);
  if (!order.length) return fail("no pilot candidates stood");
  if (order[0] !== acePilotId) return fail(`top pilot fit is ${order[0]}, expected the staged ace ${acePilotId} (5000 XP)`);
  const chip = await byTestIdInShip(`crew-candidate-pilot-${acePilotId}`);
  if (!chip || !/Level/i.test(chip.text)) return fail(`the ace's chip carries no level: ${chip?.text?.slice(0, 60)}`);
  await screenshot(page, `${SHOTS}/04-crew-pilot-fits.png`);
  return pass(`ranking: ${order.slice(0, 3).join(" > ")} — the ace (highest pilot line) stands first, level on his chip`);
});

/** A seat CARD's full text — the button's parent wears the NOT
 *  SAVED badge and the unseat ✕, outside the button itself. */
const seatCardText = (seat) => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="vehicle-fit-ship"]');
  const btn = root ? root.querySelector('[data-testid="crew-seat-${seat}"]') : null;
  return btn && btn.parentElement ? (btn.parentElement.textContent || '').trim().slice(0, 200) : null;
})()`);

await step("2.3", "seat the ace at Pilot — the pick is instant and wears NOT SAVED", async () => {
  await dismissOverlays();
  if (!(await tapInShip(`crew-candidate-pilot-${acePilotId}`))) return fail("the ace's chip would not tap");
  await sleep(600);
  const cardText = await seatCardText("pilot");
  if (!cardText || !/Not saved/i.test(cardText)) return fail(`the pilot card does not wear NOT SAVED: ${cardText?.slice(0, 100)}`);
  const save = await byTestIdInShip("crew-save");
  if (!save || save.disabled) return fail("the SAVE button is not standing enabled in the same window");
  return pass("ace sits in the pilot card at once, NOT SAVED marked, SAVE standing");
});

await step("2.4", "seat a Gunner, then MOVE the ace to Engineer — his old seat empties in the picture", async () => {
  await dismissOverlays();
  if (!(await tapInShip("crew-seat-gunner"))) return fail("gunner seat card would not tap");
  await sleep(700);
  const order = await evaluate(page, `(() => {
    const root = document.querySelector('[data-testid="vehicle-fit-ship"]');
    return [...root.querySelectorAll('[data-testid^="crew-candidate-gunner-"]')].map(el => el.getAttribute('data-testid').replace('crew-candidate-gunner-', ''));
  })()`);
  if (!order.length) return fail("no gunner candidates stood");
  gunnerPickId = order.find((id) => id !== acePilotId) ?? order[0];
  if (!(await tapInShip(`crew-candidate-gunner-${gunnerPickId}`))) return fail("the gunner pick would not tap");
  await sleep(500);
  if (!(await tapInShip("crew-seat-engineer"))) return fail("engineer seat card would not tap");
  await sleep(700);
  let aceChip = await byTestIdInShip(`crew-candidate-engineer-${acePilotId}`);
  if (!aceChip) {
    // the ranked list pages — he may stand on page 2 for this seat
    if (await tapInShip("crew-page-next")) { await sleep(700); aceChip = await byTestIdInShip(`crew-candidate-engineer-${acePilotId}`); }
  }
  if (!aceChip) return fail("the ace does not appear among the engineer fits");
  if (!/Seated:/i.test(aceChip.text)) return fail(`the ace's engineer chip does not say where he sits: ${aceChip.text.slice(0, 80)}`);
  if (!(await tapInShip(`crew-candidate-engineer-${acePilotId}`))) return fail("the ace's engineer chip would not tap");
  await sleep(600);
  const pilotCard = await byTestIdInShip("crew-seat-pilot");
  if (!pilotCard || !/EMPTY/i.test(pilotCard.text)) return fail(`the pilot seat does not stand EMPTY after the move: ${pilotCard?.text?.slice(0, 80)}`);
  const engCard = await byTestIdInShip("crew-seat-engineer");
  if (!engCard || /EMPTY/i.test(engCard.text)) return fail("the engineer card does not hold the ace after the move");
  await screenshot(page, `${SHOTS}/05-crew-move.png`);
  return pass(`gunner = ${gunnerPickId}; ace moved Pilot → Engineer; the pilot card stands EMPTY`);
});

await step("2.5", "SAVE in the same window — the fit record itself carries the new crew", async () => {
  if (!(await tapInShip("crew-save"))) return fail("SAVE would not tap");
  const banner = await waitInShip("vehicle-fit-result", 20000);
  if (!banner || !/saved/i.test(banner.text)) return fail(`no saved receipt: ${banner?.text?.slice(0, 80)}`);
  await sleep(1500);
  const { game } = await readGame();
  const ship = game.vehicleFits?.ship ?? {};
  if (ship.engineerId !== acePilotId) return fail(`the save's engineerId reads ${ship.engineerId}, expected the ace`);
  if (ship.gunnerId !== gunnerPickId) return fail(`the save's gunnerId reads ${ship.gunnerId}, expected ${gunnerPickId}`);
  if (ship.pilotId) return fail(`the save's pilotId reads ${ship.pilotId}, expected empty after the move`);
  return pass("server state: engineer=ace, gunner=pick, pilot empty — written through the standing seat verbs");
});

await step("2.6", "reload and reopen: the crew persisted through the game's own state", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(120000);
  await reachCradle();
  if (!(await tapTestId("nav-loadout"))) return fail("no nav-loadout door after reload");
  if (!(await tapInShip("vehicle-tab-crew"))) return fail("no crew tab after reload");
  const p = await waitInShip("crew-seats", 20000);
  if (!p) return fail("the crew panel never stood after reload");
  const eng = await byTestIdInShip("crew-seat-engineer");
  const pilot = await byTestIdInShip("crew-seat-pilot");
  if (!eng || /EMPTY/i.test(eng.text) || /Not saved/i.test(eng.text)) return fail(`engineer card wrong after reload: ${eng?.text?.slice(0, 80)}`);
  if (!pilot || !/EMPTY/i.test(pilot.text)) return fail(`pilot card should stand EMPTY after reload: ${pilot?.text?.slice(0, 80)}`);
  await screenshot(page, `${SHOTS}/06-crew-saved.png`);
  return pass("the reopened window reads the saved crew — no NOT SAVED marks, pilot empty, engineer seated");
});

// ---------- Journey 3 — the container ----------
await step("3.1", "Rack: the container stands — owned kinds as tiles, capacity plain, no scroll in the loading area", async () => {
  await dismissOverlays();
  if (!(await tapInShip("vehicle-tab-rack"))) return fail("no rack tab in the ship's fit window");
  const box = await waitInShip("rack-container", 20000);
  if (!box) return fail("the container never stood");
  const cap = await byTestIdInShip("rack-capacity");
  if (!cap || !/0 \/ 16/.test(cap.text)) return fail(`capacity does not read 0 / 16: ${cap?.text}`);
  for (const id of ["rack-tile-pack-extractor", "rack-tile-pack-chaingun", "rack-tile-resource-mechkit"]) {
    const tile = await byTestIdInShip(id);
    if (!tile) return fail(`inventory tile ${id} missing`);
  }
  const m = await scrollMeasureInShip("rack-container");
  if (!m) return fail("no scrollable ancestor to measure");
  await screenshot(page, `${SHOTS}/07-rack-container.png`);
  if (m.scrollHeight > m.clientHeight + 1) return fail(`the loading area SCROLLS: ${m.scrollHeight} > ${m.clientHeight}`);
  return pass(`tiles for extractor/chaingun/mechkit stand; capacity 0 / 16; loading area fits (${m.scrollHeight} ≤ ${m.clientHeight})`);
});

await step("3.2", "tap tiles to load: extractor + 2 turret packs + a kit fill the slots; tap a slot to unload", async () => {
  await dismissOverlays();
  if (!(await tapInShip("rack-tile-pack-extractor"))) return fail("extractor tile would not tap");
  await sleep(900);
  if (!(await tapInShip("rack-tile-pack-chaingun"))) return fail("chaingun tile would not tap (1)");
  await sleep(900);
  if (!(await tapInShip("rack-tile-pack-chaingun"))) return fail("chaingun tile would not tap (2)");
  await sleep(900);
  if (!(await tapInShip("rack-tile-resource-mechkit"))) return fail("mechkit tile would not tap");
  await sleep(900);
  const cap = await byTestIdInShip("rack-capacity");
  if (!cap || !/4 \/ 16/.test(cap.text)) return fail(`capacity does not read 4 / 16 after loading: ${cap?.text}`);
  const slot = await byTestIdInShip("rack-slot-pack-extractor");
  if (!slot) return fail("no filled extractor slot stands");
  await screenshot(page, `${SHOTS}/08-rack-loaded.png`);
  if (!(await tapInShip("rack-slot-pack-extractor"))) return fail("the extractor slot would not tap to unload");
  await sleep(900);
  const cap2 = await byTestIdInShip("rack-capacity");
  if (!cap2 || !/3 \/ 16/.test(cap2.text)) return fail(`capacity does not read 3 / 16 after the unload: ${cap2?.text}`);
  if (await byTestIdInShip("rack-slot-pack-extractor")) return fail("the extractor slot still stands after unloading");
  // load it back — the journey needs it aboard
  if (!(await tapInShip("rack-tile-pack-extractor"))) return fail("extractor tile gone for the reload");
  await sleep(900);
  const cap3 = await byTestIdInShip("rack-capacity");
  if (!cap3 || !/4 \/ 16/.test(cap3.text)) return fail(`capacity not back to 4 / 16: ${cap3?.text}`);
  return pass("4 aboard (extractor, chaingun ×2, mechkit) → slot tap unloads to 3 → tile tap loads back to 4");
});

await step("3.3", "fill her to the brim: the next load is refused in plain words", async () => {
  await stageSave((g) => {
    g.turretPacks = g.turretPacks ?? { packs: {}, building: [], fielded: [] };
    g.turretPacks.packs.chaingun = (g.turretPacks.packs.chaingun ?? 0) + 20;
  });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(120000);
  await reachCradle();
  if (!(await tapTestId("nav-loadout"))) return fail("no nav-loadout door after reload");
  if (!(await tapInShip("vehicle-tab-rack"))) return fail("no rack tab after reload");
  await waitInShip("rack-container", 20000);
  for (let i = 0; i < 12; i++) {
    if (!(await tapInShip("rack-tile-pack-chaingun"))) return fail(`chaingun tile vanished at fill tap ${i + 1}`);
    await sleep(700);
  }
  const cap = await byTestIdInShip("rack-capacity");
  if (!cap || !/16 \/ 16/.test(cap.text)) return fail(`capacity does not read 16 / 16 at the brim: ${cap?.text}`);
  if (!(await tapInShip("rack-tile-pack-chaingun"))) return fail("chaingun tile gone for the refusal tap");
  const banner = await waitInShip("vehicle-fit-result", 15000);
  if (!banner || !/rack is full/i.test(banner.text)) return fail(`the refusal is not plain: ${banner?.text?.slice(0, 100)}`);
  await screenshot(page, `${SHOTS}/09-rack-full.png`);
  // back down to the journey load: 12 chaingun come off, one tap each
  for (let i = 0; i < 12; i++) {
    if (!(await tapInShip("rack-slot-pack-chaingun"))) return fail(`chaingun slot vanished at unload tap ${i + 1}`);
    await sleep(600);
  }
  const cap2 = await byTestIdInShip("rack-capacity");
  if (!cap2 || !/4 \/ 16/.test(cap2.text)) return fail(`capacity not back to the journey load 4 / 16: ${cap2?.text}`);
  return pass("16 / 16 refuses the next tile in plain words (\"The rack is full\"); unloaded back to the journey set");
});

// ---------- Journey 4 — fly out and set it all up ----------
let zoneId = "";
let exDepositIdx = -1;
await step("4.1", "the Circuit: a site node's sheet carries the Walk-this-site door", async () => {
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
    if (door) return pass(`node "${label}"`);
    await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.textContent.trim() === '✕' || /close/i.test(x.getAttribute('aria-label') || ''))); if (b) b.click(); return true; })()`).catch(() => {});
    await sleep(800);
  }
  return fail(`no site node carried the door (tried ${labels.length} nodes)`);
});

await step("4.2", "through the door: the ground stands, spawn at the pickup point", async () => {
  await dismissOverlays();
  if (await hasTestId("adjutant-appointment")) { await tapTestId("adjutant-appoint-later-x"); await sleep(500); }
  if (!(await tapTestId("site-enter-door"))) return fail("the door would not tap");
  let pg = await waitTestId("site-ground-page", 30000);
  if (!pg) {
    // a card may have eaten the first tap — sweep and knock again
    await dismissOverlays();
    if (!(await tapTestId("site-enter-door"))) return fail("site-ground-page never stood and the door is gone");
    pg = await waitTestId("site-ground-page", 30000);
    if (!pg) return fail("site-ground-page never stood");
  }
  const entering = await waitTestId("site-deposit-list", 45000);
  if (!entering) return fail("the bench never read the deposits");
  const visit = (await readGame()).game.siteVisit;
  if (!visit?.zoneId) return fail("the save holds no open visit after entering");
  const d = await doorDist();
  if (d === null || d > 4) return fail(`spawn not at the pickup point: doorDist=${d}`);
  await screenshot(page, `${SHOTS}/10-site-ground.png`);
  return pass(`spawned ${d.toFixed(1)} m from the door — the ship's rack rides with the colony (extractor aboard)`);
});

await step("4.3", "walk to the nearest deposit and PLANT THE EXTRACTOR FROM THE PACK", async () => {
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
  await screenshot(page, `${SHOTS}/11-plant-offer.png`);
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
  return pass(`extractor ${exs[0].id} stands at deposit ${exDepositIdx}; the pack is spent from inventory AND off the rack`);
});

await step("4.4", "field the two turret packs beside it through the ground Build panel", async () => {
  await dismissOverlays();
  // The Build rail stands on the drive surface at the pickup point
  // (where the turret drive deployed from) — walk back to the door
  // out of the deposit bench first.
  const door = await doorAt();
  if (door) {
    const nav = makeNav();
    let d = await doorDist();
    for (let i = 0; i < 60 && d !== null && d > 6; i++) { d = await nav(door.x, door.z, 800); if (d === null) break; }
  }
  await sleep(1000);
  const fieldedOf = async () => ((await readGame()).game.turretPacks?.fielded ?? []).filter((f) => (f.spotId || "").startsWith("section:"));
  const deployViaPanel = async (spotId) => {
    if (!(await hasTestId("ground-build-window"))) {
      // The rail starts folded behind its Controls gateway — the
      // Build door exists only once the rail stands open.
      if (!(await hasTestId("ground-build-open"))) {
        if (!(await tapTestId("ground-controls-open"))) return "no controls gateway on the ground";
        await sleep(800);
      }
      if (!(await tapTestId("ground-build-open"))) return "no build door on the ground";
      const w = await waitTestId("ground-build-window", 15000);
      if (!w) return "the build panel never opened";
    }
    const spots = await waitTestId("ground-build-section-spots", 15000);
    if (!spots) return "the panel carries no section spots";
    if (!(await tapTestId(`ground-build-spot-${spotId}`))) return `spot ${spotId} not offered`;
    await sleep(600);
    const kindBtn = await byTestId("ground-build-kind-chaingun");
    if (kindBtn) await tap(page, kindBtn.x, kindBtn.y);
    await sleep(600);
    const deployBtn = await byTestId("ground-build-deploy");
    if (!deployBtn) return "no deploy button (Button Is Always There)";
    if (deployBtn.disabled) return "deploy button disabled";
    await tap(page, deployBtn.x, deployBtn.y);
    await sleep(2500);
    return null;
  };
  const spotsToUse = [0, 1, 2, 3].filter((i) => i !== exDepositIdx).slice(0, 2);
  for (const idx of spotsToUse) {
    const err = await deployViaPanel(`section:${zoneId}:${idx}`);
    if (err) return fail(`dig ${idx}: ${err}`);
  }
  const f = await fieldedOf();
  if (f.length !== 2) return fail(`the save fields ${f.length} section guns, expected 2`);
  await screenshot(page, `${SHOTS}/12-site-standing.png`);
  return pass(`two chainguns fielded at digs ${spotsToUse.join(" and ")} — extractor + turrets stand on the site together`);
});

await step("5.0", "no page exceptions across the whole run", async () => {
  return exceptions.length === 0 ? pass("0 exceptions") : fail(`${exceptions.length} exceptions: ${exceptions.slice(0, 3).join(" | ")}`);
});

console.log("\n===== CREW SEATS + CONTAINER + EXTRACTOR JOURNEY =====");
for (const r of results) console.log(`${r.status.padEnd(12)} ${r.id.padEnd(5)} ${r.name}`);
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\nTOTAL: ${results.length - fails.length}/${results.length} pass · exceptions=${exceptions.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
