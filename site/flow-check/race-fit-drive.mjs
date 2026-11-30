// ===========================================================================
// RACE-FIT DRIVE (Nov 22 2026) — Hans: "Make sure everything is fit tight
// to the fucking race... get the alliance halls all correct." One leg per
// world (RF_WORLD=draconians|watchers): a fresh account founds a colony
// and a war band through the real UI, then proves the alliance hall:
//   - the founding header already wears the race's own hall art;
//   - the hall scene stands wearing scene-<race>.webp (loaded, full size);
//   - all six building hotspots stand, uncovered;
//   - the roster door scrolls to the roster; the arena door walks to the
//     Arena tab; the way back returns to the hall (Exit Law).
// Run: cd site && FLOW_CDP_PORT=9809 FLOW_BIND_IP=127.0.0.179 \
//   RF_WORLD=draconians bun flow-check/race-fit-drive.mjs
// ===========================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = process.env.FLOW_SHOTS || new URL("./shots-race-fit/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4899);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
// RACE-FIT DRIVE (Nov 22 2026): one leg per world — RF_WORLD picks the
// world env + host + the hall art the leg must prove. Own loopback
// 127.0.0.179 · CDP 9809 · dist port 4899.
const RF_WORLD = process.env.RF_WORLD || "draconians";
const WORLDS = {
  draconians: {
    host: "the-unbound-draconians.vercel.app",
    env: { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" },
    art: "scene-draconians.webp",
    raceRe: /dracon/i,
  },
  watchers: {
    host: "theunboundgame.com",
    env: { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "The Watchers debug world — the beta test bed. This world belongs to the Fallen Teachers, and only Watcher colonies may be founded here.", DEBUG_WORLD: "true" },
    art: "scene-watchers.webp",
    raceRe: /watcher/i,
  },
};
const WORLD_HOST = process.env.FLOW_WORLD_HOST || WORLDS[RF_WORLD].host;
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = WORLDS[RF_WORLD].env;
const EXPECT_ART = WORLDS[RF_WORLD].art;
const RACE_RE = WORLDS[RF_WORLD].raceRe;
const SAVES_DIR = path.join(SITE_DIR, "data", "saves");
// Hans's phone geometry: 720x1640 device px = 360x820 CSS at DPR 2.
const W = 360, H = 820;

const exceptions = [];
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[race-fit] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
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
  console.log(`[race-fit] waitFor TIMEOUT: ${label}`);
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
  // The first-run language sheet stands OVER the form (fixed, z-90,
  // full screen) — the player's road is language first, then the form.
  // (Race-fit drive, Nov 22 2026: the tier1 template predates the sheet
  // and tapped through it into the cover, dying silently.)
  const langUp = await evaluate(page, `(() => /Choose your language/i.test(document.body.innerText || ""))()`).catch(() => false);
  if (langUp) {
    const en = await findBtn(/English/i).catch(() => null);
    if (en) { await T(en.x, en.y); await sleep(700); }
    const cont = await findBtn(/Continue/i).catch(() => null);
    if (cont) { await T(cont.x, cont.y); await sleep(2500); }
  }
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "RaceFit!Crew1");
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
      const cur = pts && pts.length ? (pts.find((p) => RACE_RE.test(p.id)) || pts[0]) : null;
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
  const race = await findBtn(RACE_RE).catch(() => null);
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
    if (!shellUp) console.log(`[race-fit] founding submit attempt ${attempt + 1}: shell still not standing`);
  }
  if (!shellUp) {
    await shot("debug-shell-never-stood");
    const t = await bodyText().catch(() => "");
    console.log("[race-fit] STUCK SURFACE:", JSON.stringify((t || "").slice(0, 500)));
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
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "RaceFit!Crew1");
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
  console.log("[race-fit] ALLIANCE STUCK SURFACE:", JSON.stringify((t || "").slice(0, 400)));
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
  console.log("[race-fit] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
await startServer();

const stamp = String(Date.now()).slice(-6);
let ACC_A = "RF" + RF_WORLD.slice(0, 2).toUpperCase() + stamp;
// A journey can die on a loaded box (auth surface never paints, a submit
// round-trip lost). Retry once under a fresh account name so a
// half-created account never poisons the second attempt.
async function journeyWithRetry(baseName, colonyName) {
  let account = baseName;
  for (let i = 0; i < 2; i++) {
    if (await freshAccountJourney(account, colonyName)) return account;
    account = baseName + "R" + (i + 1);
    console.log(`[race-fit] journey retry as ${account}`);
  }
  return null;
}

async function openBrowser(profile) {
  if (process.env.FLOW_FRESH !== "0") await rm(profile, { recursive: true, force: true });
  const { proc, wsUrl } = await launchChrome(profile, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  await emulate(page, { width: W, height: H, dpr: 2 });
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

// ================= THE LEG — found a band, prove the hall =================
let procA = await openBrowser(`/home/hatch/workspace/.flow-profile-race-fit-${RF_WORLD}`);
const accA = await journeyWithRetry(ACC_A, `Racefit Cradle ${RF_WORLD}`);
check("journey", !!accA, `account ${accA ?? ACC_A}`);
if (accA) {
  ACC_A = accA;
  await clearTheStage();
  check("alliance-surface", await gotoAlliance());
  // The founding header wears the race's hall art before any band exists.
  const headerArt = await evaluate(page, `(() => {
    const img = [...document.querySelectorAll('img')].find(i => (i.getAttribute('src') || '').includes('/art/alliance/'));
    return img ? { src: img.getAttribute('src'), nw: img.naturalWidth } : null;
  })()`).catch(() => null);
  check("founding-header-art", !!headerArt && headerArt.src.includes(EXPECT_ART) && headerArt.nw >= 1900,
    headerArt ? `${headerArt.src} (natural ${headerArt.nw})` : "no alliance art on the founding header");
  await shot("founding-header");
  await fillFoundForm("Racefit Pact", "Fit tight.");
  check("found-tap", await tapFound());
  const roster = await waitFor(() => byTestId("alliance-roster"), 45000, "roster after founding");
  check("band-stands", !!roster, roster ? roster.text.slice(0, 80) : "roster never stood");
  // ---- the hall scene ----
  const scene = await waitFor(async () => {
    const s = await evaluate(page, `(() => {
      const sec = document.querySelector('[data-testid="alliance-scene"]');
      if (!sec) return null;
      const img = sec.querySelector('img');
      const spots = [...sec.querySelectorAll('[data-hotspot]')].map(b => b.getAttribute('data-hotspot'));
      return { src: img ? img.getAttribute('src') : null, nw: img ? img.naturalWidth : 0, spots };
    })()`).catch(() => null);
    return s && s.src ? s : null;
  }, 30000, "hall scene stands");
  check("hall-stands", !!scene, scene ? scene.src : "scene never stood");
  check("hall-art-is-the-races-own", !!scene && scene.src.includes(EXPECT_ART) && scene.nw >= 1900,
    scene ? `${scene.src} (natural ${scene.nw})` : "no scene");
  check("hall-hotspots-six", !!scene && ["shipyard", "comms", "arena", "rally", "roster", "logistics"].every(id => scene.spots.includes(id)),
    scene ? scene.spots.join(",") : "no scene");
  await shot("hall-standing");
  // Two overlays stand over the scene's center on a first visit,
  // convicted one after the other by the seat audit's
  // elementFromPoint (Nov 22 2026): the first-visit walkthrough card,
  // then the adjutant's watch opener ("Hey — what are you doing?").
  // The player's road is to dismiss them by their own buttons (✕ /
  // "I'm good") — then the doors are his. (The opener's unprompted
  // pop is the old adjutant behavior the officer build replaces;
  // on this branch it still stands, so the drive walks past it the
  // way a player does.)
  const dismissOverlays = async () => {
    const cardClose = await evaluate(page, `(() => { const card = document.querySelector('[data-testid="walkthrough-card"]'); if (!card) return null; const b = [...card.querySelectorAll('button')].find(x => /✕|×/.test(x.textContent || '') || /close/i.test(x.getAttribute('aria-label') || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (cardClose) {
      console.log("[race-fit] first-visit card standing — closing it (player's road)");
      await T(cardClose.x, cardClose.y);
      await sleep(1000);
    }
    const openerBye = await findBtn(/I'm good/i).catch(() => null);
    if (openerBye) {
      console.log("[race-fit] adjutant watch opener standing — 'I'm good' (player's road)");
      await T(openerBye.x, openerBye.y);
      await sleep(1000);
    }
  };
  await dismissOverlays();
  // The hall is a pan-world larger than a portrait screen — a door is
  // tapped the way a player reaches it: pan it into view first. (The
  // first cut of this drive tapped raw rects, several off-viewport —
  // a probe defect, not a product one.)
  const spotCenter = (id) => evaluate(page, `(() => { const b = document.querySelector('[data-hotspot="${id}"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  const panToHotspot = async (id) => {
    // Pan in finger-sized steps that stay ON the glass. Convicted on
    // this drive (Nov 22 2026): a single touch drag whose endpoint
    // left the viewport (644px on a 360px screen) navigated the tab
    // to an empty document — body innerText 0, no JS exception. A
    // real finger can't leave the glass either, so clamped steps are
    // the honest gesture.
    for (let i = 0; i < 14; i++) {
      const r = await spotCenter(id);
      if (!r) return null;
      if (r.x > 60 && r.x < W - 60 && r.y > 140 && r.y < H - 140) return r;
      const box = await evaluate(page, `(() => { const s = document.querySelector('[data-testid="alliance-scene"]'); if (!s) return null; const rc = s.getBoundingClientRect(); return { x: rc.x + rc.width / 2, y: rc.y + rc.height / 2 }; })()`).catch(() => null);
      if (!box) return null;
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const stepX = clamp(W / 2 - r.x, -170, 170);
      const stepY = clamp(H / 2 - r.y, -170, 170);
      const tx = clamp(box.x + stepX, 12, W - 12);
      const ty = clamp(box.y + stepY, 12, H - 12);
      await drag(page, box.x, box.y, tx, ty).catch(() => {});
      await sleep(600);
    }
    return spotCenter(id);
  };
  // Seat audit: pan each door to center — its center must hit the
  // button itself (nothing covers the doors where a player taps).
  const readSeat = (id) => evaluate(page, `(() => { const b = document.querySelector('[data-hotspot="${id}"]'); if (!b) return null; const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { id: "${id}", x: Math.round(r.x), y: Math.round(r.y), covered: !(top === b || b.contains(top)), topEl: top ? (top.tagName + "|" + (top.getAttribute && (top.getAttribute('data-hotspot') || top.getAttribute('data-testid')) || '') + "|" + (top.textContent || '').trim().slice(0, 30)) : "none" }; })()`).catch(() => null);
  const seatRows = [];
  for (const id of ["shipyard", "comms", "arena", "rally", "roster", "logistics"]) {
    await panToHotspot(id);
    let row = await readSeat(id);
    if (row && row.covered) {
      // An overlay may have popped mid-loop — dismiss and re-read once.
      await dismissOverlays();
      await panToHotspot(id);
      row = (await readSeat(id)) ?? row;
    }
    seatRows.push(row ?? { id, covered: true });
    if (id === "arena") await shot("hall-arena-centered");
  }
  console.log(`[race-fit] SEATS ${JSON.stringify(seatRows)}`);
  check("hotspots-uncovered", seatRows.length === 6 && seatRows.every(s => !s.covered), seatRows.map(s => `${s.id}${s.covered ? ":COVERED" : ""}`).join(","));
  // The roster door scrolls the page to the roster section.
  await dismissOverlays();
  const scrollBefore = await evaluate(page, `window.scrollY`).catch(() => 0);
  const rosterSpot = await panToHotspot("roster");
  if (rosterSpot) await T(rosterSpot.x, rosterSpot.y);
  const scrolled = await waitFor(async () => {
    const y = await evaluate(page, `window.scrollY`).catch(() => 0);
    return y > scrollBefore + 60 ? y : null;
  }, 12000, "roster door scrolls");
  check("roster-door-scrolls", !!scrolled, `scrollY ${scrollBefore} -> ${scrolled ?? "?"}`);
  // Back up to the scene, then the Arena door walks to the Arena tab.
  await evaluate(page, `window.scrollTo({ top: 0 })`).catch(() => {});
  await sleep(1200);
  await dismissOverlays();
  const arenaSpot = await panToHotspot("arena");
  if (arenaSpot) await T(arenaSpot.x, arenaSpot.y);
  const arenaUp = await waitFor(async () => {
    const gone = await evaluate(page, `!document.querySelector('[data-testid="alliance-scene"]')`).catch(() => false);
    const t = await bodyText().catch(() => "");
    return gone && /Arena/i.test(t || "") ? true : null;
  }, 20000, "arena tab stands");
  if (!arenaUp) {
    const diag = await evaluate(page, `(() => ({ scene: !!document.querySelector('[data-testid="alliance-scene"]'), url: location.pathname + location.hash, head: (document.body.innerText || '').slice(0, 160) }))()`).catch(() => null);
    console.log(`[race-fit] ARENA DIAG ${JSON.stringify(diag)}`);
  }
  check("arena-door-walks", !!arenaUp, "");
  await shot("arena-through-the-door");
  // The way back: the alliance nav returns to the hall (Exit Law).
  check("back-to-the-hall", await gotoAlliance());
  const sceneBack = await waitFor(() => byTestId("alliance-scene"), 20000, "hall stands again");
  check("hall-stands-again", !!sceneBack, "");
  await shot("hall-after-return");
}
try { procA.kill("SIGKILL"); } catch {}

check("no-js-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
await stopServer();
const failed = results.filter((r) => !r.ok);
console.log(`[race-fit] DONE ${results.length - failed.length}/${results.length} pass`);
process.exit(failed.length ? 1 : 0);
