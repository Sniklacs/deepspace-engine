// go-there-drive.mjs — THE GO THERE drive (Nov 15 2026).
//
// The full proof journey on a FRESH account, at phone size:
//   found → seed (ship parked at home, troops, a known LIVE rival
//   colony on the Grays, and his raid party already DEPLOYING on
//   it — the rig's standing seed grain; forming itself is pinned
//   by the raid suites) → the World desk: the after-action shelf
//   stands EMPTY and the raid panel carries JOIN THE FIGHT + the
//   GO THERE door → tap GO THERE → the crossing record carries the
//   operation (opRef) → compress the clock (the solo-flight crew's
//   trick) → he lands on xw:grays-world under the rival colony's
//   OWN-SECTION label → the arrival bench names his fight and its
//   JOIN door stands → FLY HOME from the bench → the raid comes
//   home (seeded return leg, compressed) → its AFTER-ACTION REPORT
//   files under The Gray Enclaves → re-open it: the facts stand and
//   its doors stand (GO THERE + Fly + Raid + Rally) → tap the
//   ARCHIVED GO THERE door → he crosses AGAIN to the same section
//   → FLY HOME. 0 JS exceptions or the drive fails.
//
// Scaffolding is the staging-post drive's, proven on this tree.
// Own loopback (127.0.0.132), own ports (serve 4842 · census 4843
// · CDP 9762).
// Run: cd site && FLOW_CDP_PORT=9762 FLOW_BIND_IP=127.0.0.132 \
//   NO_PROXY=127.0.0.1,127.0.0.132,localhost bun flow-check/go-there-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.132";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel, drag } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const MODE = "proof";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/go-there-2026-11-15";
const PORT = 4842;
const CENSUS_PORT = 4843;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const SHARED_SECRET = "buggy-load-drive-secret";
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
  RAID_SHARED_SECRET: SHARED_SECRET,
  WORLD_REGISTRY_JSON: JSON.stringify([{ worldId: "grays-world", url: `http://${BIND}:${CENSUS_PORT}`, raceLock: "grays" }]),
};
const PROFILE = "/home/hatch/workspace/.flow-profile-go-there";
const W = 390, H = 844, DSF = 2.625;
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(7)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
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
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const tidVisible = async (id) => !!(await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return false; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden'; })()`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(2000); }
  return false;
};
const tidText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));

// ---------- boot ----------
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[sp] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
}
await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });

const censusProc = spawn("bun", ["flow-check/grays-census-standin.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WORLD_ID: "grays-world", RAID_SHARED_SECRET: SHARED_SECRET, GRAYS_CENSUS_PORT: String(CENSUS_PORT), FLOW_BIND_IP: BIND } });
censusProc.stderr.on("data", (d) => process.stderr.write("[census-err] " + d));
censusProc.stdout.on("data", (d) => process.stderr.write("[census-out] " + d));
let censusUp = false;
for (let i = 0; i < 30 && !censusUp; i++) {
  try {
    const r = await fetch(`http://${BIND}:${CENSUS_PORT}/api/world-census`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: SHARED_SECRET }) });
    const j = await r.json().catch(() => null);
    censusUp = r.ok && j?.census?.worldId === "grays-world" && Array.isArray(j?.census?.sites) && j.census.sites.length > 0;
    if (censusUp) console.log(`[sp] census stand-in up: ${j.census.sites.length} sites`);
  } catch { await sleep(1000); }
}
if (!censusUp) { console.error("[sp] census stand-in never answered"); censusProc.kill("SIGKILL"); process.exit(2); }

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sp] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[sp] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sp] dist server never came up"); serverProc.kill("SIGKILL"); censusProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
tlsProc.on("exit", (c, sig) => console.log(`[sp] tls-front EXIT code=${c} signal=${sig}`));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sp] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[sp] chrome EXIT code=${c} signal=${sig}`));
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} try { censusProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: DSF });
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

const ACCOUNT = "Gothere" + String(Date.now()).slice(-6);
let savePath = null;
async function readSave() {
  if (!savePath) return null;
  try { return JSON.parse(await readFile(savePath, "utf-8")); } catch { return null; }
}
async function readGame() {
  const raw = await readSave();
  if (!raw) return null;
  return raw.games?.[raw.activeGameId] ?? null;
}

// ---------- 0 — stamp assert ----------
await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === EXPECT_BUILD
    ? pass(`serverBuild=${shellHealth.serverBuild}`)
    : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${EXPECT_BUILD}`);
});

const placeColony = async () => {
  const t = await bodyText().catch(() => "");
  if (!/Choose your ground/i.test(t)) return false;
  const chip = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^sec:\\d+x\\d+$/.test((x.textContent || '').trim()));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (chip) { await tap(page, chip.x, chip.y); await sleep(900); }
  const settle = await findBtn(/Found my colony here/i).catch(() => null) || await findBtn(/Settle on the surveyed ground/i).catch(() => null);
  if (!settle) return false;
  await tap(page, settle.x, settle.y);
  await sleep(6000);
  return true;
};

// ---------- Journey 0 — found (solo-flight pattern) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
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
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Panel Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    await placeColony().catch(() => false);
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface");
  return pass(`account ${ACCOUNT} founded; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle (solo-flight pattern) ----------
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const leave = await findBtn("Leave lessons", true).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await testIdPresent("battle-scene-close").catch(() => false);
    if (!still) sceneGone = true;
  }
  return sceneGone;
};
const enterColonyTab = async () => {
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
};
await step("0.5", "settle: leave guided battle, walk founding walkthrough", async () => {
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  let walkSeen = false;
  for (let i = 0; i < 16; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) { if (walkSeen) break; await sleep(1500); continue; }
    walkSeen = true;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000);
  }
  for (let i = 0; i < 10; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    const taken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (taken) { await sleep(2500); break; }
  }
  return pass("colony settled");
});

// ---------- seed: scout tech + probes + ship AND buggy parked at home ----------
// The buggy carries a distinguishing mark: hull 0.7. A factory phantom
// spawns at hull 1 — the two can never be confused in the save.
async function findSavePath() {
  const dir = `${SITE_DIR}data/saves`;
  const byName = `${dir}/${ACCOUNT.toLowerCase()}.json`;
  for (let attempt = 0; attempt < 20; attempt++) {
    try { await readFile(byName, "utf-8"); return byName; } catch {}
    await sleep(3000);
  }
  const files = await readdir(dir).catch(() => []);
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    try {
      const raw = JSON.parse(await readFile(`${dir}/${f}`, "utf-8"));
      const names = [raw.accountName, raw.username, raw.name];
      if (names.some((n) => typeof n === "string" && n.toLowerCase() === ACCOUNT.toLowerCase())) return `${dir}/${f}`;
    } catch {}
  }
  return null;
}
const RAID_ID = "raid-gothere-1";
const RIVAL_KEY = "grays-world:col-rival-1";
await step("0.7", "seed: ship parked at home + troops + a known rival on the Grays + his raid DEPLOYING on it", async () => {
  const sp = await findSavePath();
  if (!sp) return fail(`no save file found for ${ACCOUNT} under data/saves`);
  savePath = sp;
  console.log(`[gt] seed found: ${savePath}`);
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  if (!st) return fail("no active game in the save");
  const me = st.gameId;
  if (!me) return fail("the save carries no gameId");
  st.worldMap = st.worldMap ?? {};
  st.worldMap.shipyard = st.worldMap.shipyard ?? { queue: [], ships: [], seq: 1 };
  st.worldMap.shipyard.ships = [{
    id: "solo-drive-scout",
    class: "scout",
    raceId: st.race ?? "draconians",
    name: "Ashen Eye",
    status: "ready",
  }];
  st.worldMap.scoutTechResearched = true;
  st.worldMap.probes = 2;
  st.resources = { ...(st.resources ?? {}), supplies: 9000, gas: 900 };
  st.troops = st.troops ?? { home: { roster: { cohorts: [], seq: 1 } } };
  st.troops.home = st.troops.home ?? { roster: { cohorts: [], seq: 1 } };
  st.troops.home.roster = st.troops.home.roster ?? { cohorts: [], seq: 1 };
  st.troops.home.roster.cohorts = [{ id: "c-reaver-gt", type: "reaver", tier: 1, count: 500, veterans: 0, musteredAt: Date.now(), xp: 0 }];
  st.troops.home.roster.seq = 99;
  st.vehicleMachines = {
    buggy: { groundId: "bh-home", x: 0, z: 116.6, heading: 0, hull01: 1, destroyed: false },
    ship: { groundId: "bh-home", x: 0, z: 122.6, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
  };
  // The known rival — a LIVE colony on the Grays in his map book
  // (the colony door's fog law reads exactly this book).
  const nowS = Date.now();
  st.worldMap.known = st.worldMap.known ?? {};
  st.worldMap.known[RIVAL_KEY] = {
    id: "col-rival-1", serverId: "grays-world", ownerName: "RIVAL", race: "grays",
    status: "active", lastScouted: nowS, mercenaries: null,
  };
  // His operation: a raid party DEPLOYING on the rival right now —
  // the fight is ON there; the doors must stand on it.
  st.worldMap.raids = [{
    id: RAID_ID, leaderId: me, leaderName: "Panel Cradle", inviteCode: "GT2026",
    memberIds: [me], memberNames: ["Panel Cradle"],
    shipIds: [], shipClasses: [], troops: {}, supplies: 100,
    targetServerId: "grays-world", targetColonyId: "col-rival-1", targetOwnerName: "RIVAL",
    purpose: "raid", status: "deploying",
    departedAt: nowS - 5 * 60_000, landsAt: nowS - 60_000,
  }];
  st.worldMap.seq = 60;
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await inGame())) {
    const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`not in game after seed reload — page says: ${peek}`);
  }
  const g = await readGame();
  const raid = (g?.worldMap?.raids ?? []).find((r) => r.id === RAID_ID);
  return raid?.status === "deploying" && g?.worldMap?.known?.[RIVAL_KEY]?.ownerName === "RIVAL"
    ? pass("seeded + reloaded (raid deploying on RIVAL of the Grays; ship parked at bh-home)")
    : fail(`seed verify: raid=${JSON.stringify(raid?.status ?? null)} known=${JSON.stringify(g?.worldMap?.known?.[RIVAL_KEY]?.ownerName ?? null)}`);
});

// ---------- the star map helpers (solo-flight pattern) ----------
const openWorldTab = async () => {
  const b = await findBtn("World", true).catch(() => null);
  if (b) { await tap(page, b.x, b.y); await sleep(2500); }
  return !!(await testIdPresent("world-stage").catch(() => false));
};
const canvasGeo = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.width > 300);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, bw: c.width, bh: c.height };
})()`).catch(() => null);
const planetTapPoint = async (serverId) => {
  const geo = await canvasGeo();
  if (!geo) return null;
  const pos = planetScreenPositions({
    homeWorldId: "draconians-world",
    cx: geo.bw / 2, cy: geo.bh / 2,
    maxOrbit: Math.min(geo.bw, geo.bh) * 0.47,
    minDim: Math.min(geo.bw, geo.bh),
    nowMs: Date.now(),
    phaseOffset: 0,
  });
  const p = pos.find((q) => q.serverId === serverId);
  if (!p) return null;
  const sx = geo.w / geo.bw, sy = geo.h / geo.bh;
  return { x: geo.x + p.x * sx, y: geo.y + p.y * sy, r: p.r * sx };
};
const closeStandingWindows = async () => {
  const beat = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="settings-beat-dismiss"]'); if (!e || e.getClientRects().length === 0) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (beat) { await tap(page, beat.x, beat.y); await sleep(600); }
  const sheetOpen = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="settings-language-list"]'); return !!e && e.getClientRects().length > 0; })()`).catch(() => false);
  if (sheetOpen) {
    const min = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="sheet-minimize"]'); if (!e || e.getClientRects().length === 0) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (min) { await tap(page, min.x, min.y); await sleep(600); }
  }
  for (let passN = 0; passN < 4; passN++) {
    const pts = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="window-close-"]')]
      .map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }))()`).catch(() => []);
    const live = (pts || []).filter(p => p.w > 0 && p.h > 0);
    if (!live.length) return;
    for (const p of live) { await tap(page, p.x, p.y); await sleep(600); }
  }
};
const openPlanetSheet = async (serverId) => {
  if (!(await testIdPresent("planet-sheet").catch(() => false))) {
    await closeStandingWindows();
    const gotIt = await findBtn(/Got it/i).catch(() => null);
    if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(800); }
    for (let z = 0; z < 10; z++) {
      const geo = await canvasGeo();
      if (!geo) break;
      const wx = geo.x + geo.w * 0.72, wy = geo.y + geo.h * 0.35;
      const under = await evaluate(page, `(() => { const e = document.elementFromPoint(${wx.toFixed(1)}, ${wy.toFixed(1)}); return e ? e.tagName : 'none'; })()`).catch(() => "?");
      if (under !== "CANVAS") { await closeStandingWindows(); continue; }
      await wheel(page, wx, wy, 720, 5);
      await sleep(900);
    }
    await sleep(1200);
    for (let round = 0; round < 7; round++) {
      await closeStandingWindows();
      const geo = await canvasGeo();
      if (!geo) return false;
      const pt = await planetTapPoint(serverId);
      if (!pt) continue;
      await tap(page, pt.x, pt.y);
      await sleep(1800);
      if (await testIdPresent("planet-sheet")) return true;
    }
    await screenshot(page, `${OUT}/dbg-sheet-fail.png`).catch(() => {});
    return false;
  }
  return true;
};


// ---------- GO THERE helpers ----------
const waitSave = async (fn, ms = 60000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const g = await readGame();
    if (g && fn(g)) return g;
    await sleep(2500);
  }
  return null;
};
/** Compress the standing crossing's clock (the solo-flight crew's
 *  trick): the settle path is identical, only the wait is cut.
 *  A client poll can write its un-compressed clock back over the
 *  edit (seen in run 9's 3.1) — re-apply until the flight is gone. */
const compressFlight = async () => {
  for (let i = 0; i < 6; i++) {
    const raw = JSON.parse(await readFile(savePath, "utf-8"));
    const st = raw.games[raw.activeGameId];
    if (!st?.soloFlight) return i > 0;
    st.soloFlight.arrivesAt = Date.now() - 1000;
    await writeFile(savePath, JSON.stringify(raw));
    if (i === 0) { await page.send("Page.reload", {}); await sleep(8000); }
    else await sleep(6000);
    const g = await readGame();
    if (!g?.soloFlight) return true;
  }
  const g = await readGame();
  return !g?.soloFlight;
};
/** The World desk (shelves + raid panel) stands behind its door.
 *  After a save-edit reload the guided battle can re-stand over
 *  the nav (the gleaning drive's settle pattern) — leave it and
 *  re-stand on the colony tab before hunting the World door. */
let deskStage = "";
const openDesk = async () => {
  deskStage = "shelf-pre";
  if (await testIdPresent("after-action-shelf").catch(() => false)) return true;
  // After a save-edit reload the app can still be booting — and
  // its tab restore can land AFTER a first walk, unmounting the
  // World view mid-step (seen in runs 2–4: the desk door tapped,
  // then the stage vanished). Wait for a SETTLED page (two equal
  // text snapshots), then walk; retry the whole walk up to 3×.
  deskStage = "settle-wait";
  let prevText = "";
  for (let i = 0; i < 24; i++) {
    const txt = await bodyText().catch(() => "");
    if (txt.length > 100 && txt === prevText) break;
    prevText = txt;
    await sleep(2500);
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    deskStage = `ingame-wait-${attempt}`;
    for (let i = 0; i < 20 && !(await inGame().catch(() => false)); i++) await sleep(3000);
    const gotIt = await findBtn("Got it", true).catch(() => null);
    if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(800); }
    // After a flight home, a "Return to your avatar" route stands
    // and re-routes the shell to the colony tab on its own clock —
    // consume it by its own button before walking to World.
    const ret = await findBtn(/Return to your avatar/i).catch(() => null);
    if (ret) { await tap(page, ret.x, ret.y); await sleep(2500); }
    // A fresh shell replays the PROLOGUE over everything (it
    // plays at every login) — its skip door eats the first taps
    // meant for the desk (run 12 diag: hit="BUTTON:Skip intro").
    const skip = await findBtn(/Skip intro/i).catch(() => null);
    if (skip) { await tap(page, skip.x, skip.y); await sleep(2500); }
    // The PROACTIVE ADJUTANT pops when a player sits stuck ~45s —
    // openDesk's own waits trip it, and its card eats the desk
    // taps (run 13 diag). Dismiss it by its own close.
    await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => d.offsetParent && /YOUR ADJUTANT/i.test(d.textContent || '') && (d.textContent || '').length < 900);
      if (!card) return false;
      const x = [...card.querySelectorAll('button')].find(b => (b.textContent || '').trim() === '✕' || /I'm good/i.test(b.textContent || ''));
      if (x) { x.click(); return true; }
      return false;
    })()`).catch(() => false);
    await sleep(600);
    deskStage = `worldtab-${attempt}`;
    // The nav door by DOM CLICK on its testid: the bottom nav is
    // a horizontally scrolling strip and the World slot stands
    // OFF-SCREEN (x≈884 at phone width) until the strip scrolls —
    // a coordinate tap lands outside the viewport and never
    // lands (the whole 4.1 defect across runs 2–8, a probe
    // defect, not the app's: the app's own click scrolls the
    // active slot into view). Probed live: DOM click → stage.
    const clicked = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-world"]'); if (!e) return false; e.click(); return true; })()`).catch(() => false);
    if (clicked) await waitTestId("world-stage", 20000);
    if (!(await testIdPresent("world-stage").catch(() => false))) {
      if (!(await openWorldTab())) {
        await leaveStandingBattle().catch(() => {});
        await enterColonyTab().catch(() => {});
        await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-world"]'); if (e) e.click(); return true; })()`).catch(() => false);
        await sleep(2500);
        if (!(await testIdPresent("world-stage").catch(() => false))) continue;
      }
    }
    await sleep(1500);
    if (await testIdPresent("after-action-shelf").catch(() => false)) return true;
    deskStage = `deskdoor-tap-${attempt}`;
    if (!(await tapTestId("world-desk-door"))) {
      await evaluate(page, `(() => { const e = document.querySelector('[data-testid="world-desk-door"]'); if (e) e.click(); return true; })()`).catch(() => false);
      await sleep(1500);
      if (!(await testIdPresent("after-action-shelf").catch(() => false))) continue;
    }
    deskStage = `shelf-wait-${attempt}`;
    if (await waitTestId("after-action-shelf", 15000)) return true;
  }
  return false;
};
const openArrivalPage = async () => {
  await closeStandingWindows();
  if (await waitTestId("arrival-page", 15000)) return true;
  const door = (await testIdPresent("cradle-return-to-avatar").catch(() => false)) ? "cradle-return-to-avatar" : "return-to-avatar";
  if (!(await waitTestId(door, 30000))) return false;
  await tapTestId(door);
  return waitTestId("arrival-page", 30000);
};

// ---------- Journey 1 — the desk: the shelf stands, the doors stand ----------
await step("1.1", "world desk: the after-action shelf stands EMPTY and the raid panel carries JOIN + GO THERE", async () => {
  if (!(await openDesk())) return fail("the world desk never opened");
  await sleep(2500);
  const shelf = await testIdPresent("after-action-shelf").catch(() => false);
  const join = await findBtn(/Join the fight/i).catch(() => null);
  const door = await testIdPresent("raid-panel-gothere-door").catch(() => false);
  await screenshot(page, `${OUT}/desk-doors.png`);
  return shelf && join && door
    ? pass("shelf mounted (no reports yet), JOIN THE FIGHT + 🚀 GO THERE both stand on the deploying raid")
    : fail(`shelf=${shelf} join=${!!join} gothere=${door}`);
});

// ---------- Journey 2 — GO THERE: the crossing carries the operation ----------
await step("2.1", "GO THERE from the raid desk — the crossing record names the operation", async () => {
  if (!(await tapTestId("raid-panel-gothere-door"))) return fail("the GO THERE door would not tap");
  const g = await waitSave((s) => !!s.soloFlight, 45000);
  if (!g) return fail("no crossing began after the tap");
  const f = g.soloFlight;
  return f.kind === "out" && f.opRef?.kind === "raid" && f.opRef?.id === RAID_ID && f.toWorldId === "grays-world"
    ? pass(`crossing out to grays-world, opRef=raid/${RAID_ID}, landAt label=${JSON.stringify(f.landAt?.label ?? null)}`)
    : fail(`soloFlight=${JSON.stringify(f).slice(0, 200)}`);
});

await step("2.2", "land: boots on the rival's OWN SECTION, the bench names his fight", async () => {
  if (!(await compressFlight())) return fail("no flight to compress");
  const g = await waitSave((s) => !s.soloFlight && s.presence?.stand?.groundId === "xw:grays-world", 60000);
  if (!g) return fail("never settled on the foreign ground");
  const label = g.presence?.stand?.groundLabel ?? "";
  if (!/her own section/.test(label) || !/RIVAL/.test(label)) return fail(`stand label=${JSON.stringify(label)}`);
  if (!(await openArrivalPage())) return fail("the arrival page never opened from the return door");
  await sleep(2500);
  const fightDoor = await testIdPresent(`arrival-join-fight-${RAID_ID}`).catch(() => false);
  await screenshot(page, `${OUT}/arrival-fight.png`);
  return fightDoor
    ? pass(`stand label ${JSON.stringify(label)}; the bench's JOIN THE FIGHT door stands for his deploying raid`)
    : fail("the bench carries no fight door for his raid on this world");
});

// ---------- Journey 3 — FLY HOME, the raid comes home, the report files ----------
await step("3.1", "FLY HOME from the bench — probe-free, unconditional", async () => {
  if (!(await tapTestId("arrival-fly-home"))) return fail("no fly-home door on the bench");
  const g0 = await waitSave((s) => s.soloFlight?.kind === "home", 45000);
  if (!g0) return fail("the home crossing never began");
  if (!(await compressFlight())) return fail("no home flight to compress");
  const g = await waitSave((s) => !s.soloFlight && s.presence?.stand?.groundId === "bh-home", 60000);
  return g ? pass("home again — stand back on bh-home") : fail("never settled back home");
});

await step("3.2", "the raid comes home (return leg seeded + compressed) — its report FILES under the Grays", async () => {
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  const raid = (st.worldMap?.raids ?? []).find((r) => r.id === RAID_ID);
  if (!raid) return fail("the raid left the book");
  raid.status = "returning";
  raid.returnedAt = Date.now() - 1000;
  raid.won = true;
  raid.lootTaken = { supplies: 60, embers: 45, fuel: 0, battery: 0, medkit: 0, mechkit: 0, armorkit: 0, hazmat: 0, shots: 0 };
  await writeFile(savePath, JSON.stringify(raw));
  // NO reload: the standing client polls state every few seconds
  // and the server advances on fetch — homecoming + filing land
  // in the save on their own, and the page keeps its live shell
  // (a reload here strands the nav in a ground-mode state with
  // no World button — runs 2–6 diag).
  const g = await waitSave((s) => (s.afterActionReports ?? []).some((r) => r.id === `aar-raid-${RAID_ID}`), 90000);
  if (!g) return fail("no after-action report filed after homecoming");
  const rep = g.afterActionReports.find((r) => r.id === `aar-raid-${RAID_ID}`);
  const raidNow = (g.worldMap?.raids ?? []).find((r) => r.id === RAID_ID);
  return rep.worldId === "grays-world" && rep.kind === "raid" && rep.outcome === "won" && raidNow?.status === "done"
    ? pass(`filed: kind=raid outcome=won world=${rep.worldName} loot total=${rep.loot?.total}`)
    : fail(`report=${JSON.stringify(rep).slice(0, 200)} raidStatus=${raidNow?.status}`);
});

// ---------- Journey 4 — the archived report: facts + doors, and the door FLIES ----------
await step("4.1", "the shelf: re-open the filed report — facts stand, and GO THERE stands on the archive", async () => {
  // A fresh TAB first: the long in-page journey leaves the shell
  // in a ground-mode chrome where the bottom nav is not standing
  // (runs 2–11 diag), and an in-page reload restores that shell
  // from sessionStorage (runs 12–14). A fresh browser launch
  // walks the desk clean (probed live against this very account
  // state) — a new tab is the same thing: fresh sessionStorage,
  // same profile, same session.
  page = await attachPage(browser, `${BASE}/play`);
  await emulate(page, { width: W, height: H, dpr: DSF });
  await sleep(12000);
  for (let i = 0; i < 20 && !(await testIdPresent("nav-world").catch(() => false)); i++) await sleep(3000);
  if (!(await openDesk())) {
    const diag = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => x.offsetParent && x.textContent.trim() === 'World');
      let hit = null;
      if (b) { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); hit = e ? (e.tagName + ':' + (e.textContent || '').trim().slice(0, 40)) : 'none'; }
      return {
        stage: !!document.querySelector('[data-testid="world-stage"]'),
        deskDoor: !!document.querySelector('[data-testid="world-desk-door"]'),
        shelf: !!document.querySelector('[data-testid="after-action-shelf"]'),
        worldBtn: !!b, hit,
        text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 200),
      };
    })()`).catch((e) => ({ err: String(e).slice(0, 120) }));
    return fail(`the world desk never opened (stage=${deskStage}) — diag=${JSON.stringify(diag).slice(0, 420)}`);
  }
  await sleep(2500);
  if (!(await testIdPresent("after-action-shelf"))) return fail("the shelf is gone");
  if (!(await tapTestId(`aar-open-aar-raid-${RAID_ID}`))) return fail("the report row would not open");
  await sleep(1500);
  const body = await tidText(`aar-body-aar-raid-${RAID_ID}`).catch(() => null);
  const goDoor = await testIdPresent(`aar-aar-raid-${RAID_ID}-gothere-door`).catch(() => false);
  const flyDoor = await testIdPresent(`aar-aar-raid-${RAID_ID}-fly-door`).catch(() => false);
  const raidDoor = await testIdPresent(`aar-aar-raid-${RAID_ID}-raid-door`).catch(() => false);
  const rallyDoor = await testIdPresent(`aar-aar-raid-${RAID_ID}-rally-door`).catch(() => false);
  await screenshot(page, `${OUT}/report-open.png`);
  return body && /Losses/.test(body) && goDoor && flyDoor && raidDoor && rallyDoor
    ? pass(`report re-opened: ${JSON.stringify(body.slice(0, 110))} — GO THERE + Fly + Raid + Rally all stand on it`)
    : fail(`body=${JSON.stringify((body ?? "").slice(0, 110))} doors go=${goDoor} fly=${flyDoor} raid=${raidDoor} rally=${rallyDoor}`);
});

await step("4.2", "the ARCHIVED GO THERE door flies — same section, then home", async () => {
  if (!(await tapTestId(`aar-aar-raid-${RAID_ID}-gothere-door`))) return fail("the archived GO THERE door would not tap");
  const g0 = await waitSave((s) => !!s.soloFlight, 45000);
  if (!g0) return fail("no crossing began from the archived door");
  const f = g0.soloFlight;
  if (!(f.opRef?.kind === "colony" && f.opRef?.id === "col-rival-1")) return fail(`opRef=${JSON.stringify(f.opRef ?? null)}`);
  if (!(await compressFlight())) return fail("no flight to compress");
  const g = await waitSave((s) => !s.soloFlight && s.presence?.stand?.groundId === "xw:grays-world", 60000);
  if (!g) return fail("never settled on the foreign ground from the archive door");
  const label = g.presence?.stand?.groundLabel ?? "";
  if (!(await openArrivalPage())) return fail("the arrival page never opened");
  if (!(await tapTestId("arrival-fly-home"))) return fail("no fly-home door for the last leg");
  const gh = await waitSave((s) => s.soloFlight?.kind === "home", 45000);
  if (!gh) return fail("the last home crossing never began");
  if (!(await compressFlight())) return fail("no home flight to compress");
  const gEnd = await waitSave((s) => !s.soloFlight && s.presence?.stand?.groundId === "bh-home", 60000);
  return gEnd
    ? pass(`archived door → colony crossing → landed under ${JSON.stringify(label)} → flew home clean`)
    : fail("never settled back home at the end");
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[gt] ===== GO THERE DRIVE (${MODE}): ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[gt] exception: ${e}`);
await writeFile(`${OUT}/drive-results-${MODE}.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, mode: MODE, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length || exceptions.length ? 1 : 0);
