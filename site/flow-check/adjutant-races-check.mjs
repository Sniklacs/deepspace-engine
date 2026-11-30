// ============================================================================
// PER-RACE ADJUTANTS — DRIVE (owner ruling, Nov 12 2026: "They gotta have
// their own race hero. That's going to be appointing there.").
//
// For each world build (GRAYS, WATCHERS, and the DRACONIAN regression),
// the bench builds the world variant the way build-vercel.sh does
// (WORLD env baked + served), asserts /api/health serverBuild == HEAD,
// then walks a FRESH stranger's whole road on it:
//   signup → star map → founding → THE SAVE ITSELF (roster unit +
//   heroDeeds ledger + chronicle receipt name the race's own adjutant,
//   and no other) → battle strip speaker (his name) → Cradle walkthrough
//   speaker (his name) → THE APPOINTMENT (real assignFieldHero write) →
//   Heroes Hall read-back (his post at the Helm + his portrait path).
//
// LEGACY LEG (on the Grays server, after its founding): the save's
// adjutant unit is rewritten to VASKAR exactly as the pre-correction
// build granted him — reload, and per the owner's correction (Nov 12
// 2026: no grandfathering — "If I'm on a Gray planet I want a Gray
// adjutant") the posting must be CORRECTED on load: Vaskar recalled,
// Tessik posted with a correction receipt, and the appointment card
// and the Hall front TESSIK. Vaskar fronts nothing on a Grays world.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.95 bun flow-check/adjutant-races-check.mjs
// Ports: FLOW_PORT 4795 · CDP 9795 · bind .95.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { existsSync, readFileSync, readdirSync } from "node:fs";

process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9795";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap: libTap, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = `${SITE_DIR}flow-check/shots-adjutant-races`;
const PORT = Number(process.env.FLOW_PORT || 4795);
// serve-dist binds plain 127.0.0.1 (its hostname is hard-coded); FLOW_BIND_IP
// belongs to the TLS front. Boot/health probes go to loopback.
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const BIND = process.env.FLOW_BIND_IP || "127.0.0.95"; // the TLS front binds here
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

const WORLDS = [
  {
    key: "grays", host: "grays.theunboundgame.com",
    env: { WORLD_ID: "grays-world", WORLD_NAME: "The Gray Enclaves", RACE_LOCK: "grays", WORLD_TAGLINE: "The Grays world — fragile minds, formidable tech. Only Gray colonies may be founded here.", DEBUG_WORLD: "false" },
    raceRe: /gray/i, adjutantId: "adjutant-tessik", adjutantName: "Tessik",
  },
  {
    key: "watchers", host: "theunboundgame.com",
    env: { WORLD_ID: "watchers-beta", WORLD_NAME: "The Shattered Academies", RACE_LOCK: "watchers", WORLD_TAGLINE: "The Watchers debug world — the beta test bed. This world belongs to the Fallen Teachers, and only Watcher colonies may be founded here.", DEBUG_WORLD: "true" },
    raceRe: /watch/i, adjutantId: "adjutant-sariel", adjutantName: "Sariel",
  },
  {
    key: "draconians", host: "the-unbound-draconians.vercel.app",
    env: { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" },
    raceRe: /dracon/i, adjutantId: "adjutant-vaskar", adjutantName: "Vaskar",
  },
];
const ADJUTANT_IDS = ["adjutant-vaskar", "adjutant-sariel", "adjutant-tessik", "adjutant-arba", "adjutant-namtar", "adjutant-lioren"];

const results = [];
const exceptions = [];
function record(world, id, name, status, note = "") {
  results.push({ world, id, name, status, note });
  console.log(`${status.padEnd(12)} ${world.padEnd(11)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`);
}
const pass = (note) => ({ status: "PASS", note });
const fail = (note) => ({ status: "FAIL", note });

// ---------- per-world session ----------
let page, serverProc, tlsProc, chromeProc;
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
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 220) };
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
async function T(x, y) { try { await libTap(page, x, y); } catch { await sleep(1500); await libTap(page, x, y); } }
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
const tapTestId = async (id) => { const el = await hitScrolled(id); if (!el || el.covered) return false; await T(el.x, el.y); return true; };
const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
// The founding is banked server-side the moment Found is tapped; on a
// loaded bench the client shell can take a long while to stand, and one
// honest reload lands in the shell either way (state is the server's).
async function waitShell(totalMs, label) {
  const first = await waitFor(() => hasBottomNav(), Math.floor(totalMs * 0.6), label);
  if (first) return first;
  await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
  return waitFor(() => hasBottomNav(), Math.ceil(totalMs * 0.4), `${label} after reload`);
}
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[adjutant-races] waitFor TIMEOUT: ${label}`);
  return null;
}
let shotIdx = 0;
async function shot(world, name) {
  shotIdx += 1;
  const p = `${SHOTS}/${world}-${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}

function saveFileFor(account) {
  const dir = `${SITE_DIR}data/saves`;
  const direct = `${dir}/${account}.json`;
  if (existsSync(direct)) return direct;
  try {
    const hit = readdirSync(dir).find((n) => n.toLowerCase() === `${account.toLowerCase()}.json`);
    if (hit) return `${dir}/${hit}`;
  } catch {}
  return direct;
}
function readSave(account) {
  const f = saveFileFor(account);
  if (!existsSync(f)) return null;
  return JSON.parse(readFileSync(f, "utf8"));
}
function activeGame(save) {
  if (!save) return null;
  if (save.games) return save.games[save.activeGameId] ?? Object.values(save.games)[0] ?? null;
  return save;
}

async function bootWorld(cfg) {
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...cfg.env } });
  serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...cfg.env } });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
  if (!up) throw new Error("dist server never came up");
  const health = await (await fetch(`${LOCAL_BASE}/api/health`)).json().catch(() => null);
  tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: cfg.host, FLOW_PORT: String(PORT) } });
  tlsProc.stderr.on("data", (d) => process.stderr.write(d));
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 45 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, BIND); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(700);
  }
  if (!frontUp) throw new Error("TLS front never came up");
  return health;
}

async function openBrowser(cfg, profile) {
  if (process.env.FLOW_FRESH !== "0") await rm(profile, { recursive: true, force: true });
  const { proc, wsUrl } = await launchChrome(profile, { worldHost: cfg.host });
  chromeProc = proc;
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  await emulate(page, { width: W, height: H, dpr: 1 });
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
    if (msg.method === "Page.javascriptDialogOpening") {
      exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
      page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    }
  });
}

async function stopAll() {
  for (const p of [chromeProc, tlsProc, serverProc]) { try { p?.kill("SIGKILL"); } catch {} }
  chromeProc = tlsProc = serverProc = undefined;
  await sleep(800);
}
process.on("exit", () => { for (const p of [chromeProc, tlsProc, serverProc]) { try { p?.kill("SIGKILL"); } catch {} } });

// THE PROLOGUE FILM stands over the shell at a fresh login (owner law:
// it plays once per login, Skip standing from the first second). A
// drive that waits under it starves — three S1 legs and the legacy
// appointment leg all failed exactly there before this helper existed.
// Tapping Skip is the player's own door; take it whenever it stands.
async function skipFilm() {
  for (let i = 0; i < 3; i++) {
    const b = await findBtn(/Skip Intro/i).catch(() => null);
    if (!b) return;
    await T(b.x, b.y);
    await sleep(1800);
  }
}

// THE MEET stands in the shell's story slot after founding (and
// re-offers on a later session if it was left unfinished — the door's
// own rule). It fronts the appointment card and the drill, so the
// drive meets him properly: assert him, then take his Skip door.
async function dismissMeet() {
  const card = await byTestId("adjutant-meet").catch(() => null);
  if (!card) return false;
  const skipped = await tapTestId("adjutant-meet-skip").catch(() => false);
  if (!skipped) {
    const b = await findBtn(/^Skip$/i).catch(() => null);
    if (b) await T(b.x, b.y);
  }
  await waitFor(async () => ((await byTestId("adjutant-meet")) ? null : true), 20000, "meet retires");
  return true;
}

async function leaveStandingBattle() {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    if (!closeBtn.covered) await T(closeBtn.x, closeBtn.y);
    await sleep(1200);
    if (!(await byTestId("battle-scene-close").catch(() => null))) sceneGone = true;
  }
  return sceneGone;
}
async function enterColonyTab() {
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
}

async function signupAndFound(cfg, account, colonyName) {
  await page.send("Page.navigate", { url: `https://${cfg.host}/play` });
  const authUp = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return /Create an account|Create Account|Log In/i.test(t) ? t : null;
  }, 60000, "auth surface");
  if (!authUp) return "no-auth";
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Adj!CrewPass1");
    await sleep(900);
    stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(account)} && !!p && p.value.length >= 4; })()`).catch(() => false);
  }
  if (!stuck) return "inputs";
  const createBtn = await findBtn(/Create Account/i).catch(() => null);
  if (!createBtn) return "no-create-btn";
  let formGone = false;
  for (let attempt = 0; attempt < 5 && !formGone; attempt++) {
    const b = attempt === 0 ? createBtn : await findBtn(/Create Account/i).catch(() => null);
    if (b) await T(b.x, b.y);
    const t0 = Date.now();
    while (Date.now() - t0 < 45000 && !formGone) {
      const t = await bodyText().catch(() => "");
      if (!/Create an account/i.test(t || "")) formGone = true;
      else await sleep(1000);
    }
  }
  if (!formGone) return "signup-stuck";
  // star map: pick this world's planet
  const planetPoints = () => evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
  })()`);
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const starMapUp = await waitFor(async () => (await planetPoints().catch(() => null))?.length ? true : null, 45000, "star map");
  if (!starMapUp) return "no-star-map";
  const stablePick = async () => {
    let prev = null;
    for (let i = 0; i < 20; i++) {
      const pts = await planetPoints().catch(() => null);
      const cur = pts && pts.length ? (pts.find((p) => cfg.raceRe.test(p.id)) || pts[0]) : null;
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
  if (!picked) return "no-server-pick";
  const foundingUp = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return /Choose Your Legend|FOUNDING A COLONY/i.test(t) ? t : null;
  }, 60000, "founding screen");
  if (!foundingUp) return "no-founding";
  for (let i = 0; i < 6; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await T(got.x, got.y);
    await sleep(900);
  }
  const raceBtn = await findBtn(cfg.raceRe).catch(() => null);
  if (raceBtn) { await T(raceBtn.x, raceBtn.y); await sleep(800); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
  await sleep(500);
  const foundBtn = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i).catch(() => null);
  if (!foundBtn || foundBtn.disabled) return "no-found-btn";
  await T(foundBtn.x, foundBtn.y);
  // THE PLACEMENT (founding wave): the colony exists the moment Found
  // is tapped — the survey then asks the founder to choose ground.
  // Take the surveyed ground, the first road a new founder is offered.
  // (First cut of this drive waited for the shell here and starved:
  // the placement screen, not the shell, follows the Found tap.)
  const placeBtn = await waitFor(async () => {
    const b = await findBtn(/Found my colony here/i).catch(() => null);
    return b && !b.disabled ? b : null;
  }, 60000, "founding placement");
  if (placeBtn) {
    await T(placeBtn.x, placeBtn.y);
    await sleep(1500);
    // A settle/confirm step may follow the pick — take it if it stands.
    for (let i = 0; i < 10; i++) {
      if (await hasBottomNav()) break;
      const settle = await findBtn(/Settle on the surveyed ground/i).catch(() => null);
      if (settle && !settle.disabled) { await T(settle.x, settle.y); }
      await sleep(1200);
    }
  }
  const shellUp = await waitShell(240000, "game shell");
  return shellUp ? "ok" : "no-shell";
}

function saveProof(cfg, world) {
  const save = readSave(world.account);
  const g = activeGame(save);
  if (!g) return fail("no save/active game on disk");
  const units = (g.earnedHeroes ?? []).filter((h) => ADJUTANT_IDS.includes(h.id));
  if (units.length !== 1) return fail(`adjutant units on roster: ${units.map((u) => u.id).join(",") || "none"}`);
  const u = units[0];
  if (u.id !== cfg.adjutantId) return fail(`granted ${u.id}, expected ${cfg.adjutantId}`);
  if (u.earnedBy !== "adjutant_posting") return fail(`earnedBy=${u.earnedBy}`);
  const led = (g.heroDeeds ?? []).find((r) => r.heroId === cfg.adjutantId && r.deedId === "adjutant_posting" && r.grant);
  if (!led) return fail("no posting record in heroDeeds");
  if (!(g.log ?? []).some((l) => l.includes(cfg.adjutantName) && l.includes("reports for duty"))) return fail("chronicle receipt missing his name");
  return pass(`roster+ledger+chronicle name ${cfg.adjutantName} (${cfg.adjutantId})`);
}

async function pageWalkthrough() {
  for (let i = 0; i < 16; i++) {
    const card = await byTestId("walkthrough-card").catch(() => null);
    if (!card) return true;
    const next = await hitScrolled("walk-next").catch(() => null);
    if (next && !next.covered) await T(next.x, next.y);
    else await sleep(1000);
    await sleep(800);
  }
  return !(await byTestId("walkthrough-card").catch(() => null));
}

async function speakerLegs(cfg, world, { appoint = true } = {}) {
  await skipFilm();
  // THE MEET — his face and name front it before any drill does.
  const meet = await waitFor(() => byTestId("adjutant-meet"), 30000, "adjutant meet");
  const meetFace = meet ? await evaluate(page, `(() => { const img = document.querySelector('[data-testid="adjutant-meet"] img'); return img ? img.getAttribute('src') : null; })()`).catch(() => null) : null;
  record(world.key, "M1", "the MEET fronts him — name + face",
    meet && new RegExp(cfg.adjutantName).test(meet.text || "") && meetFace === `/art/heroes/hero-${cfg.adjutantId}.webp` ? "PASS" : "FAIL",
    meet ? `face=${meetFace}` : "meet never stood");
  await shot(world.key, "meet");
  await dismissMeet();
  // BATTLE SPEAKER: the guided battle does not auto-open in this flow —
  // the founder takes the standing door: the ⚔️ Battles window's own
  // guided-battle offer (battles-tutorial-start), the same door the
  // Battles-button build put in every player's reach. The window's
  // first-open "Drag here" coach mark stands over the card (proven by
  // screenshot), so clear coach marks as they come and work the fab
  // until the offer stands.
  const clearCoachMarks = async () => {
    for (let i = 0; i < 3; i++) {
      const b = await findBtn("Got it", true).catch(() => null);
      if (!b) return;
      await T(b.x, b.y);
      await sleep(700);
    }
  };
  await clearCoachMarks();
  // One patient, self-healing wait: whenever the offer stands, start
  // the battle; whenever the window is shut, open it (time-gated so a
  // slow mount is never toggled shut again); succeed when the strip
  // itself stands. An earlier cut waited in separate phases and the
  // offer arrived between them, unstarted.
  let lastFabTap = 0;
  const strip = await waitFor(async () => {
    const sp = await byTestId("tutorial-adjutant-speaker").catch(() => null);
    if (sp) return sp;
    await clearCoachMarks();
    // The WINDOW's offer is its own button (battles-window-offer —
    // BattlesWindowBody, which closes the window as it starts the
    // act); the TAB's offer (battles-tutorial-offer/start) is a
    // different surface. Work whichever stands.
    const winOffer = await byTestId("battles-window-offer").catch(() => null);
    if (winOffer) {
      await tapTestId("battles-window-offer").catch(() => false);
      return null;
    }
    const offerEl = await byTestId("battles-tutorial-offer").catch(() => null);
    if (offerEl) {
      await tapTestId("battles-tutorial-start").catch(() => false);
      return null;
    }
    if (Date.now() - lastFabTap > 6000) {
      const fab = await byTestId("battles-fab").catch(() => null);
      if (fab) { await T(fab.x, fab.y); lastFabTap = Date.now(); }
    }
    return null;
  }, 150000, "battle speaker strip");
  record(world.key, "S1", "battle card speaker is the race's adjutant", strip && new RegExp(cfg.adjutantName).test(strip.text || "") ? "PASS" : "FAIL", strip ? (strip.text || "").slice(0, 60) : "strip never stood");
  await shot(world.key, "battle-speaker");
  await leaveStandingBattle();
  await enterColonyTab();
  await page.send("Page.reload", { ignoreCache: false });
  await waitShell(150000, "shell after reload");
  // after reload the battle stands again — speaker check #2 comes free
  await leaveStandingBattle();
  await enterColonyTab();
  const walkCard = await waitFor(() => byTestId("walkthrough-card"), 90000, "cradle walkthrough");
  const walkSpeaker = await byTestId("walkthrough-adjutant-speaker").catch(() => null);
  record(world.key, "S2", "walkthrough speaker is the race's adjutant", walkCard && walkSpeaker && new RegExp(cfg.adjutantName).test(walkSpeaker.text || "") ? "PASS" : "FAIL", walkSpeaker ? (walkSpeaker.text || "").slice(0, 60) : "no walkthrough speaker");
  await shot(world.key, "walkthrough-speaker");
  if (walkCard) await pageWalkthrough();
  if (!appoint) return;
  await appointmentAndHall(cfg, world);
}

async function appointmentAndHall(cfg, world) {
  const appt = await waitFor(() => byTestId("adjutant-appointment"), 60000, "appointment card");
  const face = appt ? await evaluate(page, `(() => { const img = document.querySelector('[data-testid="adjutant-appointment"] img'); return img ? img.getAttribute('src') : null; })()`).catch(() => null) : null;
  record(world.key, "A1", "appointment card fronts him — name + face",
    appt && new RegExp(cfg.adjutantName).test(appt.text || "") && face === `/art/heroes/hero-${cfg.adjutantId}.webp` ? "PASS" : "FAIL",
    appt ? `face=${face}` : "card never stood");
  await shot(world.key, "appointment");
  if (appt) {
    await tapTestId("adjutant-appoint").catch(() => false);
    const gone = await waitFor(async () => ((await byTestId("adjutant-appointment")) ? null : true), 30000, "appointment retires");
    record(world.key, "A2", "appointment writes through the real verb (card retires)", gone ? "PASS" : "FAIL");
  }
  const heroesBtn = await findBtn(/^Heroes$/i).catch(() => null) || await findBtn(/Heroes/i).catch(() => null);
  if (heroesBtn) { await T(heroesBtn.x, heroesBtn.y); await sleep(2500); }
  const post = await waitFor(() => byTestId(`hall-post-${cfg.adjutantId}`), 30000, "hall post");
  record(world.key, "A3", "Hall read-back: he holds the Helm", post && /Helm/i.test(post.text || "") ? "PASS" : "FAIL", post ? (post.text || "").slice(0, 60) : "no hall post");
  const portrait = await evaluate(page, `(() => { const img = document.querySelector('[data-testid="hall-portrait-${cfg.adjutantId}"]'); return img ? img.getAttribute('src') : null; })()`).catch(() => null);
  record(world.key, "A4", "Hall portrait is his own painting", portrait === `/art/heroes/hero-${cfg.adjutantId}.webp` ? "PASS" : "FAIL", String(portrait));
  await shot(world.key, "hall");
}

// ---------- run ----------
await mkdir(SHOTS, { recursive: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, "9795/tcp", "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);

const stamp = String(Date.now()).slice(-6);
const ONLY = (process.env.ADJ_WORLDS || "").split(",").map((x) => x.trim()).filter(Boolean);
for (const cfg of WORLDS) {
  if (ONLY.length && !ONLY.includes(cfg.key)) continue;
  const world = { key: cfg.key, account: `AdjR${cfg.key.slice(0, 4)}${stamp}`.replace(/[^a-zA-Z0-9]/g, ""), profile: `/home/hatch/workspace/.flow-profile-adjraces-${cfg.key}` };
  console.log(`\n[adjutant-races] ===== WORLD ${cfg.key} =====`);
  try {
    const health = await bootWorld(cfg);
    record(cfg.key, "H0", "health stamp == tree HEAD", health && health.serverBuild === HEAD ? "PASS" : "FAIL", `serverBuild=${health?.serverBuild} head=${HEAD}`);
    await openBrowser(cfg, world.profile);
    const founded = await signupAndFound(cfg, world.account, `${cfg.adjutantName} Cradle`);
    record(cfg.key, "F0", "fresh founding on the world", founded === "ok" ? "PASS" : "FAIL", founded);
    if (founded !== "ok") {
      await shot(cfg.key, `founding-failed-${founded}`);
      try { await writeFile(`${SHOTS}/${cfg.key}-founding-failed-${founded}.txt`, (await bodyText().catch(() => "")).slice(0, 3000)); } catch {}
    }
    if (founded === "ok") {
      const sp = saveProof(cfg, world);
      record(cfg.key, "F1", "save proof: roster + ledger + chronicle", sp.status, sp.note);
      await speakerLegs(cfg, world, { appoint: cfg.key !== "grays" });
      if (cfg.key === "grays") {
        // ---------- LEGACY LEG: seed Vaskar as the pre-ruling grant ----------
        await stopAll();
        await sleep(1000);
        const save = readSave(world.account);
        const g = activeGame(save);
        const unit = (g.earnedHeroes ?? []).find((h) => h.id === "adjutant-tessik");
        if (unit) {
          unit.id = "adjutant-vaskar"; unit.name = "Vaskar"; unit.race = "draconians";
          unit.attributes = { power: 1, guard: 2, craft: 4, presence: 6 };
          for (const r of g.heroDeeds ?? []) if (r.heroId === "adjutant-tessik") r.heroId = "adjutant-vaskar";
          await writeFile(saveFileFor(world.account), JSON.stringify(save, null, 2));
        }
        record("grays", "L0", "legacy seed written (Vaskar unit + ledger)", unit ? "PASS" : "FAIL");
        // reboot the same world; SAME profile (the account's device)
        const health2 = await bootWorld(cfg);
        record("grays", "L1", "legacy reboot health stamp", health2 && health2.serverBuild === HEAD ? "PASS" : "FAIL", `serverBuild=${health2?.serverBuild}`);
        process.env.FLOW_FRESH = "0"; // same device — keep the profile (and its memory of him)
        await openBrowser(cfg, world.profile);
        process.env.FLOW_FRESH = "1";
        await page.send("Page.navigate", { url: `https://${cfg.host}/play` });
        const shell = await waitShell(180000, "legacy shell");
        record("grays", "L2", "legacy account loads", shell ? "PASS" : "FAIL");
        if (shell) {
          await skipFilm(); // the rebooted session is a new login — the film stands again
          await sleep(4000); // let any advance/save cycle run — the correction lands here
          const save2 = readSave(world.account);
          const g2 = activeGame(save2);
          const ids = (g2?.earnedHeroes ?? []).filter((h) => ADJUTANT_IDS.includes(h.id)).map((h) => h.id);
          const corrected = (g2?.heroDeeds ?? []).some((r) => r.heroId === "adjutant-tessik" && r.evidence === "posting corrected");
          const historyKept = (g2?.heroDeeds ?? []).some((r) => r.heroId === "adjutant-vaskar");
          const receipt = (g2?.log ?? []).some((l) => l.includes("Posting corrected") && l.includes("Tessik"));
          record("grays", "L3", "POSTING CORRECTED on load: Tessik posted, Vaskar recalled, receipt + history",
            ids.length === 1 && ids[0] === "adjutant-tessik" && corrected && historyKept && receipt ? "PASS" : "FAIL",
            `adjutants=${ids.join(",") || "none"} corrected=${corrected} historyKept=${historyKept} receipt=${receipt}`);
          // The appointment + Hall now front the Grays adjutant (cfg as-is).
          // The unfinished meet re-offers on this session — dismiss it first.
          await dismissMeet();
          await leaveStandingBattle();
          await enterColonyTab();
          await dismissMeet();
          // The First Visit walkthrough re-offers too (screenshot-proven:
          // it stands in the Cradle at 1/3 in the new session, Tessik
          // speaking) — page it through; the appointment waits behind it.
          await pageWalkthrough();
          await appointmentAndHall(cfg, world);
        }
      }
    }
  } catch (err) {
    record(cfg.key, "X0", "world run exception", "FAIL", String(err.message || err).slice(0, 200));
  } finally {
    await stopAll();
  }
}

record("all", "E0", "zero page exceptions", exceptions.length === 0 ? "PASS" : "FAIL", exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => r.status !== "PASS");
console.log(`\n[adjutant-races] ===== ${results.length - failed.length}/${results.length} PASS · exceptions=${exceptions.length} =====`);
process.exit(failed.length ? 1 : 0);
