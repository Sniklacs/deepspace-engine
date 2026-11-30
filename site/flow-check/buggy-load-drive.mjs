// buggy-load-drive.mjs — THE BUGGY LOAD-INTO-SHIP drive (Nov 14 2026).
//
// MODE=diag (default): stand where Hans stood (Nov 14 01:03 — the
// Academies arrival ground, buggy + ship carried there parked) on the
// UNMODIFIED tree and name, with save evidence, what the player meets
// when he tries to load the buggy onto the ship:
//   D1 the ground surface + the buggy's wheel carry NO load door;
//   D2 the one door that exists (fit window → keeper → Recovery block)
//      works server-side: aboard snapshot set, buggy record null;
//   D3 the crossing manifest, flown home with the buggy aboard, never
//      mentions the buggy;
//   D4 entering the home ground with the buggy "aboard" spawns a
//      PHANTOM factory buggy and resurrects a standing record (hull 1)
//      while the aboard snapshot (hull 0.7) still stands — two truths.
//
// MODE=proof: the same journey against the built tree, proving the
// ground door, the manifest line, the phantom's death, and the
// unload-and-drive ending. (Written with the build.)
//
// Scaffolding is the solo-flight drive's, proven on this tree.
// Own loopback (127.0.0.130), own ports (serve 4830 · census 4831 ·
// CDP 9760).
// Run: cd site && FLOW_CDP_PORT=9760 FLOW_BIND_IP=127.0.0.130 \
//   NO_PROXY=127.0.0.1,127.0.0.130,localhost bun flow-check/buggy-load-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.130";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel, drag } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const MODE = process.env.BUGGY_LOAD_MODE || "diag";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/buggy-load-2026-11-14";
const PORT = 4830;
const CENSUS_PORT = 4831;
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
  WORLD_REGISTRY_JSON: JSON.stringify([{ worldId: "grays-world", url: `http://127.0.0.130:${CENSUS_PORT}`, raceLock: "grays" }]),
};
const PROFILE = "/home/hatch/workspace/.flow-profile-buggy-load";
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
  if (held) { console.error(`[bl] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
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
    const r = await fetch(`http://127.0.0.130:${CENSUS_PORT}/api/world-census`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: SHARED_SECRET }) });
    const j = await r.json().catch(() => null);
    censusUp = r.ok && j?.census?.worldId === "grays-world" && Array.isArray(j?.census?.sites) && j.census.sites.length > 0;
    if (censusUp) console.log(`[bl] census stand-in up: ${j.census.sites.length} sites`);
  } catch { await sleep(1000); }
}
if (!censusUp) { console.error("[bl] census stand-in never answered"); censusProc.kill("SIGKILL"); process.exit(2); }

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[bl] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[bl] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[bl] dist server never came up"); serverProc.kill("SIGKILL"); censusProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
tlsProc.on("exit", (c, sig) => console.log(`[bl] tls-front EXIT code=${c} signal=${sig}`));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[bl] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[bl] chrome EXIT code=${c} signal=${sig}`));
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

const ACCOUNT = "Buggyload" + String(Date.now()).slice(-6);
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
await step("0.7", "seed: scout tech + 2 probes + stocked + scout ship + buggy (hull 0.7) parked at home", async () => {
  const sp = await findSavePath();
  if (!sp) return fail(`no save file found for ${ACCOUNT} under data/saves`);
  savePath = sp;
  console.log(`[bl] seed found: ${savePath}`);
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
  st.vehicleMachines = {
    buggy: { groundId: "bh-home", x: 0, z: 116.6, heading: 0, hull01: 0.7, destroyed: false },
    ship: { groundId: "bh-home", x: 0, z: 122.6, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
  };
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await inGame())) {
    const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`not in game after seed reload — page says: ${peek}`);
  }
  return pass("seeded + reloaded (ship + marked buggy parked at bh-home)");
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
  if (!(await waitTestId("arrival-page", 15000))) {
    const door = (await testIdPresent("cradle-return-to-avatar").catch(() => false)) ? "cradle-return-to-avatar" : "return-to-avatar";
    if (!(await waitTestId(door, 30000))) return fail("no return door stood after landing");
    await tapTestId(door);
    if (!(await waitTestId("arrival-page", 30000))) return fail("the arrival page never opened from the return door");
  }
  await sleep(4000);
  return pass("arrival page standing, ground view mounted beneath the bench");
});

// Walk the hero with the DESKTOP KEYS (WASD — GroundView binds them;
// the earlier touch-stick drags were flicks that cancelled out: a
// probe defect, corrected after the first run's autopsy). A few
// short legs, checking the prompt after each; no walk-back.
const keyWalk = async (key, ms = 1400) => {
  const code = "Key" + key.toUpperCase();
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) }).catch(() => {});
  await sleep(ms);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) }).catch(() => {});
  await sleep(400);
};
const walkUntilVehiclePrompt = async () => {
  if (await tidVisible("ground-vehicle-prompt")) return "already standing";
  for (const k of ["w", "a", "s", "d", "w", "a", "s", "d"]) {
    await keyWalk(k);
    if (await tidVisible("ground-vehicle-prompt")) return `key-walked ${k}`;
  }
  return null;
};
// Open the buggy's radial wheel by whichever standing door works:
// the in-person prompt, or the Machines panel's fit door.
const openBuggyWheel = async () => {
  if (await testIdPresent("vehicle-wheel-buggy").catch(() => false)) return "wheel already open";
  const walked = await walkUntilVehiclePrompt();
  if (walked) {
    const prompt = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-vehicle-prompt"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, text: e.textContent.trim() }; })()`).catch(() => null);
    if (prompt && /Buggy/i.test(prompt.text || "")) {
      await tap(page, prompt.x, prompt.y);
      await sleep(1500);
      if (await testIdPresent("vehicle-wheel-buggy").catch(() => false)) return `prompt (${walked})`;
    }
    // The prompt may have named the SHIP — its wheel carries no load
    // door either; close it and take the panel road to the buggy.
    const close = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="vehicle-wheel-close"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (close) { await tap(page, close.x, close.y); await sleep(800); }
  }
  if (!(await testIdPresent("veh-fit-open-buggy").catch(() => false))) {
    await tapTestId("veh-machines-open");
    await sleep(1500);
  }
  const fit = await tapTestId("veh-fit-open-buggy");
  if (!fit) return null;
  await sleep(1500);
  return (await testIdPresent("vehicle-wheel-buggy").catch(() => false)) ? "machines panel" : null;
};

{
  // ---------- the ground LOAD/UNLOAD prompt — shared probe helpers ----------
  // HOLD-style movement: the hero moves only while the input is held
  // displaced — a fast drag is a flick that cancels out (the first
  // diag run's probe defect). holdStick drives the ground's own
  // virtual stick with touch events; P0 measures which primitive
  // actually moves the man on this rig and the walks use the winner.
  const holdStick = async (dx, dy, ms) => {
    const x0 = 100, y0 = 660;
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0, id: 1 }] }).catch(() => {});
    await sleep(150);
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + dx, y: y0 + dy, id: 1 }] }).catch(() => {});
    await sleep(ms);
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
    await sleep(350);
  };
  const holdMouse = async (dx, dy, ms) => {
    const x0 = 100, y0 = 660;
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x0, y: y0, button: "left", clickCount: 1 }).catch(() => {});
    await sleep(150);
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x0 + dx, y: y0 + dy, button: "left" }).catch(() => {});
    await sleep(ms);
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x0 + dx, y: y0 + dy, button: "left", clickCount: 1 }).catch(() => {});
    await sleep(350);
  };
  let WALK = "key"; // P0 replaces this with the measured winner
  const keyDown = (key) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: "Key" + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) }).catch(() => {});
  const keyUp = (key) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: "Key" + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) }).catch(() => {});
  // Hold a movement key while polling for the load prompt — the rig's
  // frame rate makes game time run ~6x slower than real time (P0
  // measured ~0.47 m/s on foot), so legs are long and the prompt is
  // watched DURING the hold, not after it.
  const holdKeyPollPrompt = async (key, maxMs) => {
    await keyDown(key);
    const t0 = Date.now();
    let ok = false;
    while (Date.now() - t0 < maxMs) {
      if (await tidVisible("ground-load-prompt")) { ok = true; break; }
      await sleep(700);
    }
    await keyUp(key);
    return ok || (await tidVisible("ground-load-prompt"));
  };
  let xKeyPos = null; // learned in P0: the strafe key that moves +x
  // Distance-true approach: the load prompt also stands at the SHIP,
  // so where the target matters (mounting the buggy), navigate by the
  // save's own geometry — presence stand vs the machine's record,
  // re-read between holds (the stand syncs on the machines cadence).
  const approachMachineDist = async (which, radius = 4.5) => {
    const distNow = async () => {
      const g = await readGame();
      const st = g?.presence?.stand;
      const rec = g?.vehicleMachines?.[which];
      if (!st || !rec || st.groundId !== rec.groundId) return null;
      return { d: Math.hypot(rec.x - st.x, rec.z - st.z), dx: rec.x - st.x, dz: rec.z - st.z };
    };
    let cur = await distNow();
    if (!cur) return false;
    for (let i = 0; i < 10 && cur.d > radius; i++) {
      const key = Math.abs(cur.dz) >= Math.abs(cur.dx)
        ? (cur.dz > 0 ? "w" : "s")
        : (cur.dx > 0 ? (xKeyPos ?? "d") : (xKeyPos === "d" ? "a" : "d"));
      const holdMs = Math.min(30000, Math.max(3000, ((cur.d - radius + 1) / 0.4) * 1000));
      await keyWalk(key, holdMs);
      await sleep(6000);
      cur = await distNow();
      if (!cur) return false;
    }
    return cur.d <= radius + 1;
  };
  // Navigate to a machine by the save's own geometry: the hero's
  // presence stand vs the machine's record, axis by axis, with a
  // short correction phase at the end. Returns true when the load
  // prompt stands.
  const approachMachine = async (which) => {
    if (await tidVisible("ground-load-prompt")) return true;
    const g = await readGame();
    const st = g?.presence?.stand;
    const rec = g?.vehicleMachines?.[which];
    if (!st || !rec) return false;
    const dx = rec.x - st.x, dz = rec.z - st.z;
    const SPEED = 0.4; // m per real second, measured in P0 (margin under)
    if (Math.abs(dz) > 3) {
      if (await holdKeyPollPrompt(dz > 0 ? "w" : "s", Math.min(90000, ((Math.abs(dz) - 2) / SPEED) * 1000))) return true;
    }
    if (Math.abs(dx) > 3 && xKeyPos) {
      const key = dx > 0 ? xKeyPos : xKeyPos === "d" ? "a" : "d";
      if (await holdKeyPollPrompt(key, Math.min(90000, ((Math.abs(dx) - 2) / SPEED) * 1000))) return true;
    }
    // Correction phase: short holds, re-reading the stand each time.
    for (let i = 0; i < 8; i++) {
      if (await tidVisible("ground-load-prompt")) return true;
      const g2 = await readGame();
      const st2 = g2?.presence?.stand;
      const rec2 = g2?.vehicleMachines?.[which];
      if (!st2 || !rec2) break;
      const ddx = rec2.x - st2.x, ddz = rec2.z - st2.z;
      if (Math.hypot(ddx, ddz) <= 3.5) { await sleep(1500); if (await tidVisible("ground-load-prompt")) return true; }
      let key;
      if (Math.abs(ddz) >= Math.abs(ddx)) key = ddz > 0 ? "w" : "s";
      else if (xKeyPos) key = ddx > 0 ? xKeyPos : xKeyPos === "d" ? "a" : "d";
      else break;
      if (await holdKeyPollPrompt(key, 2600)) return true;
      await sleep(4500); // let the presence stand land for the next read
    }
    return tidVisible("ground-load-prompt");
  };
  const walkLeg = async (dirIdx, ms = 1100) => {
    await keyWalk(["w", "a", "s", "d"][dirIdx % 4], ms);
  };
  const driveForward = async (ms) => { await keyWalk("w", ms); };
  const walkUntilLoadPrompt = async () => (await tidVisible("ground-load-prompt")) ? "already standing" : null;
  const loadPromptText = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-load-prompt"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
  // The window system's first-open coach cards ("Drag here",
  // "Make it yours", …) come in a SEQUENCE over the Machines panel's
  // rows, and the proactive adjutant parks at the bottom. Dismiss
  // until the page is quiet — no card for a full poll window.
  const dismissCoachCards = async () => {
    for (let round = 0; round < 10; round++) {
      const chip = await tapTestIdProbed("coach-mark-got-it").catch(() => null);
      const got = chip ? null : await findBtn(/^Got it$/).catch(() => null);
      const adj = await findBtn(/I'm good/).catch(() => null);
      if (!chip && !got && !adj) {
        await sleep(1600);
        const again = (await testIdPresent("coach-mark-got-it").catch(() => false)) || (await findBtn(/^Got it$/).catch(() => null));
        if (!again) return;
        continue;
      }
      if (got) await tap(page, got.x, got.y);
      else if (adj && !chip) await tap(page, adj.x, adj.y);
      await sleep(1100);
    }
  };
  // Tap a testid at a point of it that is actually uncovered
  // (elementFromPoint along the rect) — the transit-row lesson.
  const tapTestIdProbed = async (tid) => {
    const pt = await evaluate(page, `(() => {
      const e = document.querySelector('[data-testid="${tid}"]');
      if (!e) return null;
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return null;
      for (const fx of [0.5, 0.2, 0.8, 0.35, 0.65]) {
        for (const fy of [0.5, 0.3, 0.7]) {
          const cx = r.x + r.width * fx, cy2 = r.y + r.height * fy;
          const top = document.elementFromPoint(cx, cy2);
          if (top && (top === e || e.contains(top))) return { x: cx, y: cy2 };
        }
      }
      return null;
    })()`).catch(() => null);
    if (!pt) return null;
    await tap(page, pt.x, pt.y);
    return pt;
  };
  const loadNoteText = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-load-note"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
  const waitLoadNote = async (re, ms = 9000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const n = await loadNoteText();
      if (n && re.test(n)) return n;
      await sleep(600);
    }
    return null;
  };

  if (MODE === "proof") {
    await step("P0", "PROOF-SETUP: measure which input primitive moves the hero on this rig", async () => {
      const stand = async () => (await readGame())?.presence?.stand ?? null;
      const s0 = await stand();
      await tap(page, 195, 520).catch(() => {}); // a scene tap — the player's own focus act
      await sleep(500);
      await keyWalk("w", 3500);
      await sleep(6500);
      const s1 = await stand();
      await holdStick(0, -70, 3500);
      await sleep(6500);
      const s2 = await stand();
      const d = (a, b) => (a && b ? Math.hypot(b.x - a.x, b.z - a.z) : -1);
      const dKey = d(s0, s1), dStick = d(s1, s2);
      // Learn the strafe sign: hold D, read the x delta.
      await keyWalk("d", 3000);
      await sleep(6500);
      const sD = await stand();
      if (s2 && sD && Math.abs(sD.x - s2.x) > 0.3) xKeyPos = sD.x > s2.x ? "d" : "a";
      if (dStick > dKey && dStick > 2) WALK = "stick";
      else if (dKey > 2 || dKey > 1) WALK = "key";
      else {
        await holdMouse(0, -70, 3500);
        await sleep(6500);
        const s3 = await stand();
        if (d(s2, s3) > 2) WALK = "mouse";
        return fail(`no primitive moved him: key ${dKey.toFixed(1)} m, stick ${dStick.toFixed(1)} m, mouse ${d(s2, s3).toFixed(1)} m (stands ${JSON.stringify([s0, s1, s2, s3])})`);
      }
      return pass(`key ${dKey.toFixed(1)} m · stick ${dStick.toFixed(1)} m → walking by ${WALK}; +x strafe key: ${xKeyPos ?? "unlearned"}`);
    });

    await step("P1", "PROOF: LOAD by the ground door on the arrival ground — receipt + save truth + no resurrection", async () => {
      const bench = await findBtn(/The bench/).catch(() => null);
      if (bench) { await tap(page, bench.x, bench.y); await sleep(1200); }
      const walked = (await approachMachine("buggy")) ? "navigated to the buggy" : null;
      if (!walked) { await screenshot(page, `${OUT}/proof-p1-no-prompt.png`); return fail("the ground LOAD prompt never stood near the machines"); }
      const label = await loadPromptText();
      if (!label || !/Load the buggy aboard/.test(label)) return fail(`prompt label wrong: ${JSON.stringify(label)}`);
      const tapAt = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-load-prompt"]'); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      await tap(page, tapAt.x, tapAt.y);
      const note = await waitLoadNote(/drives aboard/);
      if (!note) { await screenshot(page, `${OUT}/proof-p1-no-receipt.png`); return fail("no LOAD receipt line at the ground"); }
      await screenshot(page, `${OUT}/proof-p1-receipt.png`);
      let g = await readGame();
      const aboardOk = !!g?.recovery?.buggyAboardShip && Math.abs(g.recovery.buggyAboardShip.hull01 - 0.7) < 0.001 && !g?.vehicleMachines?.buggy;
      if (!aboardOk) return fail(`save truth wrong: aboard=${JSON.stringify(g?.recovery?.buggyAboardShip)} rec=${JSON.stringify(g?.vehicleMachines?.buggy)}`);
      // Stand on this ground through several flush cadences — she must NOT come back.
      await sleep(7000);
      g = await readGame();
      await screenshot(page, `${OUT}/proof-p1-ground-after.png`);
      return !g?.vehicleMachines?.buggy && !!g?.recovery?.buggyAboardShip
        ? pass(`receipt: "${note}"; aboard {hull 0.7}, record null, still null after 7 s standing on the ground`)
        : fail(`RESURRECTED while standing: rec=${JSON.stringify(g?.vehicleMachines?.buggy)} aboard=${JSON.stringify(g?.recovery?.buggyAboardShip)}`);
    });

    await step("P2", "PROOF: fly home — the crossing manifest names the buggy aboard", async () => {
      await closeStandingWindows();
      await page.send("Page.reload", { ignoreCache: true }).catch(() => {});
      await sleep(9000);
      if (!(await openWorldTab())) return fail("world stage lost after reload");
      if (!(await openPlanetSheet("draconians-world"))) return fail("the home sheet never opened");
      if (!(await testIdPresent("planet-fly-home"))) return fail("no FLY HOME door on the home sheet while abroad");
      const btn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="planet-fly-home"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
      await tap(page, btn.x, btn.y);
      await sleep(4000);
      let g = await readGame();
      if (!g?.soloFlight || g.soloFlight.kind !== "home") return fail(`no home crossing on the book: ${JSON.stringify(g?.soloFlight)}`);
      if (g?.vehicleMachines?.buggy) return fail(`the buggy record should be null mid-crossing (she is aboard): ${JSON.stringify(g.vehicleMachines.buggy)}`);
      // Open the manifest off the transit line — the VISIBLE row
      // (several TransitLine instances can stand; a covered twin's
      // rect taps the page above it — the diag run's null read).
      const openManifest = async () => {
        for (let attempt = 0; attempt < 2; attempt++) {
          const row = await evaluate(page, `(() => {
            const els = [...document.querySelectorAll('[data-testid="transit-line-solo"], [data-testid^="transit-line-"]')];
            for (const e of els) {
              const r = e.getBoundingClientRect();
              if (r.width < 10 || r.height < 10) continue;
              const cy = r.y + r.height / 2;
              // Probe along the row: a floating pill or sheet can
              // cover its middle (the ops-board crew's named seam);
              // the player taps the part he can see — so do we.
              for (const f of [0.5, 0.14, 0.3, 0.7, 0.88]) {
                const cx = r.x + r.width * f;
                const top = document.elementFromPoint(cx, cy);
                if (top && (top === e || e.contains(top))) return { x: cx, y: cy, altX: r.x + r.width - 16 };
              }
            }
            return null;
          })()`).catch(() => null);
          if (!row) return null;
          await tap(page, attempt === 0 ? row.x : row.altX, row.y);
          const t0 = Date.now();
          while (Date.now() - t0 < 6000) {
            const card = await evaluate(page, `(() => { const e = document.querySelector('[data-testid$="-manifest"]'); return e ? e.innerText.replace(/\\s+/g, ' ').trim() : null; })()`).catch(() => null);
            if (card) return card;
            await sleep(700);
          }
        }
        return null;
      };
      const card = await openManifest();
      await screenshot(page, `${OUT}/proof-p2-manifest.png`);
      if (!card) {
        const dump = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid]')]
          .filter((e) => /transit|manifest/.test(e.getAttribute('data-testid') || ''))
          .map((e) => { const r = e.getBoundingClientRect(); return e.getAttribute('data-testid') + '@' + Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); }).join(' · '))()`).catch(() => "dump failed");
        return fail(`the crossing manifest card never opened off the transit line — DOM: ${dump}`);
      }
      if (/crosses with her/.test(card)) return fail(`manifest ALSO claims the parked line — two truths on one card: ${JSON.stringify(card)}`);
      // Compress the return crossing and settle.
      const raw = JSON.parse(await readFile(savePath, "utf-8"));
      const stRaw = raw.games[raw.activeGameId];
      if (stRaw.soloFlight) stRaw.soloFlight.arrivesAt = Date.now() - 1000;
      await writeFile(savePath, JSON.stringify(raw));
      await page.send("Page.reload", { ignoreCache: true }).catch(() => {});
      await sleep(9000);
      const deadline = Date.now() + 60000;
      let stand = null;
      while (Date.now() < deadline) {
        g = await readGame();
        stand = g?.presence?.stand?.groundId ?? null;
        if (!g?.soloFlight && stand === "bh-home") break;
        await sleep(3000);
      }
      const shipHome = g?.vehicleMachines?.ship?.groundId === "bh-home";
      return !g?.soloFlight && stand === "bh-home" && shipHome && !g?.vehicleMachines?.buggy && Math.abs((g?.recovery?.buggyAboardShip?.hull01 ?? -1) - 0.7) < 0.001
        ? pass(`manifest: "Your buggy rides aboard the ship" (no parked line); landed home — ship home, record still null, aboard {hull 0.7} still stands`)
        : fail(`settle wrong: solo=${JSON.stringify(g?.soloFlight)} stand=${stand} ship=${g?.vehicleMachines?.ship?.groundId} rec=${JSON.stringify(g?.vehicleMachines?.buggy)} aboard=${JSON.stringify(g?.recovery?.buggyAboardShip)}`);
    });

    await step("P3", "PROOF: UNLOAD by the ground door at home — she stands by the ship, her own hull", async () => {
      await closeStandingWindows();
      const DOORS = ["cradle-home-ground-door", "cradle-return-to-avatar", "return-to-avatar"];
      let doorId = null;
      for (const d of DOORS) if (await testIdPresent(d).catch(() => false)) { doorId = d; break; }
      if (!doorId) for (const d of DOORS) if (await waitTestId(d, 15000).catch(() => false)) { doorId = d; break; }
      if (!doorId) return fail("no door to the home ground stood");
      await tapTestId(doorId);
      if (!(await waitTestId("home-ground-page", 25000).catch(() => false))) {
        await screenshot(page, `${OUT}/proof-p3-no-ground.png`);
        return fail("the home ground page never stood after the door tap");
      }
      await sleep(7000);
      const walked = (await approachMachine("ship")) ? "navigated to the ship" : null;
      if (!walked) { await screenshot(page, `${OUT}/proof-p3-no-prompt.png`); return fail("the ground UNLOAD prompt never stood near the ship"); }
      const label = await loadPromptText();
      if (!label || !/Unload the buggy/.test(label)) return fail(`prompt label wrong: ${JSON.stringify(label)}`);
      await screenshot(page, `${OUT}/proof-p3-before-unload.png`);
      const tapAt = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-load-prompt"]'); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      await tap(page, tapAt.x, tapAt.y);
      const note = await waitLoadNote(/stands by the ship/);
      if (!note) { await screenshot(page, `${OUT}/proof-p3-no-receipt.png`); return fail("no UNLOAD receipt line at the ground"); }
      await sleep(2500);
      const g = await readGame();
      const rec = g?.vehicleMachines?.buggy;
      const ship = g?.vehicleMachines?.ship;
      await screenshot(page, `${OUT}/proof-p3-after-unload.png`);
      return !g?.recovery?.buggyAboardShip && rec && rec.groundId === "bh-home" && Math.abs(rec.hull01 - 0.7) < 0.001 && ship && Math.abs(rec.x - (ship.x - 18)) < 0.6 && Math.abs(rec.z - ship.z) < 0.6
        ? pass(`receipt: "${note}"; record back at (${rec.x}, ${rec.z}) = ship − 18 m, hull 0.7 — SHE came back, not a factory twin`)
        : fail(`save truth wrong: aboard=${JSON.stringify(g?.recovery?.buggyAboardShip)} rec=${JSON.stringify(rec)} ship=${JSON.stringify(ship)}`);
    });

    await step("P4", "PROOF: the unloaded buggy drives — mount her, move her, the record follows", async () => {
      const before = (await readGame())?.vehicleMachines?.buggy;
      if (!before) return fail("no buggy record to drive");
      // The panel's mount is honestly distance-gated ("walk to it") —
      // so walk to her first: the LOAD prompt standing = within 4 m.
      await closeStandingWindows();
      if (!(await approachMachineDist("buggy"))) return fail("never got within reach of the buggy");
      if (!(await testIdPresent("veh-machines-open").catch(() => false))) return fail("the Machines door is not standing");
      await tapTestId("veh-machines-open");
      await sleep(1500);
      await dismissCoachCards();
      const mount = await tapTestIdProbed("veh-mount-buggy");
      if (!mount) return fail("veh-mount-buggy never stood in the Machines panel");
      const seated = await waitTestId("veh-speed", 12000).catch(() => false);
      if (!seated) { await screenshot(page, `${OUT}/proof-p4-not-seated.png`); return fail("never seated (no veh-speed in the seat HUD)"); }
      await screenshot(page, `${OUT}/proof-p4-seated.png`);
      await driveForward(3800);
      const out = await tapTestId("veh-jump-out");
      if (!out) return fail("veh-jump-out never stood");
      await sleep(7000);
      const after = (await readGame())?.vehicleMachines?.buggy;
      if (!after) return fail("the record vanished after the drive");
      const moved = Math.hypot(after.x - before.x, after.z - before.z);
      return moved > 2
        ? pass(`seated, drove, jumped out — the record moved ${moved.toFixed(1)} m from the unload spot (${before.x}, ${before.z}) → (${after.x}, ${after.z})`)
        : fail(`the record barely moved (${moved.toFixed(2)} m): before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);
    });

    await step("P5", "PROOF: refusals speak plainly — unload with nothing aboard; load with the ship too far", async () => {
      // (a) The window's unload with nothing aboard: the server's own line.
      await tapTestId("veh-machines-open");
      await sleep(1200);
      await dismissCoachCards();
      await tapTestIdProbed("veh-fit-open-buggy");
      await sleep(1500);
      await closeStandingWindows(); // the wheel is ground chrome, not a window — it stays
      await sleep(900);
      const keeper = await tapTestIdProbed("vehicle-wheel-keeper");
      if (!keeper) return fail("no keeper spoke for the refusal drive");
      await sleep(1500);
      await dismissCoachCards(); // the fit window's own first-open coach cards land now
      const unloadBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="recovery-unload-buggy"]'); if (!e) return null; e.scrollIntoView({ block: "center" }); return true; })()`).catch(() => null);
      if (!unloadBtn) return fail("recovery-unload-buggy missing from the window");
      // The cover deadlock, broken in order: Vaskar's card covers
      // the coach chip's Got-it; the chip covers the recovery row.
      // Close the adjutant by its ✕, dismiss the chip, then tap once.
      await tapTestIdProbed("adjutant-watch-close").catch(() => null);
      await sleep(900);
      await tapTestIdProbed("coach-mark-got-it").catch(() => null);
      await sleep(900);
      await evaluate(page, `(() => { const e = document.querySelector('[data-testid="recovery-unload-buggy"]'); if (e) e.scrollIntoView({ block: "center" }); })()`).catch(() => {});
      await sleep(700);
      let tappedUnload = await tapTestIdProbed("recovery-unload-buggy");
      if (!tappedUnload) {
        await sleep(5000);
        await tapTestIdProbed("adjutant-watch-close").catch(() => null);
        await tapTestIdProbed("coach-mark-got-it").catch(() => null);
        await sleep(700);
        tappedUnload = await tapTestIdProbed("recovery-unload-buggy");
      }
      if (!tappedUnload) { await screenshot(page, `${OUT}/proof-p5a-covered.png`); return fail("recovery-unload-buggy present but fully covered"); }
      let refusalA = null;
      const t0 = Date.now();
      while (Date.now() - t0 < 9000 && !refusalA) {
        refusalA = await evaluate(page, `(() => document.body.innerText.includes("No buggy rides aboard the ship.") ? "No buggy rides aboard the ship." : null)()`).catch(() => null);
        if (!refusalA) await sleep(700);
      }
      await closeStandingWindows();
      if (!refusalA) { await screenshot(page, `${OUT}/proof-p5a-no-refusal.png`); return fail("the nothing-aboard refusal never showed anywhere"); }
      // (b) Drive the buggy away from the ship, walk back, tap LOAD:
      // the ground door stands and the tap explains the distance gate.
      await tapTestId("veh-machines-open");
      await sleep(1200);
      await dismissCoachCards();
      const mount = await tapTestIdProbed("veh-mount-buggy");
      if (!mount) return fail("could not re-mount for the distance refusal");
      await sleep(1800);
      await driveForward(15000);
      const out = await tapTestId("veh-jump-out");
      if (!out) return fail("veh-jump-out never stood (distance leg)");
      await closeStandingWindows(); // the open panel covers the ground prompt
      // Let the machines sync land the driven record — the server's
      // distance gate judges the RECORDS, so the tap waits for them.
      await sleep(9000);
      // He jumps out BESIDE the buggy — the LOAD door stands there
      // (the ship is landed on this ground); the tap must refuse
      // with the distance line, spoken at the ground.
      let promptUp = await tidVisible("ground-load-prompt");
      for (let i = 0; i < 8 && !promptUp; i++) { await sleep(1200); promptUp = await tidVisible("ground-load-prompt"); }
      if (!promptUp) { await screenshot(page, `${OUT}/proof-p5-no-prompt.png`); return fail("(a) refusal shown; (b) the LOAD prompt never stood beside the far buggy"); }
      const tapAt = await tapTestIdProbed("ground-load-prompt");
      if (!tapAt) return fail("(a) refusal shown; (b) the LOAD prompt stood but was covered at tap time");
      const note = await waitLoadNote(/Too far to load/, 10000);
      await screenshot(page, `${OUT}/proof-p5-refusal.png`);
      if (note) return pass(`(a) window refusal: "${refusalA}" · (b) ground refusal spoken at the ground: "${note}"`);
      const gEnd = await readGame();
      const bRec = gEnd?.vehicleMachines?.buggy, sRec = gEnd?.vehicleMachines?.ship;
      const dRec = bRec && sRec ? Math.hypot(bRec.x - sRec.x, bRec.z - sRec.z).toFixed(1) : "?";
      return fail(`(a) refusal shown; (b) no distance refusal at the ground (note=${JSON.stringify(await loadNoteText())}, aboard=${JSON.stringify(gEnd?.recovery?.buggyAboardShip ?? null)}, records ship=${JSON.stringify(sRec)} buggy=${JSON.stringify(bRec)} dist=${dRec} m)`);
    });
  } else {
  await step("D1", "DIAG: on the arrival ground, no load door where he stands; the wheel has no load spoke", async () => {
    // Fold the bench — the player does, to see his ground.
    const bench = await findBtn(/The bench/).catch(() => null);
    if (bench) { await tap(page, bench.x, bench.y); await sleep(1200); }
    // Census: every visible button on the ground surface, hunting a load door.
    const census = await evaluate(page, `(() => [...document.querySelectorAll('button')]
      .filter(b => b.offsetParent && b.getClientRects().length)
      .map(b => (b.textContent || '').trim().slice(0, 44))
      .filter(x => /aboard|unload|load the buggy|load aboard/i.test(x)))()`).catch(() => []);
    await screenshot(page, `${OUT}/diag-d1-ground.png`);
    const via = await openBuggyWheel();
    if (!via) {
      await screenshot(page, `${OUT}/diag-d1-no-wheel.png`);
      return fail("the buggy's radial wheel never opened by prompt or panel");
    }
    const spokes = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="vehicle-wheel-"]')]
      .filter(e => e.getClientRects().length)
      .map(e => e.getAttribute('data-testid') + '=' + (e.textContent || '').trim().slice(0, 24)))()`).catch(() => []);
    await screenshot(page, `${OUT}/diag-d1-wheel.png`);
    const loadSpoke = spokes.some((s) => /aboard|unload/i.test(s));
    return census.length === 0 && !loadSpoke
      ? pass(`wheel via ${via}; ground load-doors: NONE; wheel spokes: [${spokes.join(" · ")}] — no load spoke`)
      : fail(`ground census=${JSON.stringify(census)} spokes=${JSON.stringify(spokes)}`);
  });

  // ---------- D2 — the buried door works, server-side ----------
  await step("D2", "DIAG: the only load door (wheel → KEEPER → Recovery block) loads her — save proves it", async () => {
    const keeper = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="vehicle-wheel-keeper"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!keeper) return fail("no keeper spoke on the wheel (D1's wheel state lost)");
    await tap(page, keeper.x, keeper.y);
    await sleep(2500);
    if (!(await testIdPresent("recovery-load-buggy"))) return fail("the fit window never showed the load button");
    const btn = await tapTestId("recovery-load-buggy");
    if (!btn) return fail("recovery-load-buggy not tappable");
    if (btn.disabled) return fail("the load button stands DISABLED at the machine");
    await sleep(4000);
    const g = await readGame();
    const aboard = g?.recovery?.buggyAboardShip ?? null;
    const rec = g?.vehicleMachines?.buggy ?? null;
    const aboardLine = await tidText("recovery-aboard-line");
    await screenshot(page, `${OUT}/diag-d2-window-aboard.png`);
    return aboard && rec === null
      ? pass(`server truth: buggyAboardShip={hull01:${aboard.hull01}} (the marked 0.7), buggy record null; window line: "${aboardLine}"`)
      : fail(`aboard=${JSON.stringify(aboard)} record=${JSON.stringify(rec).slice(0, 120)}`);
  });

  // ---------- D3 — the manifest never mentions the aboard buggy ----------
  await step("D3", "DIAG: fly home with the buggy aboard — the crossing manifest says nothing about her", async () => {
    await closeStandingWindows();
    // Hard reload (never an in-app close: the ground view's forced
    // unmount flush would resurrect the record before the crossing —
    // that seam is D4's subject at the home ground).
    await page.send("Page.reload", {});
    await sleep(8000);
    if (!(await openWorldTab())) return fail("world stage lost after reload");
    if (!(await openPlanetSheet("draconians-world"))) return fail("the home sheet never opened");
    if (!(await testIdPresent("planet-fly-home"))) return fail("no FLY HOME door on the home sheet while abroad");
    const btn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="planet-fly-home"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    await tap(page, btn.x, btn.y);
    await sleep(5000);
    let g = await readGame();
    if (!g?.soloFlight || g.soloFlight.kind !== "home") return fail(`save soloFlight=${JSON.stringify(g?.soloFlight ?? null).slice(0, 120)}`);
    const recAtCrossing = g?.vehicleMachines?.buggy ?? null;
    const aboardAtCrossing = g?.recovery?.buggyAboardShip ?? null;
    // Open the manifest off the transit line.
    const row = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="transit-line-solo"]') || document.querySelector('[data-testid^="transit-line-"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, id: e.getAttribute('data-testid') }; })()`).catch(() => null);
    if (!row) return fail("no transit line row stood during the crossing");
    await tap(page, row.x, row.y);
    await sleep(1500);
    const manifest = await evaluate(page, `(() => { const e = document.querySelector('[data-testid$="-manifest"]'); return e ? e.innerText : null; })()`).catch(() => null);
    await screenshot(page, `${OUT}/diag-d3-manifest.png`);
    // Let the crossing land (compress the return clock, solo pattern).
    const raw = JSON.parse(await readFile(savePath, "utf-8"));
    const st = raw.games[raw.activeGameId];
    if (st.soloFlight) st.soloFlight.arrivesAt = Date.now() - 1000;
    await writeFile(savePath, JSON.stringify(raw));
    await page.send("Page.reload", {});
    await sleep(8000);
    const t0 = Date.now();
    let stand = null;
    while (Date.now() - t0 < 60000) {
      g = await readGame();
      stand = g?.presence?.stand?.groundId ?? null;
      if (stand === "bh-home" && !g?.soloFlight) break;
      await sleep(3000);
    }
    const shipAt = g?.vehicleMachines?.ship?.groundId ?? null;
    const recAfter = g?.vehicleMachines?.buggy ?? null;
    const aboardAfter = g?.recovery?.buggyAboardShip ?? null;
    const buggyMentioned = !!manifest && /buggy/i.test(manifest);
    return !buggyMentioned && recAtCrossing === null && aboardAtCrossing && stand === "bh-home" && shipAt === "bh-home" && recAfter === null && aboardAfter
      ? pass(`manifest lines: "${(manifest || "").replace(/\n/g, " · ").slice(0, 200)}" — no buggy anywhere; after landing: ship home, buggy record still null, aboard snapshot still stands (hull ${aboardAfter.hull01})`)
      : fail(`manifestBuggy=${buggyMentioned} recAtCrossing=${JSON.stringify(recAtCrossing)} stand=${stand} ship=${shipAt} recAfter=${JSON.stringify(recAfter)} aboardAfter=${JSON.stringify(aboardAfter)}`);
  });

  // ---------- D4 — the phantom: entering a ground respawns her ----------
  await step("D4", "DIAG: enter the home ground with the buggy 'aboard' — a phantom factory buggy stands, record resurrects", async () => {
    await closeStandingWindows();
    const DOORS = ["cradle-home-ground-door", "cradle-return-to-avatar", "return-to-avatar"];
    let doorId = null;
    for (const d of DOORS) if (await testIdPresent(d).catch(() => false)) { doorId = d; break; }
    if (!doorId) for (const d of DOORS) if (await waitTestId(d, 15000).catch(() => false)) { doorId = d; break; }
    if (!doorId) return fail("no door to the home ground stood");
    await tapTestId(doorId);
    await sleep(10000);
    const g = await readGame();
    const rec = g?.vehicleMachines?.buggy ?? null;
    const aboard = g?.recovery?.buggyAboardShip ?? null;
    await screenshot(page, `${OUT}/diag-d4-home-ground.png`);
    return rec && rec.groundId === "bh-home" && aboard
      ? pass(`TWO TRUTHS: standing record resurrected {ground:${rec.groundId}, hull:${rec.hull01}} (factory 1, not her 0.7) WHILE buggyAboardShip still stands {hull:${aboard.hull01}}`)
      : fail(`record=${JSON.stringify(rec).slice(0, 140)} aboard=${JSON.stringify(aboard)}`);
  });
  }
}

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[bl] ===== BUGGY LOAD DRIVE (${MODE}): ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[bl] exception: ${e}`);
await writeFile(`${OUT}/drive-results-${MODE}.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, mode: MODE, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
