// ============================================================================
// BATTLE HAZE-OFF CHECK — the owner's Nov 9 2026 ruling, from his own
// screenshot (T90 tablet, opening drill, APPROACH): the far half of the
// field washed into banded tan haze. "Is there any way we can get rid of
// this fog of War" — ruled: GONE.
//
// This drive walks the player-honest road into the fullscreen battle
// (Arena proving ground), holds the SAME camera state, and captures the
// field at phone size (412x915) and tablet size (1200x1920). Run it on
// the pristine tree (FLOW_TAG=before) and on the fixed tree
// (FLOW_TAG=after); the frame pairs are the proof. A rough frame-cost
// read rides along: battle-clock seconds advanced per wall second.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.31 FLOW_TLS_PORT=443 \
//   FLOW_CDP_PORT=9751 FLOW_PORT=4891 FLOW_TAG=after \
//   NO_PROXY=127.0.0.31,127.0.0.1,localhost \
//   bun flow-check/battle-haze-off-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const TAG = process.env.FLOW_TAG || "after";
const SHOTS = new URL("./shots-battle-haze-off/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4891);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const STAMP = String(Date.now()).slice(-6);
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-battle-haze-off";
const ACCOUNT = `HazeOff${STAMP}`;
const PW = "Haze!Pass2026x";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[battle-haze-off:${TAG}] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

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
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`).catch(() => null);
const probe = (expr) => evaluate(page, `(() => {
  const p = window.__unboundBattleProbe;
  if (!p) return null;
  return (${expr})(p);
})()`).catch(() => null);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[battle-haze-off:${TAG}] waitFor TIMEOUT: ${label}`);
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

// ---------- boot (house pattern; stamp assertion before any leg) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[battle-haze-off:${TAG}] building the current tree (bun x vite build, draconians world env)…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error(`[battle-haze-off:${TAG}] dist server never came up`); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error(`[battle-haze-off:${TAG}] TLS front never came up`); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[battle-haze-off:${TAG}] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
{
  const myHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  if (!shellHealth || shellHealth.serverBuild !== myHead) {
    console.error(`[battle-haze-off:${TAG}] FATAL: the server on ${LOCAL_BASE} is not this tree (health serverBuild=${shellHealth?.serverBuild ?? "?"} vs HEAD ${myHead}) — port collision; pick free ports and rerun.`);
    serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2);
  }
  console.log(`[battle-haze-off:${TAG}] stamp verified: the answering server is this tree @ ${myHead}`);
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- the founding choreography (settings-door-check's road) ----------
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
async function enterBoard() {
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(800); }
  const navArena = await byTestId("nav-arena").catch(() => null);
  if (navArena && !navArena.covered) { await T(navArena.x, navArena.y); await sleep(2000); }
  else {
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-arena"]'); if (b) b.click(); })()`).catch(() => {});
    await sleep(2000);
  }
  const watch = await waitFor(() => byTestId("arena-watch-scene"), 30000, "proving ground watch button");
  if (watch && !watch.covered) { await T(watch.x, watch.y); }
  else if (watch) {
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="arena-watch-scene"]'); if (b) b.click(); })()`).catch(() => {});
  }
  return waitFor(() => byTestId("battle-scene-fullscreen"), 30000, "fullscreen battle root");
}
/** Hold the camera state: wait for the drill chrome (battle clock +
 *  phase) and let the field plate + bake land, then settle 2s. */
async function holdForFrame(label) {
  const chrome = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return /BATTLE CLOCK/i.test(t) && /APPROACH|TOUCHDOWN/i.test(t) ? t : null;
  }, 45000, `battle chrome (${label})`);
  await sleep(5000); // field plate load + first bake
  return !!chrome;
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
await emulate(page, { width: 412, height: 915, dpr: 2.625 });
try {
  const founded = await foundColony(ACCOUNT, "Haze Off Cradle");
  leg("H0: account founded and in game", founded, `account=${ACCOUNT}`);
  if (!founded) { await shot(`${TAG}-h0-not-founded`); throw new Error("founding failed"); }
  const settled = await settleShell();
  leg("H0b: the door sequence settled to the shell", settled);

  // ---- phone frame ----
  const fsRoot = await enterBoard();
  const probeId = await probe((p) => p.sceneId);
  leg("H1: the fullscreen battle board stands (Arena proving ground)", !!fsRoot && !!probeId, `root=${!!fsRoot} probe scene=${probeId ?? "none"}`);
  if (!fsRoot) { await shot(`${TAG}-h1-no-board`); throw new Error("no fullscreen battle"); }
  // ---- H2c: catch a standing comms report on camera ----
  // Reports live ~1s (auto-close law), so poll fast from the moment the
  // board stands: the Adjutant greeting fires at mount, and the
  // touchdown phase post follows the scout flyby. Capture the frame the
  // instant a bubble stands, and hit-test its center: the report must
  // NOT be the tap target (tap-transparent law).
  {
    let caught = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 90000 && !caught) {
      caught = await evaluate(page, `(() => {
        const b = document.querySelector('[data-testid^="comms-bubble-"]:not([data-testid="comms-bubble-stack"]):not([data-testid="comms-bubbles-bar"]):not([data-testid="comms-bubbles-chip"])');
        if (!b) return null;
        const r = b.getBoundingClientRect();
        if (r.width < 10 || r.height < 6) return null;
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        const cs = getComputedStyle(b);
        return { testid: b.getAttribute('data-testid'), text: (b.textContent || '').trim().slice(0, 90),
          tapThrough: top !== b && !b.contains(top),
          bg: cs.backgroundColor, borderW: cs.borderTopWidth, shadow: cs.boxShadow };
      })()`).catch(() => null);
      if (!caught) await sleep(150);
    }
    if (caught) {
      await shot(`${TAG}-comms`);
      leg("H2c: a standing comms report caught on camera; a tap through it lands beneath",
        caught.tapThrough === true, JSON.stringify(caught));
    } else {
      leg("H2c: a standing comms report caught on camera; a tap through it lands beneath", false, "no bubble stood within 90s");
    }
  }
  const chromePhone = await holdForFrame("phone");
  leg("H2: drill chrome stands at phone size (battle clock + phase)", chromePhone);
  await shot(`${TAG}-phone`);
  // H2b: pitch the camera DOWN (drag up on the field) so the ground
  // fills more of the frame — the state where the far strip shows.
  await libDrag(page, 206, 500, 206, 300, 16).catch(() => {});
  await sleep(2500);
  await shot(`${TAG}-phone-pitchdown`);
  // rough frame-cost read: rAF frames over 8 wall seconds on the bench
  // (software-rendered — read as a before/after RATIO, not an absolute).
  await evaluate(page, `(() => {
    window.__fpsN = 0; window.__fpsStop = false;
    const tick = () => { window.__fpsN += 1; if (!window.__fpsStop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    return true;
  })()`).catch(() => null);
  await sleep(8000);
  const frames = await evaluate(page, `(() => { window.__fpsStop = true; return window.__fpsN; })()`).catch(() => null);
  const fps = typeof frames === "number" ? (frames / 8).toFixed(2) : null;
  leg("H3: frame-cost sample (rAF fps over 8s, phone, bench-relative)", fps !== null, `fps=${fps}`);

  // ---- tablet frame: widen, reload on the same profile, re-enter ----
  await emulate(page, { width: 1200, height: 1920, dpr: 2 });
  await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
  await sleep(4000);
  const settled2 = await settleShell();
  leg("H4a: shell settled after the tablet reload", settled2);
  const fsRoot2 = await enterBoard();
  const chromeTablet = fsRoot2 ? await holdForFrame("tablet") : false;
  leg("H4: the board stands at tablet size with drill chrome", !!fsRoot2 && chromeTablet, `root=${!!fsRoot2}`);
  if (fsRoot2) await shot(`${TAG}-tablet`);

  leg("H5: zero JS exceptions across the run", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
} finally {
  console.log(`[battle-haze-off:${TAG}] ${failures === 0 ? "ALL LEGS PASS" : failures + " LEG(S) FAILED"}`);
  try { await browser.close(); } catch {}
  try { proc.kill("SIGKILL"); } catch {}
  serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL");
  process.exit(failures === 0 ? 0 : 1);
}
