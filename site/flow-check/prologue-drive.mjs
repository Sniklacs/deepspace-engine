// prologue-drive.mjs — PROLOGUE-REPEAT fix, the glass proof (Nov 22 2026).
// Hans's order: "take care of the repeat on the opening screens — go in
// and click the planet and it starts the opening screens again."
//
// The invariant under test: within one session the opening serves AT
// MOST ONCE. Every later arrival at `/` in the same session lands
// STRAIGHT on the StarMap — no gate, no film, no voice replay. A new
// session serves it again (standing design).
//
// Legs (fresh profile, 360×820 @ DPR 2 = 720×1640 device px):
//   A1 fresh arrival at `/` → the gate stands (first serve).
//   A2 TAP TO ENTER → film → Skip → StarMap stands.
//   A3 tap the home planet → Claim Colony Here → /play, the game stands.
//   B1 browser-back to `/` → StarMap DIRECTLY (no gate, no film).
//   B2 reload at `/` → StarMap DIRECTLY.
//   B3 the notFound door ("Back to the game", href="/") → StarMap DIRECTLY.
//   C1 a brand-new browser session → the gate stands again.
//   +  0 JS exceptions across the drive.
//
// Run BEFORE the fix this drive FAILs B1/B2/B3 (the repeat, on glass);
// run AFTER, every leg passes. Bind .176 / CDP 9806 (this crew's glass).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9806";
process.env.FLOW_BIND_IP = "127.0.0.176";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-prologue/", import.meta.url).pathname;
const PORT = 4891;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-prologue";
const PROFILE2 = "/home/hatch/workspace/.flow-profile-prologue-2";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[prologue] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[prologue] NOTE  ${name} — NOT REACHED: ${detail}`);
}
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(700);
  }
  console.log(`[prologue] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const probe = (testid) => evaluate(page, `(() => {
  const els = [...document.querySelectorAll('[data-testid="${testid}"]')];
  return els.map((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, visible: r.width > 0 && r.height > 0 && cy >= 0 && cy <= innerHeight, hittable: !!hit && (hit === el || el.contains(hit) || hit.contains(el)) };
  });
})()`).catch(() => []);
const skipButton = () => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Skip intro');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`).catch(() => null);
// NOTE (probe audit, Nov 22): the canvas is sized by the PIXEL BUDGET,
// not by devicePixelRatio — the conversion ratio is canvas.width /
// rect.width (the founding drive's formula). Dividing by DPR put every
// tap ~54px off the planet and the first two BEFORE runs missed A3
// clean; the component's own hitTest uses the canvas ratio too.
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c || !c.__planets) return [];
  const r = c.getBoundingClientRect();
  const dpr = r.width ? c.width / r.width : 1;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`).catch(() => []);
const url = () => evaluate(page, `location.pathname`).catch(() => "?");
const servedFlag = () => evaluate(page, `(() => { try { return sessionStorage.getItem('unbound-intro-served'); } catch { return 'ERR'; } })()`).catch(() => "?");
// Which landing surface stands right now: gate / film / map / other.
async function classify() {
  const gate = (await probe("landing-enter")).some((c) => c.visible);
  if (gate) return "gate";
  if (await skipButton()) return "film";
  const pts = await planetPoints();
  if (pts.length) return "map";
  return "other";
}
// Settle, then classify: the surface that STANDS after arrival, not a
// frame caught mid-fade. Samples twice, 900ms apart, and reports both.
async function classifySettled(waitMs = 2600) {
  await sleep(waitMs);
  const a = await classify();
  await sleep(900);
  const b = await classify();
  return { first: a, second: b };
}
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  return p;
}
async function passLanguageGate() {
  const gate = await waitFor(async () => (await probe("language-gate")).some((c) => c.visible) ? true : null, 6000, "language gate (may not stand)");
  if (!gate) return false;
  const cont = (await probe("lang-continue")).find((c) => c.visible && c.hittable);
  if (cont) { await T(cont.x, cont.y); await sleep(1200); }
  return true;
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
console.log(`[prologue] build under test: ${HEAD}`);
execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
execFileSync("bun", ["flow-check/prologue-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, "9806/tcp"], { stdio: "ignore" }); } catch {}
await sleep(800);
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[prologue] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.176" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);

async function startBrowser(profile) {
  if (process.env.FLOW_FRESH !== "0") await rm(profile, { recursive: true, force: true });
  await mkdir(`${profile}/Default`, { recursive: true });
  await writeFile(`${profile}/Default/Preferences`, JSON.stringify({
    password_manager: { enabled: false },
    profile: { password_manager_leak_detection: false },
    credentials_enable_service: false,
    autofill: { enabled: false },
  }));
  const { proc, wsUrl } = await launchChrome(profile, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  await emulate(page, { width: 360, height: 820, dpr: 2, mobile: true });
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      const text = (d.exception?.description || d.text || "exception").slice(0, 200);
      exceptions.push(text);
      console.log(`[prologue] LIVE-EXC: ${text}`);
    }
    if (msg.method === "Page.javascriptDialogOpening") {
      page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    }
  });
  return proc;
}
let chromeProc = await startBrowser(PROFILE);
process.on("exit", () => { try { chromeProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- A: the first serve ----------
await page.send("Page.navigate", { url: `${BASE}/` });
await passLanguageGate();
const a1 = await waitFor(async () => (await classify()) === "gate" ? true : null, 45000, "gate on fresh arrival");
check("A1 fresh session: the gate stands (first serve)", !!a1, `surface=${await classify()}`);
await shot("a1-gate");

// ---------- A2: enter, skip the film, reach the map ----------
const enter = (await probe("landing-enter")).find((c) => c.visible && c.hittable);
if (enter) await T(enter.x, enter.y);
const film = await waitFor(async () => (await skipButton()) ? true : null, 30000, "film (Skip intro)");
check("A2a TAP TO ENTER starts the film", !!film);
const sk = await skipButton();
if (sk) await T(sk.x, sk.y);
const map = await waitFor(async () => (await classify()) === "map" ? true : null, 45000, "star map after Skip");
check("A2b Skip lands on the StarMap (skip path works)", !!map);
await shot("a2-map");
console.log(`[prologue] served flag after first serve: ${await servedFlag()}`);

// ---------- A3: click the planet, go in ----------
// The map spins fast on arrival and eases; the founding drive's
// stability gate is the proven aim: sample until the home planet's
// point holds still (<6px between samples), then tap, retrying.
const stableHome = async () => {
  let prev = null;
  for (let i = 0; i < 24; i++) {
    const pts = await planetPoints().catch(() => []);
    const cur = pts.length ? (pts.find((p) => p.id === "draconians-world") || pts[0]) : null;
    if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 6) return cur;
    if (cur) prev = cur;
    await sleep(600);
  }
  return prev;
};
const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
let wentIn = false;
{
  const first = await stableHome();
  check("A3a home planet stands on the map", !!first, first ? `id=${first.id}` : "no planets");
  let claim = null;
  for (let attempt = 0; attempt < 5 && !claim; attempt++) {
    const pick = attempt === 0 ? first : await stableHome();
    if (!pick) { await sleep(1200); continue; }
    await T(pick.x, pick.y);
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (present) claim = await findBtn(/Claim Colony Here/i).catch(() => null);
  }
  check("A3b planet tap opens her sheet (Claim Colony Here)", !!claim);
  if (claim) {
    await T(claim.x, claim.y);
    const inPlay = await waitFor(async () => (await url()) === "/play" ? true : null, 45000, "/play after claim");
    check("A3c the claim takes us IN (at /play)", !!inPlay, `path=${await url()}`);
    wentIn = !!inPlay;
    await sleep(4000);
    await shot("a3-play");
    const t = await bodyText().catch(() => "");
    console.log(`[prologue] /play surface text (head): ${t.slice(0, 160).replace(/\s+/g, " ")}`);
  }
}

// ---------- B1: browser-back to the landing ----------
if (wentIn) {
  await evaluate(page, `history.back()`).catch(() => {});
  const backPath = await waitFor(async () => (await url()) === "/" ? true : null, 30000, "back at /");
  check("B1a browser-back returns to /", !!backPath, `path=${await url()}`);
  const b1 = await classifySettled();
  check("B1b back-arrival lands on the StarMap — NO gate, NO film", b1.second === "map", `settled=${b1.first}→${b1.second}`);
  await shot("b1-back");
} else {
  note("B1 browser-back arrival", "the A3 claim never reached /play, so there was no in-game page to come back from");
  await page.send("Page.navigate", { url: `${BASE}/` }).catch(() => {});
  await sleep(1500);
}

// ---------- B2: reload at the landing ----------
await page.send("Page.reload").catch(() => {});
await sleep(1500);
const b2 = await classifySettled(3000);
check("B2 reload lands on the StarMap — NO gate, NO film", b2.second === "map", `settled=${b2.first}→${b2.second}`);
await shot("b2-reload");

// ---------- B3: the notFound door (href="/") ----------
await page.send("Page.navigate", { url: `${BASE}/no-such-corner-prologue-drive` }).catch(() => {});
const nf = await waitFor(async () => (await findBtn(/Back to the game/i).catch(() => null)), 30000, "notFound door");
check("B3a an uncharted path offers the 'Back to the game' door", !!nf);
if (nf) {
  await T(nf.x, nf.y);
  const home2 = await waitFor(async () => (await url()) === "/" ? true : null, 30000, "/ via notFound door");
  check("B3b the door takes us to /", !!home2, `path=${await url()}`);
  const b3 = await classifySettled();
  check("B3c that arrival lands on the StarMap — NO gate, NO film", b3.second === "map", `settled=${b3.first}→${b3.second}`);
  await shot("b3-notfound-door");
}

// ---------- C: a new session serves the opening again ----------
try { chromeProc.kill("SIGKILL"); } catch {}
await sleep(800);
chromeProc = await startBrowser(PROFILE2);
await page.send("Page.navigate", { url: `${BASE}/` });
await passLanguageGate();
const c1 = await waitFor(async () => (await classify()) === "gate" ? true : null, 45000, "gate in a new session");
check("C1 a NEW session serves the opening again (gate stands)", !!c1, `surface=${await classify()}`);
await shot("c1-new-session-gate");

check("0 JS exceptions across the whole drive", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok);
console.log(`\n[prologue] ${results.length - failed.length}/${results.length} PASS · exceptions=${exceptions.length} · build ${HEAD}`);
try { chromeProc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failed.length ? 1 : 0);
