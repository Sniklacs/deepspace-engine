// ============================================================================
// COMMS ROUTER CHECK (Nov 12 2026, owner's Question-Back Router build).
//
// Drives the REAL roads at 390x844 against a locally served build of
// THIS branch (health asserts serverBuild == HEAD): signup → founding
// → the shell → the story queue cleared → the COMMS WINDOW, where the
// router's desk lane lives:
//
//   · a bare "yes" with NO question standing falls through the fast
//     lane honestly — no chips appear, nothing executes, no crash;
//   · a squad MOVE order with NO live battle standing is answered by
//     the router itself, in plain words on the comms rail ("no live
//     battle to land on") — the old desk behavior failed closed into
//     the generic not-heard; the router's answer is its own line;
//   · no answer chips stand after either line (nothing was asked).
//
// NOT proven here (named honestly, per the brief): DIFFERENTIATION
// and the off-field CONFIRMATION end-to-end — the bench file-store
// road cannot stand up two real war battles through the game's own
// verbs in one drive (a raid needs a second founded colony, assigned
// ships and troops, a 5-minute march, and a deploy — and a FIRST
// battle needs the same road once). Those behaviors are pinned at
// the unit level instead: game/war/comms-router.test.ts (23 tests:
// differentiation, confirm kinds, qualifier, precedence) and
// game/war/comms-router-store.test.ts (15 tests: the fast lane, yes
// executes / no drops / timeout drops, standing orders, the scene
// door) plus components/comms-router-wiring.test.ts (the doors stand
// where the doctrine put them). The single-battle no-question path
// and the question surface on a live field ride those same pins;
// Hans's live grade on a fighting account is the closer.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.90 FLOW_CDP_PORT=9590 FLOW_PORT=4762 bun flow-check/comms-router-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-comms-router/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4762);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-comms-router";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[comms-router] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  try { await screenshot(page, `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, Math.round(x), Math.round(y)); } catch {} };

// ---------- DOM helpers (house pattern, from battles-btn-check) ----------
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
  console.log(`[comms-router] waitFor TIMEOUT: ${label}`);
  return null;
}
const railLines = () => evaluate(page, `(() => [...document.querySelectorAll('[data-testid="comms-window-line"]')].map(e => e.textContent))()`).catch(() => []);
/** Type into the comms window's input and submit its form — the same
 *  road a player's Enter key walks (form onSubmit → sendCommsLine). */
const sendComms = async (text) => {
  await setInput(`document.querySelector('[data-testid="comms-window-input"]')`, text);
  await sleep(250);
  return evaluate(page, `(() => { const inp = document.querySelector('[data-testid="comms-window-input"]'); const form = inp?.closest('form'); if (!form) return false; form.requestSubmit(); return true; })()`).catch(() => false);
};

// ---------- boot: build + serve + TLS front (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9590}/tcp`], { stdio: "ignore" }); } catch {}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[comms-router] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[comms-router] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.90" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
let health = null;
try { health = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) {
  console.error("[comms-router] refusing to trust any later leg against a stale build");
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
// The road: signup → founding → shell → story queue → the comms window.
// ============================================================================
{
  const { proc, pg } = await openBrowser(PROFILE);
  page = pg;
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const authUp = await waitFor(async () => {
    const t = await bodyText();
    return /Create an account|Create Account|Log In/i.test(t || "") ? t : null;
  }, 60000, "auth surface");
  leg("signup: auth surface stands", !!authUp);
  const ACCOUNT = "RtrF" + String(Date.now()).slice(-6);
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Rtr!CrewPass1");
    await sleep(900);
    stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
  }
  leg("signup: inputs stick", stuck);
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
  leg("signup: submitted", formGone);

  const planetPoints = () => evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
  })()`).catch(() => null);
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const starMapUp = await waitFor(async () => (await planetPoints())?.length ? true : null, 45000, "in-play star map");
  leg("founding: server-select map stands", !!starMapUp);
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
    leg("founding: server selected", picked);
  }

  const foundingUp = await waitFor(async () => {
    const t = await bodyText();
    return /Choose Your Legend|FOUNDING A COLONY/i.test(t || "") ? t : null;
  }, 60000, "founding screen");
  leg("founding: founding screen stands", !!foundingUp);
  for (let i = 0; i < 6; i++) {
    const got = await findBtn("Got it", true);
    if (!got) break;
    await T(got.x, got.y);
    await sleep(900);
  }
  const race = await findBtn(/draconian/i);
  if (race) { await T(race.x, race.y); await sleep(800); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Router Cradle");
  await sleep(500);
  const foundBtn = (await findBtn("Found The Cradle", true)) || (await findBtn(/Found The Cradle|Begin/i));
  leg("founding: the founding button stands", !!foundBtn && !foundBtn.disabled, foundBtn?.text || "none");
  if (foundBtn) await T(foundBtn.x, foundBtn.y);
  const placeBtn = await waitFor(() => findBtn(/Found my colony here/i), 60000, "placement confirm");
  leg("founding: the placement step stands", !!placeBtn, placeBtn?.text || "none");
  if (placeBtn) await T(placeBtn.x, placeBtn.y);
  const shellUp = await waitFor(() => present("bottom-nav"), 90000, "game shell");
  leg("founding: the shell stands", !!shellUp, `account ${ACCOUNT}`);
  await sleep(1500);

  // The story queue owns the fresh shell first (prologue film, the
  // adjutant meet, first-visit cards) — walk it like a player.
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) {
      if (await present("battle-scene-close")) break; // guided stood — not expected on this road
      const skip = await findBtn(/SKIP INTRO/i);
      if (skip) { await T(skip.x, skip.y); await sleep(1500); continue; }
      if (/YOUR ADJUTANT/i.test(await bodyText())) {
        if (await tapTestId("adjutant-meet-next")) { await sleep(900); continue; }
        if (await tapTestId("adjutant-meet-done")) { await sleep(1200); continue; }
        if (await tapTestId("adjutant-meet-skip")) { await sleep(1200); continue; }
      }
      const gotIt = await findBtn(/Got it/i);
      if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(800); continue; }
      // clear air: the comms FAB stands uncovered
      if (await present("comms-fab")) {
        const covered = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="comms-fab"]'); const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(hit && (hit === el || el.contains(hit) || hit.closest('[data-testid="comms-fab"]'))); })()`).catch(() => true);
        if (!covered) break;
      }
      await sleep(1000);
    }
  }
  leg("shell: story queue cleared, comms button reachable", await present("comms-fab"));

  // ---------- the comms window: the router's desk ----------
  await tapTestId("comms-fab");
  await sleep(1500);
  leg("comms window: opens from the shell", await present("comms-window-input"));
  await shot("comms-window-open");

  // LEG A — a bare "yes" with NO question standing falls through.
  const linesBefore = (await railLines()).length;
  await sendComms("yes");
  await sleep(2500);
  const chipsAfterYes = await present("router-chips");
  leg("fast lane: a bare 'yes' with no question standing opens NO chips", !chipsAfterYes);
  leg("fast lane: the line was handled without a crash", exceptions.length === 0, exceptions[0] || "");
  await shot("after-bare-yes");

  // LEG B — a squad move order with NO live battle: the router
  // answers plainly on the rail (its own line, not the generic
  // not-heard), and asks nothing.
  await sendComms("Squad 1 advance north 20");
  const noField = await waitFor(async () => {
    const lines = await railLines();
    return lines.find((l) => /no live battle to land on/i.test(l)) ? lines : null;
  }, 20000, "router no-field answer");
  leg("desk routing: a squad order with no battle standing gets the router's plain answer", !!noField, (noField || []).slice(-2).join(" | ").slice(0, 160));
  leg("desk routing: the no-field answer asks nothing (no chips)", !(await present("router-chips")));
  await shot("no-field-answer");

  leg("no JS exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 2).join(" ;; "));
  try { proc.kill("SIGKILL"); } catch {}
}

try { tlsProc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
console.log(`\n[comms-router] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
process.exit(failures === 0 ? 0 : 1);
