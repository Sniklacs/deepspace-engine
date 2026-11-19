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
    const { connect } = await import("node:net");
    let frontUp = false;
    for (let i = 0; i < 30 && !frontUp; i++) {
      frontUp = await new Promise((resolve) => {
        const s = connect(443, "127.0.0.1");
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
process.on("exit", () => {
  try { proc.kill("SIGKILL"); } catch {}
  if (serverProc) try { serverProc.kill("SIGKILL"); } catch {}
  if (tlsProc) try { tlsProc.kill("SIGKILL"); } catch {}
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
  try { proc.kill("SIGKILL"); } catch {}
  if (serverProc) try { serverProc.kill("SIGKILL"); } catch {}
  if (tlsProc) try { tlsProc.kill("SIGKILL"); } catch {}
  process.exit(code);
};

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

// ---------- Journey 2 — the globe ----------
let globeButtons = [];
const goGlobe = async () => {
  // A first-visit walkthrough card (FIRST VISIT · … · n/3) stands modal
  // over the home screen after founding and eats nav taps — dismiss it
  // via its ✕ first, the way a player does.
  for (let i = 0; i < 3; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await findBtn("✕", true).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  const wp = await findBtn("World", true) || await findBtn(/🌍|globe/i);
  if (wp) await tap(page, wp.x, wp.y); else await tap(page, W * 0.91, H * 0.96);
  await sleep(6000);
  await evaluate(page, `(() => { const got = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Got it'); if (got) got.click(); const c = document.querySelector('canvas'); if (c && c.parentElement) c.parentElement.scrollIntoView({ block: 'start' }); return true; })()`).catch(() => {});
  await sleep(1000);
};
await step("2.1", "World → globe renders (canvas + altitude)", async () => {
  await goGlobe();
  const ok = await evaluate(page, `(() => { const c = document.querySelector('canvas'); return !!c && /ALT/.test(document.body.textContent || ''); })()`);
  if (!ok) return fail("no globe canvas / altitude readout after World");
  await screenshot(page, `${SHOTS}/globe.png`);
  return pass("globe up");
});
await step("2.2", "globe button inventory (every tappable, graded in report)", async () => {
  globeButtons = await visibleButtons();
  if (!globeButtons.length) return fail("zero visible buttons on the globe screen");
  const tiny = globeButtons.filter((b) => Math.min(b.w, b.h) < 44);
  return pass(`${globeButtons.length} tappables; ${tiny.length} under 44px on a side`);
});
await step("2.3", "layer/legend toggles respond to a press", async () => {
  const cands = await evaluate(page, `(() => [...document.querySelectorAll('button')]
    .filter(x => x.offsetParent && /colon|sites|raids|husk|satellite|alliance|layer|legend|memorial/i.test(x.textContent + ' ' + (x.getAttribute('aria-label') || '')))
    .map(x => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: x.textContent.trim().slice(0, 30), pressed: x.getAttribute('aria-pressed'), cls: x.className }; }))()`);
  if (!cands.length) return fail("no layer/legend toggle controls found on the globe");
  let responded = 0;
  const dead = [];
  for (const c of cands.slice(0, 8)) {
    const before = await evaluate(page, `(() => { const els = [...document.querySelectorAll('button')]; const el = els.find(x => x.offsetParent && x.textContent.trim().slice(0, 30) === ${JSON.stringify(c.label)}); return el ? el.getAttribute('aria-pressed') + '|' + el.className : 'gone'; })()`);
    await tap(page, c.x, c.y);
    await sleep(700);
    const after = await evaluate(page, `(() => { const els = [...document.querySelectorAll('button')]; const el = els.find(x => x.offsetParent && x.textContent.trim().slice(0, 30) === ${JSON.stringify(c.label)}); return el ? el.getAttribute('aria-pressed') + '|' + el.className : 'gone'; })()`);
    if (before !== after) responded++; else dead.push(c.label);
  }
  if (!responded) return fail(`no toggle changed state (tried: ${cands.map((c) => c.label).join(", ")})`);
  return pass(`${responded}/${Math.min(cands.length, 8)} toggles visibly changed state${dead.length ? `; unresponsive: ${dead.join(", ")}` : ""}`);
});
await step("2.4", "altitude/ground switch changes the view", async () => {
  const b = await findBtn(/ALT|GND|Altitude|Ground/i);
  if (!b) return fail("no altitude/ground control on the globe");
  const before = hash(await screenshot(page, `${SHOTS}/alt-before.png`));
  await tap(page, b.x, b.y);
  await sleep(2500);
  const after = hash(await screenshot(page, `${SHOTS}/alt-after.png`));
  if (before === after) return fail(`pressed "${b.text}" and the view did not change`);
  await tap(page, b.x, b.y).catch(() => {}); // switch back
  await sleep(1500);
  return pass(`"${b.text}" switched the view`);
});
await step("2.5", "zoom changes the globe's scale", async () => {
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cw: c.width }; })()`);
  if (!geo) return fail("no canvas to zoom");
  const before = hash(await screenshot(page, `${SHOTS}/zoom-before.png`));
  await wheel(page, geo.x + geo.w / 2, geo.y + geo.h / 2, -240, 8);
  await sleep(2500);
  const after = hash(await screenshot(page, `${SHOTS}/zoom-after.png`));
  if (before === after) return fail("wheel/pinch zoom left the view pixel-identical");
  await wheel(page, geo.x + geo.w / 2, geo.y + geo.h / 2, 240, 8);
  await sleep(1500);
  return pass("view scale changed under zoom");
});
await step("2.6", "drag spins/pans the globe", async () => {
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  if (!geo) return fail("no canvas to drag");
  const before = hash(await screenshot(page, `${SHOTS}/pan-before.png`));
  await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.22, geo.y + geo.h * 0.56);
  await sleep(1800);
  const after = hash(await screenshot(page, `${SHOTS}/pan-after.png`));
  if (before === after) return fail("dragged the globe and nothing moved");
  return pass("globe moved under the finger");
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
  for (let i = 0; i < 3; i++) {
    const has = await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`).catch(() => false);
    if (!has) break;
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
    await sleep(900);
  }
  const rows = await evaluate(page, `[...document.querySelectorAll('button')].filter(b => b.offsetParent && /Your colony|World sites|Chorus sites/.test(b.textContent)).length`).catch(() => 0);
  if (rows > 0) {
    const lb = await findBtn(/Legend/i).catch(() => null);
    if (lb) { await tap(page, lb.x, lb.y); await sleep(700); }
  }
};
// Aimed taps: the globe exposes its live marker hit positions on the
// canvas (WorldGlobe __markers — the StarMap __planets precedent the
// arrival code already aims with), so the probe taps markers the way a
// player's eye aims: sites first, then chorus hearts, then the rest;
// satellites excluded (their sheets carry no Explore/Arena action).
const markerTaps = async () => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  if (!c || !c.__markers) return null;
  const r = c.getBoundingClientRect();
  const rank = (id) => id.startsWith('site:') ? 0 : id.startsWith('chorus:') ? 1 : 2;
  return [...c.__markers.entries()]
    .filter(([id]) => !id.startsWith('sat:'))
    .sort((a, b) => rank(a[0]) - rank(b[0]))
    .slice(0, 12)
    .map(([id, p]) => ({ id, x: r.x + p.x, y: r.y + p.y }));
})()`).catch(() => null);
const probeForSheet = async (want) => {
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  if (!geo) return null;
  await clearGlobeOverlays();
  const aimed = await markerTaps();
  const pts = aimed && aimed.length
    ? aimed.map((p) => [p.x, p.y, true])
    : [[0.30, 0.75], [0.43, 0.64], [0.5, 0.5], [0.25, 0.4], [0.68, 0.35], [0.6, 0.68], [0.38, 0.3], [0.75, 0.55], [0.2, 0.6], [0.55, 0.82]];
  for (const [fx, fy, absolute] of pts) {
    await tap(page, absolute ? fx : geo.x + geo.w * fx, absolute ? fy : geo.y + geo.h * fy);
    await sleep(700);
    const s = await sheetOpen();
    if (s) {
      if (want === "arena" && /ENTER ARENA/i.test(s.text)) return s;
      if (want === "site" && /Explore/i.test(s.text) && !/ENTER ARENA/i.test(s.text)) return s;
      if (want === "any") return s;
      const close = await findBtn("✕", true);
      if (close) { await tap(page, close.x, close.y); await sleep(500); }
    }
  }
  return null;
};
await step("2.8", "tapping a site opens ITS sheet", async () => {
  siteSheet = await probeForSheet("site");
  if (siteSheet) return pass(`sheet: "${siteSheet.title}"`);
  arenaSheetSeen = !!(await probeForSheet("arena"));
  if (arenaSheetSeen) { const c = await findBtn("✕", true); if (c) { await tap(page, c.x, c.y); await sleep(500); } }
  return fail("aimed at every live site marker on the globe; no site sheet with an Explore action opened");
});
await step("2.10", "arena site → ENTER ARENA → Arena panel", async () => {
  if (!arenaSheetSeen) arenaSheetSeen = !!(await probeForSheet("arena"));
  if (!arenaSheetSeen) return manual("arena marker not among the live markers at this zoom — tap the arena site on the globe, then ENTER ARENA, confirm the Arena panel opens");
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
  let open = siteSheet ? await sheetOpen() : false;
  if (!open) {
    await goGlobe();
    const s = await probeForSheet("site");
    if (s) siteSheet = s;
    open = await sheetOpen();
  }
  if (!siteSheet) return fail("no site sheet available to explore from");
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
  if (!reached.explore) return manual("exploration room not reached this run — verify by hand: from the room, the globe button must return you to the globe");
  // The room's exit is the bottom-nav World door; other "World"-labelled
  // elements in the room do not navigate (fix wave, 2026-10-22). goGlobe
  // presses that door itself; the labelled hunts stay as fallbacks.
  const navDoor = await goGlobe().catch(() => null);
  let pressed = navDoor ? "World (nav)" : null;
  if (!navDoor) {
    const b = (await findBtn(/Globe|🌍/i)) || (await findBtn(/Back to World|World/i)) || (await findBtn("✕", true));
    if (!b) return fail("no globe/back/exit control found in the exploration view — EXIT LAW");
    pressed = b.text;
    await tap(page, b.x, b.y);
  }
  await sleep(4000);
  const ok = await evaluate(page, `(() => !!document.querySelector('canvas') && /ALT/.test(document.body.textContent || ''))()`);
  if (!ok) return fail(`pressed "${pressed}" and did not arrive back at the globe`);
  return pass(`"${pressed}" → globe`);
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
const goBattles = async () => {
  // The player's doors, deliberately chosen (2026-10-22 fix wave): the
  // old first-regex-match rule tapped the GLOBE LEGEND's "Arena" layer
  // row — a layer toggle, not a door — and never left the globe, so 5.1
  // reported a dead battle surface for two days. A player instead taps
  // a Battles door (never a legend row) or the bottom-nav Arena (the
  // lowest exact "Arena" button on screen — the nav bar, not a row).
  const door = await evaluate(page, `(() => {
    const btns = [...document.querySelectorAll('button, [role="button"], a')].filter(x => x.offsetParent);
    const inLegend = (el) => { let n = el; while (n) { if (n.tagName === 'ASIDE' || /legend/i.test(String(n.className || ''))) return true; n = n.parentElement; } return false; };
    const battlesDoor = btns.find(x => /Battles|Battle/i.test(x.textContent) && !inLegend(x));
    const navArena = btns.filter(x => x.textContent.trim() === 'Arena').sort((a, b) => b.getBoundingClientRect().y - a.getBoundingClientRect().y)[0];
    const pick = battlesDoor || navArena;
    if (!pick) return null;
    const r = pick.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: pick.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  const b = door || (await findBtn(/Battles|Battle/i)) || (await findBtn(/Arena/i));
  if (b) { await tap(page, b.x, b.y); await sleep(3500); }
};
await step("5.1", "a battle opens (arena practice / battles)", async () => {
  await goBattles();
  let t = await bodyText();
  if (!/Practice|Spar|Call out|Launch|Start|Begin/i.test(t)) {
    // Possibly stranded in a room whose chrome matched nothing: walk
    // back to the globe (the nav lives there) and take the door again.
    await goGlobe();
    await goBattles();
    t = await bodyText();
  }
  if (!/Practice|Spar|Call out|Launch|Start|Begin/i.test(t)) return fail("no battle-start affordance on the battles/arena surface");
  // Prefer the control that STARTS a battle (the proving-ground door)
  // over mode switches that merely mention practice (the stakes toggle).
  let start = (await findBtn(/Watch practice battle|Start Battle|Begin Battle|Call out|Spar/i)) || (await findBtn(/Practice|Spar|Demo|Call out|Start Battle|Begin/i));
  if (!start) {
    // The arena stacks its doors down a scrollable surface: the practice
    // door can stand below the fold, where a rect-hunt never sees it.
    // Scroll it into view — the player's own gesture — and hunt again.
    // (2026-10-22 fix wave: this miss, not a missing door, was 5.1's
    // remaining failure once goBattles reached the real Arena.)
    await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(x => /Watch practice battle|Start Battle|Begin Battle|Call out|Spar/i.test(x.innerText || ''));
      if (b) b.scrollIntoView({ block: 'center' });
    })()`).catch(() => {});
    await sleep(900);
    start = (await findBtn(/Watch practice battle|Start Battle|Begin Battle|Call out|Spar/i)) || (await findBtn(/Practice|Spar|Demo|Call out|Start Battle|Begin/i));
  }
  if (!start) return fail("battle surface present but no start button matched");
  await tap(page, start.x, start.y);
  await sleep(7000);
  t = await bodyText();
  const canvas = await evaluate(page, `!!document.querySelector('canvas')`);
  if (!canvas) return fail("battle start pressed; no battle scene canvas");
  await screenshot(page, `${SHOTS}/battle.png`);
  return pass("battle scene open");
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
  // The battle's own exit is the header's "✕ Exit" (battle-scene-close).
  // A floating window auto-opened over it (the Squads window spawns on
  // entry) is closed by its own × first — the player's real path — then
  // the exit is tapped. (2026-10-22 fix wave: the labelled fallbacks
  // never matched "✕ Exit", so the step reported a missing exit while
  // the exit stood behind a window.)
  let exit = (await findBtn(/Leave|Exit Battle|Retreat/i)) || (await findBtn("✕", true));
  if (!exit) {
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
  }
  if (!exit) return fail("no exit control in the battle view — EXIT LAW");
  await tap(page, exit.x, exit.y);
  await sleep(3000);
  const still = await evaluate(page, `document.body.innerText.includes('Battle Controls') || document.body.innerText.includes('Enemy Forces')`);
  if (inBattle && still) return fail("battle windows (Controls/Enemy Forces) still on screen after exit");
  if (!inBattle) return manual("battle window titles not detected in-view this run; verify manually: exit a battle, confirm Controls/Enemy Forces/Squads windows are gone and only the result sheet can stand");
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
  const nav = await findBtn("Exploration", true);
  if (nav) { await tap(page, nav.x, nav.y); await sleep(3500); }
  for (let i = 0; i < 3; i++) { // the room's first-visit card, if it stands
    const has = await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`).catch(() => false);
    if (!has) break;
    const x = await evaluate(page, `(() => { const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200); const b = card && [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
  const enter = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="expedition-market-enter"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) }; })()`).catch(() => null);
  const b = enter || (await findBtn(/Store|Depot|Supplies|Shop|Market/i));
  if (!b) return fail("no store/depot/supplies entrance found from the home surface");
  await tap(page, b.x, b.y);
  await sleep(3000);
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
  const b = await evaluate(page, `(() => {
    const dlg = [...document.querySelectorAll('[role="dialog"]')].find(d => /Cradle Ledger/i.test(d.getAttribute('aria-label') || ''));
    if (!dlg) return null;
    const btn = [...dlg.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Close')
      || [...dlg.querySelectorAll('button')].find(x => x.textContent.trim() === '✕');
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  })()`).catch(() => null) || (await findBtn(/Close|Back|Leave/i));
  if (!b) return fail("no exit control on the store surface — EXIT LAW");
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
  // The player's actual door (2026-10-22 fix wave): there is no loose
  // "Settings" button on the home surface — Settings lives behind the
  // ribbon's identity tile (Colony commands) → the sheet's Settings row.
  // The old hunt looked for a /settings|⚙/ button on the raw surface,
  // found none after a reload (a first-visit card may also stand in the
  // path — dismiss it first, as a player does), and reported Settings
  // unreachable for two days while the door stood where it always was.
  const already = await evaluate(page, `!!document.querySelector('[data-testid="settings-sound"]')`).catch(() => false);
  if (already) return true;
  for (let i = 0; i < 3; i++) {
    const has = await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`).catch(() => false);
    if (!has) break;
    const x = await evaluate(page, `(() => { const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200); const b = card && [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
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
  return await evaluate(page, `!!document.querySelector('[data-testid="settings-sound"]') || !!document.querySelector('input[type="file"]')`).catch(() => false);
};
await step("7.1", "avatar upload control exists in Settings", async () => {
  if (!(await openSettings())) return fail("no Settings control found on the home surface");
  const t = await bodyText();
  if (!/Settings|Profile|Account/i.test(t)) return fail("Settings control pressed; no settings surface");
  const has = await evaluate(page, `!!document.querySelector('input[type="file"]')`);
  if (!has) return fail("settings open, but no file input for an avatar upload");
  await screenshot(page, `${SHOTS}/settings.png`);
  reached.settings = true;
  return pass("file input present in settings");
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
  const t = await bodyText();
  const img = await evaluate(page, `(() => { const imgs = [...document.querySelectorAll('img')].filter(i => i.src && (i.src.startsWith('blob:') || i.src.startsWith('data:'))); return imgs.length; })()`);
  if (img > 0 || /avatar/i.test(t)) return pass(`upload registered (${img} local image(s) now rendered)`);
  return fail("file set on the input; no avatar image or confirmation appeared");
});
await step("7.3", "avatar persists across a reload", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(90000);
  if (!(await openSettings())) return fail("settings unreachable after reload");
  const img = await evaluate(page, `(() => { const imgs = [...document.querySelectorAll('img')].filter(i => i.offsetParent && i.src && i.src.length > 120); return imgs.length; })()`);
  if (img > 0) return pass("a stored avatar image is rendered after reload");
  return manual("no obviously-stored avatar image after reload — verify manually: upload, force-close the app, reopen, check the face survived");
});
await step("7.4", "mute/SFX toggle exists and governs", async () => {
  if (!reached.settings && !/Settings|Profile/i.test(await bodyText())) return manual("settings not reached this run — mute toggle unchecked, not failed");
  // The Sound switch is a segmented On/Off control whose group carries
  // the "Sound" label (data-testid settings-sound); its tab buttons say
  // only "On"/"Off", so a text hunt over buttons never finds it — for
  // two days the step reported no mute control in a Settings sheet that
  // holds exactly one. Find the control, then prove it governs: flip
  // it and watch the selection follow, then flip it back.
  const ctl = await evaluate(page, `(() => {
    const sec = document.querySelector('[data-testid="settings-sound"]');
    if (!sec) return null;
    sec.scrollIntoView({ block: 'center' });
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
  await sleep(900);
  const now = await evaluate(page, `(() => { const sec = document.querySelector('[data-testid="settings-sound"]'); if (!sec) return null; const a = [...sec.querySelectorAll('button')].find(b => b.getAttribute('aria-selected') === 'true'); return a ? a.textContent.trim() : null; })()`).catch(() => null);
  if (now !== ctl.otherText) return fail(`sound switch pressed (${ctl.activeText} → ${ctl.otherText}) but the selection did not follow — the toggle does not govern`);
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
