// ============================================================================
// BATTLES BUTTON CHECK (Nov 12 2026, owner's Floating Battles Button build).
//
// Drives the REAL roads at 390x844 against a locally served build of THIS
// branch (health asserts serverBuild == HEAD), in two phases:
//
//   PHASE 1 — the door road (fresh profile): prologue → adjutant meet →
//   the guided battle stands. On the BATTLE BOARD:
//     · the rail's Battles tab opens the Battles window over the fight;
//     · the guided battle stands as the window's own honest row;
//     · MINUS folds the window ALL the way to its small button in the
//       stack (no bar left), and the button restores it exactly;
//     · tapping the guided row puts the window away and the battle
//       still stands (returning to it is just closing the window).
//
//   PHASE 2 — the direct /play road (second fresh profile): signup →
//   server select → founding → the shell. On the SHELL:
//     · the bottom nav carries NO Battles slot;
//     · the floating Battles button stands on the Cradle AND on a
//       module page AND on the world tab; it reads live=YES while the
//       guided battle stands over the shell, and quiet after leaving;
//     · the button opens the Battles window (guided-battle offer row,
//       the flagship offer the nav slot used to carry);
//     · the Battles window folds to its button and restores; a second
//       kind (Comms) folds the same way — minus-to-button is the
//       framework's, not one window's;
//     · the comms button reads data-incoming=no on a quiet profile
//       (no pokes, no unread, no calls — no fake flash);
//     · the GROUND carries its own Battles door: it opens the window
//       over the ground, and the HOT SWITCH drops it with the rest of
//       the chrome.
//
//   NOT proven here (named honestly): a live RvR battle row + Join
//   (needs two founded colonies and a marched fight — the row
//   derivation is the Battles tab's own rule, unit-pinned in
//   game/battles-window.test.ts; the entry door is pin-tested in
//   components/windows/battles-window-wiring.test.ts); the comms flash
//   itself (needs a second account to poke/call — the predicate is
//   unit-pinned in game/comms-incoming.test.ts).
//
// Run: cd site && FLOW_BIND_IP=127.0.0.89 FLOW_CDP_PORT=9589 FLOW_PORT=4761 bun flow-check/battles-btn-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-battles-btn/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4761);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE1 = "/home/hatch/workspace/.flow-profile-battles-btn-1";
const PROFILE2 = "/home/hatch/workspace/.flow-profile-battles-btn-2";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[battles-btn] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  try { await screenshot(page, `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, Math.round(x), Math.round(y)); } catch {} };

// ---------- DOM helpers ----------
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const present = (testid) => evaluate(page, `!!document.querySelector('[data-testid="${testid}"]')`).catch(() => false);
const tapTestId = async (testid, tries = 4) => {
  for (let i = 0; i < tries; i++) {
    const r = await rectOf(testid);
    if (r && r.w > 1 && r.h > 1) {
      const onIt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!hit && (hit === el || el.contains(hit) || hit.closest('[data-testid="${testid}"]')); })()`).catch(() => false);
      if (onIt) { await T(r.cx, r.cy); return true; }
    }
    await sleep(700);
  }
  return false;
};
const attrOf = (testid, attr) => evaluate(page, `(() => document.querySelector('[data-testid="${testid}"]')?.getAttribute('${attr}') ?? null)()`).catch(() => null);
const probe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`).catch(() => null);
const bodyText = () => evaluate(page, `document.body.innerText`).catch(() => "");
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`).catch(() => null);
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`).catch(() => false);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[battles-btn] waitFor TIMEOUT: ${label}`);
  return null;
}

// ---------- boot: build + serve + TLS front (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE1, { recursive: true, force: true });
await rm(PROFILE2, { recursive: true, force: true });
// Only OUR ports are freed — never 443 blind: another crew's TLS front
// may be standing on the same port number at a different bind IP.
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`], { stdio: "ignore" }); } catch {}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[battles-btn] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[battles-btn] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.89" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
let health = null;
try { health = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) {
  console.error("[battles-btn] refusing to trust any later leg against a stale build");
  try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {}
  process.exit(2);
}

async function openBrowser(profile) {
  const { proc, wsUrl } = await launchChrome(profile, { worldHost: WORLD_HOST });
  process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} });
  const browser = await CDP.connect(wsUrl);
  const pg = await attachPage(browser, "about:blank");
  await pg.send("Network.enable").catch(() => {});
  await emulate(pg, { width: W, height: H, dpr: 1 });
  browser.on((msg) => {
    if (msg.sessionId !== pg.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
    if (msg.method === "Page.javascriptDialogOpening") {
      exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
      pg.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    }
  });
  return { proc, pg };
}

// ============================================================================
// PHASE 1 — the door road: the battle board.
// ============================================================================
{
  const { proc, pg } = await openBrowser(PROFILE1);
  page = pg;
  await page.send("Page.navigate", { url: `${BASE}/` });
  await sleep(4000);
  {
    const gateText = await bodyText();
    if (/Choose your language/i.test(gateText || "")) {
      const en = await findBtn(/English/i);
      if (en) { await T(en.x, en.y); await sleep(600); }
      const cont = await findBtn("Continue", true);
      if (cont) { await T(cont.x, cont.y); await sleep(1500); }
    }
  }
  await evaluate(page, `(() => { try { sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); sessionStorage.removeItem('unbound-door-spent'); } catch {} return true; })()`);
  await page.send("Page.navigate", { url: `${BASE}/play` });

  let battleUp = false;
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 120000 && !battleUp) {
      const sid = await probe(`p.sceneId`);
      if (sid) { battleUp = true; break; }
      if (await tapTestId("door-prologue-skip")) { await sleep(1500); continue; }
      if (await tapTestId("adjutant-meet-next")) { await sleep(900); continue; }
      if (await tapTestId("adjutant-meet-done")) { await sleep(1200); continue; }
      if (await tapTestId("adjutant-meet-skip")) { await sleep(1200); continue; }
      await sleep(800);
    }
  }
  leg("P1 door: guided battle mounts (prologue skipped, adjutant met)", battleUp);
  await sleep(1500);

  // the rail's Battles tab opens the window over the fight
  leg("P1 board: the rail carries the Battles tab", await present("rail-tab-battles"));
  await tapTestId("rail-tab-battles");
  await sleep(1200);
  leg("P1 board: the Battles window stands over the battle", await present("window-battles"));
  leg("P1 board: the guided battle is the window's honest row", await present("battles-window-guided"));
  await shot("board-battles-window");

  // minus folds ALL the way to the small button; the button restores it
  await tapTestId("window-min-battles::battles");
  await sleep(900);
  leg("P1 fold: the window frame is gone after minus", !(await present("window-battles")));
  leg("P1 fold: the folded Battles button stands in the stack", await present("window-tray-battles::battles"));
  await shot("board-battles-folded");
  // The lesson card docks in the SAME lower-left corner the folded
  // stack stands in — a player folds the card out of his way first
  // (its own minus), then taps the button. (Aim audit: with the card
  // standing, elementFromPoint at the button's center is the card.)
  if (await present("tutorial-fold-min")) { await tapTestId("tutorial-fold-min"); await sleep(700); }
  await tapTestId("window-tray-battles::battles");
  await sleep(900);
  leg("P1 fold: the button restores the window exactly", await present("window-battles"));

  // the guided row returns him to the standing battle
  await tapTestId("battles-window-guided");
  await sleep(900);
  leg("P1 guided row: the window puts itself away", !(await present("window-battles")));
  leg("P1 guided row: the battle still stands behind it", !!(await probe(`p.sceneId`)));
  await shot("board-back-in-battle");

  try { proc.kill("SIGKILL"); } catch {}
}

// ============================================================================
// PHASE 2 — the direct /play road: signup → founding → the shell.
// ============================================================================
{
  const { proc, pg } = await openBrowser(PROFILE2);
  page = pg;
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const authUp = await waitFor(async () => {
    const t = await bodyText();
    return /Create an account|Create Account|Log In/i.test(t || "") ? t : null;
  }, 60000, "auth surface");
  leg("P2 signup: auth surface stands", !!authUp);
  const ACCOUNT = "BtnF" + String(Date.now()).slice(-6);
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Btn!CrewPass1");
    await sleep(900);
    stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
  }
  leg("P2 signup: inputs stick", stuck);
  let formGone = false;
  for (let attempt = 0; attempt < 4 && !formGone; attempt++) {
    const b = await findBtn(/Create Account/i);
    if (b) await T(b.x, b.y);
    const t0 = Date.now();
    while (Date.now() - t0 < 25000 && !formGone) {
      const t = await bodyText();
      if (!/Create an account/i.test(t || "")) formGone = true;
      else await sleep(1000);
    }
  }
  leg("P2 signup: submitted", formGone);

  // server select (the classic road's in-play StarMap)
  const planetPoints = () => evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
  })()`).catch(() => null);
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const starMapUp = await waitFor(async () => (await planetPoints())?.length ? true : null, 45000, "in-play star map");
  leg("P2 founding: server-select map stands", !!starMapUp);
  if (starMapUp) {
    const stablePick = async () => {
      let prev = null;
      for (let i = 0; i < 20; i++) {
        const pts = await planetPoints();
        const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
        if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 6) return cur;
        if (cur) prev = cur;
        await sleep(600);
      }
      return prev;
    };
    let picked = false;
    for (let attempt = 0; attempt < 5 && !picked; attempt++) {
      const pick = await stablePick();
      if (!pick) { await sleep(1200); continue; }
      await T(pick.x, pick.y);
      let presentClaim = false;
      for (let i = 0; i < 10 && !presentClaim; i++) { await sleep(500); presentClaim = await claimPresent(); }
      if (!presentClaim) continue;
      const sheetBtn = await findBtn(/Claim Colony Here/i);
      if (sheetBtn) { await T(sheetBtn.x, sheetBtn.y); picked = true; }
    }
    leg("P2 founding: server selected", picked);
  }

  const foundingUp = await waitFor(async () => {
    const t = await bodyText();
    return /Choose Your Legend|FOUNDING A COLONY/i.test(t || "") ? t : null;
  }, 60000, "founding screen");
  leg("P2 founding: founding screen stands", !!foundingUp);
  for (let i = 0; i < 6; i++) {
    const got = await findBtn("Got it", true);
    if (!got) break;
    await T(got.x, got.y);
    await sleep(900);
  }
  const race = await findBtn(/draconian/i);
  if (race) { await T(race.x, race.y); await sleep(800); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Button Cradle");
  await sleep(500);
  const foundBtn = (await findBtn("Found The Cradle", true)) || (await findBtn(/Found The Cradle|Begin/i));
  leg("P2 founding: the founding button stands", !!foundBtn && !foundBtn.disabled, foundBtn?.text || "none");
  if (foundBtn) await T(foundBtn.x, foundBtn.y);
  // THE PLACEMENT STEP (the wrap build's founding): the survey gives
  // a section and the founder confirms it — "Found my colony here".
  // (Aim audit, run 1: the drive waited for the shell on this screen;
  // the step is the road, not a defect.)
  const placeBtn = await waitFor(() => findBtn(/Found my colony here/i), 60000, "placement confirm");
  leg("P2 founding: the placement step stands", !!placeBtn, placeBtn?.text || "none");
  if (placeBtn) await T(placeBtn.x, placeBtn.y);
  const shellUp = await waitFor(() => present("bottom-nav"), 90000, "game shell");
  leg("P2 founding: the shell stands", !!shellUp, `account ${ACCOUNT}`);
  await sleep(1500);

  // THE STORY QUEUE OWNS THE FRESH SHELL FIRST (aim audit, runs 2–5):
  // the every-login prologue film stands over the shell ("SKIP INTRO"
  // in the shots), then the ADJUTANT MEET card stands ("YOUR ADJUTANT
  // / Vaskar" in the run-3 dump), then the first-world feedback card
  // ("Got it" in shot 04) — each eats every tap aimed under it, and
  // the guided battle serves only at CLEAR AIR. A player walks the
  // queue; so does the drive — then waits for the battle to stand.
  let battleStoodEarly = false;
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 90000 && !battleStoodEarly) {
      if (await present("battle-scene-close")) { battleStoodEarly = true; break; }
      const skip = await findBtn(/SKIP INTRO/i);
      if (skip) { await T(skip.x, skip.y); await sleep(1500); continue; }
      if (/YOUR ADJUTANT/i.test(await bodyText())) {
        // The meet walks by its own testids (phase 1's road):
        // next through the pages, then done (skip as the fallback).
        if (await tapTestId("adjutant-meet-next")) { await sleep(900); continue; }
        if (await tapTestId("adjutant-meet-done")) { await sleep(1200); continue; }
        if (await tapTestId("adjutant-meet-skip")) { await sleep(1200); continue; }
      }
      const gotIt = await findBtn(/Got it/i);
      if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(800); continue; }
      await sleep(1000);
    }
  }
  // OBSERVATION, not an assertion (aim audit, runs 6–7 + code read):
  // on the post-founding shell the guided battle does NOT auto-serve.
  // Nothing in the shell calls startTutorialAct on its own — the only
  // auto-start lives in DoorBattle (the pre-account door, phase 1).
  // The founding drive's "stands on a fresh shell" note is consistent
  // with its phases sharing one device profile (the act, once begun
  // at the door, re-stands). The shell's honest doors into the act
  // are the Battles window's offer (proven below), BattlesTab's own
  // button, the Arena and Learn — so the drive records the fact and
  // proves the live skin through the offer door instead.
  console.log(`[battles-btn] NOTE  P2 story: queue cleared; guided battle auto-served on its own = ${battleStoodEarly} (not expected on the shell road — see comment)`);

  // If the battle served on its own, the FAB must read it live, and
  // the battle leaves by its own close. If it did NOT serve, those
  // same proofs ride the offer-start sequence below instead (the
  // window's offer row is the other honest door into the act).
  if (battleStoodEarly) {
    leg("P2 shell: Battles button stands while the guided battle is up", await present("battles-fab"));
    leg("P2 shell: button reads LIVE under the standing guided battle", (await attrOf("battles-fab", "data-live")) === "yes", `data-live=${await attrOf("battles-fab", "data-live")}`);
    await shot("shell-fab-live");
    const sawScene = await present("battle-scene-close");
    let sceneGone = false;
    for (let i = 0; i < 10 && !sceneGone; i++) {
      if (!(await present("battle-scene-close"))) { sceneGone = true; break; }
      await tapTestId("battle-scene-close");
      await sleep(1200);
      if (!(await present("battle-scene-close"))) sceneGone = true;
    }
    leg("P2 shell: guided battle left by its close", sawScene && sceneGone, `stood=${sawScene}`);
  }
  await sleep(1200);

  // nav: NO Battles slot; the button stands quiet now on the Cradle
  leg("P2 nav: the bottom nav carries no Battles slot", !(await present("nav-battles")));
  leg("P2 shell: Battles button stands on the Cradle", await present("battles-fab"));
  leg("P2 shell: button is quiet with nothing fighting", (await attrOf("battles-fab", "data-live")) === "no", `data-live=${await attrOf("battles-fab", "data-live")}`);
  leg("P2 shell: comms button is quiet on a quiet profile (no fake flash)", (await attrOf("comms-fab", "data-incoming")) === "no", `data-incoming=${await attrOf("comms-fab", "data-incoming")}`);
  await shot("shell-cradle-stack");

  // the button opens the Battles window from the Cradle (surface 1)
  await tapTestId("battles-fab");
  await sleep(1200);
  leg("P2 window: opens from the Cradle", await present("window-battles"));
  leg("P2 window: the guided-battle offer row stands (the nav slot's old cargo)", await present("battles-window-offer"));
  await shot("shell-battles-window");

  // fold + restore + close, framework-wide
  await tapTestId("window-min-battles::battles");
  await sleep(900);
  leg("P2 fold: Battles window folds to its button", (await present("window-tray-battles::battles")) && !(await present("window-battles")));
  if (await present("tutorial-fold-min")) { await tapTestId("tutorial-fold-min"); await sleep(700); }
  await tapTestId("window-tray-battles::battles");
  await sleep(900);
  leg("P2 fold: the button restores the Battles window", await present("window-battles"));
  await tapTestId("window-close-battles::battles");
  await sleep(700);
  leg("P2 fold: close removes the Battles window for real", !(await present("window-battles")));

  // a second kind folds the same way (minus-to-button is the framework's)
  await tapTestId("comms-fab");
  await sleep(1200);
  leg("P2 fold: the Comms window opens from its button", await present("window-comms"));
  await tapTestId("window-min-comms::comms");
  await sleep(900);
  leg("P2 fold: Comms folds to its button too", (await present("window-tray-comms::comms")) && !(await present("window-comms")));
  await shot("shell-folded-buttons");
  if (await present("tutorial-fold-min")) { await tapTestId("tutorial-fold-min"); await sleep(700); }
  await tapTestId("window-tray-comms::comms");
  await sleep(900);
  await tapTestId("window-close-comms::comms");
  await sleep(700);

  // THE OFFER DOOR (only when the battle did not auto-serve): the
  // window's offer row is the flagship's new home — tapping START
  // must stand the guided battle, light the FAB live, and the battle
  // leaves by its own close. This is the player's real road.
  if (!battleStoodEarly) {
    await tapTestId("battles-fab");
    await sleep(1200);
    const offerStood = await present("battles-window-offer");
    leg("P2 offer: the offer row stands in the window", offerStood);
    if (offerStood) {
      // The window's first-open "Drag here" hint bubbles over the
      // card — dismiss it like a player, then tap the card by its
      // testid (tapTestId reports a covered tap honestly; retry).
      let started = false;
      for (let i = 0; i < 6 && !started; i++) {
        const gotIt = await findBtn(/Got it/i);
        if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(700); }
        if (await tapTestId("battles-window-offer")) started = true;
        else await sleep(800);
        if ((await attrOf("battles-fab", "data-live")) === "yes") started = true;
      }
      await sleep(1000);
      // battleOpen alone must light the FAB (the derivation's truth)
      // before the scene itself is even looked for.
      leg("P2 offer: the FAB reads LIVE once the act is started", (await attrOf("battles-fab", "data-live")) === "yes", `data-live=${await attrOf("battles-fab", "data-live")}`);
      const battleUp = await waitFor(() => present("battle-scene-close"), 60000, "offer-started battle");
      if (!battleUp) {
        await shot("offer-start-timeout-what-stood");
        console.log("[battles-btn] offer timeout surface:", JSON.stringify((await bodyText()).slice(0, 300)));
      }
      leg("P2 offer: starting from the window stands the guided battle", !!battleUp);
      if (battleUp) {
        await shot("shell-fab-live");
        let sceneGone = false;
        for (let i = 0; i < 10 && !sceneGone; i++) {
          if (!(await present("battle-scene-close"))) { sceneGone = true; break; }
          await tapTestId("battle-scene-close");
          await sleep(1200);
          if (!(await present("battle-scene-close"))) sceneGone = true;
        }
        leg("P2 offer: the started battle leaves by its close", sceneGone);
      }
    }
    // back to the Cradle for the surface walk
    await tapTestId("nav-colony");
    await sleep(2000);
  }

  // surface 2: a module page (Barracks). First-visit tour cards and
  // feedback cards stand over the FAB stack on a fresh account
  // (shot 08, run 5) — clear them like a player before tapping.
  await tapTestId("nav-troops");
  await sleep(2000);
  leg("P2 module page: Battles button stands on the Barracks", await present("battles-fab"));
  {
    let winUp = false;
    for (let i = 0; i < 8 && !winUp; i++) {
      if (await present("window-battles")) { winUp = true; break; }
      // The first-visit tour card (a dock with walk-exit / walk-next)
      // stands over the FAB stack — leave it by its own ✕.
      if (await present("walkthrough-card")) { await tapTestId("walk-exit"); await sleep(800); continue; }
      const gotIt = await findBtn(/Got it/i);
      if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(700); continue; }
      await tapTestId("battles-fab");
      await sleep(1200);
      winUp = await present("window-battles");
    }
    leg("P2 module page: the Battles window opens from there too", winUp);
  }
  await shot("module-battles-window");
  await tapTestId("window-close-battles::battles");
  await sleep(700);

  // surface 3: the world tab (where Atlas/comms stand down, Battles does not)
  await tapTestId("nav-world");
  await sleep(2500);
  leg("P2 world tab: Battles button still stands", await present("battles-fab"));
  await shot("world-battles-fab");

  // the ground: its own Battles door. The road back is the module
  // page's own "← Back to Cradle" (aim audit, run 8 shots 09–10: the
  // bottom nav row is horizontally scrolled on module pages — the
  // Cradle tab sits off-viewport left and nav-colony taps land
  // nowhere; a player uses the page's back door, so does the drive).
  await sleep(500);
  let groundDoor = null;
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 45000 && !groundDoor) {
      if (await present("cradle-home-ground-door")) { groundDoor = true; break; }
      if (await present("walkthrough-card")) { await tapTestId("walk-exit"); await sleep(800); continue; }
      const back = await findBtn(/Back to Cradle/i);
      if (back) { await T(back.x, back.y); await sleep(1500); continue; }
      const gotIt = await findBtn(/Got it/i);
      if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(700); continue; }
      await tapTestId("nav-colony");
      await sleep(1000);
    }
    if (!groundDoor) {
      await shot("ground-door-timeout-what-stood");
      console.log("[battles-btn] ground-door timeout surface:", JSON.stringify((await bodyText()).slice(0, 240)));
    }
  }
  leg("P2 ground: the Cradle's home-ground door stands", !!groundDoor);
  if (groundDoor) {
    await tapTestId("cradle-home-ground-door");
    const groundUp = await waitFor(() => present("ground-battles-open"), 45000, "ground battles door");
    if (!groundUp) {
      await shot("ground-timeout-what-stood");
      console.log("[battles-btn] ground timeout surface:", JSON.stringify((await bodyText()).slice(0, 240)));
    }
    leg("P2 ground: the ground stands with its Battles door", !!groundUp);
    await shot("ground-battles-door");
    if (groundUp) {
      await tapTestId("ground-battles-open");
      await sleep(1200);
      leg("P2 ground: the Battles window opens over the ground", await present("window-battles"));
      await shot("ground-battles-window");
      await tapTestId("window-close-battles::battles");
      await sleep(700);
      // the hot switch drops the door with the rest of the chrome.
      // Its button lives in the Controls rail stack (aim audit, run
      // 9): open the rail by its door first, like a player.
      await tapTestId("ground-controls-open");
      await sleep(900);
      await tapTestId("ground-hud-off");
      await sleep(1200);
      const doorHidden = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="ground-battles-open"]'); if (!el) return null; return getComputedStyle(el).display === 'none'; })()`).catch(() => null);
      leg("P2 ground: the HOT SWITCH drops the Battles door with the chrome", doorHidden === true, `display-none=${doorHidden}`);
      await shot("ground-hot-switch-off");
    }
  }

  try { proc.kill("SIGKILL"); } catch {}
}

leg("zero JS exceptions across the whole drive", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
console.log(`\n[battles-btn] ===== ${results.length - failures}/${results.length} PASS · exceptions=${exceptions.length} =====`);
for (const e of exceptions.slice(0, 10)) console.log(`[battles-btn] EXC: ${e}`);
try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {}
process.exit(failures ? 1 : 0);
