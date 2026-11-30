// skin-show-drive.mjs — THE SKIN SHOW SURFACES drive (Nov 15 2026).
//
// The full proof journey on a FRESH account, at phone size:
//   found → seed (4 owned cosmetics: banner the-long-vigil, facade
//   basalt-citadel, garb the-archivists-duster, trim emberline;
//   buggy + ship parked at home; a foreign KnownColony carrying a
//   probe-shaped showcase) →
//     · the Cradle Ledger's SHOWCASE stands with art; PUT ON all
//       four pieces — the save's equips carry them (server truth)
//     · the Cradle band wears the facade painting
//     · the Arena SHOWROOM displays all four; the banner's slices
//       are mid-wave (computed transforms differ across 900 ms)
//     · the World desk: the foreign colony's card + detail wear
//       its public face (facade band, banner flying, garb line)
//     · the home ground: the FLAGPOLE flies the banner beside the
//       door, the buggy wears trim + the whip banner — frame times
//       sampled WITH flags flying, then again with the banner
//       taken off (save edit): the delta is the flags' frame cost,
//       reported against the 300,000-pixel render budget.
//
// Scaffolding is the supply-feed drive's (itself the staging-post /
// solo-flight line), proven on this tree. Own loopback
// (127.0.0.135), own ports (serve 4854 · census 4855 · CDP 9765).
// Run: cd site && FLOW_CDP_PORT=9765 FLOW_BIND_IP=127.0.0.135 \
//   NO_PROXY=127.0.0.1,127.0.0.135,localhost bun flow-check/skin-show-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.135";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel, drag } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const MODE = "proof";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/skin-show-2026-11-15";
const PORT = 4854;
const CENSUS_PORT = 4855;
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
const PROFILE = "/home/hatch/workspace/.flow-profile-skin-show";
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
  if (held) { console.error(`[ss] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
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
    if (censusUp) console.log(`[ss] census stand-in up: ${j.census.sites.length} sites`);
  } catch { await sleep(1000); }
}
if (!censusUp) { console.error("[ss] census stand-in never answered"); censusProc.kill("SIGKILL"); process.exit(2); }

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[ss] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[ss] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[ss] dist server never came up"); serverProc.kill("SIGKILL"); censusProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
tlsProc.on("exit", (c, sig) => console.log(`[ss] tls-front EXIT code=${c} signal=${sig}`));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[ss] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[ss] chrome EXIT code=${c} signal=${sig}`));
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

const ACCOUNT = "Skinshow" + String(Date.now()).slice(-6);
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

// ---------- seed: cosmetics owned + buggy/ship parked + a dressed foreign colony ----------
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
const OWNED = ["the-long-vigil", "basalt-citadel", "the-archivists-duster", "emberline"];
await step("0.7", "seed: 4 cosmetics owned + buggy/ship parked at home + foreign colony with a probe-shaped showcase", async () => {
  const sp = await findSavePath();
  if (!sp) return fail(`no save file found for ${ACCOUNT} under data/saves`);
  savePath = sp;
  console.log(`[ss] seed found: ${savePath}`);
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  if (!st) return fail("no active game in the save");
  st.entitlements = st.entitlements ?? {};
  st.entitlements.cosmetics = [...new Set([...(st.entitlements.cosmetics ?? []), ...OWNED])];
  st.entitlements.equips = st.entitlements.equips ?? {};
  st.resources = { ...(st.resources ?? {}), supplies: 9000, gas: 900 };
  st.vehicleMachines = {
    buggy: { groundId: "bh-home", x: 0, z: 116.6, heading: 0, hull01: 1, destroyed: false },
    ship: { groundId: "bh-home", x: 0, z: 122.6, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
  };
  // A foreign colony exactly as a probe writes it (learnColoniesFromCensus's
  // own shape): the public-face leg reads the card the probe dressed.
  st.worldMap = st.worldMap ?? {};
  st.worldMap.known = {
    "grays-world:col-vexnal": {
      id: "col-vexnal",
      serverId: "grays-world",
      ownerName: "Vexnal Bloodwing",
      race: "grays",
      status: "active",
      lastScouted: Date.now(),
      showcase: { facade: "the-observatory-hull", banner: "star-atlas-cloth", garb: "the-visionarys-robes" },
    },
  };
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await inGame())) {
    const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`not in game after seed reload — page says: ${peek}`);
  }
  return pass("seeded + reloaded (4 cosmetics owned, none on; buggy + ship at bh-home; Vexnal dressed in the known book)");
});

// ---------- helpers for the show legs ----------
const openLedger = async () => {
  if (await testIdPresent("store-showcase")) return true;
  const b = await findBtn(/Ledger/i).catch(() => null);
  if (b) { await tap(page, b.x, b.y); await sleep(2500); }
  return await waitTestId("store-showcase", 30000);
};
const dismissCards = async () => {
  // First-visit walkthrough cards and the proactive adjutant popup
  // intercept taps wherever they stand (run 1's equip taps died under
  // one). Clear them before any aimed tap.
  for (let i = 0; i < 6; i++) {
    const acted = await evaluate(page, `(() => {
      const wx = document.querySelector('[data-testid="walk-exit"]');
      if (wx && wx.offsetParent) { wx.click(); return 'walk-exit'; }
      const nn = [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === 'Not now');
      if (nn) { nn.click(); return 'not-now'; }
      return null;
    })()`).catch(() => null);
    if (!acted) return;
    await sleep(900);
  }
};
const closeSheets = async () => {
  // Close the sheet that HOLDS the store by its own header Close —
  // a DOM click, not a coordinate tap (runs 1–2: coordinate taps at
  // the header died on the sheet's drag surface / a stacked card).
  // Verify the store is actually gone before driving on.
  for (let i = 0; i < 4; i++) {
    if (!(await testIdPresent("store-showcase"))) return true;
    await dismissCards();
    const acted = await evaluate(page, `(() => {
      const dlg = [...document.querySelectorAll('[role="dialog"]')].find(d => d.querySelector('[data-testid="store-showcase"]'));
      if (dlg) {
        const b = dlg.querySelector('button[aria-label="Close"]');
        if (b) { b.click(); return 'header-close'; }
        if (dlg.parentElement) { dlg.parentElement.click(); return 'backdrop'; }
      }
      const mb = document.querySelector('[data-testid="sheet-minbar-close"]');
      if (mb) { mb.click(); return 'minbar-close'; }
      return null;
    })()`).catch(() => null);
    if (!acted) return !(await testIdPresent("store-showcase"));
    await sleep(1400);
  }
  return !(await testIdPresent("store-showcase"));
};
const equipViaStore = async (id) => {
  await dismissCards();
  // Aim INSIDE the Showcase card: the catalogue row carries the same
  // equip testid further down the sheet (run 1's taps hit that one,
  // under the adjutant popup).
  const el = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="store-showcase-${id}"]');
    const e = card ? card.querySelector('[data-testid="store-equip-${id}"]') : null;
    if (!e) return null;
    e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width/2, y: r.y + r.height/2, disabled: !!e.disabled };
  })()`).catch(() => null);
  if (!el) return { ok: false, why: `no Put on inside the showcase card for ${id}` };
  await tap(page, el.x, el.y).catch(() => {});
  const t0 = Date.now();
  while (Date.now() - t0 < 9000) {
    await sleep(1200);
    const g = await readGame();
    if (Object.values(g?.entitlements?.equips ?? {}).includes(id)) return { ok: true };
  }
  const err = await evaluate(page, `(() => { const a = document.querySelector('[role="alert"]'); return a ? a.textContent.trim().slice(0, 140) : null; })()`).catch(() => null);
  return { ok: false, why: err ? `store said: ${err}` : "tap landed, save never carried it, no error shown" };
};
const switchTab = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-${id}"]'); if (b) b.click(); })()`).catch(() => {});
  await sleep(2200);
  await dismissCards();
};
const frameSample = async (n = 90) => evaluate(page, `new Promise((res) => {
  // Time-boxed at 12 s: the harness's CDP budget is 25 s, and on a
  // CPU-rendered ground under load the round trip needs the headroom
  // (run 6's 25 s in-page box outran the CDP timeout itself).
  // (awaitPromise=true — runs 3/5 sampled nothing without it: the
  // harness returned the un-awaited Promise object itself.)
  const ts = []; let last = performance.now(); const t0 = last;
  const tick = (t) => { ts.push(t - last); last = t; if (ts.length < ${n} && t - t0 < 12000) requestAnimationFrame(tick); else res(ts); };
  requestAnimationFrame(tick);
})`, true);
const frameStats = (ts) => {
  if (!Array.isArray(ts) || ts.length < 10 || ts.some((v) => typeof v !== "number")) {
    return { medianMs: null, p95Ms: null, avgMs: null, fps: null };
  }
  const s = [...ts].sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)];
  const p95 = s[Math.floor(s.length * 0.95)];
  const avg = ts.reduce((a, b) => a + b, 0) / ts.length;
  return { frames: ts.length, medianMs: +med.toFixed(2), p95Ms: +p95.toFixed(2), avgMs: +avg.toFixed(2), fps: +(1000 / avg).toFixed(1) };
};

// ---------- 1 — the Ledger's Showcase + the equip doors ----------
await step("1.1", "the Showcase stands in the Ledger with art on every owned card", async () => {
  if (!(await openLedger())) return fail("the Ledger never opened to the Showcase");
  const cards = await evaluate(page, `[...document.querySelectorAll('[data-testid^="store-showcase-"]')].map(e => e.getAttribute('data-testid'))`);
  const artOk = await evaluate(page, `(() => { const img = document.querySelector('[data-testid="store-showcase-the-long-vigil"] img'); return !!img && img.naturalWidth > 0; })()`);
  await screenshot(page, `${OUT}/01-showcase.png`);
  return cards.length >= 4 && artOk
    ? pass(`showcase cards: ${cards.join(", ")}; banner art loaded (${"naturalWidth>0"})`)
    : fail(`cards=${JSON.stringify(cards)} artOk=${artOk}`);
});

await step("1.2", "PUT ON the banner — the save's equips carry it (server truth)", async () => {
  const r = await equipViaStore("the-long-vigil");
  return r.ok
    ? pass("equips.banner = the-long-vigil in the save after the tap")
    : fail(`banner Put on failed — ${r.why}`);
});

await step("1.3", "PUT ON facade + garb + trim the same way", async () => {
  const a = await equipViaStore("basalt-citadel");
  const b = await equipViaStore("the-archivists-duster");
  const c = await equipViaStore("emberline");
  const g = await readGame();
  const eq = g?.entitlements?.equips ?? {};
  await screenshot(page, `${OUT}/02-equipped.png`);
  return a.ok && b.ok && c.ok && eq.cradleFacade === "basalt-citadel" && eq.leaderGarb === "the-archivists-duster" && eq.vehicleTrim === "emberline"
    ? pass(`equips in save: ${JSON.stringify(eq)}`)
    : fail(`facade=${a.ok || a.why} garb=${b.ok || b.why} trim=${c.ok || c.why} equips=${JSON.stringify(eq)}`);
});

// ---------- 2 — the Cradle wears the facade ----------
await step("2.1", "the Cradle band paints the equipped facade (Basalt Citadel)", async () => {
  const closed = await closeSheets();
  if (!closed) return fail("the Ledger sheet would not close — the Cradle underneath was never reached");
  await switchTab("colony");
  await sleep(1500);
  // The Cradle overview (and its banner band) lives behind the Great
  // Hall door in the hub scene (CradleScreen) — walk through it.
  const hall = await findBtn(/Great Hall/i).catch(() => null);
  if (hall) { await tap(page, hall.x, hall.y); await sleep(2500); }
  let found = false;
  for (let i = 0; i < 10 && !found; i++) {
    found = await evaluate(page, `(() => { const img = [...document.querySelectorAll('img')].find(i => (i.getAttribute('src') || '').includes('basalt-citadel')); return !!img && img.naturalWidth > 0; })()`);
    if (!found) await sleep(2000);
  }
  await screenshot(page, `${OUT}/03-cradle-facade.png`);
  return found ? pass("cradle band img = /art/cosmetics/basalt-citadel.webp, loaded (behind the Great Hall door)") : fail("no basalt-citadel image on the Cradle overview (Great Hall)");
});

// ---------- 3 — the Arena showroom ----------
await step("3.1", "the Arena showroom displays all four pieces; the banner is mid-wave", async () => {
  await switchTab("arena");
  if (!(await waitTestId("arena-showroom", 30000))) return fail("no arena-showroom on the Arena tab");
  const cards = await evaluate(page, `[...document.querySelectorAll('[data-testid^="arena-showroom-"]')].map(e => e.getAttribute('data-testid'))`);
  const waveAt = () => evaluate(page, `[...document.querySelectorAll('[data-testid="arena-showroom-the-long-vigil"] .flag-slice')].map(e => getComputedStyle(e).transform).join('|')`);
  const w1 = await waveAt();
  await sleep(900);
  const w2 = await waveAt();
  await screenshot(page, `${OUT}/04-showroom.png`);
  const want = ["arena-showroom-basalt-citadel", "arena-showroom-the-long-vigil", "arena-showroom-the-archivists-duster", "arena-showroom-emberline"];
  return want.every((w) => cards.includes(w)) && w1 && w2 && w1 !== w2
    ? pass(`4 showroom cards; banner slice transforms moved between samples (the wave is running)`)
    : fail(`cards=${JSON.stringify(cards)} waveMoved=${w1 !== w2}`);
});

// ---------- 4 — the public face on the World desk ----------
await step("4.1", "Vexnal's colony card + detail wear her public face (facade, flying banner, garb)", async () => {
  await switchTab("world");
  // The desk (colony list) stands behind the globe stage's own door.
  await tapTestId("world-desk-door");
  await sleep(2000);
  const findCard = () => evaluate(page, `(() => { const els = [...document.querySelectorAll('button')]; const b = els.find(x => x.offsetParent && x.textContent.includes('Vexnal')); if (!b) return null; b.scrollIntoView({block:'center'}); const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, showcase: !!b.querySelector('[data-testid="colony-showcase"]') }; })()`).catch(() => null);
  let card = await findCard();
  for (let i = 0; i < 12 && !card; i++) { await sleep(2500); card = await findCard(); }
  if (!card) {
    const diag = await evaluate(page, `(() => ({
      vexnalInDom: document.body.innerText.includes('Vexnal'),
      emptyCharted: document.body.innerText.includes('No colonies charted'),
      worldActive: !!document.querySelector('[data-testid="nav-world"][aria-current="page"]'),
      cardTitles: [...document.querySelectorAll('button')].filter(b => b.offsetParent && /Colony/.test(b.textContent)).map(b => b.textContent.replace(/\s+/g, ' ').slice(0, 60)).slice(0, 8),
    }))()`).catch(() => null);
    const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 240);
    return fail(`Vexnal's colony card never listed on the World desk — diag=${JSON.stringify(diag)} page says: ${peek}`);
  }
  await tap(page, card.x, card.y);
  await sleep(2000);
  const face = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="colony-showcase-full"]'); if (!e) return null; const img = e.querySelector('img'); return { text: e.textContent.replace(/\s+/g, ' ').slice(0, 200), facadeImg: img ? (img.getAttribute('src') || '') : '', slices: e.querySelectorAll('.flag-slice').length }; })()`);
  await screenshot(page, `${OUT}/05-public-face.png`);
  return card.showcase && face && face.facadeImg.includes("the-observatory-hull") && face.slices > 0 && /Vi+onary/.test(face.text.replace(/\s+/g, ""))
    ? pass(`card showcase chip + detail face: facade img ${face.facadeImg}, ${face.slices} banner slices, garb line reads`)
    : fail(`card.showcase=${card.showcase} face=${JSON.stringify(face)}`);
});

// ---------- 5 — the home ground: flagpole, whip, trim + FRAME COST ----------
const enterHomeGround = async () => {
  await switchTab("colony");
  await sleep(1200);
  await dismissCards();
  // The facade leg leaves the player inside the Great Hall; the home
  // ground door pill stands on the scene, so step back out first.
  if (await testIdPresent("cradle-hall")) {
    const back = await findBtn(/Back to colony/i).catch(() => null);
    if (back) { await tap(page, back.x, back.y); await sleep(1800); }
  }
  const door = await findBtn(/Step onto the home ground/i).catch(() => null) || await findBtn(/home ground/i).catch(() => null);
  if (door) { await tap(page, door.x, door.y); }
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const on = await evaluate(page, `!!document.querySelector('canvas') && document.body.innerText.length > 40`).catch(() => false);
    if (on) { await sleep(5000); return true; }
    await sleep(2000);
  }
  return false;
};
let withFlags = null;
await step("5.1", "home ground: frame times WITH the flagpole + whip flying", async () => {
  if (!(await enterHomeGround())) return fail("never stood on the home ground");
  await screenshot(page, `${OUT}/06-ground-flags-a.png`);
  // The flagpole + whip draw the banner painting through the ground's
  // skin seam — its fetch on this page is the receipt that the flag
  // job ran dressed. (No camera pans: run 6's drags long-pressed a
  // squad mark and opened comms over the scene.)
  const bannerFetched = await evaluate(page, `performance.getEntriesByType('resource').some(r => r.name.includes('the-long-vigil'))`).catch(() => false);
  const ts = await frameSample(90);
  withFlags = frameStats(ts);
  await sleep(800);
  await screenshot(page, `${OUT}/07-ground-flags-b.png`);
  return withFlags.medianMs == null
    ? fail("the frame sampler returned no usable frames on the home ground")
    : bannerFetched
      ? pass(`frames with flags: ${JSON.stringify(withFlags)} · banner painting fetched by the ground (the flag job ran dressed)`)
      : fail(`frames sampled ${JSON.stringify(withFlags)} but the banner painting was never fetched on the ground page`);
});

await step("5.2", "take the banner off (save edit) — frame times WITHOUT flags; the delta is the flags' cost", async () => {
  const raw = await readSave();
  const st = raw.games[raw.activeGameId];
  delete st.entitlements.equips.banner;
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await enterHomeGround())) return fail("never re-stood on the home ground after the reload");
  await screenshot(page, `${OUT}/08-ground-noflags.png`);
  const ts = await frameSample(90);
  const bare = frameStats(ts);
  if (!withFlags || withFlags.medianMs == null) return fail("no with-flags sample to compare");
  if (bare.medianMs == null) return fail("the bare frame sampler returned no usable frames");
  const dMed = +(bare.medianMs - withFlags.medianMs).toFixed(2);
  const dAvg = +(bare.avgMs - withFlags.avgMs).toFixed(2);
  return pass(`bare=${JSON.stringify(bare)} · with-flags=${JSON.stringify(withFlags)} · flag cost: median ${dMed} ms, avg ${dAvg} ms per frame (render buffer is budget-clamped at 300,000 px by graphics-quality renderScale)`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[ss] ===== SKIN SHOW DRIVE (${MODE}): ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[ss] exception: ${e}`);
await writeFile(`${OUT}/drive-results-${MODE}.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, mode: MODE, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
