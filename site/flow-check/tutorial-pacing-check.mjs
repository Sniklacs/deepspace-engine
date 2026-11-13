// ============================================================================
// TUTORIAL PACING CHECK (Nov 13 2026, owner's ruling: THE DWELL).
//
// "He had windows pop up, and then bam, they were gone again — slow it
// way down." Refined: teaching surfaces on the lesson path dwell
// TUTORIAL_DWELL_MS = 30 s, then leave on their own; a tap dismisses
// instantly. This drive walks the REAL door road on a fresh profile at
// 390×844 against a locally served build of THIS branch (health asserts
// serverBuild == HEAD) and measures, with a clock, on the opening
// guided battle:
//
//   A. SQUADS DEMO — the window Vaskar opens stands ~30 s (not ~2 s):
//      still standing at +12 s with the coach pointer gone and the
//      card still on the demo step; gone on its own by ~30 s, and only
//      then does the step hand over to the player.
//   D. BUBBLES — a comms bubble in the guided battle (the adjutant's
//      lines, order confirmations) is still standing at +6 s; the
//      live-fire second no longer applies in the school.
//   B. COMMS DEMO — the radio Vaskar unstashes stands open ~30 s
//      before it is stashed back for the player's own opening.
//   C. INSTANT DISMISSAL — on the Commands demo, the player's own tap
//      on the window's ✕ takes it away at once (≤2.5 s) and the step
//      completes on his tap, not on the clock.
//
// PACING_MODE=before runs the same road against the pristine tree and
// asserts the OLD timings (window gone in seconds) — the before/after
// pair is the proof. In before mode legs A/B assert the fast death and
// C is skipped (there was no standing window to dismiss).
//
// Run: cd site && FLOW_BIND_IP=127.0.0.109 bun flow-check/tutorial-pacing-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const MODE = process.env.PACING_MODE || "after";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-tutorial-pacing/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4761);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-tutorial-pacing-${MODE}`;
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[tut-pacing:${MODE}] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, Math.round(x), Math.round(y)); } catch {} };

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
const winKinds = async () => (await probe(`p.windows().windows.map(w => w.kind)`)) || [];
const bubbles = () => evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="comms-bubble-"]')].filter(e => /^comms-bubble-\\d+$/.test(e.getAttribute('data-testid'))).map(e => ({ id: e.getAttribute('data-testid'), text: (e.textContent || '').trim().slice(0, 60) })))()`).catch(() => []);

const pageUntil = async (pred, maxClicks = 12) => {
  for (let i = 0; i < maxClicks; i++) {
    const s = await cardState();
    if (s && pred(s)) return s;
    if (!(await tapTestId("tutorial-continue"))) return await cardState();
    await sleep(500);
  }
  return await cardState();
};
const showMe = async () => {
  for (let i = 0; i < 12; i++) {
    if (await rectOf("tutorial-demo-play")) break;
    if (!(await tapTestId("tutorial-continue"))) break;
    await sleep(400);
  }
  return tapTestId("tutorial-demo-play");
};
const waitStep = async (stepId, timeoutMs = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await cardState();
    if (s && s.step === stepId) return s;
    await sleep(500);
  }
  return await cardState();
};

// ---------- boot: build + serve + TLS front (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[tut-pacing:${MODE}] building the current tree (vite build, draconians world env)…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error(`[tut-pacing:${MODE}] dist server never came up`); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.109" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
let health = null;
try { health = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) {
  console.error(`[tut-pacing:${MODE}] refusing to trust any later leg against a stale build`);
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

// ===========================================================================
// LEG A — THE SQUADS DEMO: the window stands for the dwell
// ===========================================================================
await pageUntil((s) => s.step === "demo-squads");
await showMe();
let tOpenA = 0;
{
  const t0 = Date.now();
  while (Date.now() - t0 < 12000 && !tOpenA) {
    if ((await winKinds()).includes("battle-squads")) tOpenA = Date.now();
    else await sleep(200);
  }
}
leg("A: the demo opens the Squads window", tOpenA > 0);
let standA = 0;
if (tOpenA) {
  if (MODE === "after") {
    // +6 s: the pointing hand must be gone, the window still standing
    while (Date.now() - tOpenA < 6000) await sleep(250);
    const pointerGone = !(await rectOf("coach-pointer"));
    const stillOpen6 = (await winKinds()).includes("battle-squads");
    leg("A: at +6 s the pointer is gone but the window stands", pointerGone && stillOpen6, `pointer=${!pointerGone} window=${stillOpen6}`);
    await shot("A1-squads-standing-6s");
    // +12 s: still standing, and the card has NOT handed over yet
    while (Date.now() - tOpenA < 12000) await sleep(250);
    const stillOpen12 = (await winKinds()).includes("battle-squads");
    const s12 = await cardState();
    leg("A: at +12 s the window stands and the step has not handed over", stillOpen12 && !!s12 && s12.step === "demo-squads", `window=${stillOpen12} step=${s12?.step}`);
    await shot("A2-squads-standing-12s");
    // wait for the window to leave on its own
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) {
      if (!(await winKinds()).includes("battle-squads")) break;
      await sleep(250);
    }
    standA = Date.now() - tOpenA;
    leg("A: the window leaves on its own at the dwell (~30 s)", standA >= 25000 && standA <= 42000, `stood ${(standA / 1000).toFixed(1)}s`);
    const s = await waitStep("open-squads", 6000);
    leg("A: only after it leaves does the step hand over to the player", !!s && s.step === "open-squads", JSON.stringify(s));
  } else {
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      if (!(await winKinds()).includes("battle-squads")) break;
      await sleep(200);
    }
    standA = Date.now() - tOpenA;
    leg("A(before): the window died in seconds (the owner's complaint)", standA > 0 && standA < 8000, `stood ${(standA / 1000).toFixed(1)}s`);
    const s = await waitStep("open-squads", 8000);
    leg("A(before): the step handed over with the window's death", !!s && s.step === "open-squads");
  }
}

// The player's own matching steps (both modes): open the window, touch a squad.
await tapTestId("rail-tab-squads");
await sleep(900);
{
  const s = await cardState();
  leg("player: his own rail tap advances open-squads", !!s && s.step === "touch-a-squad", JSON.stringify(s));
  const row = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="battle-squads-list"] > *'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (row) await T(row.x, row.y);
  await sleep(900);
  const s2 = await cardState();
  leg("player: touching a squad row reaches the tap-move lesson", !!s2 && s2.lesson === "tap-move", JSON.stringify(s2));
  const closeBtn = await evaluate(page, `(() => { const el = document.querySelector('[data-testid^="window-close-"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (closeBtn) { await T(closeBtn.x, closeBtn.y); await sleep(600); }
}

// ===========================================================================
// LEG D — a guided-battle bubble outlives the live-fire second
// (rides the demo-move: the judged demo order posts to the channel)
// ===========================================================================
await pageUntil((s) => s.step === "demo-move", 14);
await showMe();
{
  // find a bubble, then watch the same bubble's life
  let bubble = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 12000 && !bubble) {
    const bs = await bubbles();
    if (bs && bs.length) bubble = bs[0];
    else await sleep(250);
  }
  leg("D: a comms bubble stands in the guided battle", !!bubble, bubble ? bubble.text : "none seen");
  if (bubble) {
    const seenAt = Date.now();
    if (MODE === "after") {
      while (Date.now() - seenAt < 6000) await sleep(300);
      const still = (await bubbles()) || [];
      leg("D: the same bubble is still standing at +6 s (it died at +1 s before)", still.some((b) => b.id === bubble.id), bubble.id);
      await shot("D1-bubble-standing-6s");
    } else {
      let goneAt = 0;
      const t1 = Date.now();
      while (Date.now() - t1 < 6000) {
        const bs = (await bubbles()) || [];
        if (!bs.some((b) => b.id === bubble.id)) { goneAt = Date.now(); break; }
        await sleep(200);
      }
      leg("D(before): the bubble died at the live-fire second", goneAt > 0 && goneAt - seenAt < 3500, goneAt ? `lived ~${((goneAt - seenAt) / 1000).toFixed(1)}s from first sight` : "never died in 6s");
    }
  }
  const s = await waitStep("move-main", 15000);
  leg("D: the move demo still advances to the player's move step", !!s && s.step === "move-main", JSON.stringify(s));
}

// ===========================================================================
// LEG B — THE COMMS DEMO: the radio stands open for the dwell
// ===========================================================================
{
  let s = await cardState();
  let guard = 0;
  while (s && s.lesson !== "comms" && guard < 8) {
    await tapTestId("tutorial-skip-lesson");
    await sleep(1100);
    s = await cardState();
    guard += 1;
    if (s && s.lesson === "comms") break;
  }
  leg("B: Skip Lesson travel lands on the comms lesson", !!s && s.lesson === "comms", JSON.stringify(s));
}
await pageUntil((s) => s.step === "demo-open-comms", 14);
await showMe();
let tOpenB = 0;
{
  const t0 = Date.now();
  while (Date.now() - t0 < 12000 && !tOpenB) {
    const ui = await probeUI();
    if (ui && ui.commsStashed === false) tOpenB = Date.now();
    else await sleep(200);
  }
}
leg("B: the comms demo unstashes the radio", tOpenB > 0);
if (tOpenB) {
  if (MODE === "after") {
    while (Date.now() - tOpenB < 8000) await sleep(250);
    const ui8 = await probeUI();
    leg("B: at +8 s the radio still stands open (it was re-stashed at ~+3.6 s)", !!ui8 && ui8.commsStashed === false);
    await shot("B1-radio-standing-8s");
    const t0 = Date.now();
    let tCloseB = 0;
    while (Date.now() - t0 < 35000) {
      const ui = await probeUI();
      if (ui && ui.commsStashed === true) { tCloseB = Date.now(); break; }
      await sleep(250);
    }
    const standB = tCloseB ? tCloseB - tOpenB : 0;
    leg("B: the radio is stashed back at the dwell (~30 s)", standB >= 25000 && standB <= 42000, `stood ${(standB / 1000).toFixed(1)}s`);
    const s = await waitStep("open-comms-yours", 6000);
    leg("B: the step hands over only after the radio is put back", !!s && s.step === "open-comms-yours", JSON.stringify(s));
  } else {
    const t0 = Date.now();
    let tCloseB = 0;
    while (Date.now() - t0 < 15000) {
      const ui = await probeUI();
      if (ui && ui.commsStashed === true) { tCloseB = Date.now(); break; }
      await sleep(200);
    }
    const standB = tCloseB ? tCloseB - tOpenB : 0;
    leg("B(before): the radio was stashed back within seconds", standB > 0 && standB < 9000, `stood ${(standB / 1000).toFixed(1)}s`);
    const s = await waitStep("open-comms-yours", 8000);
    leg("B(before): the step handed over with the re-stash", !!s && s.step === "open-comms-yours");
  }
}
await tapTestId("rail-tab-comms");
await sleep(900);
{
  const s2 = await cardState();
  leg("B: the player's own rail tap still advances open-comms-yours", !!s2 && s2.step === "the-sayable", JSON.stringify(s2));
}

// ===========================================================================
// LEG C — INSTANT DISMISSAL: his tap takes a standing demo window away
// (after mode only — before, no window ever stood long enough to dismiss)
// ===========================================================================
if (MODE === "after") {
  await pageUntil((s) => s.step === "demo-commands-config", 40);
  const sC = await cardState();
  leg("C: paging reaches the commands demo step", !!sC && sC.step === "demo-commands-config", JSON.stringify(sC));
  await showMe();
  let tOpenC = 0;
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 12000 && !tOpenC) {
      if ((await winKinds()).includes("commands")) tOpenC = Date.now();
      else await sleep(200);
    }
  }
  leg("C: the demo opens the Commands window", tOpenC > 0);
  if (tOpenC) {
    // let the pointing finish, then dismiss it by hand well inside the dwell
    while (Date.now() - tOpenC < 6000) await sleep(250);
    await shot("C1-commands-standing");
    const closeBtn = await evaluate(page, `(() => { const els = [...document.querySelectorAll('[data-testid^="window-close-"]')].filter(e => e.offsetParent); if (!els.length) return null; const r = els[els.length - 1].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    leg("C: the standing window carries its close door", !!closeBtn);
    if (closeBtn) {
      const tapAt = Date.now();
      await T(closeBtn.x, closeBtn.y);
      let goneAt = 0;
      while (Date.now() - tapAt < 6000) {
        if (!(await winKinds()).includes("commands")) { goneAt = Date.now(); break; }
        await sleep(150);
      }
      leg("C: his tap takes the window away at once", goneAt > 0 && goneAt - tapAt <= 2500, goneAt ? `gone in ${((goneAt - tapAt) / 1000).toFixed(1)}s` : "still standing at +6s");
      const s = await waitStep("configure-your-voice", 6000);
      leg("C: the performance completes on his tap, not the clock", !!s && s.step === "configure-your-voice", JSON.stringify(s));
    }
  }
}

leg("zero JS exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 3).join(" || "));

console.log(`\n[tut-pacing:${MODE}] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
