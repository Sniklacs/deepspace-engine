// ============================================================================
// THE ADJUTANT — FOUNDING-SIDE DRIVE. The light half of the stranger
// journey (the landing/battle half rides adjutant-drive.mjs): a FRESH
// profile lands DIRECTLY on /play — the classic pre-door road — and
// proves everything that happens from the account onward:
//   signup → founding (createGameFn posts the Adjutant: the grant)
//   → Cradle walkthrough (his face on the cards) → THE APPOINTMENT
//   (the real assignFieldHeroFn write) → Heroes Hall read-back (his
//   portrait at the standard path + "Holding the Helm").
// 0 page exceptions is a hard requirement.
//
// Run: cd site && FLOW_CDP_PORT=9573 bun flow-check/adjutant-founding-drive.mjs
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-adjutant-founding/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4723);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-adjutant-founding";
const W = 390, H = 844;

const exceptions = [];
const results = [];
let page = null;
let tapCount = 0;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[adjutant-founding] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const T = async (x, y) => {
  tapCount += 1;
  try { await libTap(page, x, y); }
  catch { await sleep(1500); await libTap(page, x, y); }
};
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
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
const tapTestId = async (id) => { const el = await hitScrolled(id); if (!el || el.covered) return false; await T(el.x, el.y); return true; };
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[adjutant-founding] waitFor TIMEOUT: ${label}`);
  return null;
}

// ---------- boot (house pattern: serve dist + TLS front; build is the
// caller's job or FLOW_SKIP_BUILD=0 rebuilds) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[adjutant-founding] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[adjutant-founding] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[adjutant-founding] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 1 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[adjutant-founding] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- signup (direct /play road) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const authUp = await waitFor(async () => {
  const t = await bodyText().catch(() => "");
  return /Create an account|Create Account|Log In/i.test(t) ? t : null;
}, 60000, "auth surface");
check("auth-surface", !!authUp);
const ACCOUNT = "AdjF" + String(Date.now()).slice(-6);
let stuck = false;
for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Adj!CrewPass1");
  await sleep(900);
  stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
}
check("signup-inputs-stick", stuck);
const createBtn = await findBtn(/Create Account/i).catch(() => null);
check("signup-button", !!createBtn && !createBtn.disabled, createBtn?.text || "none");
// The submit round-trip (scrypt + writes) can die silently on a loaded
// box — the form simply stands. A player taps again; so does the drive:
// tap, wait for the form to leave, repeat.
let formGone = false;
for (let attempt = 0; attempt < 4 && !formGone; attempt++) {
  const b = attempt === 0 ? createBtn : await findBtn(/Create Account/i).catch(() => null);
  if (b) await T(b.x, b.y);
  const t0 = Date.now();
  while (Date.now() - t0 < 25000 && !formGone) {
    const t = await bodyText().catch(() => "");
    if (!/Create an account/i.test(t || "")) formGone = true;
    else await sleep(1000);
  }
  if (!formGone) console.log(`[adjutant-founding] signup submit attempt ${attempt + 1}: form still standing`);
}
check("signup-submitted", formGone);
await shot("after-signup");
console.log("[adjutant-founding] post-signup surface:", JSON.stringify((await bodyText().catch(() => "")).slice(0, 300)));

// ---------- server select (the classic road's in-play StarMap) ----------
// A fresh /play account picks its world on the Sealed System map
// before founding. The long-mounted /play map's points are steadier
// than the landing's; still use the stability gate + retries.
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
const starMapUp = await waitFor(async () => (await planetPoints().catch(() => null))?.length ? true : null, 45000, "in-play star map");
check("server-select-map", !!starMapUp);
if (starMapUp) {
  const stablePick = async () => {
    let prev = null;
    for (let i = 0; i < 20; i++) {
      const pts = await planetPoints().catch(() => null);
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
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (!present) continue;
    const sheetBtn = await findBtn(/Claim Colony Here/i).catch(() => null);
    if (sheetBtn) { await T(sheetBtn.x, sheetBtn.y); picked = true; }
  }
  check("server-selected", picked);
}

// ---------- founding ----------
const foundingUp = await waitFor(async () => {
  const t = await bodyText().catch(() => "");
  return /Choose Your Legend|FOUNDING A COLONY/i.test(t) ? t : null;
}, 60000, "founding screen");
check("founding-screen", !!foundingUp);
for (let i = 0; i < 6; i++) {
  const got = await findBtn("Got it", true).catch(() => null);
  if (!got) break;
  await T(got.x, got.y);
  await sleep(900);
}
const race = await findBtn(/draconian/i).catch(() => null);
if (race) { await T(race.x, race.y); await sleep(800); }
await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Adjutant Cradle");
await sleep(500);
const foundBtn = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i).catch(() => null);
check("founding-button", !!foundBtn && !foundBtn.disabled, foundBtn?.text || "none");
if (foundBtn) await T(foundBtn.x, foundBtn.y);
const shellUp = await waitFor(() => hasBottomNav(), 90000, "game shell");
check("founded-shell", !!shellUp, `account ${ACCOUNT}`);

// ---------- the walk-in (his guidance) ----------
// A fresh colony's shell opens with the guided battle standing (the
// every-open intro — it re-stands EVERY load until the act is done),
// and while a lesson run stands, no walkthrough fires. Leave the scene
// by its own close, re-enter the Cradle place, and the introduction
// fires into the clear air — the player's exact road.
async function leaveStandingBattle() {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    if (!closeBtn.covered) await T(closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await byTestId("battle-scene-close").catch(() => null);
    if (!still) sceneGone = true;
  }
  return sceneGone;
}
async function enterColonyTab() {
  // A real tab CHANGE is what re-runs the place-entry effect (a click on
  // the already-active tab is a no-op) — step away and come back, the
  // way a player returning to the Cradle does.
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
}
check("shell-battle-left", await leaveStandingBattle());
await enterColonyTab();
// Direct /play founding never fought the door battle; the D3 door gate
// measures "second session" by page loads, so reload once — the
// walkthrough then fires exactly as a returning founder meets it.
await page.send("Page.reload", { ignoreCache: false });
await waitFor(() => hasBottomNav(), 60000, "shell after reload");
await leaveStandingBattle();
await enterColonyTab();
const walkCard = await waitFor(() => byTestId("walkthrough-card"), 90000, "cradle walkthrough");
check("walkthrough-fires", !!walkCard);
const walkSpeaker = await byTestId("walkthrough-adjutant-speaker").catch(() => null);
check("walkin-his-face", !!walkSpeaker && /Vaskar/.test(walkSpeaker.text || ""), walkSpeaker ? walkSpeaker.text.slice(0, 60) : "no walkthrough speaker");
await shot("walkin-with-him");
let walkGone = false;
for (let i = 0; i < 14 && walkCard && !walkGone; i++) {
  const card = await byTestId("walkthrough-card").catch(() => null);
  if (!card) { walkGone = true; break; }
  const next = await hitScrolled("walk-next").catch(() => null);
  if (next && !next.covered) await T(next.x, next.y);
  else await sleep(1000);
  await sleep(800);
}
check("walkthrough-completed", !!walkCard && walkGone);

// ---------- THE APPOINTMENT (the real verb) ----------
const appt = await waitFor(() => byTestId("adjutant-appointment"), 60000, "appointment card");
check("appointment-card-appears", !!appt, appt ? appt.text.slice(0, 80) : "card never stood");
await shot("the-appointment");
if (appt) {
  await tapTestId("adjutant-appoint").catch(() => false);
  const cardGone = await waitFor(async () => ((await byTestId("adjutant-appointment")) ? null : true), 30000, "appointment card retires");
  check("appointment-card-retires", !!cardGone);
}

// ---------- Hall read-back ----------
const heroesBtn = await findBtn(/^Heroes$/i).catch(() => null) || await findBtn(/Heroes/i).catch(() => null);
check("heroes-nav", !!heroesBtn, heroesBtn?.text || "none");
if (heroesBtn) { await T(heroesBtn.x, heroesBtn.y); await sleep(2500); }
const post = await waitFor(() => byTestId("hall-post-adjutant-vaskar"), 30000, "hall post line");
check("hall-post-is-helm", !!post && /Helm/i.test(post.text || ""), post ? post.text.slice(0, 60) : "no hall-post-adjutant-vaskar");
const portrait = await evaluate(page, `(() => { const img = document.querySelector('[data-testid="hall-portrait-adjutant-vaskar"]'); return img ? img.getAttribute('src') : null; })()`).catch(() => null);
check("hall-portrait-is-his", portrait === "/art/heroes/hero-adjutant-vaskar.webp", String(portrait));
await shot("hall-his-post");

check("zero-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok);
console.log(`\n[adjutant-founding] ===== ${results.length - failed.length}/${results.length} PASS · taps=${tapCount} · exceptions=${exceptions.length} =====`);
for (const e of exceptions.slice(0, 10)) console.log(`[adjutant-founding] EXC: ${e}`);
process.exit(failed.length ? 1 : 0);
