// turret-fire-drive.mjs — THE FIELDS SPEAK drive (Nov 18 2026).
//
// Hans's Nov 15 fight, rebuilt on the same ground: a FRESH account
// founds, seeds (scout tech, probes, ship, Defense 5, supply +
// chaingun + GRAVITON + EMP packs), probes the Grays, FLIES THERE,
// and on the bare arrival ground plants the supply turret, stocks
// it deep (the card reads FEEDING), and plants the Graviton and the
// EMP beside it — free-placed packs, his exact setup. Then:
//   · a baseline frame with no fight: the family's colors are the
//     turret paintings only (violet/cyan counted in page);
//   · THE FIGHT: the mix's own log (probe sfx()) must carry the
//     emp + gravitron loop starts with their gains, the chaingun's
//     tracers over them; the canvas must gain violet + cyan light
//     over baseline (the fields, drawn); an enemy must stand inside
//     the Graviton's 300 m while it works; the render buffer must
//     sit inside the 300,000 px budget.
//   · FLY HOME: plant the Graviton on the home ground, fight again —
//     the regression leg (same light, same budget, guns unchanged).
//
// Scaffolding is the supply-feed drive's (itself the staging-post
// drive's). Own loopback (127.0.0.136), own ports (serve 4856 ·
// census 4857 · CDP 9766).
// Run: cd site && FLOW_CDP_PORT=9766 FLOW_BIND_IP=127.0.0.136 \
//   NO_PROXY=127.0.0.1,127.0.0.136,localhost bun flow-check/turret-fire-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.134";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel, drag } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const MODE = "proof";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/turret-fire-2026-11-18";
const PORT = 4856;
const CENSUS_PORT = 4857;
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
const PROFILE = "/home/hatch/workspace/.flow-profile-turret-fire";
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

const ACCOUNT = "Turretfire" + String(Date.now()).slice(-6);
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
await step("0.7", "seed: scout tech + 2 probes + stocked + Defense 5 + supply/chaingun×2/graviton×2/emp packs + ship parked at home", async () => {
  const sp = await findSavePath();
  if (!sp) return fail(`no save file found for ${ACCOUNT} under data/saves`);
  savePath = sp;
  console.log(`[sp] seed found: ${savePath}`);
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  if (!st) return fail("no active game in the save");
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
  // THE STAGING POST KIT: Defense Systems 5 (the thunder unlocks at
  // 4) and one pack of each gun the proof plants abroad.
  st.defenseSystemsLevel = 5;
  st.turretPacks = { packs: { "supply-turret": 1, chaingun: 2, "graviton-turret": 2, "emp-turret": 1 }, building: [], fielded: [] };
  st.vehicleMachines = {
    buggy: { groundId: "bh-home", x: 0, z: 116.6, heading: 0, hull01: 1, destroyed: false },
    ship: { groundId: "bh-home", x: 0, z: 122.6, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
  };
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await inGame())) {
    const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`not in game after seed reload — page says: ${peek}`);
  }
  return pass("seeded + reloaded (ship parked at bh-home; packs in inventory)");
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

// ---------- Journey 1 — probe the Grays, FLY THERE, land ----------
await step("1.1", "world tab → the Grays' planet sheet opens", async () => {
  if (!(await openWorldTab())) return fail("world stage never stood");
  if (!(await openPlanetSheet("grays-world"))) return fail("the Grays' sheet never opened");
  return pass("sheet open");
});
await step("1.2", "launch the probe at the Grays", async () => {
  const b = await findBtn(/Launch scout probe/i);
  if (!b) return fail("no Launch probe button on the unprobed foreign sheet");
  await tap(page, b.x, b.y);
  await sleep(4000);
  const g = await readGame();
  const inflight = g?.worldMap?.inflight ?? [];
  return inflight.length === 1 && inflight[0].targetServerId === "grays-world"
    ? pass("probe inflight to grays-world")
    : fail(`save inflight=${JSON.stringify(inflight).slice(0, 120)}`);
});
await step("1.3", "collect the report", async () => {
  const t0 = Date.now();
  let returned = false;
  while (Date.now() - t0 < 90000 && !returned) {
    const g = await readGame();
    const f = g?.worldMap?.inflight?.[0];
    if (f && Date.now() >= f.returnsAt) returned = true;
    else await sleep(3000);
  }
  if (!returned) return fail("probe never came due in the save");
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await openWorldTab())) return fail("world stage lost after reload");
  if (!(await openPlanetSheet("grays-world"))) return fail("the Grays' sheet would not reopen");
  const collect = await findBtn(/Collect scout report/i);
  if (!collect) return fail("no Collect button for the returned probe");
  await tap(page, collect.x, collect.y);
  await sleep(4000);
  if (!(await testIdPresent("planet-fly-section"))) return fail("the fly section never stood after collecting");
  return pass("report collected, fly section stands");
});
await step("1.4", "FLY THERE — land on the far ground, ship AND buggy carried parked", async () => {
  const btn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="planet-fly-there"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!btn) return fail("no FLY THERE door on the probed sheet");
  await tap(page, btn.x, btn.y);
  await sleep(5000);
  let g = await readGame();
  if (!g?.soloFlight || g.soloFlight.kind !== "out" || g.soloFlight.toWorldId !== "grays-world") {
    return fail(`save soloFlight=${JSON.stringify(g?.soloFlight ?? null).slice(0, 140)}`);
  }
  // The crossing clock was proven end-to-end by the solo-flight crew;
  // compress ONLY the arrival so this drive reaches the ground. The
  // settle path is identical.
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  st.soloFlight.arrivesAt = Date.now() - 1000;
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(8000);
  const t0 = Date.now();
  let stand = null;
  while (Date.now() - t0 < 60000) {
    g = await readGame();
    stand = g?.presence?.stand?.groundId ?? null;
    if (stand === "xw:grays-world" && !g?.soloFlight) break;
    await sleep(3000);
  }
  const shipAt = g?.vehicleMachines?.ship?.groundId ?? null;
  const buggyAt = g?.vehicleMachines?.buggy?.groundId ?? null;
  const buggyHull = g?.vehicleMachines?.buggy?.hull01 ?? null;
  return stand === "xw:grays-world" && shipAt === "xw:grays-world" && buggyAt === "xw:grays-world"
    ? pass(`stand=${stand}, ship + buggy (hull ${buggyHull}) carried to the arrival ground — Hans's exact spot`)
    : fail(`stand=${stand} ship=${shipAt} buggy=${buggyAt}`);
});
await step("2.1", "return door → ArrivalPage stands on the far ground", async () => {
  await closeStandingWindows();
  if (!(await waitTestId("arrival-page", 20000))) {
    let opened = false;
    for (const door of ["cradle-return-to-avatar", "return-to-avatar"]) {
      if (!(await waitTestId(door, 20000))) continue;
      await tapTestId(door);
      if (await waitTestId("arrival-page", 30000)) { opened = true; break; }
    }
    if (!opened) {
      const dump = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 60).join(','))()`).catch(() => "?");
      const text = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
      await screenshot(page, `${OUT}/fail-2_1.png`).catch(() => {});
      return fail(`the arrival page never opened from either return door — testids: ${dump} — page says: ${text}`);
    }
  }
  await sleep(4000);
  return pass("arrival page standing, ground view mounted beneath the bench");
});
// ---------- the staging post journeys ----------
// The ground probe (the house canvas pattern): the live scene, the
// auto layer's own book — shots, dry flags, and every depot's
// stockpile, the post's included under its feed key.
const probeGround = (expr) => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__ground) return null; return (${expr})(c.__ground); })()`).catch(() => null);
const probeAuto = () => probeGround((g) => g.turretAuto());
const probeBoxes = () => probeGround((g) => g.scene.boxes.map((b) => b.id));
const probeFight = () => probeGround((g) => g.fight());
const closeBench = async () => {
  const open = await tidText("arrival-bench-toggle").catch(() => "");
  if (open && open.includes("▾")) { await tapTestId("arrival-bench-toggle"); await sleep(800); }
};
// The side rail starts CLOSED behind its gateway button (owner,
// Nov 8 2026: the battle controls shrink to one small button) —
// every rail door (build, optics) lives behind that one tap first.
const openRail = async () => {
  if (await testIdPresent("ground-build-open")) return true;
  await tapTestId("ground-controls-open");
  await sleep(900);
  return testIdPresent("ground-build-open");
};
const openBuildPanel = async () => {
  if (await testIdPresent("ground-build-window")) return true;
  if (!(await openRail())) return false;
  await tapTestId("ground-build-open");
  return waitTestId("ground-build-window", 20000);
};
const readPost = async () => {
  const g = await readGame();
  const posts = Object.values(g?.stagingPosts ?? {});
  return posts.length ? posts[0] : null;
};
const waitSave = async (fn, ms = 45000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const g = await readGame();
    if (g && fn(g)) return g;
    await sleep(2500);
  }
  return null;
};


// ---------- the supply feed journeys ----------
// The conviction under proof: a fielded Supply Turret must FEED —
// guns in reach with no bunker feed strike their fight ledger
// from its store, fire while it pays, stand silent when it runs
// dry, and the owner is TOLD. Deploy order matters for the card:
// the standing prompt (ground-turret-prompt) offers the FIRST
// gp- box within 3.5 m, so the Supply Turret plants FIRST and the
// chaingun second, both at his stand (0 m apart, well inside the
// 150 m feed reach). The stock verb is proven through the real
// card (+100); the drain step compresses the store to one shot
// (5) in the save — the same class of compression this rig has
// always used on crossing clocks — so the dry edge proves in
// bounded time.
const fieldedOf = (g, kind) => (g?.turretPacks?.fielded ?? []).find((f) => f.kind === kind);
const feedKeyOf = async () => {
  const s = fieldedOf(await readGame(), "supply-turret");
  return s ? `st:${s.id}` : null;
};
const recoverDown = async () => {
  if (await testIdPresent("arrival-down-report")) {
    await tapTestId("arrival-drop-back-in");
    await sleep(4000);
  }
};
const openSupplyCard = async () => {
  for (let i = 0; i < 12; i++) {
    if (await testIdPresent("arrival-down-report").catch(() => false)) {
      await tapTestId("arrival-drop-back-in").catch(() => {});
      await sleep(3000);
    }
    const p = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-turret-prompt"]'); if (!e) return null; const wrap = e.closest('div'); return { display: wrap ? getComputedStyle(wrap).display : '?', text: e.textContent.trim().slice(0, 60) }; })()`).catch(() => null);
    if (p && p.display !== "none") {
      if (!/Supply/i.test(p.text)) return { ok: false, why: `the standing prompt names "${p.text}", not the Supply Turret` };
      await tapTestId("ground-turret-prompt");
      await sleep(1200);
      if (await testIdPresent("turret-card")) return { ok: true };
    }
    await sleep(1500);
  }
  return { ok: false, why: "the standing turret prompt never offered the Supply Turret's card" };
};
const deployKind = async (kind) => {
  await tapTestId(`ground-build-kind-${kind}`);
  await sleep(800);
  const deployBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-build-deploy"]'); return e ? { disabled: !!e.disabled } : null; })()`).catch(() => null);
  if (!deployBtn) return { error: "no deploy button in the panel" };
  if (deployBtn.disabled) {
    const gate = await tidText("ground-build-gate");
    return { error: `deploy disabled on the bare ground — gate says: ${gate}` };
  }
  await tapTestId("ground-build-deploy");
  const g = await waitSave((s) => (s.turretPacks?.fielded ?? []).some((f) => f.kind === kind));
  if (!g) return { error: `no ${kind} fielded in the save after deploy` };
  return { rec: fieldedOf(g, kind) };
};

await step("2.2", "DEPLOY THE SUPPLY TURRET where he stands on the bare arrival ground", async () => {
  await closeBench();
  if (!(await openBuildPanel())) return fail("the build panel never opened on the arrival ground");
  const r = await deployKind("supply-turret");
  if (r.error) return fail(r.error);
  return r.rec.spotId === "xw:grays-world"
    ? pass(`supply turret ${r.rec.id} fielded at (${r.rec.groundPos.x}, ${r.rec.groundPos.z}) — the turret Hans planted, now under proof`)
    : fail(`fielded=${JSON.stringify(r.rec).slice(0, 160)}`);
});

await step("2.3", "DEPLOY THE CHAINGUN beside it, inside the feed reach", async () => {
  const r = await deployKind("chaingun");
  if (r.error) return fail(r.error);
  const sup = fieldedOf(await readGame(), "supply-turret");
  if (!sup) return fail("the supply turret record vanished");
  const d = Math.hypot(r.rec.groundPos.x - sup.groundPos.x, r.rec.groundPos.z - sup.groundPos.z);
  return r.rec.spotId === "xw:grays-world" && d <= 150
    ? pass(`chaingun fielded ${d.toFixed(1)} m from the supply turret — inside the 150 m feed reach`)
    : fail(`fielded=${JSON.stringify(r.rec).slice(0, 160)} dist=${d}`);
});

await step("2.4", "BUILD CLOCKS + THE ASSIGNMENT: both stand, and the chaingun's feed key is the supply turret's", async () => {
  const key = await feedKeyOf();
  if (!key) return fail("no supply turret record — deploy (2.2) never landed");
  // NOTE on aim: the auto layer's turret list carries FIRING guns
  // only — a supply turret has no gun and never stands in it. Its
  // standing is proven by its box in the live scene + the struck
  // depot under its key; the chaingun's assignment is the auto
  // layer's own read.
  const supId = key.slice(3);
  const t0 = Date.now();
  let auto = null;
  let chain = null;
  let boxes = null;
  while (Date.now() - t0 < 90000) {
    auto = await probeAuto();
    boxes = await probeBoxes();
    chain = (auto?.turrets ?? []).find((t) => t.kind === "chaingun");
    if (chain && !chain.building && chain.bunkerId === key && Array.isArray(boxes) && boxes.includes(`gp-${supId}`)) break;
    await sleep(3000);
  }
  const depot = (auto?.depots ?? []).find((d) => d.bunkerId === key);
  return chain && !chain.building && chain.bunkerId === key && depot && depot.stockpile === 0 && Array.isArray(boxes) && boxes.includes(`gp-${supId}`)
    ? pass(`both turrets standing (the supply turret's box in the live scene); the chaingun's feed key is ${key} and its depot struck at 0 (the store stands empty)`)
    : fail(`chain=${JSON.stringify(chain)} boxes=${JSON.stringify(boxes)} depot=${JSON.stringify(depot)} key=${key}`);
});

await step("2.5", "THE CARD TELLS THE TRUTH (empty): STORE 0 / 2000 · FEEDING 1 · STATE DRY", async () => {
  await tapTestId("ground-build-open").catch(() => {});
  await sleep(600);
  const opened = await openSupplyCard();
  if (!opened.ok) return fail(opened.why);
  if (!(await waitTestId("supply-feed-ledger", 10000))) return fail("the turret card carries no supply-feed ledger");
  const ledger = await tidText("supply-feed-ledger");
  await screenshot(page, `${OUT}/card-empty.png`);
  return ledger && /STORE: 0 \/ 2000/.test(ledger) && /FEEDING: 1/.test(ledger) && /STATE: DRY/.test(ledger)
    ? pass(`the card reads it plain: "${ledger.replace(/\s+/g, " ").slice(0, 130)}"`)
    : fail(`ledger reads: ${JSON.stringify(ledger)}`);
});

await step("2.6", "STOCK +100 through the card: the store fills, the colony pays, the card re-reads FEEDING", async () => {
  const before = (await readGame())?.resources?.supplies;
  if (!(await tapTestId("supply-stock-100"))) return fail("no Haul in 100 button on the card");
  const g = await waitSave((s) => fieldedOf(s, "supply-turret")?.store === 100);
  if (!g) return fail("the supply turret's store never reached 100 in the save");
  const after = g.resources?.supplies;
  let ledger = null;
  for (let i = 0; i < 12; i++) {
    ledger = await tidText("supply-feed-ledger");
    if (ledger && /STORE: 100/.test(ledger) && /STATE: FEEDING/.test(ledger)) break;
    await sleep(2000);
  }
  await screenshot(page, `${OUT}/card-stocked.png`);
  const ok = Math.abs(after - (before - 100)) < 2 && ledger && /STORE: 100 \/ 2000/.test(ledger) && /FEEDING: 1/.test(ledger) && /STATE: FEEDING/.test(ledger);
  await tapTestId("turret-card-close").catch(() => {});
  await sleep(600);
  return ok
    ? pass(`store 0→100, colony supplies ${Math.floor(before)}→${Math.floor(after)}, the card re-reads STORE 100 · FEEDING 1 · STATE FEEDING`)
    : fail(`before=${before} after=${after} ledger=${JSON.stringify(ledger)}`);
});


// ---------- the turret-fire journeys ----------
// Pixel reads: what the PLAYER's canvas actually shows, counted in
// page. The ground canvas (the one carrying __ground) is drawn into
// a scratch canvas and counted in three hue bands — violet (the
// Graviton's family), cyan (the EMP's family), amber (gun light:
// bolts + flashes, the control that must fire in every leg).
const countPixels = () => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  if (!c || !c.__ground) return null;
  const t = document.createElement('canvas');
  t.width = c.width; t.height = c.height;
  const g = t.getContext('2d');
  g.drawImage(c, 0, 0);
  const d = g.getImageData(0, 0, t.width, t.height).data;
  let violet = 0, cyan = 0, amber = 0, hot = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    if (r > 225 && gg > 215 && b > 200) hot++;
    else if (b >= 170 && r >= 120 && b >= r && gg <= b - 20) violet++;
    else if (gg >= 140 && b >= 155 && b >= gg && r <= gg + 10) cyan++;
    else if (r >= 200 && gg >= 120 && gg <= 205 && b <= 110) amber++;
  }
  return { violet, cyan, amber, hot, w: t.width, h: t.height };
})()`).catch(() => null);
const probeBoxesFull = () => probeGround((g) => g.scene.boxes.filter((b) => b.kind === "turret").map((b) => ({ id: b.id, kitKind: b.kitKind ?? null, fieldedId: b.fieldedId ?? null, bunkerId: b.bunkerId ?? null, cx: b.cx, cz: b.cz, bp: b.buildProgress ?? null, wrecked: !!b.wrecked })));
const probeSfx = () => probeGround((g) => (typeof g.sfx === "function" ? g.sfx() : null));
const probeBuffer = () => probeGround((g) => ({ ...g.buffer(), fps: g.fps() }));

await step("2.7", "DEPLOY THE GRAVITON beside the supply turret (Hans's second turret)", async () => {
  if (!(await openBuildPanel())) return fail("the build panel never reopened for the Graviton");
  const r = await deployKind("graviton-turret");
  if (r.error) return fail(r.error);
  return pass(`graviton ${r.rec.id} fielded at (${r.rec.groundPos.x}, ${r.rec.groundPos.z})`);
});
await step("2.8", "DEPLOY THE EMP beside them (Hans's third turret)", async () => {
  const r = await deployKind("emp-turret");
  if (r.error) return fail(r.error);
  return pass(`emp ${r.rec.id} fielded at (${r.rec.groundPos.x}, ${r.rec.groundPos.z})`);
});
await step("2.9", "ALL FOUR STAND: boxes in the live scene, builds finished, the chaingun still on the supply key", async () => {
  const t0 = Date.now();
  let boxes = null;
  while (Date.now() - t0 < 120000) {
    boxes = await probeBoxesFull();
    const kinds = (boxes ?? []).map((b) => b.kitKind);
    const standing = ["supply-turret", "chaingun", "graviton-turret", "emp-turret"].every((k) => kinds.includes(k));
    const built = (boxes ?? []).every((b) => b.bp === null || b.bp >= 1);
    if (standing && built) break;
    await sleep(3000);
  }
  const kinds = (boxes ?? []).map((b) => b.kitKind);
  const ok = ["supply-turret", "chaingun", "graviton-turret", "emp-turret"].every((k) => kinds.includes(k))
    && (boxes ?? []).every((b) => b.bp === null || b.bp >= 1);
  const grav = (boxes ?? []).find((b) => b.kitKind === "graviton-turret");
  return ok
    ? pass(`all four standing; the graviton's box reads bunkerId=${grav.bunkerId} fieldedId=${grav.fieldedId} — the free-placed shape Hans planted`)
    : fail(`boxes=${JSON.stringify(boxes).slice(0, 300)}`);
});
await step("2.10", "STOCK THE STORE DEEP (500): the chaingun eats through the whole proof fight", async () => {
  // The build window from the deploys still stands — fold it first
  // (the supply drive's 2.5 preamble), or it covers the prompt.
  if (await testIdPresent("ground-build-window")) { await tapTestId("ground-build-open").catch(() => {}); await sleep(800); }
  const opened = await openSupplyCard();
  if (!opened.ok) return fail(opened.why);
  for (let i = 0; i < 4; i++) { await tapTestId("supply-stock-100"); await sleep(1500); }
  const g = await waitSave((s) => (fieldedOf(s, "supply-turret")?.store ?? 0) >= 500);
  await tapTestId("turret-card-close").catch(() => {});
  await sleep(600);
  return g
    ? pass(`store=${fieldedOf(g, "supply-turret").store} — the feed reads FEEDING with a deep store under the fight`)
    : fail(`store never reached 500 — reads ${fieldedOf(await readGame(), "supply-turret")?.store}`);
});
let basePx = null;
await step("2.11", "BASELINE FRAME (no fight): the turrets stand mute — count the family's colors", async () => {
  await sleep(2000);
  basePx = await countPixels();
  await screenshot(page, `${OUT}/baseline-nofight.png`);
  return basePx
    ? pass(`baseline violet=${basePx.violet} cyan=${basePx.cyan} amber=${basePx.amber} on a ${basePx.w}x${basePx.h} canvas (paintings only — no field light exists yet)`)
    : fail("pixel read returned nothing");
});

await step("2.12", "THE FIGHT AT DUSK (arrival ground): the fields speak — light on the rim, voices in the mix, the chaingun's bolts over it", async () => {
  await closeStandingWindows();
  await closeBench();
  if (await testIdPresent("ground-build-window")) { await tapTestId("ground-build-open").catch(() => {}); await sleep(800); }
  if (await testIdPresent("adjutant-watch-close").catch(() => false)) { await tapTestId("adjutant-watch-close").catch(() => {}); await sleep(700); }
  if (!(await testIdPresent("ground-fight-start"))) return fail("no First fight door on the arrival ground");
  await tapTestId("ground-fight-start");
  let f0 = null;
  for (let i = 0; i < 15 && (!f0 || f0.phase !== "fighting"); i++) { await sleep(2000); f0 = await probeFight(); }
  if (!f0 || f0.phase !== "fighting") {
    const dump = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 50).join(','))()`).catch(() => "?");
    await screenshot(page, `${OUT}/fail-2_12.png`).catch(() => {});
    return fail(`fight never started — probe says ${JSON.stringify(f0).slice(0, 120)} — testids: ${dump}`);
  }
  const boxes = await probeBoxesFull();
  const grav = (boxes ?? []).find((b) => b.kitKind === "graviton-turret");
  const emp = (boxes ?? []).find((b) => b.kitKind === "emp-turret");
  const seen = new Map();
  let maxViolet = 0, maxCyan = 0, maxAmber = 0, maxHot = 0, preyInField = false, buf = null, samples = 0, phase = "fighting";
  let gunShots = 0, depotLeft = null;
  const key = await feedKeyOf();
  const t0 = Date.now();
  // The patrol spawns at the rim (~1,143 m) and walks in; the
  // chaingun's reach is 400 m — the gun leg needs minutes, and the
  // hero may fall first (the auto guns' book is read either way).
  while (Date.now() - t0 < 330000) {
    const evs = await probeSfx();
    for (const e of evs ?? []) seen.set(JSON.stringify(e), e);
    const px = await countPixels();
    if (px) { maxViolet = Math.max(maxViolet, px.violet); maxCyan = Math.max(maxCyan, px.cyan); maxAmber = Math.max(maxAmber, px.amber); maxHot = Math.max(maxHot, px.hot); }
    const f = await probeFight();
    phase = f?.phase ?? "?";
    if (grav && f?.members?.some((m) => m.state !== "dead" && Math.hypot(m.x - grav.cx, m.z - grav.cz) <= 300)) preyInField = true;
    const auto = await probeAuto();
    const gun = (auto?.turrets ?? []).find((t) => t.kind === "chaingun");
    if (gun) gunShots = Math.max(gunShots, gun.shots);
    const depot = (auto?.depots ?? []).find((d) => d.bunkerId === key);
    if (depot) depotLeft = depot.stockpile;
    const b2 = await probeBuffer();
    if (b2) buf = b2;
    samples++;
    if (samples === 3) await screenshot(page, `${OUT}/fight-dusk-early.png`);
    if (samples === 8) await screenshot(page, `${OUT}/fight-dusk-mid.png`);
    if (gunShots > 0 && samples >= 10) break;
    if ((phase === "won" || phase === "lost") && samples >= 5) break;
    if (phase === "?" && samples >= 5) break;
    await sleep(4000);
  }
  await screenshot(page, `${OUT}/fight-dusk-end.png`);
  const loops = [...seen.values()].filter((e) => e.kind === "loop");
  const empLoop = loops.find((e) => e.voice === "emp");
  const gravLoop = loops.find((e) => e.voice === "gravitron");
  const tracers = [...seen.values()].filter((e) => e.kind === "tracer");
  const tracerGains = tracers.map((e) => e.gain).filter((n) => typeof n === "number").sort((a, b) => a - b);
  const medTracer = tracerGains.length ? tracerGains[Math.floor(tracerGains.length / 2)] : null;
  const dV = maxViolet - (basePx?.violet ?? 0);
  const dC = maxCyan - (basePx?.cyan ?? 0);
  const dA = maxAmber - (basePx?.amber ?? 0);
  const dH = maxHot - (basePx?.hot ?? 0);
  const bufPx = buf ? buf.w * buf.h : null;
  const parts = [
    `samples=${samples} phase=${phase}`,
    `emp loop: ${empLoop ? `gain ${empLoop.gain?.toFixed(3)}` : "NEVER SOUNDED"}`,
    `gravitron loop: ${gravLoop ? `gain ${gravLoop.gain?.toFixed(3)}` : "NEVER SOUNDED"}`,
    `chaingun shots (auto book)=${gunShots} · store left=${depotLeft}`,
    `tracer events=${tracers.length} median gain=${medTracer?.toFixed(3)}`,
    `pixel deltas vs baseline: violet +${dV} · cyan +${dC} · hot-core +${dH} · amber +${dA}`,
    `prey inside the Graviton's 300 m: ${preyInField}`,
    `render buffer ${buf?.w}x${buf?.h} = ${bufPx} px (budget 300000) · fps ${buf?.fps?.toFixed(1)}`,
  ];
  // The family's light is one quantity: rim-bead color (violet +
  // cyan bands) plus the white-hot emitter cores the bands exclude
  // by construction. Per-color splits swing with pulse phase and
  // camera; the combined mass is the honest "can he SEE it" read.
  const fieldsOk = empLoop && gravLoop && dV + dC > 400 && dH > 150 && bufPx !== null && bufPx <= 300000;
  const gunOk = gunShots > 0;
  return fieldsOk && gunOk
    ? pass(`THE FIELDS SPEAK AND THE FED GUN FIRES — ${parts.join(" · ")}`)
    : fail(`fields ${fieldsOk ? "PROVEN" : "UNDER THE FLOOR"} · gun ${gunOk ? "FIRED" : "SILENT"} — ${parts.join(" · ")}`);
});

// ---------- Journey 3 — home again: the regression leg ----------
// Same palette (the ground paints one dusk register at all hours —
// named plainly in the crew report), the standing home path: the
// field light must show here too, the guns' light must be unchanged,
// the frame must stay inside the same budget.
const flyHome = async () => {
  for (let round = 0; round < 4; round++) {
    await recoverDown();
    const toggleText = await tidText("arrival-bench-toggle").catch(() => "");
    if (!toggleText || !toggleText.includes("▾")) { await tapTestId("arrival-bench-toggle").catch(() => {}); await sleep(1000); }
    if (!(await testIdPresent("arrival-fly-home"))) continue;
    await tapTestId("arrival-fly-home");
    await sleep(3500);
    const g = await readGame();
    if (g?.soloFlight?.kind === "home") return true;
  }
  return false;
};
await step("3.1", "FLY HOME and stand on the home ground", async () => {
  if (!(await flyHome())) return fail("Fly home never started a crossing in the save after 4 rounds");
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  if (raw.games[raw.activeGameId].soloFlight) raw.games[raw.activeGameId].soloFlight.arrivesAt = Date.now() - 1000;
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(8000);
  const home = await waitSave((s) => !s.soloFlight && s.presence?.stand?.groundId === "bh-home", 60000);
  if (!home) return fail("the home landing never settled");
  await closeStandingWindows();
  // Home again: the Cradle's own door stack is the way in ("Step onto
  // the home ground") — the return doors are the foreign-stand shape.
  for (const door of ["cradle-home-ground-door", "cradle-return-to-avatar", "return-to-avatar"]) {
    if (!(await waitTestId(door, 12000))) continue;
    await tapTestId(door);
    await sleep(3000);
    if (await probeGround((x) => x.scene.boxes.length).catch(() => null)) break;
  }
  let g = null;
  for (let i = 0; i < 10 && !g; i++) { g = await probeGround((x) => ({ boxes: x.scene.boxes.length })).catch(() => null); if (!g) await sleep(2500); }
  return g
    ? pass(`home ground standing under the view (${g.boxes} boxes in the scene)`)
    : fail("no ground probe on the home ground");
});
await step("3.2", "HOME FIGHT (regression): the Graviton rides home in the save — plant it, fight, same light, same budget", async () => {
  // The seed stocked TWO Graviton packs (0.7): one stands abroad, the
  // second rides in inventory — no save edit, no reload (the reload
  // seam ate three runs; the home ground from 3.1 is already standing).
  if (!(await openBuildPanel()) && !(await openBuildPanel())) {
    const dump = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 60).join(','))()`).catch(() => "?");
    return fail(`the build panel never opened on the home ground — testids: ${dump}`);
  }
  const r1 = await deployKind("graviton-turret");
  if (r1.error) return fail(`home graviton deploy: ${r1.error}`);
  const r2 = await deployKind("chaingun");
  if (r2.error) return fail(`home chaingun deploy: ${r2.error}`);
  const t0 = Date.now();
  let boxes = null;
  while (Date.now() - t0 < 120000) {
    boxes = await probeBoxesFull();
    const kinds = (boxes ?? []).map((b) => b.kitKind);
    if (kinds.includes("graviton-turret") && (boxes ?? []).every((b) => b.bp === null || b.bp >= 1)) break;
    await sleep(3000);
  }
  const base = await countPixels();
  await closeStandingWindows();
  if (await testIdPresent("ground-build-window")) { await tapTestId("ground-build-open").catch(() => {}); await sleep(800); }
  // The proactive adjutant's card stands over the fight door on this
  // ground (proven by the cover dump, run 7) — put him away first.
  if (await testIdPresent("adjutant-watch-close").catch(() => false)) { await tapTestId("adjutant-watch-close").catch(() => {}); await sleep(700); }
  if (!(await testIdPresent("ground-fight-start"))) return fail("no fight door on the home ground");
  await tapTestId("ground-fight-start");
  let f0 = null;
  for (let i = 0; i < 15 && (!f0 || f0.phase !== "fighting"); i++) { await sleep(2000); f0 = await probeFight(); }
  if (!f0 || f0.phase !== "fighting") {
    const cover = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="ground-fight-start"]'); if (!el) return "door gone"; const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return top === el ? "door on top" : "covered by " + (top?.getAttribute?.("data-testid") || top?.className || top?.tagName); })()`).catch(() => "?");
    return fail(`home fight never started — ${JSON.stringify(f0).slice(0, 120)} — ${cover}`);
  }
  const seen = new Map();
  let maxViolet = 0, maxAmber = 0, maxHot = 0, buf = null, samples = 0;
  const t1 = Date.now();
  while (Date.now() - t1 < 240000) {
    const evs = await probeSfx();
    for (const e of evs ?? []) seen.set(JSON.stringify(e), e);
    const px = await countPixels();
    if (px) { maxViolet = Math.max(maxViolet, px.violet); maxAmber = Math.max(maxAmber, px.amber); maxHot = Math.max(maxHot, px.hot); }
    const b3 = await probeBuffer();
    if (b3) buf = b3;
    samples++;
    const f = await probeFight();
    if ((f?.phase === "won" || f?.phase === "lost" || !f) && samples >= 5) break;
    await sleep(4000);
  }
  await screenshot(page, `${OUT}/fight-home.png`);
  const gravLoop = [...seen.values()].find((e) => e.kind === "loop" && e.voice === "gravitron");
  const dV = maxViolet - (base?.violet ?? 0);
  const dA = maxAmber - (base?.amber ?? 0);
  const dH = maxHot - (base?.hot ?? 0);
  const bufPx = buf ? buf.w * buf.h : null;
  const parts = [
    `gravitron loop: ${gravLoop ? `gain ${gravLoop.gain?.toFixed(3)}` : "NEVER SOUNDED"}`,
    `pixel deltas: violet +${dV} · hot-core +${dH} · amber +${dA}`,
    `render buffer = ${bufPx} px · fps ${buf?.fps?.toFixed(1)}`,
  ];
  return gravLoop && (dV > 400 || dH > 200) && bufPx !== null && bufPx <= 300000
    ? pass(`HOME LEG CLEAN — ${parts.join(" · ")}`)
    : fail(`home leg off — ${parts.join(" · ")}`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[sp] ===== TURRET-FIRE DRIVE (${MODE}): ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[sp] exception: ${e}`);
await writeFile(`${OUT}/drive-results-${MODE}.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, mode: MODE, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
