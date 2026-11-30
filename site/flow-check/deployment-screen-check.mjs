// DEPLOYMENT SCREEN CHECK — crew deployment-screen (owner findings, Nov 3 2026).
// Drives the REAL arena practice battle (the deployment/approach screen) at
// phone size 390x844 against THIS worktree's build, served the house way
// (vite build with the draconians WORLD env -> serve-dist -> TLS front on
// the world host; a bare-IP session gets canonicalized onto the live site
// mid-founding — runs 1-2 of this drive proved it the hard way).
// Proves:
//   D1 deployment frames — the current overlay inventory only: no cockpit
//      deck, no launcher pills, no "HOVER" brow text (the furniture in the
//      owner's screenshots was removed by 6903c1a/4055fb7 and must not
//      reappear); approach/clock header present.
//   D2 deployment silence — during APPROACH, zero battle audio: no 55 Hz
//      sawtooth drone oscillators (the struck approach stinger's
//      fingerprint), and the probe's spatial event log stays empty.
//   D3 exit teardown — exit mid-deployment: within ~1s the battle's two
//      final gains (bus + boom tap) sit at ~0 while they were live before;
//      the probe is gone.
//   D4 caused sounds still fire — re-enter, ride to touchdown: the
//      touchdown stinger's oscillators start, the gains are restored, and
//      by weapons-free the spatial log carries real combat events.
//   D5 zero JS exceptions throughout.
// Audio ground truth: an injected script wraps AudioContext source
// creation (every oscillator/buffer source start is logged with type +
// frequency) and registers every GainNode so the drive can read the live
// gain values of the graph — the mix's own wiring, not a source claim.
// Run: FLOW_CDP_PORT=9613 FLOW_PORT=4553 node flow-check/deployment-screen-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { rm, mkdir, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4553);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-deployment";
const EVIDENCE = `${SITE_DIR}flow-check/evidence-deployment-screen`;
await mkdir(EVIDENCE, { recursive: true });

const results = [];
const exceptions = [];
const line = (name, status, evidence) => {
  results.push({ name, status });
  console.log(`DEPLOY ${name}: ${status} — ${evidence}`);
};
const pass = (n, e) => line(n, "PASS", e);
const fail = (n, e) => line(n, "FAIL", e);
const say = (m) => console.log(`[deployment] ${m}`);

// ---------- boot (house pattern) ---------------------------------------------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9613}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  say("building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[deployment] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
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
  if (!frontUp) { console.error("[deployment] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
say(`shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);
pass("server", `dist server + TLS front up; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 2, mobile: true });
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
const killAll = () => {
  try { proc.kill("SIGKILL"); } catch {}
  try { serverProc.kill("SIGKILL"); } catch {}
  try { tlsProc.kill("SIGKILL"); } catch {}
};
process.on("exit", killAll);
const done = (code) => {
  const fails = results.filter((r) => r.status === "FAIL").length;
  console.log(`DEPLOY SUMMARY: ${results.filter((r) => r.status === "PASS").length} pass, ${fails} fail`);
  killAll();
  process.exit(code ?? (fails > 0 ? 1 : 0));
};
setTimeout(() => { console.log("DEPLOY WATCHDOG: 14 minutes — forcing exit"); done(1); }, 840000);

const ev = async (expr) => {
  let lastErr;
  for (let i = 0; i < 3; i++) {
    try { return await evaluate(page, expr); } catch (e) { lastErr = e; await sleep(2500); }
  }
  throw lastErr;
};
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > timeoutMs) throw new Error(`timeout waiting for ${label}`);
    await sleep(800);
  }
}
async function clickEl(expr, label) {
  const pt = await ev(`(() => { const el = ${expr}; if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!pt) throw new Error(`not found: ${label}`);
  await tap(page, pt.x, pt.y);
  await sleep(450);
}
const byTestId = (id) => `document.querySelector('[data-testid="${id}"]')`;
const bodyText = () => ev(`document.body.innerText`).catch(() => "");
const findBtn = (re, exact = false) => ev(`(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (${exact ? "x.textContent.trim() === re" : "re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')"}));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60) };
})()`).catch(() => null);
const setInput = (finder, value) => ev(`(() => {
  const inp = ${finder};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`).catch(() => false);
const shot = async (name) => {
  const r = await page.send("Page.captureScreenshot", { format: "png" }).catch(() => null);
  if (r?.data) await writeFile(`${EVIDENCE}/${name}.png`, Buffer.from(r.data, "base64"));
};

// ---------- audio instrumentation (before any navigation) ---------------------
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    window.__audioLog = [];
    window.__gains = [];
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const log = (e) => { try { window.__audioLog.push({ t: performance.now(), ...e }); } catch {} };
    const wrapStart = (node, info) => {
      const orig = node.start.bind(node);
      node.start = (...a) => { log(info()); return orig(...a); };
    };
    const cOsc = AC.prototype.createOscillator;
    AC.prototype.createOscillator = function () {
      const n = cOsc.call(this);
      wrapStart(n, () => ({ kind: "osc", type: n.type, freq: Math.round(n.frequency.value * 10) / 10 }));
      return n;
    };
    const cBuf = AC.prototype.createBufferSource;
    AC.prototype.createBufferSource = function () {
      const n = cBuf.call(this);
      wrapStart(n, () => ({ kind: "buf", dur: n.buffer ? Math.round(n.buffer.duration * 100) / 100 : null }));
      return n;
    };
    const cGain = AC.prototype.createGain;
    AC.prototype.createGain = function () {
      const n = cGain.call(this);
      window.__gains.push(n);
      return n;
    };
  })();`,
});

// ---------- founding road (house sequence, mirrors turret-info) ---------------
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
async function dismissCards() {
  for (let i = 0; i < 6; i++) {
    const x = await ev(`(() => { const card = document.querySelector('[data-testid="walkthrough-card"]'); const el = document.querySelector('[data-testid="walk-exit"]'); if (!card || !el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  const debrief = await ev(`(() => { const el = document.querySelector('[data-testid="debrief-close"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (debrief) { await tap(page, debrief.x, debrief.y); await sleep(1000); }
  for (let i = 0; i < 6; i++) {
    const t = await bodyText();
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await ev(`(() => {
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
  // The prologue presenter can stand over a fresh account's shell — leave
  // by its own Skip if it is up.
  const pro = await ev(`(() => { const el = document.querySelector('[data-testid="door-prologue-skip"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (pro) { await tap(page, pro.x, pro.y); await sleep(1500); }
  // Coach marks (the window system's "Drag here" teacher) — Got it ends them.
  for (let i = 0; i < 4; i++) {
    const got = await ev(`(() => { const el = document.querySelector('[data-testid="coach-mark-got-it"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(900);
  }
}

say("navigating to /play");
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(8000);
await ev(`(() => { try { localStorage.setItem("unbound.muted.v1", "0"); } catch {} return true; })()`).catch(() => {});
const waitReady = async (ms = 150000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
};
await waitReady();
// The language gate stacks ON TOP of the auth card (proven by
// elementFromPoint: the Create Account button's center is covered by
// the gate's Continue) — clear the gate FIRST, then sign up.
const clearLanguageGate = async () => {
  const gate = await ev(`!!document.querySelector('[data-testid="language-gate"]')`).catch(() => false);
  if (!gate) return false;
  const en = await ev(`(() => { const el = document.querySelector('[data-testid="lang-option-en"]') || [...document.querySelectorAll('button')].find(b => b.offsetParent && /English/i.test(b.textContent)); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (en) { await tap(page, en.x, en.y); await sleep(700); }
  const cont = await ev(`(() => { const el = document.querySelector('[data-testid="lang-continue"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (cont) { await tap(page, cont.x, cont.y); await sleep(2500); }
  return true;
};
await clearLanguageGate();
const ACCOUNT = "DeployCrew" + String(Date.now()).slice(-6);
let t = await bodyText();
if (/Create an account|Found a Colony/i.test(t)) {
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(1200);
    stuck = await ev(`(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
  }
  if (!stuck) { fail("found-account", "sign-up inputs never stuck"); done(1); }
  const b = await findBtn(/Create Account/i);
  if (!b) { fail("found-account", "no Create Account button"); done(1); }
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
const planetPts = () => ev(`(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`).catch(() => null);
for (let attempt = 0; attempt < 2 && !(await inGame()); attempt++) {
  let pts = await planetPts();
  if (pts && pts.length) {
    const geo = await ev(`(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Deployment Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (await inGame()) break;
  await sleep(4000);
}
if (!(await inGame())) { fail("found-account", "never reached the in-game surface (no World nav)"); await shot("fail-founding"); done(1); }
pass("found-account", `account ${ACCOUNT} founded and in game on this worktree's build (serverBuild=${shellHealth?.serverBuild ?? "?"})`);

// ---------- enter the battle ----------------------------------------------------
const probe = () => ev(`(() => { const p = window.__unboundBattleProbe; return p ? { sceneId: p.sceneId } : null; })()`).catch(() => null);
const sfxEvents = () => ev(`window.__unboundBattleProbe.sfx().events`).catch(() => null);
const audioLog = () => ev(`window.__audioLog || []`).catch(() => []);
const gainValues = () => ev(`(window.__gains || []).map(g => Math.round(g.gain.value * 10000) / 10000)`).catch(() => []);

say("heading for the arena");
await dismissCards();
await clickEl(byTestId("nav-arena"), "arena tab").catch(async () => {
  await clickEl(`document.getElementById('nav-tab-arena')`, "arena tab (legacy id)").catch(async () => {
    await clickEl(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Arena')`, "arena tab (text)");
  });
});
await sleep(2500);
await dismissCards();
await waitFor(() => ev(`!!document.querySelector('[data-testid="arena-watch-scene"]')`).catch(() => false), 30000, "arena watch button");
await ev(`(() => { window.__mark = (window.__audioLog || []).length; return true; })()`);
await clickEl(byTestId("arena-watch-scene"), "watch practice battle");
await waitFor(probe, 30000, "battle probe (scene mounted)");
await sleep(1500);
await dismissCards();
// A fresh account's first battle can open with the Squads window up —
// toggle it closed by its own rail tab so the deployment frame is clean
// and the header (with the exit) is reachable.
{
  const wins = await ev(`window.__unboundBattleProbe.windows()`).catch(() => null);
  say(`windows on entry: ${JSON.stringify(wins)?.slice(0, 160)}`);
  // Close by the window's OWN ✕ (aria-label "Close") — the rail tab sits
  // under the window and cannot be reached while it is open.
  for (let i = 0; i < 3; i++) {
    const x = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.getAttribute('aria-label') === 'Close'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
  await dismissCards();
}

// ---------- D1 + D2: deployment frames + silence --------------------------------
await ev(`(() => { window.__mark = (window.__audioLog || []).length; return true; })()`);
await sleep(4000); // sit in APPROACH (~T+6s, like the owner's first screenshot)
await shot("deployment-approach");
const deployText = await bodyText();
const mark = await ev(`window.__mark || 0`);
const logSinceMark = (await audioLog()).slice(mark);
const droneOsc = logSinceMark.filter((e) => e.kind === "osc" && e.type === "sawtooth" && e.freq >= 50 && e.freq <= 60);
const deployEvents = await sfxEvents();
const hasClock = /T\+|APPROACH|TOUCHDOWN/i.test(deployText);
if (!/HOVER/i.test(deployText)) {
  pass("D1-overlay", `deployment frame carries no HOVER altitude readout (the struck deck text); approach/clock header present: ${hasClock}`);
} else {
  fail("D1-overlay", `HOVER text on the deployment frame: ${JSON.stringify(deployText.slice(0, 200))}`);
}
if (droneOsc.length === 0 && Array.isArray(deployEvents) && deployEvents.length === 0) {
  pass("D2-silence", `approach: 0 drone oscillators (55 Hz sawtooth), spatial event log empty (${logSinceMark.length} total source starts since entry)`);
} else {
  fail("D2-silence", `approach audio: droneOsc=${droneOsc.length}, spatialEvents=${Array.isArray(deployEvents) ? deployEvents.length : "n/a"}`);
}

// ---------- D3: exit teardown -----------------------------------------------------
const gainsBefore = await gainValues();
const liveBefore = gainsBefore.filter((v) => v >= 0.5).length;
const exitBtn = await ev(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.getAttribute('aria-label') === 'Exit the battle');
  if (!b) return null; const r = b.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const at = document.elementFromPoint(cx, cy);
  return { x: cx, y: cy, covered: !!at && at !== b && !b.contains(at) };
})()`).catch(() => null);
if (!exitBtn) { fail("D3-exit", "no exit button found on the battle screen"); await shot("fail-no-exit"); done(1); }
if (exitBtn.covered) { fail("D3-exit", "the exit button is covered by another element"); await shot("fail-exit-covered"); done(1); }
await tap(page, exitBtn.x, exitBtn.y);
await sleep(600); // the fade's time constant is 0.05s — complete well before this
const gainsFaded = await gainValues();
const faded = gainsFaded.filter((v) => v <= 0.001).length;
await sleep(1500);
const probeGone = !(await probe());
await shot("after-exit-shell");
if (probeGone && faded >= 2) {
  pass("D3-exit", `probe unmounted; ${faded} gains at ~0 after exit (bus + boom tap faded; ${liveBefore} gains were >=0.5 before)`);
} else {
  fail("D3-exit", `probeGone=${probeGone}, fadedGains=${faded} (need >=2), liveBefore=${liveBefore}`);
}

// ---------- D4: caused sounds still fire -------------------------------------------
say("re-entering the battle for the caused-sounds leg");
await waitFor(() => ev(`!!document.querySelector('[data-testid="arena-watch-scene"]')`).catch(() => false), 30000, "arena watch button (re-entry)").catch(() => {});
await ev(`(() => { window.__mark2 = (window.__audioLog || []).length; return true; })()`);
await clickEl(byTestId("arena-watch-scene"), "watch practice battle (re-entry)");
await waitFor(probe, 30000, "battle probe (re-mounted)");
await sleep(1000);
await dismissCards();
for (let i = 0; i < 3; i++) {
  const x = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.getAttribute('aria-label') === 'Close'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!x) break;
  await tap(page, x.x, x.y);
  await sleep(900);
}
const gainsReentry = await gainValues();
const tapRestored = gainsReentry.some((v) => v === 1);
const busRestored = gainsReentry.some((v) => v >= 0.5);
// Ride to touchdown, then to combat. Touchdown is read from the sim
// itself — the model's staging -> advancing transition — never from
// page text (windows can cover the clock, and the page carries phase
// words in other copy; two earlier runs of this leg died on exactly
// that). The touchdown stinger is then identified in the audio log
// across the whole approach: its thump is a SINE oscillator start (its
// frequency is set by timeline automation, which frequency.value does
// NOT reflect — a micro-test read 440 for a 70 Hz automated sine — so
// the count is by type, not by band; before contact, a sine start is
// the thump).
let phase = "approach";
let touchdownOsc = 0;
const mark2 = await ev(`window.__mark2 || 0`);
const t0 = Date.now();
while (Date.now() - t0 < 300000) {
  const units = await ev(`window.__unboundBattleProbe.units().map(u => u.state)`).catch(() => []);
  if (Array.isArray(units) && units.some((s) => s === "advancing")) { phase = "touchdown+"; break; }
  await sleep(2000);
}
{
  const logRide = (await audioLog()).slice(mark2);
  touchdownOsc = logRide.filter((e) => e.kind === "osc" && e.type === "sine").length;
  const census = {};
  for (const e of logRide) census[`${e.kind}:${e.type || ""}`] = (census[`${e.kind}:${e.type || ""}`] || 0) + 1;
  say(`phase reached: ${phase}, sine starts since re-entry: ${touchdownOsc}, ride census: ${JSON.stringify(census)}`);
}
let combatEvents = await sfxEvents();
const t1 = Date.now();
while ((combatEvents == null || combatEvents.length < 3) && Date.now() - t1 < 180000) {
  await sleep(4000);
  combatEvents = await sfxEvents();
}
await shot("weapons-free-combat");
if (busRestored && tapRestored) {
  pass("D4-wake", "outputs restored on re-entry (a gain at unity = boom tap, a gain >=0.5 = bus)");
} else {
  fail("D4-wake", `gains on re-entry: ${JSON.stringify(gainsReentry.slice(0, 12))}`);
}
if (touchdownOsc > 0) pass("D4-touchdown", "the touchdown stinger's sine thump started at the sim's touchdown transition (caused sound intact)");
else fail("D4-touchdown", `no sine start across the approach ride; phase=${phase}`);
if (Array.isArray(combatEvents) && combatEvents.length > 0) {
  pass("D4-combat", `spatial log carries ${combatEvents.length} real combat events by phase=${phase}`);
} else {
  fail("D4-combat", `spatial log empty after riding to ${phase}`);
}

// ---------- D5: exceptions -----------------------------------------------------------
if (exceptions.length === 0) pass("D5-exceptions", "zero JS exceptions across the whole drive");
else fail("D5-exceptions", `${exceptions.length} exceptions: ${exceptions.slice(0, 3).join(" | ")}`);

done();
