// ============================================================================
// THE FLOW CREW — standing flow-check harness (design/flow-checklist.md).
//
// Charter (Hans, Oct 14 2026): "a crew that that's all they do is just go
// through the game and check things — check flow, check flow, check flow,
// constantly… if things don't work when you press it, that's annoying."
//
// This harness presses things at phone size (390×844, touch) on a FRESH
// profile against a locally served build of the current tree, and prints the
// checklist's pass/fail table. It builds nothing and fixes nothing: a FAIL is
// a bug report with evidence (what was pressed, what was expected, what
// happened instead, screenshot in flow-check/shots/).
//
// Run:   cd site && bun flow-check/run.mjs
// Env:   BASE=http://127.0.0.1:4517  — point at an already-running server
//        (default: the harness builds the tree with `bun x vite build` and
//        serves dist/ on FLOW_PORT=4517 via flow-check/serve-dist.mjs;
//        FLOW_SKIP_BUILD=1 reuses the previous build)
//        In the default mode the browser runs ON the draconians world
//        (https://the-unbound-draconians.vercel.app served locally by
//        flow-check/tls-front.mjs; FLOW_WORLD_HOST overrides the world)
//        and reaches live worlds through a loopback egress forwarder
//        (flow-check/egress-proxy.mjs) — see lib.mjs for why.
//        FLOW_PROFILE=/home/hatch/workspace/.flow-profile — browser profile
//        dir (never /tmp on this box: a 512MB tmpfs that fills and wedges Chrome)
//        FLOW_FRESH=1 — wipe the profile first (default: fresh every run)
//
// Verdicts: PASS · FAIL · KNOWN (red, owned by a named in-flight fix — see
// KNOWN_FIXES; the crew re-checks until it flips) · MANUAL (not honestly
// automatable; the exact taps are in design/flow-checklist.md and in the
// run report). Results also land in flow-check/last-run.md.
// Exit code: number of unowned FAILs (0 = nothing new is broken).
//
// REPAIR (Nov 19 2026, flow-rig crew — the harness, not the product): the
// Nov 18 re-run convicted three rig defects, each proven from the rig's
// own screenshots and logs, and this pass codes their fixes in:
//  1. The adjutant's cards (Meet / Watch offer / Appointment) are now
//     dismissed through their own controls by dismissAdjutantCards() —
//     the Nov 18 doctrine, which had only ever lived in the daily job's
//     text while this file graded the card's portrait as every surface
//     past founding.
//  2. The globe family aims at this build's real surface: the world map
//     is a DOM-chromed stage ([data-testid=world-stage], ALT band menu,
//     Legend panel, search, zoom buttons) over a canvas-painted disc,
//     and __markers ride the canvas in BACKING pixels (divide by the
//     backing/CSS ratio — the StarMap __planets conversion markerTaps
//     was missing, which sent its aimed taps up to 2× too far).
//  3. Settings is entered through the labelled header door
//     ([data-testid=settings-door]) and the avatar checks judge the
//     uploaded face itself (an <img> with a data: URL), not page text.
//  Battle reach is the player's own new-player path: Arena → the guided
//  first battle ([data-testid=arena-guided-battle]).
//
// HARDENING (Nov 19 2026, rig-harden crew — the harness, not the
// product): single runs still wobbled on rig-side races (the rig-23
// proof went PASS 24 · FAIL 3 · MANUAL 9 against proof6's 30/1/5,
// every point of the spread on empty reads, not product). A check that
// cannot reach its evidence now SAYS SO instead of convicting on it:
//  1. Marker-consuming checks (2.5, 2.6, 2.8, and 3.1 through
//     probeForSheet) poll for a non-empty canvas __markers field
//     (awaitMarkers, ~8s) before judging. If the field stays empty
//     while the Legend's own rows stand populated, the check grades
//     MANUAL ("marker field unreadable this run") — never FAIL on an
//     empty field. The rig-23 run FAILed 2.8 on an empty field and the
//     red cascaded through 3.1/3.2/4.1/4.2 as garbage verdicts.
//  2. Check 2.3 carries its own evidence: elementFromPoint at every tap
//     point and the raw before/after state read of every row go in the
//     log ([diag] 2.3 lines), and a dead read screenshots the Legend
//     panel (shots/legend-dead.png) with the evidence quoted in the
//     verdict note — the "World sites"/"T1" rows are hand-proven
//     alive, so a dead read must name what the tap actually met. The
//     first instrumented run named the remaining cause with that
//     evidence: the module's FIRST VISIT walkthrough card standing
//     over the panel's lower rows, which the loop's in-loop dismissal
//     didn't cover — 2.3's loop now dismisses it in-loop too.
//  3. Check 6.3 no longer falls back to measuring a stranger element
//     when its store-dialog hunt misses: a missed hunt grades MANUAL
//     (NOT REACHED). It FAILs only on a verified-open store dialog
//     that carries no exit, or an exit measured under 44px on the
//     dialog itself. The rig-23 run measured a random 136×36 element
//     with no dialog open and called it the store's exit.
//
// CORRECTION (Nov 21 2026, flow-probe-fix crew — the harness, not the
// product): the Nov 21 daily run's three reds (2.8, 2.10, 3.1) were all
// probe defects, hand-proven against live TEST (verdict:
// ~/workspace/flow-red-verdict-2026-11-21.md). The Nov 19 REPAIR note's
// item 2 above is WRONG in its premise: canvas __markers ride in CSS
// pixels — WorldGlobe's hitTest compares CSS-px tap points against
// them directly — and the backing/CSS ratio the harness divided by is
// set by the graphics pixel budget (1.064 at 390×844, 0.532 at
// 720×1640 on Nov 21), not by any coordinate space. (StarMap's
// __planets is a different hook in a different space: planetPoints
// keeps its division — removing it flipped 1.2 red in this pass's
// first proof run, Nov 21 2026; see the note at planetPoints.)
// This pass codes the verdict's fix list:
//  1. Every reader of __markers (2.5's spread, 2.6's centroid,
//     markerTaps) aims at rect-origin + the RAW value.
//  2. probeForSheet re-reads the marker field before EVERY tap (its own
//     selections fly the camera and move every other marker) and
//     verifies elementFromPoint is the globe canvas before tapping —
//     a covered point is cleared and re-verified, never tapped blind;
//     clearGlobeOverlays now verifies the Legend panel actually closed.
//  3. Step 2.10 establishes the arena sheet's state itself instead of
//     trusting 2.8's arenaSheetSeen flag (2.8 closes the sheet it found;
//     the flag described a sheet that no longer stood).
//  4. Zombie-Chrome guards: lib.launchChrome refuses a CDP port that
//     already answers before spawn and asserts the launched Chrome is
//     still alive after attach (a dead process means the endpoint
//     belongs to an orphan); one killRig() registered on every exit
//     path (exit / SIGINT / SIGTERM / uncaught / unhandled) kills the
//     run's own Chrome, server and TLS front by PID.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, wheel, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4517);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const BOOT_SERVER = !process.env.BASE;
// In the default self-served mode the browser must be ON the draconians
// deployment (https://<WORLD_HOST>, served locally by flow-check/
// tls-front.mjs): the game's world-pick compares the picked world's URL
// origin with the page's origin — same origin founds locally, any other
// origin navigates away to that world's LIVE deployment. On a bare
// 127.0.0.1 origin every claim sailed off to the live site, so founding
// never happened here and every downstream journey graded a logged-out
// landing page. With BASE given explicitly there is no emulation: the
// harness grades whatever BASE points at, as before.
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const EMULATE_WORLD = BOOT_SERVER;
const BASE = process.env.BASE || (EMULATE_WORLD ? `https://${WORLD_HOST}` : LOCAL_BASE);
/** The emulated deployment's identity (game/servers.ts + the world cases
 *  in build-vercel.sh). Exported BOTH to the vite build (the client bakes
 *  it: vite.config `define.__WORLD_ENV__`) and to the local server at
 *  runtime (the server reads process.env; serve-dist's /api/health
 *  reports it, exactly as the wrapper would). Without the build-time
 *  half, the client falls back to the watchers-beta defaults, offers a
 *  Watcher legend on the Draconians deployment, and the server's race
 *  lock rejects the founding — build-vercel.sh's own header documents
 *  that dead-button failure. */
const WORLD_ENV_BY_HOST = {
  "the-unbound-chi.vercel.app": { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "The Watchers debug world — the beta test bed. This world belongs to the Fallen Teachers, and only Watcher colonies may be founded here.", DEBUG_WORLD: "true" },
  "the-unbound-draconians.vercel.app": { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" },
  "the-unbound-grays.vercel.app": { WORLD_ID: "grays-world", WORLD_NAME: "The Gray Enclaves", RACE_LOCK: "grays", WORLD_TAGLINE: "The Grays world — fragile minds, formidable tech. Only Gray colonies may be founded here.", DEBUG_WORLD: "false" },
  "the-unbound-nephilim.vercel.app": { WORLD_ID: "nephilim-world", WORLD_NAME: "The Highlands", RACE_LOCK: "nephilim" },
  "the-unbound-anunnaki.vercel.app": { WORLD_ID: "anunnaki-world", WORLD_NAME: "The Gilded Courts", RACE_LOCK: "anunnaki" },
  "the-unbound-ashtar.vercel.app": { WORLD_ID: "ashtar-world", WORLD_NAME: "The Accord", RACE_LOCK: "ashtar" },
};
const WORLD_ENV = EMULATE_WORLD ? (WORLD_ENV_BY_HOST[WORLD_HOST] || {}) : {};
// NOT /tmp: on this box /tmp is a 512MB tmpfs that the whole night's
// browsers filled to 100% — a full /tmp wedges Chrome mid-run and traps it
// at launch ("disk is full" in chrome's own log). The profile lives on the
// real filesystem and is wiped fresh each run.
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile";
const W = 390, H = 844;

/** Reds that a named crew already owns. When their fix lands, the line
 *  flips PASS and the entry becomes dead weight — delete it. A red NOT in
 *  this map is a NEW FIND and goes to the top of the report.
 *  Oct 14 founding note: all five fix waves landed the same night (battle
 *  4d51c7b, sound 6c315d9, avatar/store/click-law fd920a5, tutorial 8dffd9c,
 *  globe/exploration 8a33c9c, world stage f9c4937) — the map starts EMPTY
 *  and every line grades on merit. Add an entry only with a named owner
 *  and a fix actually in flight. */
const KNOWN_FIXES = {};

const results = [];
const exceptions = [];
let currentStep = null; // { id, since } — the watchdog's eyes
let writeReport = null; // assigned at the bottom; the watchdog calls it early
function record(id, name, status, note = "", raw = false) {
  // `raw` verdicts (a wedged page, a harness-level error) are never
  // relabelled KNOWN — an owned fix explains a verdict, not a freeze.
  if (status === "FAIL" && !raw && KNOWN_FIXES[id]) status = "KNOWN";
  results.push({ id, name, status, note });
  const tag = { PASS: "PASS ", FAIL: "FAIL ", KNOWN: "KNOWN", MANUAL: "MANUAL" }[status];
  console.log(`${tag}  ${id}  ${name}${note ? " — " + note : ""}`);
}
async function step(id, name, fn) {
  if (aborted) { record(id, name, "MANUAL", "run aborted — environment starved at boot (see 0.1)"); return undefined; }
  currentStep = { id, since: Date.now() };
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    const msg = String(err.message || err).slice(0, 220);
    const wedged = /CDP timeout/.test(msg);
    record(id, name, "FAIL", wedged ? `PAGE WEDGED — ${msg}` : msg, wedged);
    if (wedged) await recover().catch(() => {});
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  } finally {
    currentStep = null;
  }
}
const manual = (note) => ({ status: "MANUAL", note });
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

// ---------- DOM helpers (house style: visible = offsetParent) ----------
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled, pressed: b.getAttribute('aria-pressed') };
})()`);
const visibleButtons = () => evaluate(page, `(() => [...document.querySelectorAll('button, [role="button"], a')]
  .filter(x => x.offsetParent)
  .map(x => { const r = x.getBoundingClientRect(); return { text: (x.textContent || x.getAttribute('aria-label') || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) }; })
  .filter(b => b.text))()`);
const sheetOpen = () => evaluate(page, `(() => {
  const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3'));
  return el ? { title: el.querySelector('h3').textContent.trim(), text: el.innerText.slice(0, 400) } : null;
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
async function waitFor(re, ms = 12000, label = "") {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (re.test(t)) return true;
    await sleep(600);
  }
  throw new Error(`timed out waiting for ${label || re}`);
}
const hash = (s) => createHash("sha1").update(s).digest("hex").slice(0, 10);
/** Dev-mode cold compile makes fixed sleeps lie. Poll until the app has
 *  actually rendered a recognizable surface (or give up honestly). */
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
/** Positive proof we're inside the game — the auth screen's own copy
 *  ("Found a Colony", "Colony name") and the star map's canvas must never
 *  count as "in game". Only the main shell's World nav does. */
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
/** The star map stores its live hit-map on the canvas (the game's own
 *  hitTest reads it) — planet centres in CSS pixels, ready to tap. */
const planetPoints = () => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  if (!c || !c.__planets) return null;
  const r = c.getBoundingClientRect();
  // __planets rides in the StarMap canvas's BACKING space — this
  // division IS a real conversion here, unlike __markers (WorldGlobe
  // CSS px, see markerTaps). The two hooks genuinely differ; proven
  // empirically Nov 21 2026: 1.2 is green with the division (Nov 21
  // daily) and went red the one run it was removed (flow-probe-fix
  // first proof run — reverted same day).
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
/** Which rooms the run actually reached — downstream lines that depend on
 *  a room report MANUAL (not reached) instead of a fake FAIL/PASS. */
const reached = { explore: false, store: false, settings: false };
let ACCOUNT = "";
let recoveryUsed = false;
let envStarved = false; // ERR_INSUFFICIENT_RESOURCES at boot = lab failure, not a game verdict
let aborted = false;
/** A wedged page gets ONE recovery per run: reload + re-enter with the
 *  run's account (a real player kills and reopens the app). The wedge
 *  itself stays on the record as a FAIL — recovery only lets the rest of
 *  the checklist keep checking. */
async function recover() {
  if (recoveryUsed || !ACCOUNT) return;
  recoveryUsed = true;
  console.log("[flow] page wedged — attempting the one recovery (reload + re-enter)");
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {});
  if (!(await waitReady(60000))) return;
  // The language overlay reappears over the sign-in form until completed —
  // finish it first or every tap below lands on the wrong layer.
  if (/Choose your language/i.test(await bodyText().catch(() => ""))) {
    const en = await findBtn(/English/i).catch(() => null);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i).catch(() => null);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(2500); }
  }
  const t = await bodyText().catch(() => "");
  if (/Log In|Create an account/i.test(t) && !/Sealed System/i.test(t)) {
    const login = await findBtn(/Log In/i).catch(() => null);
    if (login) { await tap(page, login.x, login.y); await sleep(1200); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT).catch(() => {});
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass").catch(() => {});
    const b = await findBtn(/Log In|Create Account|Enter/i).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(5000); }
  }
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });

let serverProc = null;
let tlsProc = null;
if (BOOT_SERVER) {
  // Ports 4517 (serve) + 9555 (chrome) are flow-crew private: reap any
  // orphan a crashed earlier run left on them before booting our own.
  // 443 (the TLS front) joins the reap in emulation mode.
  const reapPorts = [`${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`];
  if (EMULATE_WORLD) reapPorts.push("443/tcp");
  try { execFileSync("fuser", ["-k", ...reapPorts], { stdio: "ignore" }); } catch {}
  await sleep(1000);
  // The house pattern (globe-qa, the gauntlet) drives the BUILT bundle, not
  // vite dev: under dev, server-function POSTs hang silently in this repo
  // (proven Oct 14 — the sign-up button sat dead for 18s with no error).
  // So: build the current tree, then serve dist/ on our own port.
  if (process.env.FLOW_SKIP_BUILD !== "1") {
    console.log("[flow] building the current tree (bun x vite build, world env for the emulated deployment)…");
    execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
  }
  console.log(`[flow] serving dist on :${PORT} via flow-check/serve-dist.mjs`);
  serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
    { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
  }
  if (!up) { console.error("[flow] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
  if (EMULATE_WORLD) {
    console.log(`[flow] TLS front for ${WORLD_HOST} on 127.0.0.1:443 via flow-check/tls-front.mjs`);
    tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
      { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    tlsProc.stdout.on("data", (d) => process.stdout.write(d));
    tlsProc.stderr.on("data", (d) => process.stderr.write(d));
    // Readiness = a TCP connect to 443 succeeds (the cert is self-signed,
    // so an HTTPS probe from here would need the browser's ignore flag).
    // The front binds FLOW_BIND_IP (tls-front.mjs) — probe THAT address:
    // a hardcoded 127.0.0.1 probe reports "never came up" while the
    // front stands listening on the crew's own loopback (flow-rig
    // repair, Nov 19 2026 — the first proof run died on exactly this).
    const { connect } = await import("node:net");
    const BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.1";
    let frontUp = false;
    for (let i = 0; i < 30 && !frontUp; i++) {
      frontUp = await new Promise((resolve) => {
        const s = connect(443, BIND_IP);
        s.once("connect", () => { s.destroy(); resolve(true); });
        s.once("error", () => resolve(false));
      });
      if (!frontUp) await sleep(500);
    }
    if (!frontUp) {
      console.error("[flow] TLS front never came up");
      tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2);
    }
  }
}

const { proc, wsUrl } = await launchChrome(PROFILE, EMULATE_WORLD ? { worldHost: WORLD_HOST } : {});
/** One cleanup for EVERY exit path (flow-probe-fix, Nov 21 2026): the
 *  run's own Chrome, dist server and TLS front, each killed by its own
 *  PID. A run that dies without this leaves its Chrome holding the CDP
 *  port and profile; the next run then silently steers the orphan —
 *  the zombie cascade the Nov 21 verdict crew field-logged. Signal
 *  deaths never reach the old lone "exit" registration, and uncaught
 *  errors took the same unguarded road, so every path lands here. */
const killRig = () => {
  try { proc.kill("SIGKILL"); } catch {}
  if (serverProc) try { serverProc.kill("SIGKILL"); } catch {}
  if (tlsProc) try { tlsProc.kill("SIGKILL"); } catch {}
};
process.on("exit", killRig);
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => { killRig(); process.exit(sig === "SIGINT" ? 130 : 143); });
}
process.on("uncaughtException", (err) => {
  console.error(`[flow] UNCAUGHT ${err?.stack || err} — killing the rig's own processes before exit`);
  killRig();
  process.exit(1);
});
process.on("unhandledRejection", (err) => {
  console.error(`[flow] UNHANDLED REJECTION ${err?.stack || err} — killing the rig's own processes before exit`);
  killRig();
  process.exit(1);
});
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
  if (msg.method === "Network.loadingFailed" && /INSUFFICIENT_RESOURCES/.test(msg.params.errorText || "")) {
    envStarved = true;
    exceptions.push("ENV: script load failed with ERR_INSUFFICIENT_RESOURCES — the lab box is out of resources; game verdicts from this run are void");
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    // A native dialog freezes the page (and every check) until handled —
    // and it is a flow smell in its own right: the game speaks in-fiction.
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});
/** Watchdog: a wedged page must produce a report, never a hung run. */
const watchdog = setInterval(async () => {
  if (currentStep && Date.now() - currentStep.since > 300000) {
    console.error(`[flow] WATCHDOG: step ${currentStep.id} wedged >5min — writing the report and stopping`);
    clearInterval(watchdog);
    if (writeReport) { try { await writeReport(); } catch {} }
    await done(3);
  }
}, 30000);
const done = async (code) => {
  killRig();
  process.exit(code);
};

// ---------- the adjutant's cards: answered like a player answers them ----------
// Rig operation, never a graded check (flow-rig repair, Nov 19 2026).
// After founding, the adjutant's cards stand over the shell and eat every
// tap beneath them; a player answers each through its own controls, and
// so does the probe. The cards and their own exits (all data-testids in
// components/tutorial/):
//   - the Meet (adjutant-meet): "Skip" (adjutant-meet-skip-text; the ✕
//     twin is adjutant-meet-skip). It mounts a few SECONDS after founding
//     completes, so this POLLS — pass 2 of the Nov 19 re-run fired a
//     one-shot dismissal before the card stood and still graded it.
//   - the Watch offer (adjutant-watch): "I'm good" (adjutant-watch-good).
//     He pops when the probe stands still too long — exactly as he does
//     for a stuck player — so any long step can raise him.
//   - the Appointment (adjutant-appointment): "Later"
//     (adjutant-appoint-later) — the player's own deferral, which the
//     game records so he never nags again.
//   - the Settings beat card (settings-beat-card, TutorialHost): the
//     "⚙ First visit · Settings" card. It renders ABOVE the Settings
//     sheet it points at, so opening Settings by the ribbon door
//     leaves it standing over the sheet's own controls — proof run 5's
//     elementFromPoint caught 7.4's tap landing on its header. Its own
//     exits: "Not now" (settings-beat-dismiss) / ✕ (settings-beat-exit).
//   - the Prologue film (door-prologue): its standing Skip
//     (door-prologue-skip), if the story serves it at this seam.
// Returns how many cards were answered.
const dismissAdjutantCards = async (waitMs = 25000) => {
  const probe = () => evaluate(page, `(() => {
    const pick = (sel) => { const b = document.querySelector(sel); if (!b) return null; const r = b.getBoundingClientRect(); if (r.width === 0 && r.height === 0) return null; return { x: r.x + r.width / 2, y: r.y + r.height / 2, sel }; };
    return pick('[data-testid="adjutant-meet-skip-text"]')
      || pick('[data-testid="adjutant-meet-skip"]')
      || pick('[data-testid="adjutant-watch-good"]')
      || pick('[data-testid="adjutant-appoint-later"]')
      || pick('[data-testid="settings-beat-dismiss"]')
      || pick('[data-testid="settings-beat-exit"]')
      || pick('[data-testid="door-prologue-skip"]');
  })()`).catch(() => null);
  let answered = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < waitMs) {
    const hit = await probe();
    if (!hit) {
      if (answered > 0) break; // answered what stood; nothing new mounted
      await sleep(900);
      continue;
    }
    await tap(page, hit.x, hit.y);
    answered++;
    console.log(`[flow] adjutant card answered via ${hit.sel} (rig operation)`);
    await sleep(1400);
  }
  return answered;
};
// The first-visit walkthrough card leaves through its own exit
// (walk-exit, the card's ✕) — the control a player uses. The old hunts
// fished a "✕" or "FIRST VISIT" text match out of the whole page.
const dismissWalkthrough = async () => {
  for (let i = 0; i < 3; i++) {
    const has = await evaluate(page, `!!document.querySelector('[data-testid="walkthrough-card"]')`).catch(() => false);
    if (!has) break;
    const x = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="walk-exit"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null)
      || (await findBtn("✕", true).catch(() => null));
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
// Positive proof the world map stands: WorldMapView's stage, or its ALT
// readout (the map's own furniture). This build's map is DOM chrome over
// a painted disc — "a canvas exists" was the canvas-era test and graded
// a map that was never reached as a map that was broken.
const onGlobe = () => evaluate(page, `(() => !!document.querySelector('[data-testid="world-stage"]') || /ALT ·/.test(document.body.innerText || ''))()`).catch(() => false);

// ---------- the marker field: poll before judging, never convict on empty ----------
// (rig-harden, Nov 19 2026 — see the HARDENING note at the top.)
/** How many markers the canvas hook holds RIGHT NOW (null: no canvas/hook). */
const markerCount = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__markers) return null; return c.__markers.size; })()`).catch(() => null);
/** What the Legend's own rows claim exists: the counts riding the layer
 *  rows' labels ("World sites29", "Chorus sites15", "Satellites30"). The
 *  Legend reads the same state the canvas paints, so a populated Legend
 *  beside an empty marker field means the hook is unreadable this run —
 *  rig weather, not a product verdict. */
const legendSiteTotal = () => evaluate(page, `(() => [...document.querySelectorAll('button[aria-pressed]')]
  .filter(x => x.offsetParent && /sites|satellites/i.test(x.textContent))
  .reduce((a, x) => { const m = /(\\d+)\\s*$/.exec(x.textContent.trim()); return a + (m ? Number(m[1]) : 0); }, 0))()`).catch(() => 0);
/** Poll for a non-empty marker field (bounded ~8s, the harness's poll
 *  idiom): the field can read empty for whole seconds minutes into a run
 *  while the Legend stands populated. Returns the size seen, or 0 if the
 *  field never populated inside the window. */
const awaitMarkers = async (ms = 8000) => {
  const t0 = Date.now();
  let n = await markerCount();
  while ((n === null || n === 0) && Date.now() - t0 < ms) { await sleep(500); n = await markerCount(); }
  return n || 0;
};
/** The unreadable-field condition: the field stayed empty through a full
 *  poll while the Legend inventory shows markers exist. Marker-consuming
 *  checks grade MANUAL under it — never FAIL on an empty field. (Once
 *  the field is up this returns instantly, so the check is cheap on a
 *  healthy run.) */
const markerFieldDead = async () => (await awaitMarkers()) === 0 && (await legendSiteTotal()) > 0;
const MARKER_DEAD_NOTE = "marker field unreadable this run — the canvas __markers hook stayed empty through an 8s poll while the Legend inventory stands populated; the check's evidence was not honestly reachable, not failed";

// ---------- Journey 0 — arrival & founding ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "/play loads, sign-up/founding door on screen", async () => {
  if (envStarved) { aborted = true; return { status: "FAIL", note: "ENVIRONMENT STARVED — boot scripts failed with ERR_INSUFFICIENT_RESOURCES; the lab box is out of resources, this is NOT a game verdict. Re-run when the box is calm." }; }
  const t = await bodyText();
  if (!firstReady) return fail(`page never rendered a known surface within 180s (body ${t.length} chars, ${exceptions.length} exceptions)`);
  if (/Create an account|Found a Colony|Choose Your Legend|FOUNDING A COLONY|Cradle/i.test(t)) return pass(`first paint ok (${exceptions.length} exceptions so far)`);
  return fail(`unexpected first screen: ${t.slice(0, 120).replace(/\n/g, " ")}`);
});
ACCOUNT = "FlowCrew" + String(Date.now()).slice(-6);
await step("0.2", "create account answers", async () => {
  const t = await bodyText();
  if (!/Create an account/i.test(t)) {
    if (t.length > 200 && /World|Colony|Cradle|FOUNDING|Choose Your Legend/i.test(t)) return pass("returning profile — already signed in");
    return fail(`no sign-up form and no in-game markers (body ${t.length} chars) — cannot tell where we are`);
  }
  const cont = await findBtn(/continue/i);
  if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
  await sleep(300);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button after filling the form");
  if (b.disabled) return fail("Create Account stayed disabled with both fields filled");
  await tap(page, b.x, b.y);
  let advanced = false;
  for (let i = 0; i < 16 && !advanced; i++) {
    await sleep(1500);
    const t = await bodyText();
    advanced = /Choose your language|Sealed System|FOUNDING|Choose Your Legend/i.test(t) || (await inGame());
  }
  if (!advanced) return fail("pressed Create Account & Enter and the form is still there 24s later — press did not land");
  return pass("account created, flow advanced");
});
await step("0.3", "language picker: English + Continue advances", async () => {
  const t = await bodyText();
  if (!/Choose your language/i.test(t)) return pass("no language step on this path");
  const en = await findBtn(/English/i);
  if (en) { await tap(page, en.x, en.y); await sleep(600); }
  const cont = await findBtn(/Continue/i);
  if (!cont) return fail("language picker has no Continue — EXIT LAW");
  await tap(page, cont.x, cont.y);
  await sleep(3000);
  const after = await bodyText();
  if (/Choose your language/i.test(after)) return fail("pressed Continue and the language picker is still up");
  return pass("language chosen, moved on");
});
await step("0.4", "enter → the Sealed System (server select) opens", async () => {
  let t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
    t = await bodyText();
  }
  if (/Create an account/i.test(t)) {
    // The flow returns to the sign-in surface with the fields retained;
    // the same button is now the door in.
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("back at the sign-in surface with no enter button");
    await tap(page, b.x, b.y);
    await sleep(5000);
    t = await bodyText();
  }
  if (/Sealed System/i.test(t)) return pass("star map open");
  if (await inGame()) return pass("straight into the game (returning world)");
  return fail(`expected the Sealed System; screen says: ${t.slice(0, 110).replace(/\n/g, " ")}`);
});
let chosenWorld = null;
await step("1.1", "star map: six worlds orbit, drag spins the system", async () => {
  const pts = await planetPoints();
  if (!pts) return fail("no canvas hit-map (__planets) on the server select — star map not live");
  const before = hash(await screenshot(page, `${SHOTS}/starmap-before.png`));
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
  await sleep(1500);
  const after = hash(await screenshot(page, `${SHOTS}/starmap-after.png`));
  if (before === after) return fail(`drag did not spin the system (${pts.length} planets mapped)`);
  return pass(`${pts.length} worlds mapped (${pts.map((p) => p.id).join(", ")}); spin responds`);
});
await step("1.2", "tapping a world inspects it (sheet with its name)", async () => {
  const pts = await planetPoints();
  if (!pts || !pts.length) return fail("no planets to tap");
  const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
  chosenWorld = pick.id;
  await tap(page, pick.x, pick.y);
  await sleep(2800);
  const t = await bodyText();
  const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
  if (claim) return pass(`"${pick.id}" inspected; action offered: "${claim.text}"`);
  if (/offline|is down/i.test(t)) return pass(`"${pick.id}" inspected; world reported offline (refusal is out loud)`);
  return fail(`tapped planet "${pick.id}" at its mapped centre and no inspect sheet/action appeared`);
});
await step("1.3", "claim a colony → founding or the game shell", async () => {
  const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
  if (!claim) return fail("inspect sheet offers no claim/found/enter action");
  await tap(page, claim.x, claim.y);
  let landed = "";
  for (let i = 0; i < 12 && !landed; i++) {
    await sleep(1500);
    const t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) landed = "founding";
    else if (await inGame()) landed = "shell";
    else if (/offline|try another/i.test(t)) landed = "refused";
  }
  if (landed === "founding") return pass("claim → founding flow");
  if (landed === "shell") return pass("claim → straight into the game shell");
  if (landed === "refused") return manual(`claim refused — the world (${chosenWorld}) reported offline to the live health check; refusal was out loud, re-run when it reads up`);
  return fail("claim pressed; neither founding, shell, nor an out-loud refusal within 18s");
});
await step("1.4", "founding (if shown): race + name → Found The Cradle → in game", async () => {
  const t = await bodyText();
  if (!/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    if (await inGame()) return pass("already in game");
    return fail("no founding screen and not in game — founding state unknown");
  }
  // The first-visit walkthrough stands over this screen ("Got it") and
  // eats taps meant for the controls beneath — a player dismisses it,
  // and so do we, before touching anything else.
  for (let i = 0; i < 5; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(900);
  }
  const race = await findBtn(/draconian|watcher|gray|nephilim|anunnaki|ashtar/i);
  if (race) { await tap(page, race.x, race.y); await sleep(1000); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "FlowCrew Cradle");
  await sleep(500);
  // Exact match first: the loose /Found/ also matches the tutorial chip's
  // "The founding lessons…" copy, and the harness spent a morning tapping
  // the chip instead of the button.
  const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
  if (!b) return fail("no Found The Cradle button");
  if (b.disabled) return fail("Found The Cradle disabled after race + name");
  await tap(page, b.x, b.y);
  // Founding has TWO steps and the second wears the same kicker: a
  // successful Found press lands on the placement step ("Choose your
  // ground", kicker "Founding a Colony"), so waiting for the kicker
  // text to vanish reads a healthy founding as stuck. (Nov 14 2026:
  // this step failed twice on exactly that; the store crew then
  // founded three fresh accounts clean through the real buttons.)
  // Success = the placement step stands (confirm it, like a player)
  // or the founding text clears outright.
  let placed = false, left = false;
  for (let i = 0; i < 20 && !left; i++) {
    await sleep(1500);
    const t = await bodyText();
    if (!/FOUNDING A COLONY/i.test(t)) { left = true; break; }
    if (!placed && /Choose your ground/i.test(t)) {
      const got = await findBtn("Got it", true).catch(() => null);
      if (got) { await tap(page, got.x, got.y); await sleep(900); }
      const settle = await findBtn(/Settle on the surveyed ground/i) || await findBtn(/Found my colony here/i);
      if (settle) { await tap(page, settle.x, settle.y); placed = true; }
    }
  }
  if (!left) {
    const t = await bodyText().catch(() => "");
    const flash = (t.match(/[^\n]*(failed|error|refused|short)[^\n]*/gi) || []).slice(0, 2).join(" | ");
    return fail(`still on the founding screen 30s after Found The Cradle${placed ? " (placement confirmed, still standing)" : ""}${flash ? ` — visible text: ${flash}` : ""}`);
  }
  return pass(placed ? "in game (via the placement step)" : "in game");
});

// THE ADJUTANT, ANSWERED BEFORE ANYTHING PAST FOUNDING IS GRADED (rig
// operation — the Nov 18 doctrine, coded Nov 19): his intro card mounts
// a few seconds after founding and stands over the home surface; every
// journey below would grade the card instead of the surface. Wait for
// it and answer it through its own controls, like a player does.
await dismissAdjutantCards(30000);

// ---------- Journey 2 — the globe ----------
let globeButtons = [];
const goGlobe = async () => {
  // Cards first (rig operation): the adjutant's cards and the module
  // walkthrough stand over the shell and eat nav taps — the Nov 19
  // re-run's pass 1 tapped "World" straight into the Meet card and
  // graded its portrait as a broken globe. A player answers the cards,
  // then takes a door; so does the probe.
  await dismissAdjutantCards(5000);
  await dismissWalkthrough();
  // The doors: the bottom-nav "World" (the checklist's own route), or
  // the Atlas FAB (atlas-fab — the floating 🌍 that opens this map from
  // anywhere), or the old coordinate guess as a last resort.
  const wp = (await findBtn("World", true).catch(() => null))
    || (await evaluate(page, `(() => { const b = document.querySelector('[data-testid="atlas-fab"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: 'Atlas' }; })()`).catch(() => null))
    || (await findBtn(/🌍|globe/i).catch(() => null));
  if (wp) await tap(page, wp.x, wp.y); else await tap(page, W * 0.91, H * 0.96);
  // Wait until the world stage actually stands (its ALT readout is the
  // furniture) instead of sleeping blind — then answer anything the
  // walk raised (the Watch pops on dwell; pass 3's re-dismiss lesson).
  for (let i = 0; i < 10; i++) { if (await onGlobe()) break; await sleep(1200); }
  await dismissAdjutantCards(2500);
  await evaluate(page, `(() => { const got = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Got it'); if (got) got.click(); const c = document.querySelector('canvas'); if (c && c.parentElement) c.parentElement.scrollIntoView({ block: 'start' }); return true; })()`).catch(() => {});
  await sleep(1000);
};
await step("2.1", "World → the world map stands (stage + ALT readout)", async () => {
  await goGlobe();
  // This build's map: WorldMapView's stage stands full-screen with DOM
  // chrome (ALT band readout, Legend, search, zoom, Enter Cradle) over
  // a canvas-painted disc. The verdict is the STAGE + its readout; the
  // canvas is supporting evidence, not the test — the canvas-era check
  // convicted a map it had never reached (Nov 19 re-run).
  if (!(await onGlobe())) {
    const t = await bodyText();
    return fail(`pressed World and the world map never stood (no world stage, no ALT readout) — screen says: ${t.slice(0, 110).replace(/\n/g, " ")}`);
  }
  const canvas = await evaluate(page, `!!document.querySelector('canvas')`).catch(() => false);
  await screenshot(page, `${SHOTS}/globe.png`);
  return pass(`world map up: stage + ALT readout${canvas ? " + painted disc" : ""} (chrome: ALT · band ▾, Legend, search, zoom, Enter Cradle)`);
});
await step("2.2", "globe button inventory (every tappable, graded in report)", async () => {
  globeButtons = await visibleButtons();
  if (!globeButtons.length) return fail("zero visible buttons on the globe screen");
  const tiny = globeButtons.filter((b) => Math.min(b.w, b.h) < 44);
  return pass(`${globeButtons.length} tappables; ${tiny.length} under 44px on a side`);
});
await step("2.3", "layer/legend toggles respond to a press", async () => {
  // The Legend is a panel on the map's left edge; its rows render only
  // while the panel is open, so open it first if no rows stand (the old
  // text-hunt graded the panel's closed state as missing toggles). The
  // rows are aria-pressed buttons — layers, site tiers, the coordinate
  // grid. The "Your colony" (home) row is excluded BY DESIGN: it is a
  // door (it opens the home sheet), not a toggle.
  const legendRows = () => evaluate(page, `(() => [...document.querySelectorAll('button[aria-pressed]')]
    .filter(x => x.offsetParent && !/^Your colony/i.test(x.textContent.trim()))
    .map(x => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: x.textContent.trim().slice(0, 30), pressed: x.getAttribute('aria-pressed'), cls: x.className }; }))()`).catch(() => []);
  let cands = await legendRows();
  if (!cands.length) {
    const lg = await findBtn(/Legend/i).catch(() => null);
    if (lg) { await tap(page, lg.x, lg.y); await sleep(900); cands = await legendRows(); }
  }
  if (!cands.length) return fail("legend panel shows no layer toggles on the world map");
  let responded = 0;
  const dead = [];
  const deadEvidence = [];
  // A row's centre is re-read fresh at tap time, never tapped from the
  // snapshot above: the panel reflows as cards come and go, and the
  // snapshot's coordinates go stale mid-loop.
  const rowCentre = (label) => evaluate(page, `(() => { const els = [...document.querySelectorAll('button')]; const el = els.find(x => x.offsetParent && x.textContent.trim().slice(0, 30) === ${JSON.stringify(label)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  // The row's raw state, read the same way before and after the tap:
  // aria-pressed + the full class string, or 'gone' / 'unreadable'.
  const readRow = (label) => evaluate(page, `(() => { const els = [...document.querySelectorAll('button')]; const el = els.find(x => x.offsetParent && x.textContent.trim().slice(0, 30) === ${JSON.stringify(label)}); return el ? el.getAttribute('aria-pressed') + '|' + el.className : 'gone'; })()`).catch(() => "unreadable");
  // What actually stands at a point — the tap's real target.
  const topAt = (x, y) => evaluate(page, `(() => { const el = document.elementFromPoint(${Math.round(x)}, ${Math.round(y)}); return el ? el.tagName + '.' + String(el.className || '').split(' ').filter(Boolean)[0] + ' "' + (el.textContent || '').trim().slice(0, 24) + '"' : 'nothing'; })()`).catch(() => "?");
  for (const c of cands.slice(0, 8)) {
    const before = await readRow(c.label);
    // This loop's own flipping trips the adjutant's stuck-detector —
    // his card rises mid-loop over the panel's lower rows and eats the
    // taps aimed under it (the globe-toggles crew caught the card
    // standing over the T1 row and graded both "dead" rows alive by
    // hand). Answer him through his own controls before every tap,
    // the same discipline the step boundaries already keep.
    // AND the module's FIRST VISIT walkthrough card: the rig-harden
    // proof's instrumentation caught IT standing over the panel's
    // lower rows (elementFromPoint at both dead tap points returned
    // its SECTION; shots/legend-dead.png shows "World sites" and the
    // T1 chip ghosted beneath it) — it mounts after goGlobe's boundary
    // dismissal, and dismissAdjutantCards' probe doesn't know its
    // selectors. Dismiss it in-loop too, through its own ✕.
    await dismissAdjutantCards(1500);
    await dismissWalkthrough();
    const pt = (await rowCentre(c.label)) || c;
    // Instrumentation (rig-harden, Nov 19 2026): a dead read must carry
    // its evidence — what stood at the tap point and the raw state on
    // both sides of the tap go in the log, every row, every run.
    const top = await topAt(pt.x, pt.y);
    await tap(page, pt.x, pt.y);
    await sleep(700);
    const after = await readRow(c.label);
    console.log(`[diag] 2.3 "${c.label}": tap@(${Math.round(pt.x)},${Math.round(pt.y)}) top=${top} · before=${before} · after=${after}`);
    if (before !== after) {
      responded++;
      // Restore the layer the probe just flipped — the run leaves the
      // map as it found it (7.4's flip-back principle). Leaving six
      // layers off starves later checks of their markers: the proof
      // run's 2.10 found no arena marker with the arena layer off.
      await dismissAdjutantCards(1500);
      await dismissWalkthrough();
      const cur = await rowCentre(c.label);
      if (cur) { await tap(page, cur.x, cur.y); await sleep(500); }
    } else {
      dead.push(c.label);
      deadEvidence.push(`${c.label}: tap@(${Math.round(pt.x)},${Math.round(pt.y)}) hit ${top}; state "${String(before).slice(0, 44)}" → "${String(after).slice(0, 44)}"`);
    }
  }
  // A dead read screenshots the panel as it stands — the verdict below
  // quotes the evidence, and the shot lets a human see the cover, the
  // scroll position, or the card with their own eyes.
  if (dead.length) await screenshot(page, `${SHOTS}/legend-dead.png`).catch(() => {});
  if (!responded) return fail(`no toggle changed state (tried: ${cands.map((c) => c.label).join(", ")})${deadEvidence.length ? ` [evidence: ${deadEvidence.join(" · ")} — panel in shots/legend-dead.png]` : ""}`);
  return pass(`${responded}/${Math.min(cands.length, 8)} toggles visibly changed state${dead.length ? `; unresponsive: ${dead.join(", ")} [evidence: ${deadEvidence.join(" · ")} — panel in shots/legend-dead.png]` : ""}`);
});
await step("2.4", "altitude switch changes the band (ALT menu)", async () => {
  // The ALT control is a menu button — "ALT · ORBIT ▾" (aria-label
  // "Altitude: ORBIT — tap to change") — opening a menu of the five
  // bands (SYSTEM / ORBIT / HIGH ALT / LOW ALT / GROUND, zoom-bands.ts).
  // The old check tapped the button, watched pixels, and tapped it
  // again — which only opened and closed the menu; it never chose a
  // band, so it could neither pass nor fail honestly. Choose one.
  const altBtn = () => evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^ALT · /.test(x.textContent.trim())); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: b.textContent.trim().replace(/^ALT · /, '').replace(/ ▾$/, '') }; })()`).catch(() => null);
  const menuItems = () => evaluate(page, `(() => [...document.querySelectorAll('[role="menuitem"]')].filter(x => x.offsetParent).map(x => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: x.textContent.trim() }; }))()`).catch(() => []);
  const b = await altBtn();
  if (!b) return fail("no ALT band control on the world map (expected the 'ALT · <band> ▾' button)");
  await screenshot(page, `${SHOTS}/alt-before.png`);
  await tap(page, b.x, b.y);
  await sleep(900);
  const items = await menuItems();
  if (!items.length) return fail(`pressed "ALT · ${b.label} ▾" and no band menu opened`);
  // Any other band proves the switch; SYSTEM is picked only if it is
  // the sole alternative (it leaves the map for the system view).
  const pick = items.find((i) => i.label !== b.label && i.label !== "SYSTEM") || items.find((i) => i.label !== b.label);
  if (!pick) return fail(`band menu offered no band besides ${b.label}`);
  await tap(page, pick.x, pick.y);
  await sleep(2200);
  const now = await altBtn();
  await screenshot(page, `${SHOTS}/alt-after.png`);
  if (!now) return fail(`chose "${pick.label}" from the ALT menu and the ALT readout vanished`);
  if (now.label === b.label) return fail(`chose "${pick.label}" from the ALT menu; the readout still says ${b.label} — the switch did not take`);
  // Restore the band the run found, through the same menu.
  const b2 = await altBtn();
  if (b2) {
    await tap(page, b2.x, b2.y);
    await sleep(800);
    const back = (await menuItems()).find((i) => i.label === b.label);
    if (back) { await tap(page, back.x, back.y); await sleep(1800); }
  }
  return pass(`ALT band switched: ${b.label} → ${now.label} (menu of ${items.length} bands), restored to ${b.label}`);
});
await step("2.5", "zoom changes the globe's scale", async () => {
  // The player's zoom controls on this build are the map's own + / −
  // buttons (aria-labels "Zoom in" / "Zoom out") — the old check
  // wheeled at a canvas it had never reached. Witnesses: the marker
  // field's spread in CSS px (the __markers hook rides in CSS px —
  // no conversion; flow-probe-fix, Nov 21 2026) and the pixels
  // themselves.
  const spread = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__markers || !c.__markers.size) return null; const pts = [...c.__markers.values()].map(p => ({ x: p.x, y: p.y })); const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length; return Math.sqrt(pts.reduce((a, p) => a + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / pts.length); })()`).catch(() => null);
  const zbtn = (label) => evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.getAttribute('aria-label') || '') === ${JSON.stringify(label)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  // Poll for the marker field before judging (rig-harden): if it stays
  // empty while the Legend stands populated, the spread witness is
  // unreadable this run — MANUAL, never a verdict on an empty field.
  if (await markerFieldDead()) return manual(MARKER_DEAD_NOTE);
  const zin = await zbtn("Zoom in");
  if (!zin) return fail("no 'Zoom in' button on the world map");
  const s0 = await spread();
  const h0 = hash(await screenshot(page, `${SHOTS}/zoom-before.png`));
  await tap(page, zin.x, zin.y);
  await sleep(700);
  await tap(page, zin.x, zin.y);
  await sleep(2000);
  const s1 = await spread();
  const h1 = hash(await screenshot(page, `${SHOTS}/zoom-after.png`));
  const zout = await zbtn("Zoom out");
  if (zout) { await tap(page, zout.x, zout.y); await sleep(500); await tap(page, zout.x, zout.y); await sleep(1200); }
  if (s0 !== null && s1 !== null && Math.abs(s1 - s0) > 2) return pass(`marker spread ${s0.toFixed(0)}px → ${s1.toFixed(0)}px under the + button (zoomed back out)`);
  if (h0 !== h1) return pass("view changed under the zoom buttons (marker spread unreadable this frame)");
  return fail("pressed + twice and neither the marker field nor the pixels moved");
});
await step("2.6", "drag spins/pans the globe", async () => {
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  if (!geo) return fail("no globe disc to drag (canvas missing on the world stage)");
  // Primary witness: the marker field's centroid in CSS px — the globe
  // idles with a gentle ambient drift, so pixels alone can move without
  // a drag; a 0.28-stage drag must carry the field well past the drift.
  const centroid = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__markers || !c.__markers.size) return null; const pts = [...c.__markers.values()].map(p => ({ x: p.x, y: p.y })); return { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length }; })()`).catch(() => null);
  // Same marker-field gate as 2.5 (rig-harden): the centroid witness is
  // the marker field itself; an empty field under a populated Legend
  // grades MANUAL here too, never a drag verdict on nothing.
  if (await markerFieldDead()) return manual(MARKER_DEAD_NOTE);
  const c0 = await centroid();
  const before = hash(await screenshot(page, `${SHOTS}/pan-before.png`));
  await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.22, geo.y + geo.h * 0.56);
  await sleep(1800);
  const c1 = await centroid();
  const after = hash(await screenshot(page, `${SHOTS}/pan-after.png`));
  if (c0 && c1 && (Math.abs(c1.x - c0.x) > 6 || Math.abs(c1.y - c0.y) > 6)) return pass(`marker field moved (${Math.round(c1.x - c0.x)}, ${Math.round(c1.y - c0.y)})px under the finger`);
  if (before !== after) return pass("globe pixels moved under the drag (marker field unreadable this frame)");
  return fail("dragged the globe and nothing moved");
});
await step("2.7", "globe search finds a site", async () => {
  const inp = await evaluate(page, `(() => { const i = [...document.querySelectorAll('input')].find(x => x.offsetParent && /search/i.test(x.placeholder || '')); return !!i; })()`);
  if (!inp) return fail("no search input on the globe screen (doctrine: every page gets a search bar)");
  return manual("search input present; result-tap precision needs a named target per world — verify by typing a known site name and tapping its row");
});

// ---------- Journey 2b — site sheet, arena, sheet exit ----------
let siteSheet = null, arenaSheetSeen = false, durationsFound = [];
// Clear the two overlays a first-time player clears before working the
// globe: the module's FIRST VISIT card (its own ✕) and the legend panel
// (its toggle). Both legitimately cover canvas — a player dismisses
// them, so the probe does too; blind taps beneath them tested overlays,
// not markers. (2026-10-22 fix wave: 2.8's grid probed for two days
// through the standing card + panel and reported the globe as dead.)
const clearGlobeOverlays = async () => {
  await dismissWalkthrough();
  const legendRows = () => evaluate(page, `[...document.querySelectorAll('button')].filter(b => b.offsetParent && /Your colony|World sites|Chorus sites/.test(b.textContent)).length`).catch(() => 0);
  if ((await legendRows()) === 0) return;
  // Close it, then VERIFY it closed (flow-probe-fix, Nov 21 2026): the
  // old code tapped the toggle and trusted the tap — the verdict's
  // replication found the panel still standing at both geometries, its
  // rows eating the marker taps aimed beneath it. Poll the row count
  // to zero, one fresh retry, and if it still stands, say so in the
  // log: probeForSheet's tap verification will skip covered points
  // rather than tap through and grade the panel as the globe.
  for (let attempt = 0; attempt < 2; attempt++) {
    const lb = await findBtn(/Legend/i).catch(() => null);
    if (!lb) break;
    await tap(page, lb.x, lb.y);
    for (let i = 0; i < 6 && (await legendRows()) > 0; i++) await sleep(300);
    if ((await legendRows()) === 0) return;
  }
  console.log("[diag] clearGlobeOverlays: Legend panel still standing after two close attempts — covered tap points will be skipped, not tapped blind");
};
// Aimed taps: the globe exposes its live marker hit positions on the
// canvas (WorldGlobe __markers — the StarMap __planets precedent the
// arrival code already aims with), so the probe taps markers the way a
// player's eye aims: sites first, then chorus hearts, then the rest;
// satellites excluded (their sheets carry no Explore/Arena action).
const markerTaps = async (want = "site") => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  if (!c || !c.__markers) return null;
  const r = c.getBoundingClientRect();
  // __markers ride the canvas in CSS pixels: WorldGlobe draws with
  // ctx.setTransform(dpr,…) and its own hitTest compares CSS-px tap
  // points against these values directly — aim at rect-origin + the
  // raw value. The Nov 19 "repair" divided by the backing/CSS ratio;
  // that ratio is set by the graphics pixel budget (1.064 at 390×844,
  // 0.532 at 720×1640 on Nov 21), so the divided aim wandered off the
  // markers as the budget ladder moved — the Nov 21 verdict proved the
  // globe was never dead (flow-probe-fix, Nov 21 2026).
  const want = ${JSON.stringify(want)};
  const rank = (id) => {
    if (want === 'arena') return id === 'arena' ? 0 : id.startsWith('site:') ? 1 : 2;
    if (want === 'any') return id.startsWith('site:') ? 0 : 1;
    return id.startsWith('site:') ? 0 : id.startsWith('chorus:') ? 1 : 2;
  };
  return [...c.__markers.entries()]
    .filter(([id]) => !id.startsWith('sat:') && (want === 'any' || id !== 'home'))
    .sort((a, b) => rank(a[0]) - rank(b[0]))
    .slice(0, 14)
    .map(([id, p]) => ({ id, x: r.x + p.x, y: r.y + p.y }));
})()`).catch(() => null);
/** What actually stands at a viewport point — the tap's real target.
 *  A marker tap is honest only if the globe canvas itself is on top
 *  there; anything else (Legend rows, cards, DOM chrome) eats the tap
 *  and the miss would grade as the globe's failure. Same evidence
 *  style as 2.3's [diag] reads. */
const topAtPoint = (x, y) => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  const el = document.elementFromPoint(${JSON.stringify(Math.round(x))}, ${JSON.stringify(Math.round(y))});
  if (!el) return 'nothing';
  if (el === c) return 'canvas';
  return el.tagName + '.' + String(el.className || '').split(' ').filter(Boolean)[0] + ' "' + (el.textContent || '').trim().slice(0, 24) + '"';
})()`).catch(() => "?");
const probeForSheet = async (want) => {
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  if (!geo) return null;
  await clearGlobeOverlays();
  // Warm the marker field before aiming (rig-harden): an empty field at
  // read time silently demotes every aimed tap to the blind grid, and
  // the grid's misses then grade as product failure downstream.
  await awaitMarkers(6000);
  // Grade a standing sheet against the want; a sheet that doesn't match
  // is closed through its own ✕ before the hunt continues (unchanged
  // semantics — the fixes are in HOW points are chosen and verified).
  const sheetIfMatch = async () => {
    const s = await sheetOpen();
    if (!s) return null;
    if (want === "arena" && /ENTER ARENA/i.test(s.text)) return s;
    if (want === "site" && /Explore/i.test(s.text) && !/ENTER ARENA/i.test(s.text)) return s;
    if (want === "any") return s;
    const close = await findBtn("✕", true);
    if (close) { await tap(page, close.x, close.y); await sleep(500); }
    return null;
  };
  // Verify before tapping (flow-probe-fix, Nov 21 2026): if something
  // covers the point, clear overlays once and re-verify; still covered
  // → skip the point and say what covered it. Never tap blind.
  const verifiedTap = async (x, y, label) => {
    let top = await topAtPoint(x, y);
    if (top !== "canvas") {
      await clearGlobeOverlays();
      top = await topAtPoint(x, y);
    }
    if (top !== "canvas") {
      console.log(`[diag] probeForSheet(${want}): ${label} covered by ${top} — skipped, not tapped blind`);
      return false;
    }
    await tap(page, x, y);
    await sleep(700);
    return true;
  };
  // Aimed points, re-read before EVERY tap (flow-probe-fix, Nov 21
  // 2026): the old loop read the field once, then tapped up to 14
  // points from the snapshot — but every successful selection flies
  // the camera to that marker, moving every other marker on the disc,
  // so after the first hit the snapshot aimed at where markers used
  // to be. Each attempt now takes the highest-ranked marker not yet
  // attempted, from a FRESH read.
  const tried = new Set();
  let nullReads = 0;
  for (let attempt = 0; attempt < 14; attempt++) {
    const aimed = await markerTaps(want);
    if (!aimed || !aimed.length) {
      if (++nullReads >= 2) break;
      await sleep(500);
      continue;
    }
    nullReads = 0;
    const p = aimed.find((q) => !tried.has(q.id));
    if (!p) break;
    tried.add(p.id);
    if (!(await verifiedTap(p.x, p.y, p.id))) continue;
    const s = await sheetIfMatch();
    if (s) return s;
  }
  if (tried.size) return null;
  // Blind-grid fallback — only when the marker field never read at all
  // (the shape the harness has always fallen back to), under the same
  // verify-before-tap discipline.
  const grid = [[0.30, 0.75], [0.43, 0.64], [0.5, 0.5], [0.25, 0.4], [0.68, 0.35], [0.6, 0.68], [0.38, 0.3], [0.75, 0.55], [0.2, 0.6], [0.55, 0.82]];
  for (const [fx, fy] of grid) {
    if (!(await verifiedTap(geo.x + geo.w * fx, geo.y + geo.h * fy, `grid ${fx},${fy}`))) continue;
    const s = await sheetIfMatch();
    if (s) return s;
  }
  return null;
};
await step("2.8", "tapping a site opens ITS sheet", async () => {
  // Marker-field gate (rig-harden): this check's whole evidence is the
  // marker field. If it stayed empty through the poll while the Legend
  // stands populated, there was nothing honest to aim at — MANUAL.
  if (await markerFieldDead()) return manual(MARKER_DEAD_NOTE);
  siteSheet = await probeForSheet("site");
  if (siteSheet) return pass(`sheet: "${siteSheet.title}"`);
  // Side-probe only: did an arena sheet exist at all? NOTE — this probe
  // CLOSES the sheet it finds before returning, so arenaSheetSeen says
  // nothing about what stands afterwards. 2.10 once trusted this flag,
  // skipped its re-probe, and searched a bare globe for ENTER ARENA —
  // the Nov 21 2.10 red. 2.10 now establishes state itself (below);
  // this flag is kept only as a log of the side-probe's result.
  arenaSheetSeen = !!(await probeForSheet("arena"));
  if (arenaSheetSeen) { const c = await findBtn("✕", true); if (c) { await tap(page, c.x, c.y); await sleep(500); } }
  return fail("aimed at every live site marker on the globe; no site sheet with an Explore action opened");
});
await step("2.10", "arena site → ENTER ARENA → Arena panel", async () => {
  // State is established HERE, never inherited (flow-probe-fix, Nov 21
  // 2026 — verdict item 4): a standing sheet that carries ENTER ARENA
  // is used as-is; any other standing sheet is closed through its own
  // ✕ and the arena is re-probed fresh. arenaSheetSeen is deliberately
  // NOT consulted — after 2.8 it describes a sheet 2.8 itself closed.
  let sheet = await sheetOpen();
  if (sheet && !/ENTER ARENA/i.test(sheet.text)) {
    const c = await findBtn("✕", true).catch(() => null);
    if (c) { await tap(page, c.x, c.y); await sleep(500); }
    sheet = null;
  }
  if (!sheet) sheet = await probeForSheet("arena");
  if (!sheet) return manual("arena marker not among the live markers at this zoom — tap the arena site on the globe, then ENTER ARENA, confirm the Arena panel opens");
  arenaSheetSeen = true;
  const b = await findBtn(/ENTER ARENA/i);
  if (!b) return fail("arena sheet open but no ENTER ARENA button");
  await tap(page, b.x, b.y);
  await sleep(4000);
  const t = await bodyText();
  if (/Arena Ladder|Practice|Call out|Bloodless|Spar/i.test(t)) { await screenshot(page, `${SHOTS}/arena.png`); return pass("arena panel open"); }
  return fail("ENTER ARENA pressed; arena panel markers not found");
});

// ---------- Journey 3+4 — exploration carry, picker, durations, exit ----------
await step("3.1", "Explore → the room shows THAT site", async () => {
  // Self-sufficient (fix wave, 2026-10-22): 2.10 legitimately consumes
  // the site sheet on its way into the Arena, so 3.1 cannot inherit
  // 2.8's sheet — it walks back to the globe and opens a fresh one,
  // exactly the player's own path back.
  let open = await sheetOpen();
  if (open && !/Explore/i.test(open.text)) {
    // A leftover sheet from the 2.9/2.10 probes (a chorus or memorial
    // sheet carries no Explore) is not the site sheet — close it and
    // re-probe. Run 3 of the repair proof graded exactly such a
    // leftover as "site sheet has no Explore button" (flow-rig repair).
    const c = await findBtn("✕", true).catch(() => null);
    if (c) { await tap(page, c.x, c.y); await sleep(600); }
    open = null;
  }
  if (!open) {
    await goGlobe();
    const s = await probeForSheet("site");
    if (s) siteSheet = s;
    open = await sheetOpen();
  } else {
    siteSheet = open; // the sheet actually standing is the one we explore from
  }
  if (!siteSheet) {
    // Cascade guard (rig-harden): if the sheet hunt starved on an
    // unreadable marker field, that is the field's weather, not a 3.1
    // verdict — the rig-23 run FAILed this line purely as 2.8's echo.
    if (await markerFieldDead()) return manual(MARKER_DEAD_NOTE);
    return fail("no site sheet available to explore from");
  }
  if (!open) return fail("site sheet closed before Explore could be pressed");
  const b = await findBtn("Explore", true) || await findBtn(/Explore/i);
  if (!b) return fail("site sheet has no Explore button");
  const wanted = siteSheet.title;
  await tap(page, b.x, b.y);
  await sleep(4000);
  const t = await bodyText();
  if (!/Expedition|Exploration|Launch|Loadout/i.test(t)) return fail("Explore pressed; no exploration room markers");
  await screenshot(page, `${SHOTS}/exploration.png`);
  if (!t.includes(wanted)) return fail(`room does not show the chosen site "${wanted}" — choice did not travel`);
  reached.explore = true;
  return pass(`room shows "${wanted}"`, wanted);
});
await step("4.1", "site picker is skinned, not a bare native dropdown", async () => {
  if (!reached.explore) return manual("exploration room not reached this run — check for native <select> by eye in the room's site picker");
  const n = await evaluate(page, `document.querySelectorAll('select').length`);
  if (n > 0) return fail(`${n} native <select> element(s) in the exploration view`);
  return pass("no native <select> in the exploration view");
});
await step("4.2", "exploration durations match the distance table (backyard 10–15m, cap ≤5h)", async () => {
  if (!reached.explore) return manual("exploration room not reached this run — open an exploration launch/loadout panel and read every tier's time against zones.ts RUN_TIMER_BANDS");
  const t = await bodyText();
  const hits = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/gi)]
    .map((m) => ({ raw: m[0], min: /h/i.test(m[2]) ? parseFloat(m[1]) * 60 : parseFloat(m[1]) }));
  durationsFound = hits;
  if (!hits.length) return manual("no duration strings visible in this view — open an exploration launch/loadout panel and read every tier's time against zones.ts RUN_TIMER_BANDS");
  const max = Math.max(...hits.map((h) => h.min));
  const min = Math.min(...hits.map((h) => h.min));
  const list = hits.map((h) => h.raw).join(", ");
  if (max > 305) return fail(`longest shown duration ${max}m exceeds the 5h cap (saw: ${list})`);
  if (min > 15) return fail(`shortest shown duration ${min}m — no backyard-tier (10–15m) trip on offer (saw: ${list})`);
  return pass(`durations in envelope: min ${min}m, max ${max}m (saw: ${list})`);
});
await step("3.2", "exploration exit returns to the globe", async () => {
  if (!reached.explore) return manual("exploration room not reached this run — verify by hand: from the room, the trip brief's '‹ Back to the globe' must return you to the globe");
  // Judge the room's OWN exit (flow-rig repair, Nov 19 2026): the trip
  // brief the room opens with carries "‹ Back to the globe"
  // (expedition-brief-back) — the door the Origin Law promises. The old
  // check pressed the bottom-nav World door instead and graded the
  // arrival with a canvas test, so it never judged this exit at all.
  // (The brief's ✕, expedition-brief-dismiss, closes only the brief —
  // it is not a globe exit and is not pressed here.)
  const back = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="expedition-brief-back"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim() }; })()`).catch(() => null)
    || (await findBtn("‹ Back to the globe", true).catch(() => null))
    || (await findBtn(/Back to the globe/i).catch(() => null));
  if (!back) return fail("no '‹ Back to the globe' exit on the trip brief — EXIT LAW");
  await tap(page, back.x, back.y);
  let arrived = false, briefStands = true;
  for (let i = 0; i < 9 && !arrived; i++) {
    await sleep(700);
    briefStands = await evaluate(page, `!!document.querySelector('[data-testid="expedition-trip-brief"]')`).catch(() => true);
    arrived = !briefStands && (await onGlobe());
  }
  if (!arrived) {
    const verdict = briefStands
      ? `pressed "‹ Back to the globe"; 6s later the trip brief still stands — the exit did not return to the globe`
      : `pressed "‹ Back to the globe"; the brief closed but the world map did not stand in its place`;
    // The verdict is recorded; only NOW does the rig recover its
    // position (the page's OriginBackBar "← Back to World", else the
    // nav World door) so journeys 2.9 and 5 can still run.
    const bar = await findBtn(/Back to World/i).catch(() => null);
    if (bar) { await tap(page, bar.x, bar.y); await sleep(2500); }
    if (!(await onGlobe())) await goGlobe();
    return fail(verdict);
  }
  return pass(`"‹ Back to the globe" → the world map (brief closed, ALT readout up)`);
});
await step("2.9", "site sheet exit is ≥44px and closes the sheet", async () => {
  const s = await probeForSheet("any");
  if (!s) return manual("no sheet opened during probes this run — tap any site, measure its ✕, tap it, confirm the sheet closes");
  const x = await evaluate(page, `(() => { const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3')); const b = el && [...el.querySelectorAll('button')].find(y => y.textContent.trim() === '✕' || /close/i.test(y.getAttribute('aria-label') || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
  if (!x) return fail(`sheet "${s.title}" has NO close control — EXIT LAW`);
  if (Math.min(x.w, x.h) < 44) return fail(`sheet close is ${Math.round(x.w)}×${Math.round(x.h)}px — under the 44px law`);
  await tap(page, x.x, x.y);
  await sleep(800);
  if (await sheetOpen()) return fail("tapped the sheet's ✕ and the sheet is still open");
  return pass(`close ${Math.round(x.w)}×${Math.round(x.h)}px, sheet closed`);
});

// ---------- Journey 5 — battle surface (deep lines: the gauntlet) ----------
// (goGlobe above is the shared walk back to the globe via the nav's
// World door — the player's own route out of any room. Fix wave,
// 2026-10-22: room surfaces carry other "World"-labelled elements, and
// a first-match /World/ hunt tapped one that does not navigate,
// stranding later journeys inside the room.)
const goArena = async () => {
  // The player's door to the Arena on this build (flow-rig repair,
  // Nov 19 2026): reload the shell clean, answer the adjutant's cards,
  // then the bottom-nav "Arena" tile — the module door. The old
  // goBattles hunted Battles/Battle text across the whole page (its
  // first match was once the globe legend's Arena layer row — a toggle,
  // not a door) and never stood on a battles surface in the Nov 19
  // re-run: 5.1/5.2 were NOT REACHED, not failed.
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(90000);
  await dismissAdjutantCards(6000);
  const nav = await findBtn("Arena", true).catch(() => null);
  if (nav) { await tap(page, nav.x, nav.y); await sleep(3500); }
  await dismissWalkthrough();
  await dismissAdjutantCards(2500);
};
await step("5.1", "guided battle: Arena → Guided first battle → the battle board opens", async () => {
  // How a NEW player reaches a battle on this build (flow-rig repair,
  // Nov 19 2026): the Arena panel's "🎓 Guided first battle" door
  // (arena-guided-battle) starts the tutorial battle act — no roster
  // gate on the door itself. The old check hunted practice/spar text
  // patterns that predate the guided-first-battle design and never
  // reached the board. Smoke level only: the board OPENS (5.6 proves
  // its exits); deep battle proof stays with the battle crews.
  await goArena();
  const t = await bodyText();
  if (!/Arena/i.test(t)) return fail(`Arena door taken but no Arena surface — screen says: ${t.slice(0, 110).replace(/\n/g, " ")}`);
  const door = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="arena-guided-battle"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) }; })()`).catch(() => null)
    || (await findBtn(/Guided first battle/i).catch(() => null));
  if (!door) return fail("Arena open but no '🎓 Guided first battle' door (arena-guided-battle) — a new player has no way into a first battle");
  await tap(page, door.x, door.y);
  // The story may seat the adjutant's Meet at this seam on a fresh
  // device — answer it through its own controls, then keep waiting.
  await dismissAdjutantCards(8000);
  let open = false;
  for (let i = 0; i < 14 && !open; i++) {
    await sleep(1500);
    open = await evaluate(page, `(() => !!document.querySelector('[data-testid="guided-battle-card"]') || !!document.querySelector('[data-testid="battle-scene-close"]') || /Battle Controls/i.test(document.body.innerText || ''))()`).catch(() => false);
  }
  if (!open) return fail("Guided first battle pressed; the battle board never stood (no lesson card, no battle scene, no close control)");
  await screenshot(page, `${SHOTS}/battle.png`);
  return pass("battle board open — the guided first battle (lesson card / scene standing)");
});
await step("5.2", "AUTO/MANUAL mode badge is visible in the battle view", async () => {
  const t = await bodyText();
  if (/\bAUTO\b|\bMANUAL\b/.test(t)) return pass("mode named on screen");
  return fail("no AUTO/MANUAL indicator anywhere in the battle view — the commander cannot tell who is driving");
});
await step("5.3", "deep gauntlet lines (flank drop, allegiance, tap-move, cover, pan, fallback)", async () =>
  manual("owned by the battle gauntlet — run the runner in site/gauntlet/ when present and fold its table into this report; checklist Journey 5 lists the exact lines"));
await step("5.6", "exit battle → its windows retire (pinned/dumped)", async () => {
  const inBattle = await evaluate(page, `document.body.innerText.includes('Battle Controls') || document.body.innerText.includes('Enemy Forces')`);
  const sceneOpen = () => evaluate(page, `!!document.querySelector('[data-testid="battle-scene-close"]')`).catch(() => false);
  if (!(await sceneOpen()) && !inBattle) return manual("no battle scene open this run (see 5.1) — exit unchecked, not failed");
  // The battle's own exit is the scene's "✕ EXIT" (battle-scene-close,
  // top-right of the scene) — aim at IT first. The old first-hunt
  // /Leave/ matches the guided lesson card's "Leave lessons": repair
  // proof run 3 left the LESSONS, not the battle, and reported the
  // battle's windows as unretired. A floating window covering the exit
  // (the Squads window spawns on entry) is closed by its own × first —
  // the player's real path — then the exit is tapped.
  let exit = null;
  for (let i = 0; i < 4 && !exit; i++) {
    const probe = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="battle-scene-close"]');
      if (!b) return { state: 'absent' };
      const r = b.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      if (top === b || b.contains(top)) return { state: 'clear', x: cx, y: cy };
      const frame = top && top.closest ? top.closest('.win-frame') : null;
      if (frame) {
        const btns = [...frame.querySelectorAll('.win-titlebar button')];
        const x = btns[btns.length - 1];
        if (x) { const xr = x.getBoundingClientRect(); return { state: 'covered', x: xr.x + xr.width / 2, y: xr.y + xr.height / 2 }; }
      }
      return { state: 'blocked' };
    })()`).catch(() => ({ state: "absent" }));
    if (probe.state === "clear") exit = probe;
    else if (probe.state === "covered") { await tap(page, probe.x, probe.y); await sleep(900); }
    else break;
  }
  if (!exit) exit = (await findBtn(/✕ EXIT|Exit Battle|Retreat/i).catch(() => null)) || (await findBtn("✕", true).catch(() => null));
  if (!exit) return fail("no exit control in the battle view — EXIT LAW");
  await tap(page, exit.x, exit.y);
  await sleep(3000);
  if (await sceneOpen()) return fail("pressed the scene's ✕ EXIT and the battle scene is still open");
  const still = await evaluate(page, `document.body.innerText.includes('Battle Controls') || document.body.innerText.includes('Enemy Forces')`);
  if (inBattle && still) return fail("battle windows (Controls/Enemy Forces) still on screen after exit");
  if (!inBattle) return manual("battle window titles not detected in-view this run; the scene itself exited — verify manually that Controls/Enemy Forces/Squads windows are gone and only the result sheet can stand");
  return pass("battle windows retired on exit");
});

// ---------- Journey 6 — store & the Click Law ----------
const numbersIn = (t) => [...t.matchAll(/\b\d[\d,]*\b/g)].map((m) => m[0]).join("|");
await step("6.4", "store is reachable (in-world entrance or module door)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(90000);
  // The in-world door (2026-10-22 fix wave): the Exploration hall's depot
  // stall opens the storefront. The old first-regex-match tapped a
  // resource ribbon chip ("8 Embers" — its aria-label matched) and
  // graded the LEDGER SHEET as "the store", which sent 6.1 hunting
  // build buttons across a surface that has none — it pressed the
  // Cradle scene's Forge DOOR through the sheet and reported the Forge
  // as unanswering. Walk the player's door instead.
  await dismissAdjutantCards(3000);
  const nav = await findBtn("Exploration", true);
  if (nav) { await tap(page, nav.x, nav.y); await sleep(3500); }
  await dismissWalkthrough(); // the room's first-visit card, if it stands
  await dismissAdjutantCards(2000);
  const enter = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="expedition-market-enter"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) }; })()`).catch(() => null);
  const b = enter || (await findBtn(/Store|Depot|Supplies|Shop|Market/i));
  if (!b) return fail("no store/depot/supplies entrance found from the home surface");
  await tap(page, b.x, b.y);
  await sleep(3000);
  console.log(`[diag] 6.4 after the entrance tap: ${JSON.stringify(await evaluate(page, `(() => ({ dialogs: [...document.querySelectorAll('[role="dialog"]')].map(d => ({ label: d.getAttribute('aria-label'), min: d.getAttribute('data-minimized') })), buy: !!document.querySelector('[data-testid="store-buy"]') }))()`).catch(() => "eval failed"))}`);
  const t = await bodyText();
  const storeBuy = await evaluate(page, `!!document.querySelector('[data-testid="store-buy"], [data-testid="store-buy-busy"]')`).catch(() => false);
  if (!storeBuy && !/Votive|Bundle|Store/i.test(t)) return fail(`pressed "${b.text}"; no storefront markers (no store-buy controls, no Votives surface)`);
  await screenshot(page, `${SHOTS}/store.png`);
  reached.store = true;
  return pass(`entered via "${b.text || "depot stall"}"`);
});
let clickTarget = null, clickDelta = null;
await step("6.1", "a build/buy press answers with a receipt (Click Law)", async () => {
  // Press a REAL buy control on the storefront (data-testid store-buy) —
  // never a button hunted across the whole page, which is how the old
  // step ended up pressing scene doors through an open sheet.
  const b = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="store-buy"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: el.textContent.trim().slice(0, 60), disabled: !!el.disabled }; })()`).catch(() => null)
    || (await findBtn(/Forge|Build|Stock|Load|Buy|Craft/i));
  console.log(`[diag] 6.1 target: ${JSON.stringify(b)} · storefront: ${JSON.stringify(await evaluate(page, `(() => ({ dialogs: [...document.querySelectorAll('[role="dialog"]')].map(d => ({ label: d.getAttribute('aria-label'), min: d.getAttribute('data-minimized') })), buys: document.querySelectorAll('[data-testid="store-buy"]').length }))()`).catch(() => "eval failed"))}`);
  if (!b) return fail("no build/forge/buy control on the store surface");
  if (b.disabled) return manual(`"${b.text}" is disabled (likely insufficient resources on a fresh colony) — receipt check needs a stocked profile`);
  clickTarget = b;
  const before = numbersIn(await bodyText());
  await tap(page, b.x, b.y);
  await sleep(1800);
  const t = await bodyText();
  const after = numbersIn(t);
  clickDelta = before !== after;
  // The storefront's own answer channels: a purchase lands a persistent
  // notice; a refusal lands a persistent error panel. Either is the
  // Click Law's answer in writing — a press that answers is not a press
  // that failed.
  const notice = await evaluate(page, `(() => { const n = document.querySelector('[data-testid="store-offer-notice"]'); const e = document.querySelector('[data-testid="store-buy-error"]'); return n ? { kind: 'receipt', text: n.textContent.trim().slice(0, 120) } : e ? { kind: 'refusal', text: e.textContent.trim().slice(0, 120) } : null; })()`).catch(() => null);
  if (notice) return pass(`${notice.kind} after "${b.text}": "${notice.text}"`);
  if (/Forged|Stocked|Loaded|Built|Ordered|Crafted/i.test(t) && clickDelta) return pass(`receipt word + totals moved after "${b.text}"`);
  if (clickDelta) return pass(`totals moved after "${b.text}" (no fiction receipt word matched — eyeball the shot)`);
  return fail(`pressed "${b.text}" and nothing visibly answered — no receipt, no refusal, no count change`);
});
await step("6.2", "hammering never stacks duplicate execution", async () => {
  if (!clickTarget) return manual("no live build/buy target this run — with a stocked profile: hammer one build button 6× in under a second; exactly one build may execute and one charge land");
  const before = numbersIn(await bodyText());
  for (let i = 0; i < 5; i++) { await tap(page, clickTarget.x, clickTarget.y); await sleep(90); }
  const locked = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.includes(${JSON.stringify(clickTarget.text.slice(0, 24))})); return b ? b.disabled : null; })()`);
  await sleep(1800);
  const after = numbersIn(await bodyText());
  if (locked) return pass("control locked while its action was in flight");
  if (before === after) return pass("no further totals moved under hammering (in-flight presses absorbed)");
  return manual(`totals moved again under hammering (before ${before.slice(0, 40)}… after ${after.slice(0, 40)}…) — a human must confirm whether that was one queued execution or stacked duplicates`);
});
await step("6.3", "store exit works (Exit Law)", async () => {
  if (!reached.store) return manual("store never opened this run — its exit is unchecked, not failed");
  // The storefront's OWN exit (2026-10-22 fix wave): the SheetHeader
  // close inside the Cradle Ledger dialog. The old page-wide first-match
  // hunt measured whatever ✕-labelled control came first in the DOM —
  // on the wrong surface in any case — and reported the store's exit at
  // 40×40 for two days. Scope the hunt to the store's dialog.
  // The hunt is tri-state (rig-harden, Nov 19 2026): dialog absent /
  // dialog open without an exit / exit in hand. The old code fell back
  // to a page-wide Close|Back|Leave hunt on a miss and measured
  // whatever it found — in the rig-23 run, with NO dialog open, it
  // measured a random 136×36 element and FAILed the store's exit on a
  // stranger's size. A missed hunt is NOT REACHED, never a measurement.
  const hunt = await evaluate(page, `(() => {
    const dlg = [...document.querySelectorAll('[role="dialog"]')].find(d => /Cradle Ledger/i.test(d.getAttribute('aria-label') || ''));
    if (!dlg) return { dialog: false, btn: null };
    const btn = [...dlg.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Close')
      || [...dlg.querySelectorAll('button')].find(x => x.textContent.trim() === '✕');
    if (!btn) return { dialog: true, btn: null };
    const r = btn.getBoundingClientRect();
    return { dialog: true, btn: { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } };
  })()`).catch(() => null);
  if (!hunt || !hunt.dialog) {
    console.log(`[diag] 6.3 store dialog hunt missed; dialogs present: ${JSON.stringify(await evaluate(page, `[...document.querySelectorAll('[role="dialog"]')].map(d => ({ label: d.getAttribute('aria-label'), min: d.getAttribute('data-minimized'), buy: !!d.querySelector('[data-testid="store-buy"]') }))`).catch(() => "eval failed"))}`);
    return manual("store dialog not open when its exit came due — NOT REACHED; the exit was not measured on a stranger element");
  }
  if (!hunt.btn) return fail("the store dialog stands open with no Close/✕ control inside it — EXIT LAW");
  const b = hunt.btn;
  if (!b.w || !b.h) return manual("store exit present but unmeasurable this run (zero-size rect — the dialog stands folded/minimized) — NOT REACHED");
  if (Math.min(b.w, b.h) < 44) return fail(`store exit is ${Math.round(b.w)}×${Math.round(b.h)}px — under the 44px law`);
  await tap(page, b.x, b.y);
  await sleep(1500);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="store-buy"], [data-testid="store-buy-busy"]')`).catch(() => false);
  if (!gone) return fail("store exit pressed; the storefront is still open");
  const back = await bodyText();
  if (!/Exploration|War Market|Shatterlands/i.test(back)) return fail("store closed onto an unexpected surface — the player should land back where they were (the Exploration hall)");
  return pass(`store exit ${Math.round(b.w)}×${Math.round(b.h)}px, closed back to the Exploration hall`);
});

// ---------- Journey 7 — settings & avatar ----------
const openSettings = async () => {
  // The player's actual door on THIS build (flow-rig repair, Nov 19
  // 2026): the Ribbon's fixed zone carries a labelled Settings door —
  // SettingsDoorButton, [data-testid=settings-door], text "⚙ Settings",
  // ≥44px by construction — and the Circuit header carries its twin.
  // The Oct 22 path (ribbon identity tile → sheet row) predates that
  // door; in the Nov 19 re-run the tile hunt landed in the Forge and
  // reported "No Settings control found" while the labelled door stood
  // in the rig's own screenshots. Aim at the door; the tile path stays
  // as a last-resort fallback. Cards are answered first, as a player
  // answers them (the Appointment card stood over this surface in the
  // re-run).
  const sheetUp = () => evaluate(page, `!!document.querySelector('[data-testid="settings-sound"]') || !!document.querySelector('[data-testid="settings-avatar-upload"]')`).catch(() => false);
  // The sheet's own first-visit walkthrough card mounts WITH the sheet
  // and stands over its controls — presence checks pass beneath it,
  // but no tap lands (proof run 4: 7.4's tap point sat under the
  // card's "⚙ First visit · Settings" header). Whenever the sheet is
  // confirmed up, answer the card through its own exit before
  // returning, so callers inherit a pressable sheet.
  const up = async () => { if (!(await sheetUp())) return false; await dismissAdjutantCards(1500); await dismissWalkthrough(); return true; };
  if (await up()) return true;
  await dismissAdjutantCards(3000);
  await dismissWalkthrough();
  const door = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="settings-door"]'); if (!b) return null; const r = b.getBoundingClientRect(); if (r.width === 0) return null; return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim() }; })()`).catch(() => null)
    || (await findBtn("Settings", true).catch(() => null));
  if (door) {
    await tap(page, door.x, door.y);
    for (let i = 0; i < 10; i++) { await sleep(900); if (await up()) return true; }
  }
  // Last resort: the legacy ribbon-tile → sheet-row path.
  const tile = await evaluate(page, `(() => {
    const btns = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.getBoundingClientRect().y < 70);
    const named = btns.find(x => /Colony commands/i.test(x.getAttribute('aria-label') || ''));
    const first = btns.sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)[0];
    const pick = named || first;
    if (!pick) return null;
    const r = pick.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (tile) { await tap(page, tile.x, tile.y); await sleep(2000); }
  const row = await findBtn(/Settings/i).catch(() => null);
  if (row) { await tap(page, row.x, row.y); await sleep(2500); }
  return await up();
};
await step("7.1", "avatar upload control exists in Settings", async () => {
  if (!(await openSettings())) return fail("the header Settings door did not open the Settings sheet");
  const t = await bodyText();
  if (!/Settings|Profile|Account/i.test(t)) return fail("Settings door pressed; no settings surface");
  // The avatar section's own control: the labelled upload button
  // (settings-avatar-upload, "📷 Upload your own photo") driving the
  // hidden file input beside it. Both must stand.
  const has = await evaluate(page, `!!document.querySelector('[data-testid="settings-avatar-upload"]') && !!document.querySelector('input[type="file"]')`);
  if (!has) return fail("Settings open, but no avatar upload control (settings-avatar-upload / file input)");
  await screenshot(page, `${SHOTS}/settings.png`);
  reached.settings = true;
  return pass("avatar upload control present in Settings (labelled button + file input)");
});
await step("7.2", "uploading an avatar takes effect", async () => {
  if (!reached.settings) return manual("settings/avatar surface not reached this run — upload unchecked, not failed");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64");
  await writeFile("/tmp/flow-avatar.png", png);
  const doc = await page.send("DOM.getDocument", {});
  const q = await page.send("DOM.querySelector", { nodeId: doc.root.nodeId, selector: 'input[type="file"]' });
  if (!q.nodeId) return fail("file input vanished before upload");
  await page.send("DOM.setFileInputFiles", { nodeId: q.nodeId, files: ["/tmp/flow-avatar.png"] });
  await sleep(2500);
  // The upload path renders the face as an <img> whose src is the
  // downscaled data: URL (PlayerAvatar), and the section's face label
  // flips to "Your photo". The old pass condition (/avatar/i anywhere
  // in the body text) matched the section's own heading — it could pass
  // an upload that never landed. Judge the face itself.
  const img = await evaluate(page, `(() => [...document.querySelectorAll('img')].filter(i => i.src && i.src.startsWith('data:image')).length)()`);
  const label = await evaluate(page, `(() => /Your photo/.test(document.body.innerText || ''))()`).catch(() => false);
  if (img > 0 || label) return pass(`upload took effect (${img} data: face image(s) rendered${label ? ', face labelled "Your photo"' : ""})`);
  const hint = await evaluate(page, `(() => { const a = document.querySelector('[role="alert"]'); return a ? a.textContent.trim().slice(0, 120) : ''; })()`).catch(() => "");
  return fail(`file set on the input; no uploaded face rendered${hint ? ` — the section answered: "${hint}"` : ""}`);
});
await step("7.3", "avatar persists across a reload", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(90000);
  if (!(await openSettings())) return fail("settings unreachable after reload");
  // Judge the uploaded face itself: an <img> with a data:image src (the
  // stored upload renders from the colony record). The old check
  // counted ANY long-src image — race-emblem art could pass it while
  // the player's face was gone.
  const img = await evaluate(page, `(() => [...document.querySelectorAll('img')].filter(i => i.src && i.src.startsWith('data:image')).length)()`);
  if (img > 0) return pass("the uploaded face is rendered after reload (stored on the colony record)");
  if (reached.settings) return fail("settings reached and 7.2's upload took effect, but no uploaded face renders after reload — the avatar did not persist");
  return manual("no uploaded-face image after reload — verify manually: upload, force-close the app, reopen, check the face survived");
});
await step("7.4", "mute/SFX toggle exists and governs", async () => {
  if (!reached.settings && !/Settings|Profile/i.test(await bodyText())) return manual("settings not reached this run — mute toggle unchecked, not failed");
  // The Sound switch is a segmented On/Off control whose group carries
  // the "Sound" label (data-testid settings-sound); its tab buttons say
  // only "On"/"Off", so a text hunt over buttons never finds it — for
  // two days the step reported no mute control in a Settings sheet that
  // holds exactly one. Find the control, then prove it governs: flip
  // it and watch the selection follow, then flip it back.
  await dismissWalkthrough(); // the sheet's first-visit card, if it mounted late
  await dismissAdjutantCards(2000); // and the Settings beat card, which renders above the sheet
  // Scroll first and let the sheet SETTLE before measuring the tab —
  // the sheet scrolls smoothly, and a rect read mid-animation aims the
  // tap at where the tab was, not where it is (repair proof run 3
  // convicted the toggle on exactly such a press).
  await evaluate(page, `(() => { const sec = document.querySelector('[data-testid="settings-sound"]'); if (sec) sec.scrollIntoView({ block: 'center', behavior: 'instant' }); return !!sec; })()`).catch(() => {});
  await sleep(500);
  const ctl = await evaluate(page, `(() => {
    const sec = document.querySelector('[data-testid="settings-sound"]');
    if (!sec) return null;
    const tabs = [...sec.querySelectorAll('button')];
    const active = tabs.find(b => b.getAttribute('aria-selected') === 'true');
    const other = tabs.find(b => b !== active);
    if (!other) return null;
    const r = other.getBoundingClientRect();
    return { activeText: active ? active.textContent.trim() : '', otherText: other.textContent.trim(), x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!ctl) {
    const b = await findBtn(/Mute|Sound|Music|SFX|Audio/i);
    if (!b) return fail("no sound/mute control in settings");
    return pass(`sound control present: "${b.text || "toggle"}" (audibility itself is a MANUAL ear-check, checklist 6/7)`);
  }
  await tap(page, ctl.x, ctl.y);
  const selected = () => evaluate(page, `(() => { const sec = document.querySelector('[data-testid="settings-sound"]'); if (!sec) return null; const a = [...sec.querySelectorAll('button')].find(b => b.getAttribute('aria-selected') === 'true'); return a ? a.textContent.trim() : null; })()`).catch(() => null);
  let now = null;
  for (let i = 0; i < 8 && now !== ctl.otherText; i++) { await sleep(500); now = await selected(); }
  if (now !== ctl.otherText) {
    const top = await evaluate(page, `(() => { const el = document.elementFromPoint(${Math.round(ctl.x)}, ${Math.round(ctl.y)}); return el ? (el.tagName + ' "' + (el.textContent || '').trim().slice(0, 30) + '"') : 'nothing'; })()`).catch(() => "?");
    return fail(`sound switch pressed (${ctl.activeText} → ${ctl.otherText}) but the selection did not follow within 4s — at the tap point sits ${top}`);
  }
  // flip back so the run leaves the device as it found it
  const back = await evaluate(page, `(() => { const sec = document.querySelector('[data-testid="settings-sound"]'); const tabs = [...sec.querySelectorAll('button')]; const other = tabs.find(b => b.getAttribute('aria-selected') !== 'true'); if (!other) return null; const r = other.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (back) { await tap(page, back.x, back.y); await sleep(600); }
  return pass(`sound switch governs: ${ctl.activeText} → ${now} → restored (one switch for SFX + voice; audibility itself is a MANUAL ear-check)`);
});

// ---------- Journey 8 — tutorial ----------
await step("8.1", "tutorial / Learn entry point is findable", async () => {
  const b = await findBtn(/Learn|Tutorial|Training|Academy/i);
  if (!b) return fail("no Learn/Tutorial entry anywhere on the home surface");
  await tap(page, b.x, b.y);
  await sleep(3000);
  const t = await bodyText();
  if (!/Lesson|Tutorial|Guided|Step|Battle|Founding|Skip/i.test(t)) return fail(`pressed "${b.text}"; no tutorial surface markers`);
  await screenshot(page, `${SHOTS}/tutorial.png`);
  return pass(`tutorial opens via "${b.text}"`);
});
await step("8.2", "tutorial can be skipped/exited (≥44px, Exit Law)", async () => {
  // The tutorial's own skip is the lesson card's "Skip lesson"
  // (data-testid tutorial-skip-lesson, min-h 44px). The old hunt's first
  // /Skip/ match in the DOM was AppShell's sr-only accessibility link
  // ("Skip to the Cradle") — 1×1 BY DESIGN (a keyboard/screen-reader
  // door that reveals itself on focus) — and the step reported the
  // tutorial's skip at 1×1 for two days without ever opening a lesson.
  // Open a lesson, then measure the real skip.
  const skipBtn = () => evaluate(page, `(() => { const b = document.querySelector('[data-testid="tutorial-skip-lesson"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 40) }; })()`).catch(() => null);
  let b = await skipBtn();
  if (!b) {
    const start = await findBtn("Start", true).catch(() => null);
    if (start) { await tap(page, start.x, start.y); await sleep(3000); b = await skipBtn(); }
  }
  if (!b) return manual("no lesson card opened from the Learn sheet this run — verify by eye: inside any lesson, a 'Skip lesson' ≥44px must be offered at every step");
  if (Math.min(b.w, b.h) < 44) return fail(`tutorial skip is ${Math.round(b.w)}×${Math.round(b.h)}px — under the 44px law`);
  await tap(page, b.x, b.y);
  await sleep(1500);
  return pass(`"Skip lesson" ${Math.round(b.w)}×${Math.round(b.h)}px, pressed`);
});

// ---------- report ----------
writeReport = async () => {
const order = (id) => id.split(".").map(Number);
results.sort((a, b) => order(a.id)[0] - order(b.id)[0] || order(a.id)[1] - order(b.id)[1]);
const counts = { PASS: 0, FAIL: 0, KNOWN: 0, MANUAL: 0 };
for (const r of results) counts[r.status]++;
const newFinds = results.filter((r) => r.status === "FAIL");
console.log("\n================ FLOW CHECK — TABLE ================");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(5)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`\nPASS ${counts.PASS} · FAIL ${counts.FAIL} (new finds) · KNOWN ${counts.KNOWN} (owned, in flight) · MANUAL ${counts.MANUAL}`);
console.log(`JS exceptions captured: ${exceptions.length}`);
let head = "unknown";
try { head = (await import("node:child_process")).execSync("git -C " + SITE_DIR + " rev-parse --short HEAD").toString().trim(); } catch {}
const md = [
  `# Flow check run — ${new Date().toISOString()}`,
  ``,
  `Build: git HEAD ${head} (working tree — other crews' uncommitted fixes included) · Server: ${BASE}${BOOT_SERVER ? " (built bundle, harness serve-dist)" : ""} · Surface: phone 390×844 (dpr 2), touch, fresh profile`,
  ``,
  `**PASS ${counts.PASS} · FAIL ${counts.FAIL} · KNOWN ${counts.KNOWN} · MANUAL ${counts.MANUAL}** · JS exceptions: ${exceptions.length}`,
  ``,
  `## New finds (red, nobody owns these yet)`,
  ...(newFinds.length ? newFinds.map((r) => `- **${r.id} ${r.name}** — ${r.note}`) : ["- none"]),
  ``,
  `## Table`,
  `| | # | Check | Evidence |`,
  `|---|---|---|---|`,
  ...results.map((r) => `| ${r.status} | ${r.id} | ${r.name} | ${r.note.replace(/\|/g, "/")} |`),
  ``,
  `## Globe button inventory (${globeButtons.length} tappables)`,
  ...globeButtons.map((b) => `- "${b.text}" — ${b.w}×${b.h}px${Math.min(b.w, b.h) < 44 ? " ⚠️ under 44px" : ""}`),
  ``,
  `## Exploration durations seen`,
  ...(durationsFound.length ? durationsFound.map((d) => `- ${d.raw} (${d.min}m)`) : ["- none visible this run"]),
  ``,
  `## JS exceptions (first 10)`,
  ...(exceptions.slice(0, 10).map((e) => `- ${e}`) || ["- none"]),
  ``,
  `Screenshots: site/flow-check/shots/ · Checklist: design/flow-checklist.md`,
].join("\n");
await writeFile(new URL("./last-run.md", import.meta.url).pathname, md);
console.log("\n[flow] report written to site/flow-check/last-run.md");
};
await writeReport();
clearInterval(watchdog);
await done(Math.min(results.filter((r) => r.status === "FAIL").length, 120));
