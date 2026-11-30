// report-doors-drive.mjs — THE REPORT DOORS drive (Nov 13 2026).
//
// The owner's ruling: probe reports are ARCHIVED — filed by planet
// and date, re-openable any time — and EVERY report, the live one in
// the planet sheet and every archived copy, carries its own doors:
// Fly to (solo) / Raid / Rally, wired to the existing verbs with the
// target preset from that report. "The report is the door, not just
// reading material." This drive proves it at phone size (390×844):
//   found → settle → seed (scout tech + 2 probes + a ready scout
//   ship parked at home) → the Grays' sheet → launch → collect →
//   the save's reportArchive holds the filed copy (1.3b) → the LIVE
//   report's Raid + Rally doors stand (1.4) → the Rally door names
//   its no-alliance gate (1.5; a fresh account has no alliance) →
//   the Raid door answers honestly for this census (1.6) → the
//   world desk's archive shelf lists the filing under the Grays
//   (2.1) → re-open it: ALL charted sites, not the sheet's six,
//   with fly/raid/rally doors standing (2.2) → probe + collect
//   AGAIN: a second filing lands and the first stays byte-identical
//   (2.3) → FLY from the ARCHIVED first report: the solo crossing
//   stands in the save (2.4).
//
// THE FAR WORLD + SCAFFOLDING: the solo-flight drive's rig, copied
// whole (its header tells the census story: the probe consumes ONE
// POST /api/world-census answer from grays-census-standin.mjs via
// the real WORLD_REGISTRY_JSON override + shared raid secret).
// Own loopback (127.0.0.111), own ports (serve 4818 · census 4819 ·
// CDP 9739).
// Run: cd site && FLOW_CDP_PORT=9739 FLOW_BIND_IP=127.0.0.111 \
//   NO_PROXY=127.0.0.1,127.0.0.111,localhost no_proxy=127.0.0.1,127.0.0.111,localhost \
//   bun flow-check/report-doors-drive.mjs
// (BOTH proxy cases: with NODE_USE_ENV_PROXY=1 the lowercase no_proxy
// is the one the census health check's fetch honors — uppercase only
// leaves the loopback fetch in the egress proxy, hanging the boot.)
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.111";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/report-doors-2026-11-13";
const PORT = 4818;
const CENSUS_PORT = 4819;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const SHARED_SECRET = "report-doors-drive-secret";
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
  RAID_SHARED_SECRET: SHARED_SECRET,
  WORLD_REGISTRY_JSON: JSON.stringify([{ worldId: "grays-world", url: `http://127.0.0.111:${CENSUS_PORT}`, raceLock: "grays" }]),
};
const PROFILE = "/home/hatch/workspace/.flow-profile-report-doors";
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
  if (held) { console.error(`[sf] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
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

// The far world first: instance A collects its census from it.
const censusProc = spawn("bun", ["flow-check/grays-census-standin.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WORLD_ID: "grays-world", RAID_SHARED_SECRET: SHARED_SECRET, GRAYS_CENSUS_PORT: String(CENSUS_PORT), FLOW_BIND_IP: BIND } });
censusProc.stderr.on("data", (d) => process.stderr.write("[census-err] " + d));
censusProc.stdout.on("data", (d) => process.stderr.write("[census-out] " + d));
let censusUp = false;
for (let i = 0; i < 30 && !censusUp; i++) {
  try {
    const r = await fetch(`http://127.0.0.111:${CENSUS_PORT}/api/world-census`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: SHARED_SECRET }) });
    const j = await r.json().catch(() => null);
    censusUp = r.ok && j?.census?.worldId === "grays-world" && Array.isArray(j?.census?.sites) && j.census.sites.length > 0;
    if (censusUp) console.log(`[sf] census stand-in up: ${j.census.sites.length} sites, first=${j.census.sites[0]?.name} T${j.census.sites[0]?.tier}`);
  } catch { await sleep(1000); }
}
if (!censusUp) { console.error("[sf] census stand-in never answered"); censusProc.kill("SIGKILL"); process.exit(2); }

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sf] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[sf] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sf] dist server never came up"); serverProc.kill("SIGKILL"); censusProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
tlsProc.on("exit", (c, sig) => console.log(`[sf] tls-front EXIT code=${c} signal=${sig}`));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sf] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[sf] chrome EXIT code=${c} signal=${sig}`));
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

const ACCOUNT = "Reportdoors" + String(Date.now()).slice(-6);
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

// ---------- the world-wrap placement step (belt pattern) ----------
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

// ---------- Journey 0 — found (belt pattern) ----------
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
      const { drag } = await import("./lib.mjs");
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

// ---------- Journey 0.5 — settle (belt pattern) ----------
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

// ---------- seed: scout tech + probes + his ship parked at home ----------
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
await step("0.7", "seed: scout tech + 2 probes + stocked + ready scout ship parked at the home ground", async () => {
  const sp = await findSavePath();
  if (!sp) return fail(`no save file found for ${ACCOUNT} under data/saves`);
  savePath = sp;
  console.log(`[sf] seed found: ${savePath}`);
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
    buggy: null,
    ship: { groundId: "bh-home", x: 0, z: 122.6, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
  };
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await inGame())) {
    const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`not in game after seed reload — page says: ${peek}`);
  }
  return pass("seeded + reloaded (scout tech, 2 probes, ship parked at bh-home)");
});

// ---------- the star map: system view + planet sheets ----------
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
// Standing WindowHost windows persist across nav and stand OVER the
// world stage, eating canvas taps (elementFromPoint = win-body). A
// player closes them with the frame's ✕ — the probe does the same.
// (Probe-aim fixes proven in solo-flight-debug.mjs, 2026-11-13: the
// window mounts late, so this runs before every tap attempt; and the
// globe's own Zoom out button is covered at phone width by the floating
// Battles FAB, so zoom goes by wheel over a verified canvas point —
// the canvas's own label names scroll-to-zoom as a road.)
const closeStandingWindows = async () => {
  // Coach/beat cards and stray sheets stand over doors too: after a
  // reload the first-visit Settings beat card covers the Cradle's
  // return pill and eats its tap (opens Settings instead — proven
  // round 3), and a Settings sheet left open covers the star map.
  // A player dismisses/folds these first; so does the probe.
  const beat = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="settings-beat-dismiss"]'); if (!e || e.getClientRects().length === 0) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (beat) { await tap(page, beat.x, beat.y); await sleep(600); }
  const sheetOpen = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="settings-language-list"]'); return !!e && e.getClientRects().length > 0; })()`).catch(() => false);
  if (sheetOpen) {
    const min = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="sheet-minimize"]'); if (!e || e.getClientRects().length === 0) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (min) { await tap(page, min.x, min.y); await sleep(600); }
  }
  for (let pass = 0; pass < 4; pass++) {
    const pts = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="window-close-"]')]
      .map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }))()`).catch(() => []);
    const live = (pts || []).filter(p => p.w > 0 && p.h > 0);
    if (!live.length) return;
    for (const p of live) { await tap(page, p.x, p.y); await sleep(600); }
  }
};
// The ground rail stands CLOSED behind its Controls door
// (ground-controls-open) on a fresh stand; the Nav tab lives inside
// the opened rail. Open the rail first when the tab is absent.
const openGroundNav = async () => {
  if (await tapTestId("ground-nav-open")) return true;
  if (!(await tapTestId("ground-controls-open"))) return false;
  await sleep(800);
  return tapTestId("ground-nav-open");
};

const openPlanetSheet = async (serverId) => {
  if (!(await testIdPresent("planet-sheet").catch(() => false))) {
    await closeStandingWindows();
    const gotIt = await findBtn(/Got it/i).catch(() => null);
    if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(800); }
    // Wheel out to the system over a point elementFromPoint proves is
    // bare canvas (right-of-centre, clear of the legend panel).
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
const closeSheet = async () => {
  // PROBE-AIM (drive round 1): the inherited helper only sent Escape,
  // but PlanetSheet has NO Escape handler — the sheet stood over the
  // stage and ate the desk door's tap ("desk never opened" was the
  // probe, not the product). The sheet's own exit is its ✕ button.
  const b = await evaluate(page, `(() => { const s = document.querySelector('[data-testid="planet-sheet"]'); if (!s) return null; const e = [...s.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Close' || x.textContent.trim() === '✕'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (b) { await tap(page, b.x, b.y); await sleep(900); }
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await sleep(400);
};

// ---------- Journey 1 — probe the Grays, read the sites, FLY THERE ----------
await step("1.1", "world tab → system view → the Grays' planet sheet opens", async () => {
  if (!(await openWorldTab())) return fail("world stage never stood");
  if (!(await openPlanetSheet("grays-world"))) return fail("the Grays' sheet never opened from the system view");
  // The sheet carries no name testid — read the name line out of the
  // sheet's own text (the line after its PLANET eyebrow).
  const name = await evaluate(page, `(() => { const s = document.querySelector('[data-testid="planet-sheet"]'); if (!s) return null; const lines = (s.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean); const i = lines.findIndex(x => /Gray/i.test(x)); return i >= 0 ? lines[i] : (lines[1] || null); })()`).catch(() => null);
  await screenshot(page, `${OUT}/01-grays-sheet.png`);
  return /Gray/i.test(name || "") ? pass(`sheet names "${name}"`) : fail(`sheet name reads "${name}"`);
});

await step("1.2", "launch the probe at the Grays", async () => {
  const b = await findBtn(/Launch scout probe/i);
  if (!b) return fail("no Launch probe button on the unprobed foreign sheet");
  await tap(page, b.x, b.y);
  await sleep(4000);
  const g = await readGame();
  const inflight = g?.worldMap?.inflight ?? [];
  await screenshot(page, `${OUT}/02-probe-launched.png`);
  return inflight.length === 1 && inflight[0].targetServerId === "grays-world"
    ? pass("probe inflight to grays-world (30 s flight)")
    : fail(`save inflight=${JSON.stringify(inflight).slice(0, 120)}`);
});

await step("1.3", "collect the report — it CARRIES THE SITES", async () => {
  // Wait out the 30 s probe flight on the save's own clock.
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
  const siteCount = await evaluate(page, `document.querySelectorAll('[data-testid="planet-charted-sites"] li').length`).catch(() => 0);
  const firstSite = await evaluate(page, `(() => { const li = document.querySelector('[data-testid="planet-charted-sites"] li'); return li ? li.textContent.trim() : null; })()`).catch(() => null);
  const g = await readGame();
  const filed = g?.worldMap?.reports?.["grays-world"]?.sites?.length ?? 0;
  await screenshot(page, `${OUT}/03-report-with-sites.png`);
  return siteCount >= 1 && filed >= 1
    ? pass(`sheet lists ${siteCount} charted sites (save filed ${filed}); first: "${firstSite}"`)
    : fail(`sheet sites=${siteCount}, save filed=${filed}`);
});


// ---------- Journey 1 (doors) — the collect FILES, the live report carries doors ----------
await step("1.3b", "collect FILED the archive copy in the save", async () => {
  const g = await readGame();
  const live = g?.worldMap?.reports?.["grays-world"];
  const archive = g?.worldMap?.reportArchive ?? [];
  const filed = archive.find((r) => r.serverId === "grays-world");
  return filed && live && filed.id === live.id && (filed.sites?.length ?? 0) === (live.sites?.length ?? 0) && (filed.sites?.length ?? 0) > 0
    ? pass(`archive holds ${archive.length} filing(s); the Grays copy carries ${filed.sites.length} sites, filed ${new Date(filed.receivedAt).toISOString()}`)
    : fail(`archive=${archive.length} live=${live?.id} filed=${filed?.id} sites=${filed?.sites?.length}`);
});

await step("1.4", "the live report's doors stand: Raid + Rally on the sheet", async () => {
  const raid = await testIdPresent("planet-raid-door");
  const rally = await testIdPresent("planet-rally-door");
  await screenshot(page, `${OUT}/04-live-report-doors.png`);
  return raid && rally
    ? pass("planet-raid-door + planet-rally-door stand under the collected report (Fly = the FLY THERE section)")
    : fail(`raid door=${raid} rally door=${rally}`);
});

const doorPoint = (testid) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${testid}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);

await step("1.5", "the Rally door names its gate: no alliance, no board", async () => {
  const btn = await doorPoint("planet-rally-door");
  if (!btn) return fail("no rally door to tap");
  await tap(page, btn.x, btn.y);
  await sleep(1200);
  const gate = await tidText("planet-door-gate");
  await screenshot(page, `${OUT}/05-rally-gate.png`);
  return /alliance/i.test(gate || "")
    ? pass(`gate line: "${gate}"`)
    : fail(`gate reads "${gate}"`);
});

await step("1.6", "the Raid door answers honestly for this census", async () => {
  const g = await readGame();
  const filed = g?.worldMap?.reports?.["grays-world"];
  if (!filed) return fail("no filed report in the save");
  const btn = await doorPoint("planet-raid-door");
  if (!btn) return fail("no raid door to tap");
  await tap(page, btn.x, btn.y);
  await sleep(1500);
  const gate = await tidText("planet-door-gate");
  await screenshot(page, `${OUT}/06-raid-gate.png`);
  if (filed.colonyCount === 0) {
    return /no colonies/i.test(gate || "")
      ? pass(`the probe filed 0 colonies; gate line: "${gate}"`)
      : fail(`colonyCount=0 but the gate reads "${gate}"`);
  }
  const focus = await testIdPresent("report-raid-focus");
  return focus || /can be raided|scouted in person/i.test(gate || "")
    ? pass(`colonyCount=${filed.colonyCount}; the door answered with ${focus ? "the raid desk focus" : `the gate line "${gate}"`}`)
    : fail(`colonyCount=${filed.colonyCount} but neither focus nor an honest gate appeared (gate="${gate}")`);
});

// ---------- Journey 2 — the archive shelf ----------
const openDesk = async () => {
  if (await testIdPresent("world-desk")) return true;
  const door = await tapTestId("world-desk-door");
  if (!door) return false;
  return waitTestId("world-desk", 15000);
};
const closeDesk = async () => {
  const b = await findBtn(/Back to the globe/i).catch(() => null);
  if (b) { await tap(page, b.x, b.y); await sleep(1200); }
};

await step("2.1", "the desk shelf holds the filed report, grouped under the Grays", async () => {
  await closeSheet();
  if (!(await openDesk())) return fail("the world desk never opened");
  if (!(await waitTestId("probe-reports-shelf", 15000))) return fail("no archive shelf in the desk");
  const g = await readGame();
  const filedId = g?.worldMap?.reportArchive?.[0]?.id ?? null;
  const row = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="archive-report-row"]'); return e ? { id: e.getAttribute('data-report-id'), text: e.textContent.replace(/\\s+/g, ' ').trim().slice(0, 120) } : null; })()`).catch(() => null);
  await screenshot(page, `${OUT}/07-shelf.png`);
  return row && filedId && row.id === filedId
    ? pass(`shelf row = the filed report (${row.id}): "${row.text}"`)
    : fail(`row=${JSON.stringify(row)} save archive[0]=${filedId}`);
});

await step("2.2", "re-open the archived report: the FULL charted list + all three doors", async () => {
  const g = await readGame();
  const filedSites = g?.worldMap?.reportArchive?.[0]?.sites?.length ?? 0;
  const row = await doorPoint("archive-report-row");
  if (!row) return fail("no shelf row to open");
  await tap(page, row.x, row.y);
  await sleep(1500);
  if (!(await testIdPresent("archive-report-view"))) return fail("the archived report never opened");
  const listed = await evaluate(page, `document.querySelectorAll('[data-testid="archive-charted-sites"] li').length`).catch(() => 0);
  const doors = {
    fly: await testIdPresent("archive-fly-door"),
    raid: await testIdPresent("archive-raid-door"),
    rally: await testIdPresent("archive-rally-door"),
  };
  await screenshot(page, `${OUT}/08-archived-report.png`);
  return listed === filedSites && filedSites > 6 && doors.fly && doors.raid && doors.rally
    ? pass(`archived view lists ALL ${listed} charted sites (the sheet showed 6) with fly/raid/rally doors standing`)
    : fail(`listed=${listed} filed=${filedSites} doors=${JSON.stringify(doors)}`);
});

await step("2.3", "probe again + collect again: a NEW filing; the first never changes", async () => {
  const before = await readGame();
  const snap = JSON.stringify(before?.worldMap?.reportArchive?.[0] ?? null);
  if (!before?.worldMap?.reportArchive?.length) return fail("no first filing to protect");
  await closeDesk();
  await sleep(800);
  if (!(await openPlanetSheet("grays-world"))) return fail("the Grays' sheet would not reopen for the second probe");
  const launch = await findBtn(/Launch another scout probe/i);
  if (!launch) return fail("no 'Launch another' door on the sheet");
  await tap(page, launch.x, launch.y);
  await sleep(3000);
  const g1 = await readGame();
  const flight = (g1?.worldMap?.inflight ?? []).find((p) => p.targetServerId === "grays-world");
  if (!flight) return fail("the second probe never went inflight");
  while (Date.now() < flight.returnsAt) await sleep(3000);
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await openWorldTab())) return fail("world stage lost after reload");
  if (!(await openPlanetSheet("grays-world"))) return fail("the sheet would not reopen for the second collect");
  const collect = await findBtn(/Collect scout report/i);
  if (!collect) return fail("no Collect door for the second probe");
  await tap(page, collect.x, collect.y);
  await sleep(4000);
  const g2 = await readGame();
  const archive = g2?.worldMap?.reportArchive ?? [];
  const firstIntact = JSON.stringify(archive[0] ?? null) === snap;
  await screenshot(page, `${OUT}/09-second-filing.png`);
  return archive.length === 2 && firstIntact && archive[1].id !== archive[0].id
    ? pass("the archive holds both filings; the first is byte-identical after the second collect")
    : fail(`archive=${archive.length} firstIntact=${firstIntact}`);
});

await step("2.4", "FLY from the ARCHIVED first report — the crossing stands", async () => {
  const g = await readGame();
  const firstId = g?.worldMap?.reportArchive?.[0]?.id;
  if (!firstId) return fail("no first filing in the save");
  await closeSheet();
  if (!(await openDesk())) return fail("the desk never opened for the archived flight");
  if (!(await waitTestId("probe-reports-shelf", 15000))) return fail("no shelf in the desk");
  // Rows stand newest first — open the FIRST filing's row by its own id.
  const row = await evaluate(page, `(() => { const e = [...document.querySelectorAll('[data-testid="archive-report-row"]')].find(x => x.getAttribute('data-report-id') === ${JSON.stringify(firstId)}); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!row) return fail(`the first filing's row (${firstId}) is not on the shelf`);
  await tap(page, row.x, row.y);
  await sleep(1500);
  const btn = await doorPoint("archive-fly-door");
  if (!btn) return fail("no Fly door on the archived report");
  await tap(page, btn.x, btn.y);
  await sleep(5000);
  const g2 = await readGame();
  await screenshot(page, `${OUT}/10-archived-fly.png`);
  return g2?.soloFlight?.kind === "out" && g2?.soloFlight?.toWorldId === "grays-world"
    ? pass(`the archived report flew him: soloFlight out → grays-world`)
    : fail(`save soloFlight=${JSON.stringify(g2?.soloFlight ?? null).slice(0, 140)}`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[sf] ===== REPORT DOORS DRIVE: ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[sf] exception: ${e}`);
await writeFile(`${OUT}/drive-results.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
