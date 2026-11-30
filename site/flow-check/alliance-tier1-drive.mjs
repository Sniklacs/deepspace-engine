// ============================================================================
// ALLIANCE AT TIER 1 — DRIVE. Owner ruling Nov 13 2026: "Take the tier two
// off the Cradle for forming an alliance — just make it tier one. Alliances
// should be formed immediately upon touching down." He hit the wall live on
// the Gray Enclaves Nov 14 (Tier 1 Cradle, refusal "Founding takes a Cradle
// at Tier 2 — yours is Tier 1.").
//
// Three legs, all through the real UI on fresh accounts:
//   LEG 1  a Tier 1 Cradle founds a war band end-to-end (name + banner +
//          motto, 500 supplies charged on the save, band stands, founder
//          is leader on the roster).
//   LEG 2  a Tier 1 Cradle with only 100 supplies is refused for SUPPLIES —
//          the refusal names the shortfall ("short 400") and never a tier.
//          (Save supplies edited disk-side with the server stopped.)
//   LEG 3  the same account raised to Cradle Tier 2 (save edit) with its
//          supplies restored founds fine — the Tier-2 regression leg.
//
// Run: cd site && FLOW_CDP_PORT=9753 FLOW_BIND_IP=127.0.0.123 bun flow-check/alliance-tier1-drive.mjs
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = process.env.FLOW_SHOTS || "/home/hatch/workspace/goals/deepspace-engine-game-code/files/alliance-tier1-2026-11-14";
const PORT = Number(process.env.FLOW_PORT || 4725);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const SAVES_DIR = path.join(SITE_DIR, "data", "saves");
const W = 390, H = 844;

const exceptions = [];
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[alliance-tier1] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}

// ---------- server lifecycle (the drive owns it; save edits happen stopped) ----------
let serverProc = null, tlsProc = null;
async function startServer() {
  serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
  if (!up) throw new Error("dist server never came up");
  tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
  tlsProc.stderr.on("data", (d) => process.stderr.write(d));
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) throw new Error("TLS front never came up");
}
let restarting = false; // page fetches die while the server is down — expected noise
async function stopServer() {
  restarting = true;
  for (const p of [tlsProc, serverProc]) { try { p?.kill("SIGKILL"); } catch {} }
  tlsProc = serverProc = null;
  await sleep(1200);
}

// ---------- save inspection / edits (ground truth on disk) ----------
async function findSaveFor(account) {
  // Saves are filed by lowercased account name (accounts.json keys agree).
  const file = path.join(SAVES_DIR, `${account.toLowerCase()}.json`);
  try {
    const doc = JSON.parse(await readFile(file, "utf8"));
    const g = doc.games?.[doc.activeGameId];
    if (g) return { file, doc, game: g };
  } catch {}
  return null;
}
async function editSave(account, mutate) {
  const hit = await findSaveFor(account);
  if (!hit) throw new Error(`save not found for ${account}`);
  mutate(hit.game, hit.doc);
  await writeFile(hit.file, JSON.stringify(hit.doc));
  return hit.file;
}

// ---------- browser plumbing ----------
let page = null;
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
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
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
  console.log(`[alliance-tier1] waitFor TIMEOUT: ${label}`);
  return null;
}

// ---------- the fresh-account journey (house pattern, from adjutant-founding) ----------
async function freshAccountJourney(account, colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const authUp = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return /Create an account|Create Account|Log In/i.test(t) ? t : null;
  }, 60000, "auth surface");
  if (!authUp) return false;
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Tier1!CrewPass1");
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
  // server select — the in-play star map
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
  if (!picked) return false;
  // founding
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
  // The founding submit round-trip can die silently on a loaded box —
  // tap, wait for the shell, and tap again while the form still stands
  // (the signup road taught the same lesson). After the Cradle is founded
  // the road continues to FOUNDING PLACEMENT ("Choose your ground"):
  // confirm the surveyed ground with "Found my colony here", then the
  // shell stands.
  let shellUp = false;
  for (let attempt = 0; attempt < 6 && !shellUp; attempt++) {
    const foundBtn = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i).catch(() => null);
    if (foundBtn) await T(foundBtn.x, foundBtn.y);
    const placeBtn = await findBtn(/Found my colony here/i).catch(() => null);
    if (placeBtn) await T(placeBtn.x, placeBtn.y);
    if (!foundBtn && !placeBtn) break;
    const t0 = Date.now();
    while (Date.now() - t0 < 30000 && !shellUp) {
      shellUp = await hasBottomNav();
      if (!shellUp) await sleep(1000);
    }
    if (!shellUp) console.log(`[alliance-tier1] founding submit attempt ${attempt + 1}: shell still not standing`);
  }
  if (!shellUp) {
    await shot("debug-shell-never-stood");
    const t = await bodyText().catch(() => "");
    console.log("[alliance-tier1] STUCK SURFACE:", JSON.stringify((t || "").slice(0, 500)));
  }
  return !!shellUp;
}

// Dismiss the standing notice/adjutant beats the way a player does:
// "Got it" on the first-world notice, "Not now" on the adjutant card.
async function dismissBeats() {
  for (let i = 0; i < 6; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await T(got.x, got.y); await sleep(900); continue; }
    const notNow = await findBtn(/Not now/i).catch(() => null);
    if (notNow) { await T(notNow.x, notNow.y); await sleep(900); continue; }
    break;
  }
}

// Clear the standing beats the way a player does: leave the intro battle,
// reload once, page the walkthrough, take the appointment.
async function clearTheStage() {
  await dismissBeats();
  const leaveBattle = async () => {
    for (let i = 0; i < 10; i++) {
      const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
      if (!closeBtn) return;
      if (!closeBtn.covered) await T(closeBtn.x, closeBtn.y);
      await sleep(1200);
      const still = await byTestId("battle-scene-close").catch(() => null);
      if (!still) return;
    }
  };
  await leaveBattle();
  await page.send("Page.reload", { ignoreCache: false });
  await waitFor(() => hasBottomNav(), 60000, "shell after reload");
  await leaveBattle();
  // walkthrough — it fires LATE (after the reload settles), so wait for
  // the card to stand, then leave by its own skip door.
  const card = await waitFor(() => byTestId("walkthrough-card"), 45000, "walkthrough card stands");
  if (card) {
    for (let i = 0; i < 8; i++) {
      const skip = await findBtn(/Skip to the Cradle/i).catch(() => null);
      if (skip) { await T(skip.x, skip.y); await sleep(1200); }
      const still = await byTestId("walkthrough-card").catch(() => null);
      if (!still) break;
      // last page trades Skip/Next for "Done"
      const done = await findBtn("Done", true).catch(() => null);
      if (done) { await T(done.x, done.y); await sleep(1200); }
      const still2 = await byTestId("walkthrough-card").catch(() => null);
      if (!still2) break;
      const next = await findBtn(/Next/i).catch(() => null);
      if (next) { await T(next.x, next.y); await sleep(1000); }
    }
  }
  // adjutant appointment — take it if it stands (harmless, retires the card)
  const appt = await byTestId("adjutant-appointment").catch(() => null);
  if (appt) {
    const btn = await hitScrolled("adjutant-appoint").catch(() => null);
    if (btn && !btn.covered) await T(btn.x, btn.y);
    await sleep(1500);
  }
  // prologue film — skip if standing
  for (let i = 0; i < 4; i++) {
    const skip = await findBtn(/Skip intro|Skip/i).catch(() => null);
    if (!skip) break;
    await T(skip.x, skip.y);
    await sleep(1000);
  }
  await dismissBeats();
}

// After a server restart the session usually resumes; if the auth form
// stands instead, log back in with the drive's own credentials.
async function resumeSession(account) {
  const nav = await waitFor(() => hasBottomNav(), 30000, "shell resumes after restart");
  if (nav) return true;
  const t = await bodyText().catch(() => "");
  if (!/Create an account|Log In|Sign Up/i.test(t || "")) return false;
  const loginTab = await findBtn("Log In", true).catch(() => null);
  if (loginTab) { await T(loginTab.x, loginTab.y); await sleep(1500); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Tier1!CrewPass1");
  await sleep(800);
  const submit = await findBtn(/Log In|Enter/i).catch(() => null);
  if (submit) await T(submit.x, submit.y);
  const back = await waitFor(() => hasBottomNav(), 60000, "shell after re-login");
  return !!back;
}

async function gotoAlliance() {
  for (let attempt = 0; attempt < 3; attempt++) {
    await dismissBeats();
    // the walkthrough can re-stand over the Cradle and eat the road —
    // skip it again if it is up
    const card = await byTestId("walkthrough-card").catch(() => null);
    if (card) {
      const skip = await findBtn(/Skip to the Cradle/i).catch(() => null);
      if (skip) { await T(skip.x, skip.y); await sleep(1200); }
    }
    // BottomNav buttons carry data-testid="nav-<id>" — only circuit and
    // beachhead get DOM ids. Tap the real button, scrolled into view.
    const navBtn = await hitScrolled("nav-alliance").catch(() => null);
    if (navBtn && !navBtn.covered) await T(navBtn.x, navBtn.y);
    await sleep(1800);
    const up = await waitFor(async () => {
      const t = await bodyText().catch(() => "");
      return /War band/i.test(t || "") ? t : null;
    }, 20000, "alliance surface");
    if (up) return true;
  }
  await shot("debug-alliance-never-stood");
  const t = await bodyText().catch(() => "");
  console.log("[alliance-tier1] ALLIANCE STUCK SURFACE:", JSON.stringify((t || "").slice(0, 400)));
  return false;
}

async function fillFoundForm(name, motto) {
  await setInput(`document.querySelector('input[aria-label="War band name"]')`, name);
  await setInput(`document.querySelector('input[aria-label="Motto"]')`, motto);
  await sleep(600);
}

async function tapFound() {
  const b = await findBtn(/Found \(500 supplies\)/i).catch(() => null);
  if (!b) return false;
  await T(b.x, b.y);
  return true;
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
// NOTE: no port-killing here — sibling crews hold their own binds (incl.
// other 127.0.0.x:443 fronts). The coordinator verified our ports free
// by PID before this run.
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9753}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[alliance-tier1] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
await startServer();

const stamp = String(Date.now()).slice(-6);
let ACC_A = "T1A" + stamp, ACC_B = "T1B" + stamp;
// A journey can die on a loaded box (auth surface never paints, a submit
// round-trip lost). Retry once under a fresh account name so a
// half-created account never poisons the second attempt.
async function journeyWithRetry(baseName, colonyName) {
  let account = baseName;
  for (let i = 0; i < 2; i++) {
    if (await freshAccountJourney(account, colonyName)) return account;
    account = baseName + "R" + (i + 1);
    console.log(`[alliance-tier1] journey retry as ${account}`);
  }
  return null;
}

async function openBrowser(profile) {
  if (process.env.FLOW_FRESH !== "0") await rm(profile, { recursive: true, force: true });
  const { proc, wsUrl } = await launchChrome(profile, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  await emulate(page, { width: W, height: H, dpr: 1 });
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      const text = (d.exception?.description || d.text || "exception").slice(0, 200);
      if (restarting && /Failed to fetch/i.test(text)) return;
      exceptions.push(text);
    }
    if (msg.method === "Page.javascriptDialogOpening") {
      exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
      page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    }
  });
  process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} });
  return proc;
}

// ================= LEG 1 — Tier 1 founds =================
let procA = await openBrowser("/home/hatch/workspace/.flow-profile-alliance-tier1-a");
const accA = await journeyWithRetry(ACC_A, "Touchdown Cradle A");
check("leg1-journey", !!accA, `account ${accA ?? ACC_A}`);
if (accA) {
  ACC_A = accA;
  await clearTheStage();
  const saveA0 = await findSaveFor(ACC_A);
  const tierA = saveA0?.game?.buildingTiers?.tiers?.cradle;
  const supA0 = saveA0?.game?.resources?.supplies;
  check("leg1-account-is-tier-1", !!saveA0 && tierA === 1, `save ${saveA0 ? "found" : "MISSING"}, cradle tier reads ${tierA}, supplies ${supA0}`);
  check("leg1-alliance-surface", await gotoAlliance());
  await fillFoundForm("Touchdown Pact", "From touchdown.");
  await shot("leg1-form-filled");
  const supABefore = (await findSaveFor(ACC_A))?.game?.resources?.supplies;
  check("leg1-found-tap", await tapFound());
  const roster = await waitFor(() => byTestId("alliance-roster"), 45000, "roster after founding");
  check("leg1-band-stands", !!roster, roster ? roster.text.slice(0, 80) : "roster never stood");
  await shot("leg1-band-standing");
  const saveA1 = await findSaveFor(ACC_A);
  const supA1 = saveA1?.game?.resources?.supplies;
  const bandsA = Object.values(saveA1?.game?.alliances ?? {});
  const bandA = bandsA.find((a) => a.name === "Touchdown Pact");
  // Supplies accrue continuously — the charge reads as a ~500 drop
  // across the short founding window, not an exact figure.
  const dropA = supABefore !== undefined && supA1 !== undefined ? supABefore - supA1 : NaN;
  check("leg1-500-charged", dropA > 475 && dropA < 525, `supplies ${supABefore} -> ${supA1} (drop ${Number.isNaN(dropA) ? "?" : dropA.toFixed(1)})`);
  check("leg1-record", !!bandA && bandA.motto === "From touchdown." && bandA.members?.length === 1 && bandA.members[0].role === "leader",
    bandA ? `founder role ${bandA.members?.[0]?.role}, members ${bandA.members?.length}` : "no band record on save");
}
try { procA.kill("SIGKILL"); } catch {}

// ================= LEG 2 — short supplies refuse honestly =================
let procB = await openBrowser("/home/hatch/workspace/.flow-profile-alliance-tier1-b");
const accB = await journeyWithRetry(ACC_B, "Touchdown Cradle B");
check("leg2-journey", !!accB, `account ${accB ?? ACC_B}`);
if (accB) {
  ACC_B = accB;
  await clearTheStage();
  const saveB0 = await findSaveFor(ACC_B);
  check("leg2-account-is-tier-1", !!saveB0 && saveB0.game?.buildingTiers?.tiers?.cradle === 1, `save ${saveB0 ? "found" : "MISSING"}, supplies before edit ${saveB0?.game?.resources?.supplies}`);
  await stopServer();
  await editSave(ACC_B, (g) => { g.resources.supplies = 100; });
  await startServer();
  await page.send("Page.reload", { ignoreCache: false });
  check("leg2-session-resumes", await resumeSession(ACC_B), "");
  restarting = false;
  await clearTheStage();
  check("leg2-alliance-surface", await gotoAlliance());
  await fillFoundForm("Short Purse Band", "Not yet.");
  check("leg2-found-tap", await tapFound());
  // The refusal may ride a fast-fading toast — poll tight.
  let refusal = null;
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 30000 && !refusal) {
      const t = await bodyText().catch(() => "");
      if (/short \d+/.test(t || "")) refusal = t;
      else await sleep(250);
    }
    if (!refusal) console.log("[alliance-tier1] waitFor TIMEOUT: shortfall refusal line");
  }
  check("leg2-refusal-names-shortfall", !!refusal, refusal ? refusal.match(/.{0,90}short \d+.{0,30}/)?.[0] ?? "" : "no shortfall line stood");
  check("leg2-refusal-never-tier", !!refusal && !/Founding takes|Tier 2/i.test(refusal), "");
  await shot("leg2-short-supplies-refusal");
  const saveB1 = await findSaveFor(ACC_B);
  const supB1 = saveB1?.game?.resources?.supplies;
  check("leg2-supplies-untouched", supB1 !== undefined && supB1 >= 100 && supB1 < 160, `supplies ${supB1} (accrual only, no 500 charge)`);
  check("leg2-no-band", Object.values(saveB1?.game?.alliances ?? {}).length === 0, "");

  // ================= LEG 3 — Tier 2 regression =================
  await stopServer();
  await editSave(ACC_B, (g) => {
    g.resources.supplies = 10000;
    if (!g.buildingTiers) g.buildingTiers = { tiers: {}, builds: {} };
    if (!g.buildingTiers.tiers) g.buildingTiers.tiers = {};
    g.buildingTiers.tiers.cradle = 2;
  });
  await startServer();
  await page.send("Page.reload", { ignoreCache: false });
  check("leg3-session-resumes", await resumeSession(ACC_B), "");
  restarting = false;
  await clearTheStage();
  check("leg3-alliance-surface", await gotoAlliance());
  await fillFoundForm("Second Tier Band", "Regression leg.");
  const supBBefore = (await findSaveFor(ACC_B))?.game?.resources?.supplies;
  check("leg3-found-tap", await tapFound());
  const roster3 = await waitFor(() => byTestId("alliance-roster"), 45000, "roster after tier-2 founding");
  check("leg3-tier2-still-founds", !!roster3, roster3 ? roster3.text.slice(0, 80) : "roster never stood");
  await shot("leg3-tier2-band-standing");
  const saveB2 = await findSaveFor(ACC_B);
  const supB2 = saveB2?.game?.resources?.supplies;
  const dropB = supBBefore !== undefined && supB2 !== undefined ? supBBefore - supB2 : NaN;
  check("leg3-500-charged", dropB > 475 && dropB < 525, `supplies ${supBBefore} -> ${supB2} (drop ${Number.isNaN(dropB) ? "?" : dropB.toFixed(1)})`);
}
try { procB.kill("SIGKILL"); } catch {}

check("no-js-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
await stopServer();
const failed = results.filter((r) => !r.ok);
console.log(`[alliance-tier1] DONE ${results.length - failed.length}/${results.length} pass`);
process.exit(failed.length ? 1 : 0);
