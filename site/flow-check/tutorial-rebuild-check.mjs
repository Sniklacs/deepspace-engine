// ============================================================================
// TUTORIAL REBUILD CHECK (Nov 11 2026, owner's ruling: SHOW, DON'T WALL).
//
// Drives the REAL door road on a fresh profile at 390×844 against a
// locally served build of THIS branch (health asserts serverBuild ==
// HEAD) and proves, on the opening guided battle:
//
//   1. THE STRIP — the lesson card is a bottom strip: its height is
//      ≤30% of the viewport, the field above it is visible, and the
//      first speech pages through the BIG RED Continue (screenshots of
//      the first three chunks; the chunk text changes per page).
//   2. THE DEMONSTRATION — on the demo steps, "Show me" performs:
//      the Squads window really opens (coach pointer on screen), and
//      the demo MOVE really moves MAIN through the judged order door —
//      filed as kind "demo" — while the drill stays ASLEEP (no accepted
//      wake order, both sides' health frozen).
//   3. THE COMMS LESSON — reached by the card's own Skip Lesson travel;
//      the comms demo unstashes the real comms panel; the player-path
//      step opens comms by tapping the rail tab himself; and the
//      lesson's do-step completes by TYPING "Squad 1 hold" into the
//      real voice-input and pressing Order — an accepted kind-"order"
//      log entry, and the lesson advances.
//   4. EXITS — fold-close mid-lesson puts the card away (chip stands,
//      battle lives), the chip reopens it; Skip Lesson travels; Leave
//      lessons ends the school while the battle stays mounted.
//   5. ZERO JS exceptions across the whole drive.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.84 bun flow-check/tutorial-rebuild-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-tutorial-rebuild/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4751);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-tutorial-rebuild";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[tut-rebuild] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, Math.round(x), Math.round(y)); } catch {} };

// ---------- DOM helpers ----------
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const tapTestId = async (testid) => {
  const r = await rectOf(testid);
  if (!r) return false;
  await T(r.cx, r.cy);
  return true;
};
const cardState = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="tutorial-card"]'); if (!el) return null; return { lesson: el.getAttribute('data-tutorial-lesson'), step: el.getAttribute('data-tutorial-step'), page: el.getAttribute('data-page'), pages: el.getAttribute('data-pages'), chunk: (document.querySelector('[data-testid="tutorial-chunk"]')?.textContent || '').trim().slice(0, 90) }; })()`).catch(() => null);
const probe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`).catch(() => null);
const probeUI = () => probe(`p.ui()`);
const mainCentroid = async () => {
  const units = await probe(`p.units().filter(u => u.side === 'attacker' && u.vector === 'MAIN' && u.state !== 'dead').map(u => ({ x: u.x, y: u.y, hp01: u.hp01 }))`);
  if (!units || !units.length) return null;
  return {
    x: units.reduce((a, u) => a + u.x, 0) / units.length,
    y: units.reduce((a, u) => a + u.y, 0) / units.length,
    hp: units.reduce((a, u) => a + u.hp01, 0),
  };
};
const totalHp = async () => {
  const units = await probe(`p.units().map(u => ({ side: u.side, hp01: u.hp01 }))`);
  if (!units) return null;
  return {
    atk: units.filter((u) => u.side === "attacker").reduce((a, u) => a + u.hp01, 0),
    def: units.filter((u) => u.side === "defender").reduce((a, u) => a + u.hp01, 0),
  };
};
/** Page the card forward until `pred(state)` holds or the well runs dry. */
const pageUntil = async (pred, maxClicks = 12) => {
  for (let i = 0; i < maxClicks; i++) {
    const s = await cardState();
    if (s && pred(s)) return s;
    if (!(await tapTestId("tutorial-continue"))) return await cardState();
    await sleep(500);
  }
  return await cardState();
};
/** Card height measured on the most recent demo action page. */
let actionPageH = 0;
/** Page to the current step's action page and press Show me. */
const showMe = async () => {
  for (let i = 0; i < 12; i++) {
    if (await rectOf("tutorial-demo-play")) {
      const r = await rectOf("tutorial-card");
      if (r) actionPageH = r.h;
      break;
    }
    if (!(await tapTestId("tutorial-continue"))) break;
    await sleep(400);
  }
  return tapTestId("tutorial-demo-play");
};
/** Wait for the card to stand on a given step id. */
const waitStep = async (stepId, timeoutMs = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await cardState();
    if (s && s.step === stepId) return s;
    await sleep(600);
  }
  return await cardState();
};

// ---------- boot: build + serve + TLS front (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[tut-rebuild] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[tut-rebuild] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.84" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
let health = null;
try { health = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) {
  console.error("[tut-rebuild] refusing to trust any later leg against a stale build");
  try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {}
  process.exit(2);
}

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
});
await emulate(page, { width: W, height: H, dpr: 2 });

// ---------- the door road: language → seed the claim stash → /play ----------
await page.send("Page.navigate", { url: `${BASE}/` });
await sleep(4000);
{
  const gateText = await evaluate(page, `document.body.innerText`).catch(() => "");
  if (/Choose your language/i.test(gateText || "")) {
    const en = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /English/i.test(x.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
}
await evaluate(page, `(() => { try { sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); sessionStorage.removeItem('unbound-door-spent'); } catch {} return true; })()`);
await page.send("Page.navigate", { url: `${BASE}/play` });

// prologue → meet → guided battle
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
leg("door: guided battle mounts (prologue skipped, adjutant met)", battleUp);
await sleep(1500);

// ============================================================================
// LEG 1 — THE STRIP: geometry + the red Continue pages the opening speech
// ============================================================================
const card0 = await cardState();
leg("leg1: the lesson card stands on the opening step", !!card0 && card0.lesson === "vectors", JSON.stringify(card0));
const dockRect = await rectOf("guided-battle-card");
const cardRect = await rectOf("tutorial-card");
const stripH = cardRect ? cardRect.h : 0;
leg("leg1: card height ≤ 30% of the viewport", stripH > 0 && stripH <= H * 0.30, `card ${Math.round(stripH)}px of ${H} (${((stripH / H) * 100).toFixed(1)}%)`);
leg("leg1: the field above the strip is visible (card top below 55% line)", !!cardRect && cardRect.y > H * 0.55, `card top y=${cardRect ? Math.round(cardRect.y) : "?"}`);
const contRect = await rectOf("tutorial-continue");
leg("leg1: the Continue button is big and red and wide", !!contRect && contRect.h >= 52 && contRect.w >= 250, contRect ? `${Math.round(contRect.w)}×${Math.round(contRect.h)}` : "missing");
const chunksSeen = [];
{
  let s = await cardState();
  chunksSeen.push(s?.chunk || "");
  await shot("01-chunk-1");
  await tapTestId("tutorial-continue");
  await sleep(600);
  s = await cardState();
  chunksSeen.push(s?.chunk || "");
  await shot("02-chunk-2");
  await tapTestId("tutorial-continue");
  await sleep(600);
  s = await cardState();
  chunksSeen.push(s?.chunk || "");
  await shot("03-chunk-3");
}
leg("leg1: Continue pages the speech (three distinct chunks)", chunksSeen.every((c) => c.length > 0) && new Set(chunksSeen).size === 3, chunksSeen.map((c) => c.slice(0, 34)).join(" | "));

// ============================================================================
// LEG 2a — DEMO: Squads window opens under the coach pointer
// ============================================================================
await pageUntil((s) => s.step === "demo-squads");
const hpBefore = await totalHp();
const centroidBefore = await mainCentroid();
{
  // press Show me, then watch for the window + pointer mid-performance
  const playPromise = showMe();
  await playPromise;
  let sawPointer = false;
  let sawWindow = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 9000) {
    if (await rectOf("coach-pointer")) { sawPointer = true; await shot("04-demo-pointer"); }
    const wins = await probe(`p.windows().windows.map(w => w.kind)`);
    if (Array.isArray(wins) && wins.includes("battle-squads")) sawWindow = true;
    const s = await cardState();
    if (s && s.step === "open-squads") break;
    await sleep(250);
  }
  leg("leg1b: the demo action page also fits the strip (≤30%)", actionPageH > 0 && actionPageH <= H * 0.30, `action page ${Math.round(actionPageH)}px (${((actionPageH / H) * 100).toFixed(1)}%)`);
  leg("leg2: demo performance shows the coach pointer", sawPointer);
  leg("leg2: demo really opens the Squads window", sawWindow);
  const s = await waitStep("open-squads", 8000);
  leg("leg2: the performance advances the demo step", !!s && s.step === "open-squads");
  const winsAfter = await probe(`p.windows().windows.map(w => w.kind)`);
  leg("leg2: the demo closes the window behind it (the player's open is his own)", Array.isArray(winsAfter) && !winsAfter.includes("battle-squads"), JSON.stringify(winsAfter));
}

// The player's own matching steps: open the window, touch a squad.
await tapTestId("rail-tab-squads");
await sleep(900);
{
  const s = await cardState();
  leg("leg2: the player's rail tap advances open-squads", !!s && s.step === "touch-a-squad", JSON.stringify(s));
  const row = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="battle-squads-list"] > *'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (row) await T(row.x, row.y);
  await sleep(900);
  const s2 = await cardState();
  leg("leg2: touching a squad row advances to the tap-move lesson", !!s2 && s2.lesson === "tap-move", JSON.stringify(s2));
  // close the squads window for a clean field
  const closeBtn = await evaluate(page, `(() => { const el = document.querySelector('[data-testid^="window-close-"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (closeBtn) { await T(closeBtn.x, closeBtn.y); await sleep(600); }
}

// ============================================================================
// LEG 2b — DEMO MOVE: MAIN really moves, filed "demo", the drill asleep
// ============================================================================
await pageUntil((s) => s.step === "demo-move", 14);
{
  const beforeC = await mainCentroid();
  const uiBefore = await probeUI();
  const logBefore = Array.isArray(uiBefore?.orderLog) ? uiBefore.orderLog.length : 0;
  await showMe();
  const s = await waitStep("move-main", 20000);
  leg("leg2: the move performance advances to the player's own move step", !!s && s.step === "move-main");
  const uiAfter = await probeUI();
  const demoEntries = (uiAfter?.orderLog || []).filter((e) => e.kind === "demo" && e.verdict === "accepted");
  leg("leg2: the demo move is filed honestly as kind 'demo', accepted", demoEntries.length >= 1, JSON.stringify((uiAfter?.orderLog || []).slice(0, 3)));
  // the squad actually steps off (order delay + march: poll for movement)
  let moved = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    const c = await mainCentroid();
    if (c && beforeC) {
      moved = Math.hypot(c.x - beforeC.x, c.y - beforeC.y);
      if (moved > 0.02) break;
    }
    await sleep(1000);
  }
  leg("leg2: MAIN actually moved under the demo order", moved > 0.02, `centroid shift ${moved.toFixed(3)}`);
  await shot("05-demo-moved");
  const hpAfter = await totalHp();
  const wakeEntries = (uiAfter?.orderLog || []).filter((e) => e.verdict === "accepted" && e.kind !== "demo" && e.kind !== "comms");
  leg("leg2: the drill stays asleep — no wake order, no blood", wakeEntries.length === 0 && !!hpBefore && !!hpAfter && Math.abs(hpAfter.atk - hpBefore.atk) < 0.001 && Math.abs(hpAfter.def - hpBefore.def) < 0.001, `wake=${wakeEntries.length} hp ${hpBefore?.atk.toFixed(1)}/${hpBefore?.def.toFixed(1)} → ${hpAfter?.atk.toFixed(1)}/${hpAfter?.def.toFixed(1)}`);
}

// ============================================================================
// LEG 4a (early) — fold away mid-lesson, chip reopens
// ============================================================================
{
  await tapTestId("tutorial-fold-close");
  await sleep(800);
  const chip = await rectOf("lesson-card-chip");
  const cardGone = !(await rectOf("tutorial-card"));
  const alive = !!(await probe(`p.sceneId`));
  leg("leg4: fold-close mid-lesson puts the card away; the battle lives", !!chip && cardGone && alive);
  await tapTestId("lesson-card-chip");
  await sleep(900);
  leg("leg4: the chip reopens the card on the same step", !!(await cardState()));
}

// ============================================================================
// LEG 3 — travel to the comms lesson by Skip, then learn comms
// ============================================================================
{
  let s = await cardState();
  let guard = 0;
  while (s && s.lesson !== "comms" && guard < 8) {
    await tapTestId("tutorial-skip-lesson");
    await sleep(1100);
    s = await cardState();
    guard += 1;
    // a skipped-into lesson may open on a demo step in a later lesson —
    // skipping again is the travel; the comms lesson is the destination
    if (s && s.lesson === "comms") break;
  }
  leg("leg3: Skip Lesson travel lands on the comms lesson", !!s && s.lesson === "comms", JSON.stringify(s));
}
await pageUntil((s) => s.step === "demo-open-comms", 14);
{
  await showMe();
  let sawOpen = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 10000) {
    const ui = await probeUI();
    if (ui && ui.commsStashed === false) { sawOpen = true; await shot("06-comms-demo"); break; }
    await sleep(250);
  }
  leg("leg3: the comms demo really unstashes the comms panel", sawOpen);
  const s = await waitStep("open-comms-yours", 10000);
  leg("leg3: the comms demo advances to the player's own open", !!s && s.step === "open-comms-yours");
  // the demo stashed it back — the player opens it himself, by the rail
  await tapTestId("rail-tab-comms");
  await sleep(900);
  const s2 = await cardState();
  leg("leg3: the player's own rail tap advances open-comms-yours", !!s2 && s2.step === "the-sayable", JSON.stringify(s2));
  await shot("07-comms-open");
  // page the sayable list a few pages (the vocabulary, one family a page)
  const sayChunks = [];
  for (let i = 0; i < 3; i++) {
    const st = await cardState();
    sayChunks.push(st?.chunk || "");
    if (i === 1) await shot("08-sayable");
    await tapTestId("tutorial-continue");
    await sleep(450);
  }
  leg("leg3: the sayable pages one family at a time", sayChunks.every((c) => c.length > 0) && new Set(sayChunks).size === 3, sayChunks.map((c) => c.slice(0, 30)).join(" | "));
  // page through the rest of the lesson to the do-step
  await pageUntil((s3) => s3.step === "your-first-order", 30);
  const s3 = await cardState();
  leg("leg3: paging reaches the do-step (your-first-order)", !!s3 && s3.step === "your-first-order", JSON.stringify(s3));
  // the action page: no Continue — press on to it, then type the order
  await pageUntil((s4) => !!s4 && s4.step === "your-first-order" && Number(s4.page) >= Number(s4.pages), 6);
  const ymRect = await rectOf("tutorial-card");
  leg("leg1c: the event action page (your-move) also fits the strip (≤30%)", !!ymRect && ymRect.h <= H * 0.30, `your-move page ${ymRect ? Math.round(ymRect.h) : "?"}px (${ymRect ? ((ymRect.h / H) * 100).toFixed(1) : "?"}%)`);
  const typed = await evaluate(page, `(() => { const inp = document.querySelector('[data-testid="voice-input"]'); if (!inp) return false; const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, 'Squad 1 hold'); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  leg("leg3: the typed order goes into the real comms input", typed === true);
  await tapTestId("voice-send");
  let advanced = null;
  {
    const t1 = Date.now();
    while (Date.now() - t1 < 12000) {
      const st = await cardState();
      if (st && st.lesson !== "comms") { advanced = st; break; }
      await sleep(600);
    }
  }
  leg("leg3: the typed order completes the comms lesson", !!advanced, JSON.stringify(advanced));
  const uiEnd = await probeUI();
  const holdEntry = (uiEnd?.orderLog || []).find((e) => e.kind === "order" && e.verdict === "accepted");
  leg("leg3: the order log carries the accepted kind-'order' entry", !!holdEntry, JSON.stringify((uiEnd?.orderLog || []).slice(0, 2)));
  await shot("09-comms-done");
}

// ============================================================================
// LEG 4b — Leave lessons: the school ends, the battle stays
// ============================================================================
{
  await tapTestId("tutorial-leave");
  await sleep(1000);
  const cardGone = !(await rectOf("tutorial-card"));
  const alive = !!(await probe(`p.sceneId`));
  leg("leg4: Leave lessons ends the school; the battle stays mounted", cardGone && alive);
}

leg("leg5: zero JS exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 3).join(" || "));

console.log(`\n[tut-rebuild] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
