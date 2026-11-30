// solo-flight-drive.mjs — THE SOLO FLIGHT drive (Nov 13 2026).
//
// The owner's order: interplanetary access for one man — probe a
// planet, FLY THERE on the sheet, cross on the ruled 60+60, stand
// on the far world's arrival ground, find the sites the probe
// charted, and FLY HOME probe-free any time. This drive flies the
// WHOLE journey at phone size (390×844):
//   found → seed (scout tech + probes + a ready scout ship parked
//   at the home ground) → World tab → zoom out to the system →
//   the Grays' sheet → launch probe → wait → collect (the report
//   CARRIES THE SITES) → FLY THERE → crossing screenshots (out leg
//   / in leg) → full 120 s wait → arrival ground (Return floater →
//   ArrivalPage: world named, sites bench, Nav home row + fly-home
//   button) → ENTER a Tier-1 site (its header names site + tier) →
//   star-map home sheet shows FLY HOME → fly home from the arrival
//   bench (return leg compressed by save edit AFTER the outbound
//   leg proved the full wait) → home ground, home row reads "here".
//
// THE FAR WORLD: a second full deployment is not what the probe
// consumes — it consumes ONE answer, POST /api/world-census.
// flow-check/grays-census-standin.mjs serves that answer from the
// tree's own buildWorldCensus, addressed through the real
// WORLD_REGISTRY_JSON override + the shared raid secret, exactly
// the wire the live fleet uses.
// Scaffolding (found/settle/seed) is the belt-loop drive's, proven
// on this tree. Own loopback (127.0.0.116), own ports (serve 4816 ·
// census 4817 · CDP 9738).
// Run: cd site && FLOW_CDP_PORT=9738 FLOW_BIND_IP=127.0.0.116 \
//   NO_PROXY=127.0.0.1,127.0.0.116,localhost bun flow-check/solo-flight-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.116";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/crossing-visibility-2026-11-14";
const PORT = 4830;
const CENSUS_PORT = 4831;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const SHARED_SECRET = "solo-flight-drive-secret";
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
  RAID_SHARED_SECRET: SHARED_SECRET,
  WORLD_REGISTRY_JSON: JSON.stringify([{ worldId: "grays-world", url: `http://127.0.0.116:${CENSUS_PORT}`, raceLock: "grays" }]),
};
const PROFILE = "/home/hatch/workspace/.flow-profile-crossing-visibility";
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
  let lastText = "";
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    lastText = t;
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    // The landing is an ART COLLAGE (landing-shrink build): its words
    // are painted, not text — the Enter door is the fingerprint.
    if (await findBtn(/Enter the Shatterlands|Create an account/i).catch(() => null)) return true;
    await sleep(1500);
  }
  console.log("[founding-diag] waitReady gave up; page text head:", JSON.stringify(lastText.slice(0, 300)));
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
    const r = await fetch(`http://127.0.0.116:${CENSUS_PORT}/api/world-census`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: SHARED_SECRET }) });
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
const serverProc = spawn("bun", ["flow-check/cv-serve.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[sf] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sf] dist server never came up"); serverProc.kill("SIGKILL"); censusProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/cv-tls.mjs"],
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

const ACCOUNT = "Crossing" + String(Date.now()).slice(-6);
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
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-troops"]'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-colony"]'); if (b) b.click(); })()`).catch(() => {});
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
  if (b) { await tap(page, b.x, b.y).catch(() => {}); await sleep(1500); }
  if (await testIdPresent("world-stage").catch(() => false)) return true;
  await tapTestId("nav-world");
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    if (await testIdPresent("world-stage").catch(() => false)) return true;
    await sleep(2000);
  }
  return false;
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
const dismissCoach = async () => {
  // First-visit coach cards (the Settings beat et al.) stand over the
  // bottom dock on a fresh account — dismiss by their own doors
  // before tapping anything near the bottom (drive-proven Nov 14).
  const notNow = await findBtn("Not now", true).catch(() => null);
  if (notNow) { await tap(page, notNow.x, notNow.y); await sleep(700); }
  await evaluate(page, `(() => { const c = document.querySelector('[data-testid="walkthrough-card-float"]'); if (!c) return; const b = [...c.querySelectorAll('button')].find(x => /✕|close/i.test(x.textContent + (x.getAttribute('aria-label') || ''))); if (b) b.click(); })()`).catch(() => {});
  await sleep(400);
};
const closeSheet = async () => {
  // The sheet's real ✕ (Escape is a no-op on it — drive-proven Nov 14).
  await evaluate(page, `(() => { const s = document.querySelector('[data-testid="planet-sheet"]'); if (!s) return; const b = [...s.querySelectorAll('button')].find(x => x.textContent.trim() === '✕' || x.getAttribute('aria-label') === 'Close'); if (b) b.click(); })()`).catch(() => {});
  await sleep(600);
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await sleep(800);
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


// ---------- CV — the transit line on every surface (outbound) ----------
const zoomOutToSystem = async () => {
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
};

await step("CV.1", "FLY THERE — the crossing stands; the sheet names the out leg", async () => {
  const btn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="planet-fly-there"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!btn) return fail("no FLY THERE door on the probed sheet");
  await tap(page, btn.x, btn.y);
  await sleep(5000);
  const g = await readGame();
  if (!g?.soloFlight || g.soloFlight.kind !== "out" || g.soloFlight.toWorldId !== "grays-world") {
    return fail(`save soloFlight=${JSON.stringify(g?.soloFlight ?? null).slice(0, 140)}`);
  }
  if (!(await waitTestId("planet-crossing", 20000))) return fail("the crossing line never stood in the sheet");
  const outLine = await tidText("planet-crossing");
  await screenshot(page, `${OUT}/cv-01-crossing-out-sheet.png`);
  return /out of the atmosphere/i.test(outLine || "")
    ? pass(`sheet: "${outLine}"`)
    : fail(`sheet crossing line="${outLine}"`);
});

await step("CV.2", "the TRANSIT LINE stands on the world desk — destination + countdown + leg", async () => {
  if (!(await waitTestId("transit-line-float", 15000))) return fail("transit-line-float never stood on the world desk");
  const row = await tidText("transit-line-solo");
  await screenshot(page, `${OUT}/cv-02-line-world-desk.png`);
  if (!(/Crossing to .*Gray/i.test(row || "") && /left/i.test(row || ""))) return fail(`row="${row}"`);
  // THE MANIFEST from the desk (owner: "What the hell am I taking?")
  await tapTestId("transit-line-solo");
  if (!(await waitTestId("transit-manifest", 10000))) return fail("manifest never opened from the desk row");
  const man = await tidText("transit-manifest");
  await screenshot(page, `${OUT}/cv-02b-manifest-desk.png`);
  await tapTestId("transit-manifest-close");
  await sleep(600);
  if (await testIdPresent("transit-manifest")) return fail("manifest did not close by its ✕");
  return /No troops aboard/i.test(man || "") && /No charge/i.test(man || "") && /Ship:/i.test(man || "")
    ? pass(`row + manifest (desk): "${(man || "").replace(/\s+/g, " ").slice(0, 160)}"`)
    : fail(`manifest text="${(man || "").slice(0, 200)}"`);
});

await step("CV.3", "the transit line stands on the CRADLE (colony tab)", async () => {
  await closeSheet().catch(() => {});
  await enterColonyTab();
  if (!(await waitTestId("transit-line-float", 15000))) return fail("transit line absent on the colony tab");
  const row = await tidText("transit-line-solo");
  await screenshot(page, `${OUT}/cv-03-line-cradle.png`);
  if (!/Crossing to/i.test(row || "")) return fail(`row="${row}"`);
  // THE MANIFEST from a SECOND surface — the Cradle.
  await dismissCoach();
  await tapTestId("transit-line-solo");
  if (!(await waitTestId("transit-manifest", 10000))) return fail("manifest never opened from the Cradle row");
  const man = await tidText("transit-manifest");
  await screenshot(page, `${OUT}/cv-03b-manifest-cradle.png`);
  await tapTestId("transit-manifest-close");
  await sleep(600);
  return /No troops aboard/i.test(man || "") ? pass(`row + manifest (cradle): "${(man || "").replace(/\s+/g, " ").slice(0, 120)}"`) : fail(`manifest text="${(man || "").slice(0, 200)}"`);
});

await step("CV.4", "the line follows the crossing into the IN leg", async () => {
  const t0 = Date.now();
  let row = "";
  while (Date.now() - t0 < 100000) {
    row = (await tidText("transit-line-solo")) || "";
    if (/coming in/i.test(row)) break;
    const g = await readGame();
    if (!g?.soloFlight) break;
    await sleep(3000);
  }
  await screenshot(page, `${OUT}/cv-04-line-in-leg.png`);
  return /coming in/i.test(row) ? pass(`row: "${row}"`) : fail(`row never read the in leg (last="${row}")`);
});

await step("CV.5", "TAP the line → the manifest opens; its GO door routes to the destination's sheet", async () => {
  await dismissCoach();
  const pt = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="transit-line-solo"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!pt) return fail("the transit row is not tappable (absent)");
  await tap(page, pt.x, pt.y);
  if (!(await waitTestId("transit-manifest", 10000))) return fail("the tap no longer opens the manifest");
  await tapTestId("transit-manifest-go");
  if (!(await waitTestId("planet-sheet", 25000))) return fail("the manifest's go door never opened the destination sheet");
  const crossing = await tidText("planet-crossing");
  await screenshot(page, `${OUT}/cv-05-tap-to-sheet.png`);
  return crossing ? pass(`sheet crossing: "${crossing}"`) : fail("sheet opened without its crossing line");
});

await step("CV.6", "touchdown retires the line — nothing stands once he has landed", async () => {
  const t0 = Date.now();
  let stand = null;
  while (Date.now() - t0 < 120000) {
    const g = await readGame();
    stand = g?.presence?.stand?.groundId ?? null;
    if (stand === "xw:grays-world" && !g?.soloFlight) break;
    await sleep(3000);
  }
  await sleep(3000);
  const gone = !(await testIdPresent("transit-line-float"));
  await screenshot(page, `${OUT}/cv-06-after-touchdown.png`);
  return stand === "xw:grays-world" && gone
    ? pass(`stand=${stand}; transit line retired`)
    : fail(`stand=${stand} lineStillStanding=${!gone}`);
});

// ---------- CV — fly home: the same line on the way back ----------
await step("CV.7", "FLY HOME from the home sheet — the return crossing stands", async () => {
  await closeSheet().catch(() => {});
  if (!(await openWorldTab())) return fail("world stage lost after arrival");
  await dismissCoach();
  if (!(await openPlanetSheet("draconians-world"))) return fail("the home sheet never opened");
  await dismissCoach();
  const doorPt = async () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="planet-fly-home"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  let door = await doorPt();
  if (!door) return fail("no FLY HOME door on the home sheet while abroad");
  await tap(page, door.x, door.y);
  // Poll the save (a one-shot 5 s read flaked under box load in run 7);
  // if the flight never files, re-tap once and capture any refusal line.
  let g = null;
  for (let i = 0; i < 22 && !g?.soloFlight; i++) { await sleep(2000); g = await readGame(); }
  if (!g?.soloFlight) {
    door = await doorPt();
    if (door) { await tap(page, door.x, door.y); for (let i = 0; i < 10 && !g?.soloFlight; i++) { await sleep(2000); g = await readGame(); } }
  }
  if (!g?.soloFlight || g.soloFlight.kind !== "home") {
    const head = ((await bodyText().catch(() => "")) || "").replace(/\s+/g, " ").slice(0, 200);
    return fail(`save soloFlight after fly-home=${JSON.stringify(g?.soloFlight ?? null).slice(0, 80)} — page: "${head}"`);
  }
  if (!(await waitTestId("transit-line-float", 15000))) return fail("no transit line for the home crossing");
  const row = await tidText("transit-line-solo");
  await screenshot(page, `${OUT}/cv-07-line-home-crossing.png`);
  return /Crossing to/i.test(row || "") ? pass(`row: "${row}"`) : fail(`row="${row}"`);
});

await step("CV.8", "the transit line stands on the GROUND (site ground, compact top row) mid-crossing", async () => {
  await closeStandingWindows();
  if (!(await waitTestId("arrival-page", 15000))) {
    const door = (await testIdPresent("cradle-return-to-avatar").catch(() => false)) ? "cradle-return-to-avatar" : "return-to-avatar";
    if (!(await waitTestId(door, 30000))) return fail("no return door stood after reload");
    await tapTestId(door);
    if (!(await waitTestId("arrival-page", 30000))) {
      await screenshot(page, `${OUT}/cv-08-bench-fail.png`);
      const head = ((await bodyText().catch(() => "")) || "").replace(/\s+/g, " ").slice(0, 180);
      return fail(`the arrival bench never reopened — page: "${head}"`);
    }
  }
  const enterPt = await evaluate(page, `(() => {
    const rows = [...document.querySelectorAll('[data-testid="arrival-site-list"] li')];
    const t1 = rows.find((li) => /T1 ·/.test(li.textContent || '')) || rows[0];
    if (!t1) return null;
    const b = t1.querySelector('button');
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!enterPt) return fail("no Enter door on any charted site row");
  await tap(page, enterPt.x, enterPt.y).catch(() => {});
  if (!(await waitTestId("site-ground-page", 30000))) {
    const pt2 = await evaluate(page, `(() => { const rows = [...document.querySelectorAll('[data-testid="arrival-site-list"] li')]; const t1 = rows.find((li) => /T1 ·/.test(li.textContent || '')) || rows[0]; const b = t1?.querySelector('button'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (pt2) await tap(page, pt2.x, pt2.y).catch(() => {});
    if (!(await waitTestId("site-ground-page", 30000))) return fail("the site ground never opened");
  }
  const lineUp = await waitTestId("transit-line-float", 15000);
  const row = await tidText("transit-line-solo");
  await screenshot(page, `${OUT}/cv-08-line-ground.png`);
  if (!(lineUp && /Crossing to/i.test(row || ""))) return fail(`site ground stood; line=${lineUp} row="${row}"`);
  // THE MANIFEST on the ground too — the card stands under the top chip.
  await tapTestId("transit-line-solo");
  const manUp = await waitTestId("transit-manifest", 10000);
  const man = manUp ? await tidText("transit-manifest") : "";
  await screenshot(page, `${OUT}/cv-08b-manifest-ground.png`);
  if (manUp) { await tapTestId("transit-manifest-close"); await sleep(500); }
  return manUp && /No troops aboard/i.test(man || "")
    ? pass(`ground row + manifest: "${(man || "").replace(/\s+/g, " ").slice(0, 120)}"`)
    : fail(`ground manifest up=${manUp} text="${(man || "").slice(0, 160)}"`);
});

await step("CV.9", "the transit line stands on the BATTLE BOARD (beachhead branch) mid-crossing", async () => {
  await page.send("Page.reload", {});
  await sleep(8000);
  await closeStandingWindows();
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-beachhead'); if (b) b.click(); })()`).catch(() => {});
  await sleep(5000);
  const lineUp = await waitTestId("transit-line-float", 15000);
  const row = await tidText("transit-line-solo");
  await screenshot(page, `${OUT}/cv-09-line-battle-board.png`);
  // Leave any battle scene the branch opened, by its own close.
  const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (closeBtn) { await tap(page, closeBtn.x, closeBtn.y); await sleep(1500); }
  return lineUp && /Crossing to/i.test(row || "")
    ? pass(`battle-board row: "${row}"`)
    : fail(`line=${lineUp} row="${row}"`);
});

await step("CV.10", "the SHIP rides the system view — his crossing drawn on the solar system", async () => {
  if (!(await openWorldTab())) {
    const nav = await evaluate(page, `[...document.querySelectorAll('[data-testid^="nav-"]')].map(e => e.getAttribute('data-testid')).join(',')`).catch(() => "?");
    const head = ((await bodyText().catch(() => "")) || "").replace(/\s+/g, " ").slice(0, 160);
    await screenshot(page, `${OUT}/cv-10-world-fail.png`);
    return fail(`world stage lost — nav testids: ${nav} — page: "${head}"`);
  }
  await dismissCoach();
  await closeStandingWindows();
  await zoomOutToSystem();
  const g = await readGame();
  await screenshot(page, `${OUT}/cv-10-system-ship.png`);
  return g?.soloFlight
    ? pass("crossing live in the save while the system view stands — ship mark read by eye on cv-10-system-ship.png")
    : fail("the crossing settled before the system view stood");
});

await step("CV.11", "home touchdown retires the line again", async () => {
  const t0 = Date.now();
  let stand = null;
  while (Date.now() - t0 < 150000) {
    const g = await readGame();
    stand = g?.presence?.stand?.groundId ?? null;
    if (stand === "bh-home" && !g?.soloFlight) break;
    await sleep(3000);
  }
  await sleep(3000);
  const gone = !(await testIdPresent("transit-line-float"));
  await screenshot(page, `${OUT}/cv-11-home-touchdown.png`);
  return stand === "bh-home" && gone
    ? pass(`stand=${stand}; line retired`)
    : fail(`stand=${stand} lineStillStanding=${!gone}`);
});


// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[sf] ===== CROSSING VISIBILITY DRIVE: ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[sf] exception: ${e}`);
await writeFile(`${OUT}/drive-results.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
