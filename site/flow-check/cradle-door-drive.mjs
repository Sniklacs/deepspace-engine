// ============================================================================
// CRADLE DOOR DRIVE — THE SCENE IS ALWAYS PRIMARY (owner, Nov 14 2026,
// from his Galaxy A17 on the live build: the "Step onto the home ground"
// door stood as a wide CENTERED pill over the bottom middle of the Cradle
// scene picture — "Step on the ground is covering").
//
// The fix (this branch): the Cradle's door slot docks at the stage's
// BOTTOM-LEFT corner as a compact stack — stand line a slim left-aligned
// chip, Return pill compact, home-ground door a compact button — and the
// sceneGone fallback twin takes the same shape. CradleScene hotspot
// labels near the world's left/right edges anchor toward the point so
// the label stops running off the edge ("…at Hall").
//
// Phases (PHASE env):
//   before  — pristine tree: found → home ground → step away → the
//             slot stands with the avatar home; measure the door
//             (centred? wide?) and shoot it. THE DEFECT, on record.
//   after   — fixed tree: login → geometry legs (door docked left,
//             bottom-centre of the scene clear) at dial 1 → door tap
//             opens the home ground → step away → stand-line stack
//             legs → the bottom-area hotspots (formations / store /
//             depot) panned to centre and tapped WITH the door
//             standing → dial 0.5 legs + shot → dial 0.2 legs + shot →
//             hotspot label rects vs the world rect + a pan-right
//             shipyard shot (label whole, on stage).
//   foreign — pre-boot restage: the stand is rewritten to the home
//             beachhead exactly as a real step-away writes it → on
//             the Cradle the slot stacks line + Return pill, compact
//             at bottom-left, the floater's button absent → tap the
//             Return → the beachhead's ground stands → step away.
//
// Run: cd site && PHASE=before FLOW_BIND_IP=127.0.0.122 \
//   FLOW_CDP_PORT=9752 FLOW_PORT=4870 \
//   NO_PROXY=127.0.0.1,127.0.0.122,localhost \
//   bun flow-check/cradle-door-drive.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";

// The drive is loopback-only: strip proxies, keep NO_PROXY for the bind.
for (const k of ["http_proxy", "https_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "all_proxy"]) delete process.env[k];
process.env.NO_PROXY = ["127.0.0.1", "localhost", process.env.FLOW_BIND_IP || "127.0.0.122"].join(",");
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap: libTap, sleep } = await import("./lib.mjs");

const PHASE = process.env.PHASE || "after";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/cradle-door-2026-11-14";
const PORT = Number(process.env.FLOW_PORT || 4870);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-cradle-door";
const ACCOUNT = process.env.FLOW_ACCOUNT || "CradleDoor9";
const PW = "Door!Pass2026x";
const COLONY = "Door Cradle Nine";
const SAVE_PATH = `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  try { console.log(`[cradle-door] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`); } catch {}
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${OUT}/${PHASE}-${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right, covered, text: (el.textContent || '').trim().slice(0, 200) };
})()`);
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const clickTestId = (id) => evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) { b.click(); return true; } return false; })()`).catch(() => false);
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
})()`).catch(() => null);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[cradle-door] waitFor TIMEOUT: ${label}`);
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
async function readSave() {
  try {
    const saves = JSON.parse(await readFile(SAVE_PATH, "utf8"));
    return { saves, game: saves.games[saves.activeGameId] };
  } catch { return { saves: null, game: null }; }
}

// ---------- geometry instruments ----------
const stageRect = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="cradle-stage"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
})()`);
const hitAt = (x, y) => evaluate(page, `(() => {
  const el = document.elementFromPoint(${JSON.stringify(x)}, ${JSON.stringify(y)});
  if (!el) return "none";
  const tid = el.getAttribute && el.getAttribute('data-testid');
  const hot = el.closest && el.closest('[data-hotspot]');
  const door = el.closest && el.closest('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"], [data-testid="cradle-return-to-avatar"], [data-testid="cradle-stand-line"]');
  return (tid ? 'testid:' + tid : el.tagName.toLowerCase()) + (hot ? ' hotspot:' + hot.getAttribute('data-hotspot') : '') + (door ? ' IN-DOOR-SLOT' : '') + ' "' + (el.textContent || '').trim().slice(0, 30) + '"';
})()`);
const hotspotRects = () => evaluate(page, `(() => {
  const stage = document.querySelector('[data-testid="cradle-stage"]');
  const sr = stage ? stage.getBoundingClientRect() : null;
  const img = document.querySelector('[data-testid="cradle-scene"] img');
  const wr = img ? img.getBoundingClientRect() : null;
  return [...document.querySelectorAll('[data-hotspot]')].map((b) => {
    const r = b.getBoundingClientRect();
    return {
      id: b.getAttribute('data-hotspot'),
      left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height,
      inWorldX: wr ? (r.left >= wr.left - 1 && r.right <= wr.right + 1) : null,
      inStageX: sr ? (r.left >= sr.left - 1 && r.right <= sr.right + 1) : null,
      onScreen: sr ? (r.right > sr.left && r.left < sr.right && r.bottom > sr.top && r.top < sr.bottom) : null,
    };
  });
})()`);
const panKey = (key) => evaluate(page, `(() => {
  const box = document.querySelector('[data-testid="cradle-scene"] [role="application"]');
  if (!box) return false;
  box.focus();
  box.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true }));
  return true;
})()`);
async function centerHotspot(id) {
  for (let i = 0; i < 26; i++) {
    const hs = await hotspotRects();
    const h = hs.find((x) => x.id === id);
    const st = await stageRect();
    if (!h || !st) return null;
    const cx = (h.left + h.right) / 2, cy = (h.top + h.bottom) / 2;
    const dx = st.cx - cx, dy = st.cy - cy;
    if (Math.abs(dx) < 34 && Math.abs(dy) < 34) return h;
    const nx = Math.min(4, Math.max(1, Math.round(Math.abs(dx) / 72)));
    const ny = Math.min(4, Math.max(1, Math.round(Math.abs(dy) / 72)));
    if (Math.abs(dx) >= 34) { const k = dx > 0 ? "ArrowLeft" : "ArrowRight"; for (let j = 0; j < nx; j++) await panKey(k); }
    if (Math.abs(dy) >= 34) { const k = dy > 0 ? "ArrowUp" : "ArrowDown"; for (let j = 0; j < ny; j++) await panKey(k); }
    await sleep(320);
  }
  const hs = await hotspotRects();
  return hs.find((x) => x.id === id) || null;
}
const hotspotHit = (id) => evaluate(page, `(() => {
  const b = document.querySelector('[data-hotspot="${id}"]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const coveredBy = top === b || b.contains(top) ? null : (top.getAttribute && (top.getAttribute('data-testid') || top.getAttribute('data-hotspot')) || top.tagName);
  return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, coveredBy };
})()`);
const setDial = (v) => evaluate(page, `(() => {
  const k = 'dse.device.v1';
  let rec = {};
  try { rec = JSON.parse(localStorage.getItem(k) || '{}'); } catch {}
  rec.hudScale = ${v}; rec.hudText = ${v};
  localStorage.setItem(k, JSON.stringify(rec));
  return rec.hudScale;
})()`);
const setDevice = (patch) => evaluate(page, `(() => {
  const k = 'dse.device.v1';
  let rec = {};
  try { rec = JSON.parse(localStorage.getItem(k) || '{}'); } catch {}
  Object.assign(rec, ${JSON.stringify(patch)});
  localStorage.setItem(k, JSON.stringify(rec));
  return true;
})()`);
// Standing beats that paint over the stage — the first-world feedback
// banner ("Got it") and the adjutant's pop-up ("I'm good"). Dismiss
// both so geometry legs measure the slot, not the beat.
// Walk the first-visit walkthrough out the player's own road (Next →
// … → Done) so the slot underneath stands bare for measurement.
async function drainWalkthrough() {
  for (let i = 0; i < 18; i++) {
    const nx = await byTestId("walk-next").catch(() => null);
    if (nx) { if (!nx.covered) { await T(nx.x, nx.y); } else { await clickTestId("walk-next"); } await sleep(1100); continue; }
    const dn = await findBtn(/Done|Finish/i).catch(() => null);
    if (dn && !dn.disabled) { await T(dn.x, dn.y); await sleep(1100); continue; }
    break;
  }
}
async function dismissBeats() {
  for (let i = 0; i < 4; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await T(got.x, got.y); await sleep(900); continue; }
    const good = await findBtn("I'm good", true).catch(() => null);
    if (good) { await T(good.x, good.y); await sleep(900); continue; }
    const later = await findBtn("Later", true).catch(() => null);
    if (later) { await T(later.x, later.y); await sleep(900); continue; }
    const notNow = await findBtn("Not now", true).catch(() => null);
    if (notNow) { await T(notNow.x, notNow.y); await sleep(900); continue; }
    break;
  }
}

// ---------- boot (house pattern; stamp assertion before any leg) ----------
await mkdir(OUT, { recursive: true });
if (PHASE === "before" && process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[cradle-door] building the current tree (bun x vite build, draconians world env)…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV, VITE_BUILD_SHA: execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim() } });
}

// FOREIGN phase: restage the stand to the home beachhead while no
// server is alive to race it (door-check-4's pattern — the record is
// exactly recordStand's shape).
if (PHASE === "foreign") {
  const { saves, game } = await readSave();
  const bh = (game?.beachheads ?? [])[0] ?? null;
  if (!bh) { console.error("[cradle-door] FATAL: no beachhead in the save to stage"); process.exit(2); }
  const nowMs = Date.now();
  game.presence = game.presence ?? {};
  game.presence.stand = { groundId: bh.id, groundLabel: bh.name, x: 10, z: 10, yaw: 0 };
  game.presence.standAt = nowMs - 688 * 60_000;
  game.presence.lastSeenAt = nowMs;
  game.presence.leftAt = null;
  await writeFile(SAVE_PATH, JSON.stringify(saves));
  console.log(`[cradle-door] pre-boot restage: stand -> ${bh.id} "${bh.name}"`);
}

const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error(`[cradle-door] dist server never came up`); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error(`[cradle-door] TLS front never came up`); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[cradle-door] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
{
  const myHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  if (!shellHealth || shellHealth.serverBuild !== myHead) {
    console.error(`[cradle-door] FATAL: the server on ${LOCAL_BASE} is not this tree (health serverBuild=${shellHealth?.serverBuild ?? "?"} vs HEAD ${myHead})`);
    serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2);
  }
  console.log(`[cradle-door] stamp verified: the answering server is this tree @ ${myHead}`);
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- the founding + login roads (door-check's) ----------
async function foundColony(account, colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const firstReady = await waitReady(180000);
  if (!firstReady) return false;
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
  if (pts && pts.length) {
    const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
    await T(pick.x, pick.y);
    await sleep(2800);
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
    for (let attempt = 0; attempt < 3; attempt++) {
      const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
      if (!fb) break;
      await T(fb.x, fb.y); await sleep(6000);
      if (await inGame()) break;
    }
  }
  const placeBtn = await waitFor(async () => {
    const b = await findBtn(/Found my colony here/i).catch(() => null);
    return b && !b.disabled ? b : null;
  }, 60000, "founding placement");
  if (placeBtn) {
    await T(placeBtn.x, placeBtn.y);
    await sleep(1500);
    for (let i = 0; i < 10; i++) {
      if (await inGame()) break;
      const settle = await findBtn(/Settle on the surveyed ground/i).catch(() => null);
      if (settle && !settle.disabled) { await T(settle.x, settle.y); }
      await sleep(1200);
    }
  }
  return inGame();
}
async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const ready = await waitReady(180000);
  if (!ready) return false;
  // A remembered session on this device profile walks straight in —
  // that IS logged in; the auth road below is only for the form.
  if (await inGame()) return true;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); t = await bodyText(); }
    if (await inGame()) return true;
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  if (/Create an account|Sign Up/i.test(t)) {
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) { await T(tab.x, tab.y); await sleep(800); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(600);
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
  await sleep(5000);
  t = await bodyText();
  if (/Incorrect password|No colony with that name/.test(t)) return false;
  return inGame();
}
async function settleShell() {
  for (let round = 0; round < 24; round++) {
    const skip = await findBtn(/Skip/i).catch(() => null);
    if (skip && !skip.disabled) { await T(skip.x, skip.y); await sleep(1500); continue; }
    const closeBtn = await byTestId("battle-scene-close").catch(() => null);
    if (closeBtn && !closeBtn.covered) { await T(closeBtn.x, closeBtn.y); await sleep(1800); continue; }
    const next = await findBtn(/Next|Continue|Got it/i).catch(() => null);
    if (next && !next.disabled) { await T(next.x, next.y); await sleep(1500); continue; }
    if (await inGame()) {
      await sleep(1200);
      const skipLate = await findBtn(/Skip/i).catch(() => null);
      if (!skipLate && (await inGame())) return true;
    }
    await sleep(1200);
  }
  return inGame();
}
async function enterHomeGround() {
  const which = await waitFor(async () => {
    if (await byTestId("cradle-home-ground-door")) return "cradle-home-ground-door";
    if (await byTestId("cradle-home-ground-door-fallback")) return "cradle-home-ground-door-fallback";
    return null;
  }, 60000, "home ground door");
  if (!which) return false;
  const door = await byTestId(which);
  if (door && !door.covered) { await T(door.x, door.y); }
  else { await clickTestId(which); }
  return waitFor(() => byTestId("ground-controls-open"), 240000, "ground controls gateway");
}
async function stepAway() {
  const gate = await waitFor(() => byTestId("ground-controls-open"), 30000, "controls gateway");
  if (gate && !gate.covered) { await T(gate.x, gate.y); } else { await clickTestId("ground-controls-open"); }
  const grip = await waitFor(() => testIdPresent("ground-rail-grip"), 6000, "rail grip after gateway tap");
  if (!grip) { await clickTestId("ground-controls-open"); }
  const btn = await waitFor(() => byTestId("ground-step-away"), 60000, "step away button");
  if (!btn) return false;
  if (!btn.covered) { await T(btn.x, btn.y); } else { await clickTestId("ground-step-away"); }
  return waitFor(async () => ((await testIdPresent("ground-controls-open")) ? null : true), 30000, "ground closed");
}
async function backToCradle() {
  for (let i = 0; i < 6; i++) {
    if (await byTestId("cradle-stage")) return true;
    const c = await findBtn("Cradle", true).catch(() => null);
    if (c) { await T(c.x, c.y); await sleep(2200); continue; }
    await sleep(1500);
  }
  return !!(await byTestId("cradle-stage"));
}

// ---------- geometry leg set (shared by before/after/dial legs) ----------
// mode "before": the door is EXPECTED centred (the defect on record).
// mode "after": the door must be docked left and the bottom-centre clear.
async function doorGeometry(mode, tag) {
  const st = await stageRect();
  const door = await byTestId("cradle-home-ground-door") || await byTestId("cradle-home-ground-door-fallback");
  if (!st || !door) { leg(`${tag}: stage + door measurable`, false, `stage=${!!st} door=${!!door}`); return null; }
  const doorCx = (door.left + door.right) / 2;
  const doorCy = (door.top + door.bottom) / 2;
  if (mode === "before") {
    // The conviction, from the door's own geometry: the pill is more
    // than half the stage wide and SPANS the stage's centre point at
    // its own height — it owns the middle of the picture (it centres
    // in the FAB-cleared column, pe-24). The hit string is colour: on
    // a fresh account a first-visit beat usually stands over the slot
    // at that exact point (walkthrough → appoint card → settings
    // beat, seen across this crew's runs); the owner's own live
    // screenshot shows the bare pill standing there.
    const hit = await hitAt(st.cx, doorCy);
    leg(`${tag}: BEFORE — the door SPANS the scene's bottom-centre (the defect)`,
      door.left < st.cx && door.right > st.cx && door.w > st.w * 0.5,
      `doorCx=${Math.round(doorCx)} stageCx=${Math.round(st.cx)} doorW=${Math.round(door.w)} of stageW=${Math.round(st.w)} span=${Math.round(door.left)}→${Math.round(door.right)} hitAtCentre=${hit}`);
  } else {
    // The dock standard: hard against the left edge, and the button's
    // own centre clearly LEFT of the stage's centre. (At dial 1 the
    // button is its label's honest width — 248px for "Step onto the
    // home ground"; at the owner's low dials it stands 125px at 0.5
    // and 51px at 0.2 with the bottom-centre fully clear — A8 legs.)
    leg(`${tag}: the door is docked at the stage's bottom-LEFT`,
      door.left - st.left <= 20 && doorCx <= st.cx - 40,
      `doorLeft-stageLeft=${Math.round(door.left - st.left)} doorCx=${Math.round(doorCx)} stageCx=${Math.round(st.cx)} doorW=${Math.round(door.w)} doorH=${Math.round(door.h)}`);
    const hit = await hitAt(st.cx, doorCy);
    leg(`${tag}: the scene's bottom-centre stands CLEAR of the door slot`,
      !/IN-DOOR-SLOT/.test(hit), `hit at centre = ${hit}`);
  }
  return { st, door };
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
  if (PHASE === "before") {
    const founded = await foundColony(ACCOUNT, COLONY);
    leg("B1: account founded and in game", founded, `account=${ACCOUNT}`);
    if (!founded) { await shot("not-founded"); throw new Error("founding failed"); }
    leg("B2: settled to the shell (Cradle)", await settleShell());
    const entered = await enterHomeGround();
    leg("B3: home ground opened through the door", !!entered);
    if (entered) leg("B4: stepped away — the stand syncs home", !!(await stepAway()));
    await sleep(2500);
    await doorGeometry("before", "B5");
    const hs = await hotspotRects();
    leg("B6: BEFORE hotspot rects recorded", hs.length > 0, hs.map((h) => `${h.id}:inWorldX=${h.inWorldX}`).join(" "));
    await shot("cradle-defect");
  } else if (PHASE === "shot") {
    // A clean BEFORE picture on the pristine build: log in, silence the
    // adjutant's pop-ups on this device, clear the standing beats,
    // then measure + shoot the slot as the owner saw it.
    const loggedIn = await loginAs(ACCOUNT);
    leg("S1: logged in as the founded account", loggedIn, `account=${ACCOUNT}`);
    if (!loggedIn) { await shot("not-in"); throw new Error("login failed"); }
    leg("S2: settled to the shell (Cradle)", await settleShell());
    await setDevice({ adjutantPopups: false });
    await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
    await waitReady(120000);
    await settleShell();
    await drainWalkthrough();
    await dismissBeats();
    await sleep(1500);
    await doorGeometry("before", "S3");
    const hs = await hotspotRects();
    leg("S4: hotspot rects recorded", hs.length > 0, hs.map((h) => `${h.id}:inWorldX=${h.inWorldX},onScreen=${h.onScreen}`).join(" "));
    await shot("cradle-defect-clean");
  } else if (PHASE === "after") {
    const loggedIn = await loginAs(ACCOUNT);
    leg("A1: logged in as the founded account", loggedIn, `account=${ACCOUNT}`);
    if (!loggedIn) { await shot("not-in"); throw new Error("login failed"); }
    leg("A2: settled to the shell (Cradle)", await settleShell());
    await drainWalkthrough();
    await dismissBeats();
    await sleep(2000);
    await doorGeometry("after", "A3 (dial 1)");
    await shot("cradle-dial-1");

    // the door still does its one job
    const entered = await enterHomeGround();
    leg("A4: the docked door still opens the home ground", !!entered);
    if (entered) {
      leg("A5: stepped away — back on the Cradle", !!(await stepAway()));
      await sleep(2500);
      // the stand line rides the slot now: slim, left, above the door
      const st = await stageRect();
      const line = await byTestId("cradle-stand-line");
      const door2 = await byTestId("cradle-home-ground-door");
      leg("A6: the stand line stands in the slot as a slim LEFT chip over the door",
        !!line && !!door2 && !!st && line.left - st.left <= 20 && line.bottom <= door2.top + 1,
        line && door2 ? `lineLeft-stageLeft=${Math.round(line.left - st.left)} line=${Math.round(line.top)}→${Math.round(line.bottom)} doorTop=${Math.round(door2.top)} lineW=${Math.round(line.w)} text="${line.text.slice(0, 60)}"` : `line=${!!line} door=${!!door2}`);
      await dismissBeats();
      await shot("cradle-stack");
    }

    // the bottom-area hotspots, tapped WITH the door standing
    for (const [id, name] of [["formations", "Formations Grounds"], ["store", "War Market"], ["depot", "Exploration Depot"]]) {
      const h = await centerHotspot(id);
      const hit = h ? await hotspotHit(id) : null;
      leg(`A7-${id}: ${name} centred and NOT covered with the door standing`,
        !!h && !!hit && hit.coveredBy === null,
        h ? `rect=${Math.round(h.left)}→${Math.round(h.right)} coveredBy=${hit ? hit.coveredBy : "?"}` : "hotspot not found");
      if (h && hit && hit.coveredBy === null) {
        await T(hit.cx, hit.cy);
        await sleep(3000);
        const t = await bodyText();
        const stageGone = !(await testIdPresent("cradle-stage"));
        const opened = id === "store" ? /Votive|Ledger|Store|Token/i.test(t) || stageGone : stageGone;
        leg(`A7-${id}: the tap lands — ${name} opens`, opened, `stageGone=${stageGone}`);
        await shot(`hotspot-${id}`);
        if (id === "store") {
          const close = await findBtn(/Close|✕/i).catch(() => null);
          if (close) { await T(close.x, close.y); await sleep(1800); }
          else { await evaluate(page, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`).catch(() => {}); await sleep(1200); }
        }
        leg(`A7-${id}: back on the Cradle`, await backToCradle());
      }
    }

    // the owner's low dials — the layout must hold at 0.5 and 0.2
    for (const dial of [0.5, 0.2]) {
      await setDial(dial);
      await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
      await waitReady(120000);
      await settleShell();
      await sleep(1500);
      await doorGeometry("after", `A8 (dial ${dial})`);
      await dismissBeats();
      await shot(`cradle-dial-${dial}`);
      const doorD = await byTestId("cradle-home-ground-door");
      leg(`A8 (dial ${dial}): the door is still tappable — not covered`, !!doorD && !doorD.covered,
        doorD ? `covered=${doorD.covered} w=${Math.round(doorD.w)} h=${Math.round(doorD.h)}` : "door absent");
    }

    // hotspot labels vs the world edge (dial back to 1 first)
    await setDial(1);
    await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
    await waitReady(120000);
    await settleShell();
    await sleep(1500);
    const hs = await hotspotRects();
    const out = hs.filter((h) => h.inWorldX === false);
    leg("A9: every hotspot label rides INSIDE the world's edges", out.length === 0,
      hs.map((h) => `${h.id}:${h.inWorldX}`).join(" "));
    // pan right: the shipyard (x 91% vista) with its label whole, on stage
    const sy = await centerHotspot("shipyard");
    const syHit = sy ? await hotspotHit("shipyard") : null;
    const st2 = await stageRect();
    leg("A10: the shipyard, panned to centre, stands whole on the stage and uncovered",
      !!sy && !!st2 && sy.left >= st2.left - 1 && sy.right <= st2.right + 1 && !!syHit && syHit.coveredBy === null,
      sy ? `rect=${Math.round(sy.left)}→${Math.round(sy.right)} stage=${Math.round(st2.left)}→${Math.round(st2.right)} coveredBy=${syHit ? syHit.coveredBy : "?"}` : "shipyard not found");
    await shot("shipyard-label");
  } else if (PHASE === "depot") {
    // The A7-depot re-run: in the after run the depot's centre sat
    // under the first-visit Settings card (a teaching window that
    // follows the player until answered) — the cover was the card,
    // not the door slot. Here the beats are answered first ("Not
    // now"), then the depot is centred, cover-checked and tapped
    // with the door standing, exactly as A7 intended.
    const loggedIn = await loginAs(ACCOUNT);
    leg("D1: logged in as the founded account", loggedIn, `account=${ACCOUNT}`);
    if (!loggedIn) { await shot("not-in"); throw new Error("login failed"); }
    leg("D2: settled to the shell (Cradle)", await settleShell());
    await drainWalkthrough();
    await dismissBeats();
    await sleep(1500);
    await doorGeometry("after", "D3 (dial 1)");
    const h = await centerHotspot("depot");
    const hit = h ? await hotspotHit("depot") : null;
    leg("D4: Exploration Depot centred and NOT covered with the door standing",
      !!h && !!hit && hit.coveredBy === null,
      h ? `rect=${Math.round(h.left)}→${Math.round(h.right)} coveredBy=${hit ? hit.coveredBy : "?"}` : "hotspot not found");
    if (h && hit && hit.coveredBy === null) {
      await T(hit.cx, hit.cy);
      await sleep(3000);
      const stageGone = !(await testIdPresent("cradle-stage"));
      leg("D5: the tap lands — Exploration Depot opens (Expeditions)", stageGone, `stageGone=${stageGone}`);
      await shot("hotspot-depot");
      leg("D6: back on the Cradle", await backToCradle());
      await dismissBeats();
      await shot("cradle-after-depot");
    }
  } else if (PHASE === "foreign") {
    const loggedIn = await loginAs(ACCOUNT);
    leg("F1: logged in with the beachhead stand staged", loggedIn, `account=${ACCOUNT}`);
    if (!loggedIn) { await shot("not-in"); throw new Error("login failed"); }
    leg("F2: settled to the shell (Cradle)", await settleShell());
    await drainWalkthrough();
    await dismissBeats();
    await sleep(2500);
    const { game } = await readSave();
    const bh = (game?.beachheads ?? [])[0] ?? null;
    leg("F3: the staged stand names the beachhead", !!bh && game?.presence?.stand?.groundId === bh.id,
      bh ? `stand=${game?.presence?.stand?.groundId}` : "no beachhead");
    const st = await stageRect();
    const pill = await waitFor(() => byTestId("cradle-return-to-avatar"), 60000, "slot Return pill for the foreign stand");
    leg("F4: the slot stacks a Return pill for the foreign stand", !!pill, pill ? `text="${pill.text}" covered=${pill.covered}` : "pill absent");
    const line = await byTestId("cradle-stand-line");
    leg("F5: the slot line names the foreign ground", !!line && !!bh && line.text.includes(bh.name),
      line ? `line="${line.text}"` : "no slot line");
    leg("F6: the floating Return button stands down (claimed by the slot)", !(await testIdPresent("return-to-avatar")));
    const door = await byTestId("cradle-home-ground-door") || await byTestId("cradle-home-ground-door-fallback");
    leg("F7: the whole stack is compact at bottom-LEFT, stacked not overlapping",
      !!pill && !!door && !!line && !!st && pill.left - st.left <= 20 && door.left - st.left <= 20 && line.left - st.left <= 20 &&
        line.bottom <= pill.top + 1 && pill.bottom <= door.top + 1 && !pill.covered && !door.covered,
      pill && door && line ? `line=${Math.round(line.top)}→${Math.round(line.bottom)} pill=${Math.round(pill.top)}→${Math.round(pill.bottom)} door=${Math.round(door.top)}→${Math.round(door.bottom)} lefts=${Math.round(line.left - st.left)}/${Math.round(pill.left - st.left)}/${Math.round(door.left - st.left)}` : "missing piece");
    await shot("cradle-foreign-stack");
    if (pill) {
      if (!pill.covered) { await T(pill.x, pill.y); } else { await clickTestId("cradle-return-to-avatar"); }
      const bhGround = await waitFor(() => byTestId("ground-controls-open"), 240000, "beachhead ground opens from the slot Return");
      leg("F8: the slot's Return lands on the beachhead's ground", !!bhGround);
      await shot("beachhead-ground");
      if (bhGround) leg("F9: stepped away from the beachhead ground", !!(await stepAway()));
    }
  }
  leg("Z: zero JS exceptions across the run", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
} catch (e) { leg("DRIVE ERROR (a road threw)", false, String((e && e.message) || e).slice(0, 200)); } finally {
  try { console.log(`[cradle-door] ${PHASE}: ${failures === 0 ? "ALL LEGS PASS" : failures + " LEG(S) FAILED"}`); } catch {}
  try { await writeFile(`${OUT}/results-${PHASE}.json`, JSON.stringify({ phase: PHASE, failures, results, exceptions }, null, 2)); } catch {}
  try { await browser.close(); } catch {}
  try { proc.kill("SIGKILL"); } catch {}
  serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL");
  process.exit(failures === 0 ? 0 : 1);
}
