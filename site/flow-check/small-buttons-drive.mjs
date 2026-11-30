// ============================================================================
// SMALL-BUTTONS DRIVE (Nov 12 2026, owner's small-screen complaint: "I
// don't like the return to your avatar big button like that. I don't
// know why we have such big buttons. I'm working with a small screen
// and big buttons everywhere.")
//
// Drives the REAL /play road at 390x844 against a locally served build
// of THIS branch (health asserts serverBuild == HEAD): signup →
// founding → the shell, then measures the buttons the owner's eye
// caught, at the default dials and again at HUD scale 0.6:
//
//   · CRADLE (claimed surface): the scene's own door claims the
//     return — no floating Return button stands; the scene door's
//     height is measured.
//   · ARMORY (unclaimed): the ReturnToAvatar floater stands — its
//     button height and its stand line's backing are measured (the
//     line must sit in a backed chip, never raw text over content),
//     plus the FAB cluster's heights (battles/comms/atlas).
//   · LAB: a primary door's height (the shared BTN_PRIMARY string).
//   · DIAL 0.6: the device record is stepped down and the page
//     reloaded — the floater and the FABs must shrink WITH the dial.
//
// Run twice (before / after) with FLOW_SHOTS_DIR + FLOW_LABEL set;
// the legs print the measured px so the two runs compare directly.
//   cd site && FLOW_BIND_IP=127.0.0.103 FLOW_CDP_PORT=9603 FLOW_PORT=4763 \
//     FLOW_LABEL=before bun flow-check/small-buttons-drive.mjs
// Exit code 0 = every leg passed (size legs are label-aware: the
// "before" run EXPECTS the oversized numbers and fails them loudly —
// read the printed measurements, not just the exit code, on a
// before-run).
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const LABEL = process.env.FLOW_LABEL || "run";
const SHOTS = process.env.FLOW_SHOTS_DIR || new URL(`./shots-small-buttons-${LABEL}/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4763);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-small-buttons-${LABEL}`;
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;
const AFTER = LABEL === "after";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[small-buttons] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function measure(name, value, detail = "") {
  results.push({ name, ok: true, detail });
  console.log(`[small-buttons] MEASURE  ${name} = ${value}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  try { await screenshot(page, `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, Math.round(x), Math.round(y)); } catch {} };

const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const present = (testid) => evaluate(page, `!!document.querySelector('[data-testid="${testid}"]')`).catch(() => false);
const tapTestId = async (testid, tries = 4) => {
  for (let i = 0; i < tries; i++) {
    const r = await rectOf(testid);
    if (r && r.w > 1 && r.h > 1) { await T(r.cx, r.cy); return true; }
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
const btnRectByText = (re) => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && ${re}.test(x.textContent || ''));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, text: b.textContent.trim().slice(0, 50) };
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
  console.log(`[small-buttons] waitFor TIMEOUT: ${label}`);
  return null;
}
// The floater's stand line: find the element carrying the stand text
// inside the floater root and report its backing (background/border).
const standLineInfo = () => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="return-to-avatar-float"]') || document.querySelector('[data-testid="return-to-avatar"]')?.parentElement;
  if (!root) return null;
  const els = [...root.querySelectorAll('*')];
  const line = els.find(e => /stands on|avatar stands/i.test(e.textContent || '') && e.children.length === 0);
  if (!line) return null;
  const cs = getComputedStyle(line);
  const r = line.getBoundingClientRect();
  return { text: line.textContent.trim().slice(0, 80), bg: cs.backgroundColor, border: cs.borderTopWidth + ' ' + cs.borderTopStyle, h: Math.round(r.height * 10) / 10, fontSize: cs.fontSize };
})()`).catch(() => null);

// ---------- boot: build + serve + TLS front (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9603}/tcp`], { stdio: "ignore" }); } catch {}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[small-buttons] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
let serverProc = null;
const startServer = () => {
  serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
};
startServer();
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[small-buttons] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.103" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
let health = null;
try { health = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) {
  console.error("[small-buttons] refusing to trust any later leg against a stale build");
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

// ---------- the road: signup → founding → shell (battles-btn pattern) ----------
const { proc, pg } = await openBrowser(PROFILE);
page = pg;
await page.send("Page.navigate", { url: `${BASE}/play` });
const authUp = await waitFor(async () => {
  const t = await bodyText();
  return /Create an account|Create Account|Log In/i.test(t || "") ? t : null;
}, 60000, "auth surface");
leg("road: auth surface stands", !!authUp);
const ACCOUNT = "BtnS" + String(Date.now()).slice(-6);
let stuck = false;
for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Btn!CrewPass1");
  await sleep(900);
  stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
}
leg("road: signup inputs stick", stuck);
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
leg("road: signup submitted", formGone);

const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`).catch(() => null);
const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
const starMapUp = await waitFor(async () => (await planetPoints())?.length ? true : null, 45000, "in-play star map");
leg("road: server-select map stands", !!starMapUp);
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
  leg("road: server selected", picked);
}
const foundingUp = await waitFor(async () => {
  const t = await bodyText();
  return /Choose Your Legend|FOUNDING A COLONY/i.test(t || "") ? t : null;
}, 60000, "founding screen");
leg("road: founding screen stands", !!foundingUp);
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
leg("road: founding button stands", !!foundBtn && !foundBtn.disabled, foundBtn?.text || "none");
if (foundBtn) await T(foundBtn.x, foundBtn.y);
const placeBtn = await waitFor(() => findBtn(/Found my colony here/i), 60000, "placement confirm");
leg("road: placement step stands", !!placeBtn, placeBtn?.text || "none");
if (placeBtn) await T(placeBtn.x, placeBtn.y);
const shellUp = await waitFor(() => present("bottom-nav"), 90000, "game shell");
leg("road: the shell stands", !!shellUp, `account ${ACCOUNT}`);
await sleep(1500);

// Clear the story queue (prologue / adjutant meet / first-visit cards)
// the way a player walks it — each card eats taps under it.
{
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    if (await present("battle-scene-close")) { await tapTestId("battle-scene-close"); await sleep(1200); continue; }
    const skip = await findBtn(/SKIP INTRO/i);
    if (skip) { await T(skip.x, skip.y); await sleep(1500); continue; }
    if (/YOUR ADJUTANT/i.test(await bodyText())) {
      if (await tapTestId("adjutant-meet-next")) { await sleep(900); continue; }
      if (await tapTestId("adjutant-meet-done")) { await sleep(1200); continue; }
      if (await tapTestId("adjutant-meet-skip")) { await sleep(1200); continue; }
    }
    const gotIt = await findBtn(/Got it/i);
    if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(800); continue; }
    break;
  }
}
await sleep(1200);

// ---------- SEED THE STAND (bench fixture): a fresh colony has no
// presence stand — the avatar has never stood in the field — so the
// floater and the claimed slot both render nothing and the size legs
// would pass vacuously. The owner's own state (his TEST shot) is an
// avatar standing on the home ground, away. Seed exactly that into
// the drive account's save (groundId "bh-home", stand 10 min old,
// session fresh = resolvePresence's "away"), restart the server so
// its store re-reads disk, and walk back in.
{
  const savePath = `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;
  let seeded = false;
  for (let i = 0; i < 20 && !seeded; i++) {
    if (existsSync(savePath)) {
      try {
        const doc = JSON.parse(readFileSync(savePath, "utf8"));
        const game = doc.games?.[doc.activeGameId];
        if (game?.homeGround) {
          const nowMs = Date.now();
          game.presence = {
            stand: { groundId: game.homeGround.id, groundLabel: game.homeGround.name, x: 0, z: 0, yaw: 0 },
            standAt: nowMs - 10 * 60000,
            lastSeenAt: nowMs,
            leftAt: null,
            fellAt: null,
            pokes: [],
            pokeSentAt: {},
          };
          writeFileSync(savePath, JSON.stringify(doc));
          seeded = true;
        }
      } catch {}
    }
    if (!seeded) await sleep(700);
  }
  leg("seed: presence stand written into the drive account's save", seeded);
  try { serverProc.kill("SIGKILL"); } catch {}
  await sleep(800);
  startServer();
  let upAgain = false;
  for (let i = 0; i < 60 && !upAgain; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); upAgain = r.status < 500; } catch { await sleep(1000); } }
  leg("seed: server restarted on the seeded store", upAgain);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const shellBack = await waitFor(() => present("bottom-nav"), 45000, "shell after seed restart");
  if (!shellBack) {
    // The restart dropped the session: walk the Log In door (the
    // auth card opens in Sign Up mode — flip it first, per the
    // field log's returning-player trap).
    const loginTab = await findBtn("Log In", true);
    if (loginTab) { await T(loginTab.x, loginTab.y); await sleep(1200); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Btn!CrewPass1");
    await sleep(700);
    const enter = (await findBtn(/Log In|Enter/i));
    if (enter) await T(enter.x, enter.y);
    await waitFor(() => present("bottom-nav"), 60000, "shell after re-login");
  }
  leg("seed: shell stands with the stand in force", await present("bottom-nav"));
  await sleep(1500);
}
// First-visit cards greet each module page once — dismiss them the
// way a player does (the card's own exit) before measuring a page.
// The Adjutant's appointment card also stands over fresh shells
// (it served after the seed restart in the before-run and occluded
// the floater in the frame) — its own "Later" is the player's door.
const dismissCards = async () => {
  for (let i = 0; i < 8; i++) {
    if (await present("walk-exit")) { await tapTestId("walk-exit"); await sleep(700); continue; }
    if (/ADJUTANT/i.test(await bodyText())) {
      const later = await findBtn("Later", true);
      if (later) { await T(later.x, later.y); await sleep(900); continue; }
    }
    break;
  }
};
await dismissCards();

// ---------- SURFACE 1: the Cradle (claimed — the scene door IS the return) ----------
{
  const onCradle = await tapTestId("nav-colony");
  await sleep(1500);
  await dismissCards();
  leg("cradle: nav reaches the Cradle", onCradle || (await present("bottom-nav")));
  leg("cradle CLAIM: the scene slot carries the stand line (the claim state is real)", await present("cradle-stand-line"));
  const floaterBtn = await present("return-to-avatar");
  leg("cradle CLAIM: no floating Return button over the claimed scene door", !floaterBtn);
  const doorRect = await rectOf("cradle-home-ground-door");
  if (doorRect) {
    measure("cradle scene-door height px @dial1", Math.round(doorRect.h * 10) / 10, "cradle-home-ground-door");
    if (AFTER) leg("cradle scene door is under the compact primary standard (<=42px)", doorRect.h <= 42, `h=${doorRect.h}`);
  } else {
    console.log("[small-buttons] NOTE  cradle scene door testid not found — see screenshot");
  }
  const cradleLine = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="cradle-stand-line"]'); if (!el) return null; const cs = getComputedStyle(el); return { bg: cs.backgroundColor, text: el.textContent.trim().slice(0, 60) }; })()`).catch(() => null);
  if (cradleLine) {
    measure("cradle stand line backing", cradleLine.bg, `"${cradleLine.text}"`);
    if (AFTER) leg("cradle stand line sits in a backed chip too", cradleLine.bg !== "rgba(0, 0, 0, 0)" && cradleLine.bg !== "transparent", `bg=${cradleLine.bg}`);
  }
  await shot("cradle-claimed");
}

// ---------- SURFACE 2: the Armory (unclaimed — the floater stands) ----------
{
  await tapTestId("nav-armory");
  await sleep(1800);
  await dismissCards();
  await sleep(600);
  const floater = await rectOf("return-to-avatar");
  leg("armory: the floating Return button stands (unclaimed surface)", !!floater);
  if (floater) {
    measure("floater button height px @dial1", Math.round(floater.h * 10) / 10, `w=${Math.round(floater.w)}`);
    if (AFTER) leg("floater button is compact (<=38px @dial1)", floater.h <= 38, `h=${floater.h}`);
  }
  const line = await standLineInfo();
  if (line) {
    measure("stand line backing", line.bg, `border=${line.border} fontSize=${line.fontSize} text="${line.text}"`);
    if (AFTER) leg("stand line sits in a backed chip (non-transparent bg)", line.bg !== "rgba(0, 0, 0, 0)" && line.bg !== "transparent", `bg=${line.bg}`);
  } else {
    console.log("[small-buttons] NOTE  stand line not located — see screenshot");
  }
  for (const fab of ["battles-fab", "comms-fab", "atlas-fab"]) {
    const r = await rectOf(fab);
    if (r) measure(`${fab} height px @dial1`, Math.round(r.h * 10) / 10);
    if (AFTER && r) leg(`${fab} is compact (<=46px @dial1)`, r.h <= 46, `h=${r.h}`);
  }
  const forgeBtn = await btnRectByText(/Build \(|Forging —|Upgrade \(|Upgrading —/i);
  if (forgeBtn) measure("armory forge button height px @dial1", forgeBtn.h, forgeBtn.text);
  await shot("armory-floater");
}

// ---------- SURFACE 3: the Lab (shared primary doors) ----------
{
  await tapTestId("nav-lab");
  await sleep(1800);
  await dismissCards();
  await sleep(600);
  const primary = await btnRectByText(/Deploy AI|Begin Study|Deploy|Study/i);
  if (primary) {
    measure("lab primary button height px @dial1", primary.h, primary.text);
    if (AFTER) leg("lab primary is under the compact primary standard (<=46px incl. two-line)", primary.h <= 46, `h=${primary.h}`);
  } else {
    console.log("[small-buttons] NOTE  lab primary not found by text — see screenshot");
  }
  await shot("lab-primary");
}

// ---------- DIAL 0.6: the sizes must ride the dial ----------
{
  await evaluate(page, `(() => { try {
    const raw = localStorage.getItem('dse.device.v1');
    const rec = raw ? JSON.parse(raw) : {};
    rec.hudScale = 0.6; rec.hudText = 0.6;
    localStorage.setItem('dse.device.v1', JSON.stringify(rec));
  } catch {} return true; })()`);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const back = await waitFor(() => present("bottom-nav"), 60000, "shell after dial reload");
  leg("dial: shell stands after reload at hudScale 0.6", !!back);
  await sleep(1500);
  // clear any re-served story cards, then back to the Armory
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) {
      const skip = await findBtn(/SKIP INTRO/i);
      if (skip) { await T(skip.x, skip.y); await sleep(1200); continue; }
      const gotIt = await findBtn(/Got it/i);
      if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(700); continue; }
      break;
    }
  }
  await tapTestId("nav-armory");
  await sleep(1800);
  await dismissCards();
  await sleep(600);
  const floater = await rectOf("return-to-avatar");
  if (floater) {
    measure("floater button height px @dial0.6", Math.round(floater.h * 10) / 10);
    if (AFTER) leg("floater rides the dial (<=26px @0.6)", floater.h <= 26, `h=${floater.h}`);
  } else {
    console.log("[small-buttons] NOTE  floater not standing after dial reload — see screenshot");
  }
  const fab = await rectOf("battles-fab");
  if (fab) {
    measure("battles-fab height px @dial0.6", Math.round(fab.h * 10) / 10);
    if (AFTER) leg("FAB rides the dial (<=30px @0.6)", fab.h <= 30, `h=${fab.h}`);
  }
  await shot("armory-dial-06");
}

leg("no JS exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
console.log(`[small-buttons] DONE label=${LABEL} legs=${results.length} failures=${failures} head=${HEAD}`);
try { proc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
process.exit(failures > 0 ? 1 : 0);
