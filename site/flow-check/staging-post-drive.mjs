// staging-post-drive.mjs — THE STAGING POST drive (Nov 14 2026).
//
// The full proof journey on a FRESH account, at phone size:
//   found → seed (scout tech, probes, ship, Defense 5, a chaingun
//   pack + a thunder pack) → probe the Grays → FLY THERE (plain
//   crossing) → on the foreign arrival ground:
//     · plant the staging post where he stands (receipt in the
//       save: record + cost + the "Staging Post" waypoint; the
//       post's box stands in the live scene)
//     · plant a chaingun beside it and, in a live fight, watch it
//       go DRY on the empty post (turretAuto: dry, 0 shots, the
//       post's depot struck at 0)
//   → fly home → the Grays sheet now offers FLY TO YOUR STAGING
//   POST → the crossing lands him ON the post (stand at its
//   coords) → stock the post +500 → plant the thunder → the rail
//   seat reads READY off the post's store → a second fight: the
//   chaingun FIRES, paid per shot out of the post's depot (the
//   live ledger drops by the roster price) → strike the post:
//   the store comes home whole, the mark leaves the book.
//
// Scaffolding is the buggy-load drive's (itself the solo-flight
// drive's), proven on this tree. Own loopback (127.0.0.131), own
// ports (serve 4832 · census 4833 · CDP 9761).
// Run: cd site && FLOW_CDP_PORT=9761 FLOW_BIND_IP=127.0.0.131 \
//   NO_PROXY=127.0.0.1,127.0.0.131,localhost bun flow-check/staging-post-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.131";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel, drag } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const MODE = "proof";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/staging-post-2026-11-14";
const PORT = 4832;
const CENSUS_PORT = 4833;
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
const PROFILE = "/home/hatch/workspace/.flow-profile-staging-post";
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

const ACCOUNT = "Stagingpost" + String(Date.now()).slice(-6);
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
await step("0.7", "seed: scout tech + 2 probes + stocked + Defense 5 + chaingun/thunder packs + ship parked at home", async () => {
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
  st.turretPacks = { packs: { chaingun: 1, "thunder-turret": 1 }, building: [], fielded: [] };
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
  if (!(await waitTestId("arrival-page", 15000))) {
    const door = (await testIdPresent("cradle-return-to-avatar").catch(() => false)) ? "cradle-return-to-avatar" : "return-to-avatar";
    if (!(await waitTestId(door, 30000))) return fail("no return door stood after landing");
    await tapTestId(door);
    if (!(await waitTestId("arrival-page", 30000))) return fail("the arrival page never opened from the return door");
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

await step("2.2", "PLANT: the build panel's staging section plants the post where he stands", async () => {
  await closeBench();
  if (!(await openBuildPanel())) return fail("the build panel never opened on the arrival ground");
  if (!(await waitTestId("ground-build-staging", 15000))) return fail("no staging section in the build panel — the plant door is missing where he stands");
  const ledger = await tidText("staging-plant-ledger");
  const before = (await readGame())?.resources?.supplies;
  if (!ledger || !/NEED: 100/.test(ledger) || !new RegExp(`HAVE: ${Math.floor(before)} in the colony stores`).test(ledger) || !/SHORT: 0/.test(ledger)) {
    return fail(`plant ledger reads wrong (stores ${before}): ${JSON.stringify(ledger)}`);
  }
  await tapTestId("staging-plant");
  const g = await waitSave((s) => Object.keys(s.stagingPosts ?? {}).length === 1);
  if (!g) return fail("no staging post in the save after the plant tap");
  const post = Object.values(g.stagingPosts ?? {})[0];
  const stand = g.presence?.stand;
  const dist = Math.hypot(post.x - (stand?.x ?? 0), post.z - (stand?.z ?? 0));
  const supplies = g.resources?.supplies;
  const book = g.waypoints?.["xw:grays-world"];
  const mark = (book?.list ?? []).find((w) => w.name === "Staging Post");
  await screenshot(page, `${OUT}/plant-post-standing.png`);
  // The save is the server's truth; the scene joins on the client's
  // own refresh — poll the live scene for the post's box.
  let inWorld = false;
  for (let i = 0; i < 18 && !inWorld; i++) {
    const boxes = await probeBoxes();
    inWorld = Array.isArray(boxes) && boxes.includes(`sp-box-${post.id}`);
    if (!inWorld) await sleep(2500);
  }
  return post.groundId === "xw:grays-world" && Math.abs(supplies - (before - 100)) < 2 && mark && Math.abs(mark.x - post.x) < 0.01 && inWorld
    ? pass(`post ${post.id} at (${post.x}, ${post.z}), stand dist ${dist.toFixed(1)} m, supplies ${before}→${supplies}, waypoint set, box in the live scene`)
    : fail(`post=${JSON.stringify(post).slice(0, 140)} supplies=${supplies} (before ${before}) mark=${JSON.stringify(mark)} inWorld=${inWorld} dist=${dist}`);
});

await step("2.3", "PLANT A TURRET IN REACH: the chaingun deploys on the bare ground beside the post", async () => {
  await tapTestId("ground-build-kind-chaingun");
  await sleep(800);
  const deployBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-build-deploy"]'); return e ? { disabled: !!e.disabled } : null; })()`).catch(() => null);
  if (!deployBtn) return fail("no deploy button in the panel");
  if (deployBtn.disabled) {
    const gate = await tidText("ground-build-gate");
    return fail(`deploy disabled on the bare ground — gate says: ${gate}`);
  }
  await tapTestId("ground-build-deploy");
  const g = await waitSave((s) => (s.turretPacks?.fielded ?? []).some((f) => f.kind === "chaingun"));
  if (!g) return fail("no chaingun fielded in the save after deploy");
  const f = g.turretPacks.fielded.find((x) => x.kind === "chaingun");
  const post = Object.values(g.stagingPosts ?? {})[0];
  if (!post) return fail("no post standing — the plant (2.2) never landed");
  const d = Math.hypot(f.groundPos.x - post.x, f.groundPos.z - post.z);
  return f.spotId === "xw:grays-world" && d <= 150
    ? pass(`chaingun fielded at (${f.groundPos.x}, ${f.groundPos.z}) — ${d.toFixed(1)} m from the post, inside the 150 m feed reach`)
    : fail(`fielded=${JSON.stringify(f).slice(0, 160)} dist=${d}`);
});

await step("2.4", "the build clock lands: the chaingun stands (30 s flat)", async () => {
  const t0 = Date.now();
  let auto = null;
  while (Date.now() - t0 < 60000) {
    auto = await probeAuto();
    const gun = (auto?.turrets ?? []).find((t) => t.kind === "chaingun");
    if (gun && !gun.building) break;
    await sleep(3000);
  }
  const gun = (auto?.turrets ?? []).find((t) => t.kind === "chaingun");
  return gun && !gun.building
    ? pass("chaingun standing in the auto layer, no longer building")
    : fail(`auto=${JSON.stringify(auto).slice(0, 200)}`);
});

await step("2.5", "DRY FIGHT: on the empty post the chaingun stands silent and says so — it never fires", async () => {
  // Close the panel so the fight door stands clear.
  await tapTestId("ground-build-open").catch(() => {});
  await sleep(600);
  if (!(await testIdPresent("ground-fight-start"))) return fail("no First fight door on the arrival ground");
  await tapTestId("ground-fight-start");
  await sleep(2000);
  const f0 = await probeFight();
  if (!f0 || f0.phase !== "fighting") return fail(`fight never started — probe says ${JSON.stringify(f0).slice(0, 120)}`);
  const post = await readPost();
  if (!post) return fail("no post standing — the plant (2.2) never landed");
  const key = `sp:${post.id}`;
  const t0 = Date.now();
  let auto = null;
  let drySeen = false;
  while (Date.now() - t0 < 120000) {
    auto = await probeAuto();
    const gun = (auto?.turrets ?? []).find((t) => t.kind === "chaingun");
    if (gun?.dry) { drySeen = true; break; }
    await sleep(3000);
  }
  const gun = (auto?.turrets ?? []).find((t) => t.kind === "chaingun");
  const depot = (auto?.depots ?? []).find((d) => d.bunkerId === key);
  await screenshot(page, `${OUT}/dry-fight.png`);
  return drySeen && gun.shots === 0 && depot && depot.stockpile === 0 && gun.bunkerId === key
    ? pass(`chaingun dry on the post's empty store: shots=0, its feed key is the post (${key}), the post's depot struck at 0`)
    : fail(`dry=${drySeen} gun=${JSON.stringify(gun)} depot=${JSON.stringify(depot)}`);
});

await step("2.6", "FLY HOME from the bench — the way home is unconditional", async () => {
  await tapTestId("arrival-bench-toggle");
  await sleep(800);
  if (!(await testIdPresent("arrival-fly-home"))) return fail("no Fly home door in the bench");
  await tapTestId("arrival-fly-home");
  await sleep(4000);
  let g = await readGame();
  if (!g?.soloFlight || g.soloFlight.kind !== "home") return fail(`save soloFlight=${JSON.stringify(g?.soloFlight ?? null).slice(0, 120)}`);
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  raw.games[raw.activeGameId].soloFlight.arrivesAt = Date.now() - 1000;
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(8000);
  g = await waitSave((s) => !s.soloFlight && s.presence?.stand?.groundId === "bh-home", 60000);
  return g ? pass("home again — stand on bh-home, no crossing standing") : fail("the home landing never settled in the save");
});

await step("2.7", "FLY TO YOUR STAGING POST: the sheet offers the post door, and the crossing lands ON it", async () => {
  if (!(await openWorldTab())) return fail("world stage never stood");
  if (!(await openPlanetSheet("grays-world"))) return fail("the Grays' sheet never opened");
  if (!(await waitTestId("planet-fly-to-post", 20000))) return fail("no Fly-to-post door on the Grays sheet though a post stands there");
  const post = await readPost();
  await tapTestId("planet-fly-to-post");
  await sleep(4000);
  let g = await readGame();
  const flight = g?.soloFlight;
  if (!flight || flight.kind !== "out" || !flight.landAt) return fail(`save soloFlight=${JSON.stringify(flight ?? null).slice(0, 160)}`);
  if (flight.landAt.x !== post.x || flight.landAt.z !== post.z) {
    return fail(`landAt=${JSON.stringify(flight.landAt)} != post (${post.x}, ${post.z})`);
  }
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  raw.games[raw.activeGameId].soloFlight.arrivesAt = Date.now() - 1000;
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(8000);
  g = await waitSave((s) => !s.soloFlight && s.presence?.stand?.groundId === "xw:grays-world", 60000);
  const stand = g?.presence?.stand;
  return stand && stand.x === post.x && stand.z === post.z && /staging post/i.test(stand.groundLabel ?? "")
    ? pass(`landed ON the post: stand (${stand.x}, ${stand.z}) = the post's ground, label "${stand.groundLabel}"`)
    : fail(`stand=${JSON.stringify(stand).slice(0, 160)}`);
});

await step("2.8", "STOCK: haul 500 into the post — the store and the stores both move", async () => {
  await closeStandingWindows();
  if (!(await waitTestId("arrival-page", 15000))) {
    const door = (await testIdPresent("cradle-return-to-avatar").catch(() => false)) ? "cradle-return-to-avatar" : "return-to-avatar";
    if (!(await waitTestId(door, 30000))) return fail("no return door stood after the post landing");
    await tapTestId(door);
    if (!(await waitTestId("arrival-page", 30000))) return fail("the arrival page never reopened");
  }
  await sleep(3000);
  await closeBench();
  if (!(await openBuildPanel())) return fail("the build panel never opened");
  if (!(await waitTestId("staging-post-ledger", 15000))) return fail("the standing post's ledger never stood in the panel");
  const before = (await readGame())?.resources?.supplies;
  await tapTestId("staging-stock-500");
  const g = await waitSave((s) => Object.values(s.stagingPosts ?? {})[0]?.store === 500);
  if (!g) return fail("the post's store never reached 500 in the save");
  const supplies = g.resources?.supplies;
  let ledger = null;
  for (let i = 0; i < 18; i++) {
    ledger = await tidText("staging-post-ledger");
    if (ledger && /STORE: 500/.test(ledger)) break;
    await sleep(2500);
  }
  return Math.abs(supplies - (before - 500)) < 2 && ledger && /STORE: 500/.test(ledger)
    ? pass(`store 0→500, colony supplies ${before}→${supplies}, panel ledger reads "${ledger.replace(/\s+/g, " ").slice(0, 90)}"`)
    : fail(`supplies=${supplies} (before ${before}) ledger=${JSON.stringify(ledger)}`);
});

await step("2.85", "RE-ENTER: fly home and back to the post — a fresh mount strikes the guns' ledgers off the stocked store", async () => {
  // THE STRIKE GRAIN (the bunker's own law): a fight's feed ledger
  // strikes when a gun takes its seat — at the mount, or when it
  // joins mid-session — from the store as it then stands. The
  // chaingun seated at this mount BEFORE the stocking, so this
  // session's post ledger stands struck at 0 however full the post
  // now is. Re-entering the ground re-reads the store — the same
  // way a stocked bunker's next fight eats from the new depot.
  await tapTestId("ground-build-open").catch(() => {});
  await sleep(500);
  await tapTestId("arrival-bench-toggle").catch(() => {});
  await sleep(800);
  if (!(await testIdPresent("arrival-fly-home"))) return fail("no Fly home door for the re-entry");
  await tapTestId("arrival-fly-home");
  await sleep(4000);
  let raw = JSON.parse(await readFile(savePath, "utf-8"));
  if (raw.games[raw.activeGameId].soloFlight) raw.games[raw.activeGameId].soloFlight.arrivesAt = Date.now() - 1000;
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(8000);
  const home = await waitSave((s) => !s.soloFlight && s.presence?.stand?.groundId === "bh-home", 60000);
  if (!home) return fail("the re-entry's home landing never settled");
  if (!(await openWorldTab())) return fail("world stage never stood for the re-entry");
  if (!(await openPlanetSheet("grays-world"))) return fail("the Grays' sheet never reopened");
  if (!(await waitTestId("planet-fly-to-post", 20000))) return fail("the post door never stood for the re-entry");
  await tapTestId("planet-fly-to-post");
  await sleep(4000);
  raw = JSON.parse(await readFile(savePath, "utf-8"));
  if (raw.games[raw.activeGameId].soloFlight) raw.games[raw.activeGameId].soloFlight.arrivesAt = Date.now() - 1000;
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(8000);
  const post = await readPost();
  const g = await waitSave((s) => !s.soloFlight && s.presence?.stand?.groundId === "xw:grays-world" && s.presence?.stand?.x === post?.x && s.presence?.stand?.z === post?.z, 60000);
  if (!g) return fail("the re-entry never landed back on the post");
  await closeStandingWindows();
  if (!(await waitTestId("arrival-page", 15000))) {
    const door = (await testIdPresent("cradle-return-to-avatar").catch(() => false)) ? "cradle-return-to-avatar" : "return-to-avatar";
    if (!(await waitTestId(door, 30000))) return fail("no return door after the re-entry landing");
    await tapTestId(door);
    if (!(await waitTestId("arrival-page", 30000))) return fail("the arrival page never reopened after the re-entry");
  }
  await sleep(3000);
  await closeBench();
  // The fresh mount struck the chaingun's ledger off the stocked
  // store: the live depot under the post's key must read 500.
  const t0 = Date.now();
  let depot = null;
  while (Date.now() - t0 < 45000) {
    const auto = await probeAuto();
    depot = (auto?.depots ?? []).find((d) => d.bunkerId === `sp:${post.id}`) ?? null;
    if (depot && depot.stockpile === 500) break;
    await sleep(2500);
  }
  return depot && depot.stockpile === 500
    ? pass("re-entered onto the post; the fresh mount struck the post's depot at 500 in the live layer")
    : fail(`the re-struck depot reads ${JSON.stringify(depot)} — want 500`);
});

await step("2.9", "PLANT THE THUNDER beside the stocked post — its rail seat reads the post's store", async () => {
  if (!(await openBuildPanel())) return fail("the build panel never opened for the thunder");
  await tapTestId("ground-build-kind-thunder-turret");
  await sleep(800);
  await tapTestId("ground-build-deploy");
  const g = await waitSave((s) => (s.turretPacks?.fielded ?? []).some((f) => f.kind === "thunder-turret"));
  if (!g) return fail("no thunder fielded in the save after deploy");
  const post = Object.values(g.stagingPosts ?? {})[0];
  const key = `sp:${post.id}`;
  // Wait out its build clock in the live layer.
  const t0 = Date.now();
  let auto = null;
  while (Date.now() - t0 < 60000) {
    auto = await probeAuto();
    const gun = (auto?.turrets ?? []).find((t) => t.kind === "thunder-turret");
    if (gun && !gun.building) break;
    await sleep(3000);
  }
  const depot = (auto?.depots ?? []).find((d) => d.bunkerId === key);
  const chain = (auto?.turrets ?? []).find((t) => t.kind === "chaingun");
  if (!depot || depot.stockpile !== 500) return fail(`the post's depot in the live layer reads ${JSON.stringify(depot)} — want 500 under ${key}`);
  if (!chain || chain.bunkerId !== key) return fail(`the chaingun's feed key reads ${chain?.bunkerId} — want the post's ${key}`);
  // The rail: the thunder's seat must read READY (fed), never NO FEED.
  await tapTestId("ground-build-open").catch(() => {});
  await sleep(500);
  if (!(await openRail())) return fail("the rail never opened for the optics toggle");
  await tapTestId("ground-optics-open");
  const thunder = g.turretPacks.fielded.find((f) => f.kind === "thunder-turret");
  const seatId = `ground-optics-seat-gp-${thunder.id}`;
  if (!(await waitTestId(seatId, 20000))) return fail(`the thunder's rail seat (${seatId}) never stood`);
  const seatText = await tidText(seatId);
  await screenshot(page, `${OUT}/rail-fed.png`);
  return seatText && /READY/.test(seatText) && !/NO FEED/.test(seatText)
    ? pass(`post depot struck at 500 in the live layer; both guns carry the post's feed key; the thunder's rail seat reads READY`)
    : fail(`seat reads: ${JSON.stringify(seatText)}`);
});

await step("2.10", "FED FIGHT: the chaingun fires on the post's store — and the store pays per shot", async () => {
  await tapTestId("ground-optics-open").catch(() => {});
  await sleep(500);
  if (!(await testIdPresent("ground-fight-start"))) return fail("no First fight door for the fed fight");
  await tapTestId("ground-fight-start");
  await sleep(2000);
  const post = await readPost();
  const key = `sp:${post.id}`;
  const t0 = Date.now();
  let auto = null;
  let fired = false;
  while (Date.now() - t0 < 120000) {
    auto = await probeAuto();
    const chain = (auto?.turrets ?? []).find((t) => t.kind === "chaingun");
    if (chain && chain.shots >= 1) { fired = true; break; }
    await sleep(2500);
  }
  const chain = (auto?.turrets ?? []).find((t) => t.kind === "chaingun");
  const thunder = (auto?.turrets ?? []).find((t) => t.kind === "thunder-turret");
  const depot = (auto?.depots ?? []).find((d) => d.bunkerId === key);
  const expected = 500 - 5 * (chain?.shots ?? 0) - 8 * (thunder?.shots ?? 0);
  await screenshot(page, `${OUT}/fed-fight.png`);
  return fired && depot && Math.abs(depot.stockpile - expected) < 0.01
    ? pass(`chaingun fired ${chain.shots} shot(s) off the post; the live depot reads ${depot.stockpile} = 500 − 5×${chain.shots} − 8×${thunder?.shots ?? 0} (roster prices, drawn exactly)`)
    : fail(`fired=${fired} chain=${JSON.stringify(chain)} depot=${JSON.stringify(depot)} expected=${expected}`);
});

await step("2.11", "STRIKE: the post comes down — its store comes home whole, its mark leaves the book", async () => {
  // The strike is a ground verb like any other: the panel opens
  // where he stands (the fight behind it is the ground's business;
  // the post's books are the colony's). The save's store still
  // reads the full 500 — a fight's draws are session-local and
  // never wrote back, the bunker grain — so the strike brings
  // the whole 500 home.
  if (await testIdPresent("arrival-down-report")) {
    await tapTestId("arrival-drop-back-in");
    await sleep(4000);
  }
  if (!(await openBuildPanel())) return fail("the build panel never opened for the strike");
  if (!(await waitTestId("staging-post-ledger", 15000))) return fail("the post's ledger never stood for the strike");
  const before = (await readGame())?.resources?.supplies;
  await tapTestId("staging-strike");
  const g = await waitSave((s) => Object.keys(s.stagingPosts ?? {}).length === 0);
  if (!g) return fail("the post still stands in the save after the strike tap");
  const after = g.resources?.supplies;
  const book = g.waypoints?.["xw:grays-world"];
  const markGone = !(book?.list ?? []).some((w) => w.name === "Staging Post");
  const logHit = (g.log ?? []).some((l) => typeof l === "string" && l.includes("Staging post struck") && l.includes("500 supplies back"));
  await screenshot(page, `${OUT}/struck.png`);
  return Math.abs(after - (before + 500)) < 2 && markGone && logHit
    ? pass(`struck: supplies ${Math.floor(before)}→${Math.floor(after)} (the 500 store home whole; the 100 frame stays spent), the waypoint left the book, the colony log carries the receipt`)
    : fail(`before=${before} after=${after} markGone=${markGone} logHit=${logHit}`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[sp] ===== STAGING POST DRIVE (${MODE}): ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[sp] exception: ${e}`);
await writeFile(`${OUT}/drive-results-${MODE}.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, mode: MODE, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
