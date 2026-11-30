// ============================================================================
// WORLD WRAP — THE FOUNDING DRIVE (Nov 10 2026). The Part A proof: the
// founding journey end-to-end at phone size, on the bench build,
// stamp-asserted (serve-dist's /api/health serverBuild == git HEAD).
//   ACCOUNT 1: signup → world pick → found → THE PLACEMENT STEP STANDS
//     → window lines speak (7 days / free first move) → neighbours
//     panel stands → pick a free-ground chip → FOUND HERE → shell →
//     reload → shell (placed: the door stays closed, the section held).
//   ACCOUNT 2 (the lost-door fix): signup → found → step stands →
//     RELOAD MID-CHOICE → THE STEP STANDS AGAIN → Settle → shell →
//     reload → shell (settled is remembered, never re-asked).
// 0 page exceptions is a hard requirement.
// Run: cd site && FLOW_CDP_PORT=9581 bun flow-check/world-wrap-founding-drive.mjs
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-world-wrap/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4731);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-world-wrap";
const W = 390, H = 844;

const exceptions = [];
const results = [];
let page = null;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[world-wrap] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch { await sleep(1500); await libTap(page, x, y); } };
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 200) };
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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[world-wrap] waitFor TIMEOUT: ${label}`);
  return null;
}
const stepStands = async () => {
  const t = await bodyText().catch(() => "");
  return /Choose your ground/i.test(t || "") ? t : null;
};
const shellUp = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[world-wrap] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
// STAMP ASSERTION: the bench build must be THIS tree's HEAD.
const head = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const health = await (await fetch(`${LOCAL_BASE}/api/health`)).json();
check("stamp-serverBuild-is-HEAD", health.serverBuild === head, `health=${health.serverBuild} head=${head}`);
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[world-wrap] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let proc = null;
process.on("exit", () => { try { proc?.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
async function bootBrowser(profile) {
  if (proc) { try { proc.kill("SIGKILL"); } catch {} await sleep(1200); }
  await rm(profile, { recursive: true, force: true });
  const launched = await launchChrome(profile, { worldHost: WORLD_HOST });
  proc = launched.proc;
  const browser = await CDP.connect(launched.wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  await emulate(page, { width: W, height: H, dpr: 1 });
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      const text = (d.exception?.description || d.text || "exception").slice(0, 200);
      exceptions.push(text);
      console.log(`[world-wrap] LIVE-EXC: ${text}`);
    }
    if (msg.method === "Page.javascriptDialogOpening") {
      exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
      page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    }
  });
}
await bootBrowser(PROFILE);

// ---------- shared journey: signup → pick world → found → step ----------
async function foundColony(account, colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const authUp = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return /Create an account|Create Account|Log In/i.test(t) ? t : null;
  }, 60000, "auth surface");
  if (!authUp) return false;
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Wrap!CrewPass1");
    await sleep(900);
    stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(account)} && !!p && p.value.length >= 4; })()`).catch(() => false);
  }
  if (!stuck) return false;
  let formGone = false;
  for (let attempt = 0; attempt < 4 && !formGone; attempt++) {
    const b = await findBtn(/Create Account/i).catch(() => null);
    if (b) await T(b.x, b.y);
    const t0 = Date.now();
    while (Date.now() - t0 < 25000 && !formGone) {
      const t = await bodyText().catch(() => "");
      if (!/Create an account/i.test(t || "")) formGone = true;
      else await sleep(1000);
    }
  }
  if (!formGone) return false;
  // server select (in-play StarMap)
  const planetPoints = () => evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
  })()`);
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const starMapUp = await waitFor(async () => (await planetPoints().catch(() => null))?.length ? true : null, 45000, "in-play star map");
  if (!starMapUp) return false;
  let picked = false;
  for (let attempt = 0; attempt < 5 && !picked; attempt++) {
    let prev = null, pick = null;
    for (let i = 0; i < 20 && !pick; i++) {
      const pts = await planetPoints().catch(() => null);
      const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
      if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 6) pick = cur;
      if (cur) prev = cur;
      if (!pick) await sleep(600);
    }
    if (!pick) { await sleep(1200); continue; }
    await T(pick.x, pick.y);
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (!present) continue;
    const sheetBtn = await findBtn(/Claim Colony Here/i).catch(() => null);
    if (sheetBtn) { await T(sheetBtn.x, sheetBtn.y); picked = true; }
  }
  if (!picked) return false;
  const foundingUp = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return /Choose Your Legend|FOUNDING A COLONY/i.test(t) ? t : null;
  }, 60000, "founding screen");
  if (!foundingUp) return false;
  for (let i = 0; i < 6; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await T(got.x, got.y);
    await sleep(900);
  }
  const race = await findBtn(/draconian/i).catch(() => null);
  if (race) { await T(race.x, race.y); await sleep(800); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
  await sleep(500);
  const foundBtn = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i).catch(() => null);
  if (!foundBtn || foundBtn.disabled) return false;
  await T(foundBtn.x, foundBtn.y);
  return true;
}

// ================= ACCOUNT 1 — the full placing journey =================
const A1 = "WrapA" + String(Date.now()).slice(-6);
check("a1-founded", await foundColony(A1, "Wrap Cradle One"));
const step1 = await waitFor(() => stepStands(), 60000, "placement step (account 1)");
check("a1-placement-step-stands", !!step1);
await shot("a1-step");
const winLine = await byTestId("founding-window-line").catch(() => null);
check("a1-window-line-speaks-7-days", !!winLine && /7 days/.test(winLine.text || ""), winLine ? winLine.text.slice(0, 80) : "none");
const fmLine = await byTestId("founding-first-move-line").catch(() => null);
check("a1-first-move-line-speaks-free", !!fmLine && /first move is free/i.test(fmLine.text || ""), fmLine ? fmLine.text.slice(0, 80) : "none");
const neigh = await byTestId("founding-neighbours").catch(() => null);
check("a1-neighbours-panel-stands", !!neigh, neigh ? neigh.text.slice(0, 120) : "none");
await shot("a1-neighbours");
// Pick a clear-ground chip if one stands (moves the candidate off home).
const chip = await evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^sec:\\d+x\\d+$/.test((x.textContent || '').trim()));
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim() };
})()`).catch(() => null);
if (chip) { await T(chip.x, chip.y); await sleep(800); }
check("a1-free-ground-chip", !!chip, chip ? chip.text : "no chip stood");
const foundHere = await findBtn(/Found my colony here/i).catch(() => null);
check("a1-found-here-button", !!foundHere && !foundHere.disabled, foundHere?.text || "none");
if (foundHere) await T(foundHere.x, foundHere.y);
const shell1 = await waitFor(() => shellUp(), 90000, "shell after placing");
check("a1-placed-into-shell", !!shell1);
await shot("a1-shell");
// Reload: placed — the door stays closed, the shell stands.
await page.send("Page.reload", { ignoreCache: false });
const shell1b = await waitFor(() => shellUp(), 60000, "shell after reload (placed)");
const stepBack = await stepStands().catch(() => null);
check("a1-reload-shell-and-no-step", !!shell1b && !stepBack);

// ================= ACCOUNT 2 — the lost-door fix =================
// A fresh profile (its own device record — the store is server-side,
// so account 1's colony stands in this world for the neighbours leg).
await bootBrowser(PROFILE + "2");
const A2 = "WrapB" + String(Date.now()).slice(-6);
check("a2-founded", await foundColony(A2, "Wrap Cradle Two"));
const step2 = await waitFor(() => stepStands(), 60000, "placement step (account 2)");
check("a2-placement-step-stands", !!step2);
const neigh2 = await byTestId("founding-neighbours").catch(() => null);
check("a2-neighbours-populated", !!neigh2 && /Wrap Cradle One/.test(neigh2.text || ""), neigh2 ? neigh2.text.slice(0, 140) : "none");
await shot("a2-neighbours-populated");
// RELOAD MID-CHOICE — the old session-flag door died here forever.
await page.send("Page.reload", { ignoreCache: false });
const step2b = await waitFor(() => stepStands(), 60000, "placement step after reload");
check("a2-step-survives-reload", !!step2b);
await shot("a2-step-after-reload");
const settle = await findBtn(/Settle on the surveyed ground/i).catch(() => null);
check("a2-settle-button", !!settle && !settle.disabled, settle?.text || "none");
if (settle) await T(settle.x, settle.y);
const shell2 = await waitFor(() => shellUp(), 90000, "shell after settling");
check("a2-settled-into-shell", !!shell2);
await page.send("Page.reload", { ignoreCache: false });
const shell2b = await waitFor(() => shellUp(), 60000, "shell after reload (settled)");
const stepBack2 = await stepStands().catch(() => null);
check("a2-reload-shell-and-no-step", !!shell2b && !stepBack2);

check("zero-js-exceptions", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
const fails = results.filter((r) => !r.ok);
console.log(`[world-wrap] DONE — ${results.length - fails.length}/${results.length} PASS, exceptions=${exceptions.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
