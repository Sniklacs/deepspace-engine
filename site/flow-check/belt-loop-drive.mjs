// belt-loop-drive.mjs — THE BELT LOOP drive (Nov 12 2026).
//
// The owner's live walk on TEST 1b53b33 failed at every joint of the
// belt loop: the transit set him down somewhere anonymous ("I didn't
// even get to a rock — I landed, but I don't know where I am"), the
// rock showed nothing, his ship offered no board door ("Work the
// Ashen Eye" was the only offer at his own ship), a pack taken off
// the rack vanished from his world, and nothing anywhere would plant.
// This drive flies the WHOLE loop at phone size (390×844) and
// convicts or clears each joint in order:
//   found → seed (scout "Ashen Eye" + extractor packs + rack) →
//   the rack truth in the shell container → home ground → the board
//   door at the ship → takeoff + climb (camera samples ride along
//   for the flight-camera field log — observation only) → orbit
//   stand → pick a ROCK (waypoint ruling) → transit → arrival AT
//   the rock → cut → park = home → reboard → Victor destination →
//   the rock page (claim, cut, the door out) → Circuit → a site
//   ground → carry → plant at a deposit → leave by the door.
// Scaffolding (found/settle/seed/ground entry/board-by-window/
// touch takeoff) is the belt-window drive's, proven on this tree;
// the site legs are the site-extractor drive's pattern. Own
// loopback (127.0.0.105), own ports (serve 4815 · CDP 9735).
// Run: cd site && FLOW_CDP_PORT=9735 FLOW_BIND_IP=127.0.0.105 \
//   NO_PROXY=127.0.0.1,127.0.0.105,localhost bun flow-check/belt-loop-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.105";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/belt-loop-2026-11-12";
const PORT = 4815;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-belt-loop";
const W = 390, H = 844, DSF = 2.625;
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
const exceptions = [];
const camSamples = [];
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
const hasTestId = testIdPresent;
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(2000); }
  return false;
};
const tidText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
const tidVisible = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden"; })()`).catch(() => false);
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
const altRead = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-altitude"]'); return e ? e.textContent : null; })()`).catch(() => null);
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const doorAt = () => probe(`({ x: g.scene.door.x, z: g.scene.door.z })`);
const vehNote = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-note"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
// CAMERA SAMPLES (flight-camera field log — observation only, the
// follow-on crew's evidence): camera/hero yaw vs the ship's heading,
// from the seat probe, with a frame beside each sample.
const camSample = async (tag) => {
  const s = await seatProbe().catch(() => null);
  const rec = { tag, at: new Date().toISOString(), poseYaw: s?.pose?.yaw ?? null, posePitch: s?.pose?.pitch ?? null, shipHeading: s?.ship?.heading ?? null, shipMode: s?.ship?.mode ?? null, alt: s?.ship?.altitudeM ?? null, mode: s?.mode ?? null };
  camSamples.push(rec);
  await screenshot(page, `${OUT}/cam-${tag}.png`).catch(() => {});
  console.log(`[bl] cam ${tag}: poseYaw=${rec.poseYaw} shipHeading=${rec.shipHeading} alt=${rec.alt} mode=${rec.mode}/${rec.shipMode}`);
  return rec;
};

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
if (!up) { console.error("[bl] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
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

const ACCOUNT = "Beltloop" + String(Date.now()).slice(-6);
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

// ---------- the world-wrap placement step (Nov 10) ----------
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

// ---------- Journey 0 — found (house pattern) ----------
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

// ---------- Journey 0.5 — settle ----------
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

// ---------- seed: a ready scout + extractor packs + a loaded rack ----------
async function findSavePath() {
  const dir = `${SITE_DIR}data/saves`;
  const byName = `${dir}/${ACCOUNT.toLowerCase()}.json`;
  try { await readFile(byName, "utf-8"); return byName; } catch {}
  for (let attempt = 0; attempt < 20; attempt++) {
    try { await readFile(byName, "utf-8"); return byName; } catch {}
    await new Promise((r) => setTimeout(r, 3000));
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
await step("0.7", "seed: ready scout at the door + extractor packs (2 in inventory, 1 on the ship rack)", async () => {
  let sp = await findSavePath();
  if (!sp) {
    const roots = [
      "/home/hatch/workspace/machines-window-wt/site/data/saves",
      "/home/hatch/workspace/wave3-merge-wt/site/data/saves",
      `${SITE_DIR}data/saves`,
    ];
    let donor = null;
    for (const root of roots) {
      const fs2 = (await readdir(root).catch(() => [])).filter((f) => f.endsWith(".json"));
      for (const f of fs2) {
        try {
          const j = JSON.parse(await readFile(`${root}/${f}`, "utf-8"));
          const gst = j && j.games && j.activeGameId ? j.games[j.activeGameId] : null;
          const yard = gst && gst.worldMap && gst.worldMap.shipyard && Array.isArray(gst.worldMap.shipyard.ships) ? gst.worldMap.shipyard.ships : [];
          if (gst && yard.some((sh) => sh && (sh.id === "orbit-drive-scout" || sh.status === "ready"))) { donor = `${root}/${f}`; break; }
        } catch {}
      }
      if (donor) break;
    }
    if (!donor) return fail(`no save file found for ${ACCOUNT} under data/saves (and no donor save to pre-create from)`);
    await mkdir(`${SITE_DIR}data/saves`, { recursive: true });
    sp = `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;
    await writeFile(sp, await readFile(donor, "utf-8"));
    console.log(`[bl] seed pre-created ${sp} from donor ${donor}`);
  }
  savePath = sp;
  console.log(`[bl] seed found: ${savePath}`);
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  if (!st) return fail("no active game in the save");
  st.worldMap = st.worldMap ?? {};
  st.worldMap.shipyard = st.worldMap.shipyard ?? { queue: [], ships: [], seq: 1 };
  st.worldMap.shipyard.ships = [{
    id: "orbit-drive-scout",
    class: "scout",
    raceId: st.race ?? "draconians",
    name: "Ashen Eye",
    status: "ready",
  }];
  st.vehicleMachines = {
    buggy: null,
    ship: { groundId: "bh-home", x: 0, z: 122.6, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
  };
  // THE PACKS (the Nov 12 grain): two built extractor packs in
  // inventory; one of them manifested on the ship's rack — the
  // carriage the planting verb reads.
  const tp = (st.turretPacks && typeof st.turretPacks === "object") ? st.turretPacks : {};
  tp.packs = { ...(tp.packs ?? {}), extractor: 2 };
  tp.building = Array.isArray(tp.building) ? tp.building : [];
  tp.fielded = Array.isArray(tp.fielded) ? tp.fielded : [];
  st.turretPacks = tp;
  const vf = (st.vehicleFits && typeof st.vehicleFits === "object") ? st.vehicleFits : {};
  vf.ship = { ...(vf.ship ?? {}), rack: [{ type: "pack", id: "extractor", qty: 1 }] };
  vf.buggy = { ...(vf.buggy ?? {}) };
  st.vehicleFits = vf;
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await inGame())) {
    const donorName = st.playerName;
    const t2 = await bodyText().catch(() => "");
    if (donorName && t2.includes(donorName)) {
      return pass(`seeded + reloaded (pre-created save adopted: the shell stands as "${donorName}", seed aboard)`);
    }
    const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`not in game after seed reload (donor colony "${donorName}" not on the shell either) — page says: ${peek}`);
  }
  return pass("seeded + reloaded (scout at the door; packs 2 in inventory, 1 on the rack)");
});

// ---------- shared helpers (window + walk patterns) ----------
const rectOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`).catch(() => null);
const tapCareful = async (id) => {
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fy of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) return { x, y }; } return null; })()`).catch(() => null);
  if (pt) { await tap(page, pt.x, pt.y).catch(() => {}); return true; }
  return !!(await tapTestId(id).catch(() => null));
};
const clearNudge = async () => {
  for (let i = 0; i < 4; i++) {
    const pt = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.textContent || '').trim() === 'Got it'); if (!b) return null; b.scrollIntoView({block:'center'}); const r = b.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2; const top = document.elementFromPoint(cx, cy); return (top === b || b.contains(top)) ? { x: cx, y: cy } : null; })()`).catch(() => null);
    if (!pt) return;
    await tap(page, pt.x, pt.y).catch(() => {});
    await sleep(800);
  }
};
const keyEvt = (type, code, key, vk) => page.send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk }).catch(() => {});
const walkKey = async (code, key, vk, ms) => { await keyEvt("keyDown", code, key, vk); await sleep(ms); await keyEvt("keyUp", code, key, vk); };
const WALK_DIRS = [["KeyW", "w", 87], ["KeyS", "s", 83], ["KeyA", "a", 65], ["KeyD", "d", 68]];
// Walk toward a machine until inside `gate` — steered by the canvas
// probe's exact positions (the belt-window drive's pattern).
const walkToDoor = async (id, gate) => {
  const which = id === "veh-take-ship" ? "ship" : "buggy";
  const read = async () => {
    const s = await seatProbe().catch(() => null);
    if (!s || !s[which]) return null;
    const dx = s[which].x - s.pose.x, dz = s[which].z - s.pose.z;
    const d = Math.hypot(dx, dz);
    return { d, ux: dx / (d || 1), uz: dz / (d || 1), pose: s.pose };
  };
  let cur = await read();
  if (!cur) return false;
  if (cur.d <= gate) return true;
  await walkKey("KeyW", "w", 87, 600);
  await sleep(250);
  const after = await seatProbe().catch(() => null);
  if (!after) return false;
  let wx = after.pose.x - cur.pose.x, wz = after.pose.z - cur.pose.z;
  const wl = Math.hypot(wx, wz);
  if (wl < 0.15) return false;
  wx /= wl; wz /= wl;
  let perp = { x: -wz, z: wx };
  let swapped = false;
  const deadline = Date.now() + 150000;
  while (Date.now() < deadline) {
    cur = await read();
    if (!cur) return false;
    if (cur.d <= gate) return true;
    const cand = [
      { k: WALK_DIRS[0], vx: wx, vz: wz },
      { k: WALK_DIRS[1], vx: -wx, vz: -wz },
      { k: WALK_DIRS[2], vx: perp.x, vz: perp.z },
      { k: WALK_DIRS[3], vx: -perp.x, vz: -perp.z },
    ].map(c => ({ ...c, dot: c.vx * cur.ux + c.vz * cur.uz })).sort((a, b) => b.dot - a.dot)[0];
    const holdMs = Math.max(450, Math.min(2000, (cur.d - gate) * 300));
    await walkKey(cand.k[0], cand.k[1], cand.k[2], holdMs);
    await sleep(200);
    if ((cand.k === WALK_DIRS[2] || cand.k === WALK_DIRS[3]) && !swapped) {
      const chk = await read();
      if (chk && chk.d > cur.d + 0.4) { perp = { x: -perp.x, z: -perp.z }; swapped = true; }
    }
  }
  const end = await read();
  return !!end && end.d <= gate;
};
// Point navigation (the site-extractor drive's pattern): turn with
// the arrow keys, walk with W, detour on stalls.
const VK = { KeyW: 87, KeyS: 83, Escape: 27, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { KeyW: "w", KeyS: "s", Escape: "Escape", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const TURN_RATE = 0.57;
async function turnToward(tx, tz) {
  const p = await pose();
  if (!p) return false;
  const dyaw = wrapA(Math.atan2(tx - p.x, tz - p.z) - p.yaw);
  if (Math.abs(dyaw) > 0.06) {
    const code = dyaw > 0 ? "ArrowRight" : "ArrowLeft";
    const ms = Math.min(1500, Math.max(120, Math.round((Math.abs(dyaw) / TURN_RATE) * 1000)));
    await keyHold(code, ms);
    await sleep(120);
  }
  return true;
}
async function steerToward(tx, tz, holdMs = 650) {
  if (!(await turnToward(tx, tz))) return false;
  await keyHold("KeyW", holdMs);
  await sleep(150);
  return true;
}
const makeNav = () => {
  let detour = null, stalls = 0, lastD = null, side = 1;
  return async (tx, tz, holdMs = 900) => {
    const p = await pose();
    if (!p) return null;
    const d = Math.hypot(tx - p.x, tz - p.z);
    if (detour && Math.hypot(p.x - detour.fx, p.z - detour.fz) >= 16) detour = null;
    if (detour) { await steerToward(detour.x, detour.z, holdMs); return d; }
    if (lastD !== null && d >= lastD - 0.3) stalls += 1; else stalls = 0;
    lastD = d;
    if (stalls >= 3 && d > 6) {
      const ang = side * 0.95; side = -side;
      const ux = (tx - p.x) / (d || 1), uz = (tz - p.z) / (d || 1);
      const c = Math.cos(ang), s = Math.sin(ang);
      detour = { x: p.x + (ux * c - uz * s) * 40, z: p.z + (ux * s + uz * c) * 40, fx: p.x, fz: p.z };
      stalls = 0; lastD = null;
      await steerToward(detour.x, detour.z, holdMs);
      return d;
    }
    await steerToward(tx, tz, holdMs);
    return d;
  };
};
const touchStart = (x, y) => page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
const touchMove = (x, y) => page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y, id: 1 }] });
const touchEnd = () => page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
// Hold a stick pull (the belt-window drive's continuous-stream
// pattern) until `until()` or the budget runs out.
const holdPull = async (pullDy, budgetMs, until) => {
  const stick = await rectOf("ground-stick");
  if (!stick) return false;
  const cx = stick.x + stick.w / 2, cy = stick.y + stick.h / 2;
  await tap(page, cx, cy).catch(() => {});
  await sleep(500);
  await touchStart(cx, cy);
  const t0 = Date.now();
  let tick = 0, done = false;
  while (Date.now() - t0 < budgetMs) {
    await touchMove(cx + (tick % 2 ? 2 : -2), cy + pullDy);
    tick++;
    if (tick % 12 === 0 && until && (await until())) { done = true; break; }
    await sleep(50);
  }
  await touchEnd();
  await sleep(400);
  return done;
};
const shipAlt = async () => (await seatProbe().catch(() => null))?.ship?.altitudeM ?? null;
const shipMode = async () => (await seatProbe().catch(() => null))?.ship?.mode ?? null;

// ---------- R1 — the rack truth (shell Loadout container) ----------
await step("R1", "the container: what's on the rack, what an unload does, where a pack can live", async () => {
  // Reach the Loadout surface (bottom nav, by its word).
  // The shell's Loadout door is the bottom nav's nav-loadout.
  if (!(await tapTestId("nav-loadout"))) {
    const nav = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => x.offsetParent && (x.textContent || '').trim() === 'Loadout'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (nav) { await tap(page, nav.x, nav.y); }
  }
  await sleep(2500);
  if (!(await waitTestId("vehicle-desk", 30000))) return fail("the vehicle desk never stood on the Loadout surface (the nav hunt missed)");
  // The container stands behind the body's RACK section tab — and
  // the desk renders BOTH bodies (buggy first, ship second): open
  // the SHIP's rack tab.
  const tabPt = await evaluate(page, `(() => { const tabs = [...document.querySelectorAll('[data-testid="vehicle-tab-rack"]')]; const el = tabs[tabs.length - 1]; if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, count: tabs.length }; })()`).catch(() => null);
  if (!tabPt) return fail("no rack section tab on the vehicle desk");
  await tap(page, tabPt.x, tabPt.y);
  if (!(await waitTestId("rack-container", 20000))) return fail("the rack container never stood behind the ship's rack tab");
  await clearNudge();
  const slot = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="rack-slot-pack-extractor"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
  if (!slot) return fail("the seeded extractor pack does not stand on the ship's rack in the container");
  await screenshot(page, `${OUT}/R1-rack-seeded.png`);
  const takeBtn = await testIdPresent("rack-take-person-pack-extractor");
  if (takeBtn) {
    // AFTER: the back exists. Rack → back → rack → back (the plant
    // leg spends from the back).
    if (!(await tapCareful("rack-take-person-pack-extractor"))) return fail("the take-to-back door would not tap");
    await sleep(1500);
    const person = await tidText("rack-person");
    const slotGone = !(await testIdPresent("rack-slot-pack-extractor"));
    if (!person || !/Extractor/i.test(person)) return fail(`after taking, no person read names the pack (rack-person=${JSON.stringify(person)})`);
    if (!slotGone) return fail("the pack still stands on the rack after being taken onto the back");
    await screenshot(page, `${OUT}/R1-on-back.png`);
    if (!(await tapCareful("rack-stow-person-pack-extractor"))) return fail("the stow-back door would not tap");
    await sleep(1500);
    if (!(await testIdPresent("rack-slot-pack-extractor"))) return fail("stowing did not return the pack to the rack");
    if (!(await tapCareful("rack-take-person-pack-extractor"))) return fail("the second take would not tap");
    await sleep(1500);
    const person2 = await tidText("rack-person");
    return pass(`the back is real: rack → back ("${(person2 || "").trim().slice(0, 60)}") → rack → back; the plant leg spends from the back`);
  }
  // BEFORE: unload is the only door off the rack — it goes to
  // colony inventory and no person read exists anywhere.
  if (!(await tapCareful("rack-slot-pack-extractor"))) return fail("the rack slot would not tap (unload)");
  await sleep(1500);
  const slotGone = !(await testIdPresent("rack-slot-pack-extractor"));
  const person = await testIdPresent("rack-person");
  const tile = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="rack-tile-pack-extractor"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
  await screenshot(page, `${OUT}/R1-unloaded.png`);
  return fail(`CONVICTED (owner's break #3): unload took the pack off the rack (slot gone=${slotGone}) into colony inventory (tile still reads "${(tile || "").trim()}") — no person read exists (rack-person present=${person}); the pack is now unplantable and invisible from any ground`);
});

// ---------- enter the home ground ----------
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click" };
  return { ok: false, method: "neither" };
};
await step("0.8", "enter the home ground; the ship stands on it", async () => {
  await enterColonyTab();
  await sleep(1500);
  for (let i = 0; i < 4; i++) {
    const nn = await findBtn("Not now", true).catch(() => null);
    if (!nn) break;
    await tap(page, nn.x, nn.y).catch(() => {});
    await sleep(1200);
  }
  for (let i = 0; i < 8 && !(await testIdPresent("cradle-home-ground-door")) && !(await testIdPresent("cradle-home-ground-door-fallback")) && !(await testIdPresent("home-ground-page")); i++) {
    await evaluate(page, `(() => { const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => x.offsetParent && /Cradle/i.test(x.textContent || '')); if (b) b.click(); })()`).catch(() => {});
    await sleep(2500);
    const nav2 = await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) { b.click(); return true; } return false; })()`).catch(() => false);
    if (nav2) await sleep(2500);
  }
  let opened = await openHomeGround();
  if (!opened.ok) {
    const byText = await evaluate(page, `(() => { const e = [...document.querySelectorAll('button')].find(b => b.offsetParent && /Step onto the home ground/.test(b.textContent || '')); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (byText) {
      await tap(page, byText.x, byText.y).catch(() => {});
      if (await waitTestId("home-ground-page", 30000)) opened = { ok: true, method: "text-retry" };
    }
  }
  if (!opened.ok) return fail(`home ground never opened (${opened.method})`);
  await sleep(6000);
  await screenshot(page, `${OUT}/00-home-ground.png`);
  const door = await testIdPresent("veh-machines-open");
  return door ? pass(`ground open (${opened.method}); the Machines door stands`) : fail("no Machines door (veh-machines-open) on the ground");
});

// ---------- B1 — at the ship: what doors stand there ----------
const boardShip = async () => {
  // The standing fallback (owner's only road today): the Machines
  // window's take-ship. Returns true when a seat is held.
  const d = await rectOf("veh-machines-open");
  if (!d) return false;
  await tap(page, d.x + d.w / 2, d.y + d.h / 2);
  await sleep(1200);
  await clearNudge();
  for (let attempt = 0; attempt < 5; attempt++) {
    const pt = await evaluate(page, `(() => { const el = [...document.querySelectorAll('[data-testid="veh-take-ship"]')].find(x => x.offsetParent); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fy of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) return { x, y }; } return null; })()`).catch(() => null);
    if (pt) await tap(page, pt.x, pt.y).catch(() => {});
    else await tapTestId("veh-take-ship");
    await sleep(2200);
    if (await altRead()) return true;
    const note = await vehNote();
    if (note && /away — walk to her/.test(note)) await walkToDoor("veh-take-ship", 12).catch(() => false);
  }
  return !!(await altRead());
};
await step("B1", "at his own ship on foot: the doors that stand there (board?)", async () => {
  if (await testIdPresent("veh-jump-out")) { await tapTestId("veh-jump-out"); await sleep(1500); }
  const walked = await walkToDoor("veh-take-ship", 6).catch(() => false);
  await sleep(800);
  const workVisible = await tidVisible("ground-vehicle-prompt");
  const workText = await tidText("ground-vehicle-prompt");
  const boardVisible = await tidVisible("ground-board-prompt");
  const boardText = await tidText("ground-board-prompt");
  await screenshot(page, `${OUT}/01-at-ship.png`);
  if (boardVisible) {
    if (!(await tapCareful("ground-board-prompt"))) return fail("the board door stands but would not tap");
    await sleep(2500);
    const seated = !!(await altRead());
    return seated
      ? pass(`walked=${walked}; at the ship the doors read: work="${(workText || "").trim()}" + board="${(boardText || "").trim()}" — the board door seated him`)
      : fail(`the board door tapped but no seat followed (alt=${JSON.stringify(await altRead())})`);
  }
  const seated = await boardShip();
  return seated
    ? fail(`CONVICTED (owner's break #2): at his ship the only in-world offer is "${(workText || "").trim()}" (workVisible=${workVisible}) — no board door stands; he boarded only through the Machines window's take-ship`)
    : fail(`no board door at the ship AND the window road failed too (work="${(workText || "").trim()}")`);
});

// ---------- F1 — seat, throttle, takeoff, climb (camera riding) ----------
const closeVehPanel = async () => {
  if (await testIdPresent("window-vehicle-panel")) {
    await tapTestId("window-close-vehicle-panel::vehicle-panel");
    await sleep(900);
  }
};
const setThrottleHigh = async () => {
  const r = await rectOf("veh-throttle");
  if (!r) return false;
  const cy = r.y + r.h / 2;
  await touchStart(r.x + 4, cy);
  for (let i = 1; i <= 8; i++) { await touchMove(r.x + 4 + ((r.w - 8) * i) / 8, cy); await sleep(45); }
  await touchEnd();
  await sleep(1200);
  const v = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-throttle"]'); return e ? Number(e.value) : null; })()`).catch(() => null);
  return v !== null && v >= 80;
};
// ONE continuous stick stream until `until()` — the proven climb
// shape. (Chunked pulls bled altitude between chunks: the first
// BEFORE run stalled at 363 m. A probe defect, not the product's.)
const stickStream = async (pullDy, budgetMs, until, midHook) => {
  const stick = await rectOf("ground-stick");
  if (!stick) return false;
  const cx = stick.x + stick.w / 2, cy = stick.y + stick.h / 2;
  await tap(page, cx, cy).catch(() => {});
  await sleep(500);
  await touchStart(cx, cy);
  const t0 = Date.now();
  let tick = 0, done = false, midDone = false;
  while (Date.now() - t0 < budgetMs) {
    await touchMove(cx + (tick % 2 ? 2 : -2), cy + pullDy);
    tick++;
    if (tick % 12 === 0) {
      if (midHook && !midDone && (await midHook.check())) { midDone = true; await midHook.run(); }
      if (await until()) { done = true; break; }
    }
    await sleep(50);
  }
  await touchEnd();
  await sleep(400);
  return done;
};
const takeOffAndClimb = async () => {
  // Touch takeoff (jet law: pull = nose up; if the nose answers the
  // other way on this build, the trace decides and we pull up).
  let lifted = await stickStream(52, 45000, async () => (await shipAlt() ?? 0) > 1);
  if (!lifted) lifted = await stickStream(-52, 60000, async () => (await shipAlt() ?? 0) > 1);
  if (!lifted) return false;
  await camSample("liftoff");
  // Climb to orbit (400 m) on ONE held pull.
  const ok = await stickStream(52, 300000, async () => (await shipAlt() ?? 0) >= 400, {
    check: async () => (await shipAlt() ?? 0) >= 180,
    run: async () => { await camSample("midclimb"); },
  });
  return ok || (await shipAlt() ?? 0) >= 400;
};
await step("F1", "throttle by touch, takeoff by the stick, climb to orbit", async () => {
  await closeVehPanel();
  if (await testIdPresent("window-vehicle-panel")) return fail("the Machines window would not close — the seat is covered");
  const alt0 = await altRead();
  if (!alt0) return fail("no altitude read in the seat — not seated");
  if (!(await setThrottleHigh())) return fail("the seat throttle would not rise by touch");
  const ok = await takeOffAndClimb();
  const alt = await shipAlt();
  await camSample("orbit");
  await screenshot(page, `${OUT}/06-orbit.png`);
  return ok
    ? pass(`airborne and in orbit (probe alt=${Math.round(alt ?? 0)} m); camera samples recorded`)
    : fail(`the climb fell short — probe alt=${alt} mode=${await shipMode()}`);
});

// ---------- O1 — the orbit stand: what can be picked ----------
const standOpen = async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    if ((await testIdPresent("window-belt-stand")) && (await testIdPresent("belt-stand"))) return true;
    await sleep(2500);
  }
  return false;
};
const findRowPoint = (reSrc) => evaluate(page, `(() => {
  const re = new RegExp(${JSON.stringify(reSrc)});
  const els = [...document.querySelectorAll('[data-testid^="belt-jump"]')].filter(e => re.test(e.getAttribute('data-testid') || ''));
  const el = els[0];
  if (!el) return null;
  const r = el.getBoundingClientRect();
  for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fy of [0.5, 0.3, 0.7]) {
    const x = r.x + r.width * fx, y = r.y + r.height * fy;
    const top = document.elementFromPoint(x, y);
    if (top === el || el.contains(top)) return { x, y, id: el.getAttribute('data-testid'), text: el.textContent.trim().slice(0, 80) };
  }
  return { id: el.getAttribute('data-testid'), text: el.textContent.trim().slice(0, 80), x: r.x + r.width / 2, y: r.y + r.height / 2, covered: true };
})()`).catch(() => null);
await step("O1", "in orbit, the belt stand: belts only — or rocks to pick?", async () => {
  if (!(await standOpen())) return fail("the belt stand never stood framed in orbit");
  await clearNudge();
  const counts = await evaluate(page, `(() => {
    const all = [...document.querySelectorAll('[data-testid^="belt-jump-"]')];
    return {
      belts: all.filter(e => /^belt-jump-\\d+$/.test(e.getAttribute('data-testid'))).length,
      rocks: all.filter(e => /^belt-jump-rock-/.test(e.getAttribute('data-testid'))).length,
    };
  })()`).catch(() => ({ belts: 0, rocks: 0 }));
  await screenshot(page, `${OUT}/07-stand.png`);
  return counts.rocks > 0
    ? pass(`${counts.belts} belt rows + ${counts.rocks} rock destination rows — destinations are things`)
    : fail(`CONVICTED (waypoint ruling): the stand offers ${counts.belts} BELT rows and ZERO rock destinations — he can pick a field, never the rock he wants`);
});

// ---------- T1 — transit to a mining rock ----------
let pickedRockText = "";
const rideTransit = async (label) => {
  const t0 = Date.now();
  let transit = false;
  while (Date.now() - t0 < 60000 && !transit) { transit = await testIdPresent("belt-transit"); if (!transit) await sleep(2000); }
  if (!transit) return fail("the transit presentation never stood");
  await sleep(20000);
  const transitText = await tidText("belt-transit");
  await camSample(`transit-${label}`);
  await screenshot(page, `${OUT}/10-transit-${label}.png`);
  const t1 = Date.now();
  let arrived = false;
  while (Date.now() - t1 < 420000 && !arrived) {
    arrived = await testIdPresent("belt-rock-read");
    if (!arrived) await sleep(5000);
  }
  if (!arrived) return fail("the transit never completed into the belt within the clock window");
  await sleep(1500);
  return pass(`transit stood ("${(transitText || "").replace(/\s+/g, " ").trim()}") and completed`, transitText);
};
await step("T1", "pick a mining rock — the transit flies him TO it", async () => {
  const rockRow = await findRowPoint("^belt-jump-rock-.*-m\\d+$");
  if (rockRow && !rockRow.covered) {
    pickedRockText = rockRow.text || "";
    await tap(page, rockRow.x, rockRow.y);
    const r = await rideTransit("mining");
    return r.status === "PASS" ? pass(`rock row ${rockRow.id} ("${pickedRockText}") → ${r.note}`) : r;
  }
  const beltRow = await findRowPoint("^belt-jump-0$");
  if (!beltRow) return fail("no destination row of any kind in the stand");
  await tap(page, beltRow.x, beltRow.y);
  const r = await rideTransit("mining");
  return r.status === "PASS"
    ? fail(`CONVICTED (waypoint ruling): no rock row exists to pick — the belt row ${beltRow.id} was the only door; the transit flew him to the belt, not to a thing`)
    : r;
});

// ---------- A1 — the arrival read ----------
await step("A1", "arrival: where is he, what stands here — does the scene SAY it?", async () => {
  const rockRead = await tidText("belt-rock-read");
  const where = await tidText("belt-where");
  const cutDisabled = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="belt-cut"]'); return e ? !!e.disabled : null; })()`).catch(() => null);
  await camSample("in-belt");
  await screenshot(page, `${OUT}/11-in-belt.png`);
  const named = !!rockRead && !/No rock in cutting range/.test(rockRead);
  return named
    ? pass(`the arrival names its ground: rock read "${rockRead.trim()}" · where "${(where || "").trim()}" · cutter disabled=${cutDisabled}`)
    : fail(`CONVICTED (owner's break #1): arrival read is "${(rockRead || "").trim()}" — he was set down at the belt's anonymous heart with nothing in reach and no scene naming where he is (belt-where=${JSON.stringify(where)}, cutter disabled=${cutDisabled})`);
});

// ---------- C1 — the cut ----------
await step("C1", "work the rock: start cutting, the hold fills", async () => {
  const dis = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="belt-cut"]'); return e ? !!e.disabled : null; })()`).catch(() => null);
  if (dis !== false) return fail(`the cutter cannot start (belt-cut disabled=${dis}) — nothing here can be worked`);
  const before = await tidText("belt-hold-read");
  await tapCareful("belt-cut");
  let grew = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 45000 && !grew) {
    await sleep(4000);
    const now = await tidText("belt-hold-read");
    const m = /Hold\s+([\d,]+)/.exec(now || "");
    if (m && Number(m[1].replace(/,/g, "")) > 0) grew = true;
  }
  await tapCareful("belt-cut");
  const after = await tidText("belt-hold-read");
  await screenshot(page, `${OUT}/12-cutting.png`);
  return grew
    ? pass(`the hold filled: "${(before || "").trim()}" → "${(after || "").trim()}"`)
    : fail(`cutting ran but the hold never filled ("${(after || "").trim()}")`);
});

// Descend + park, two doors: the orbit stand's telegraphed
// landing first; if she hangs in "landing" (BEFORE run 2 sat in
// landing for 180 s in-belt and never parked), a stick dive to the
// ground for the gentle set-down.
const descendAndPark = async () => {
  let via = "orbit-descend";
  const tapped = await tapCareful("veh-orbit-descend");
  if (tapped) {
    const t0 = Date.now();
    while (Date.now() - t0 < 150000 && (await shipMode()) !== "parked") await sleep(3000);
    if ((await shipMode()) === "parked") return via;
    via = `orbit-descend hung (mode=${await shipMode()}) → stick dive`;
  } else via = "no descend door → stick dive";
  await stickStream(-52, 150000, async () => (await shipAlt() ?? 999) <= 4 || (await shipMode()) === "parked");
  const t1 = Date.now();
  while (Date.now() - t1 < 90000 && (await shipMode()) !== "parked") await sleep(2500);
  return (await shipMode()) === "parked" ? via : null;
};

// ---------- X1 — park her: what happens to the belt ----------
await step("X1", "descend and park mid-belt-visit: the landing speaks the truth", async () => {
  if (await testIdPresent("window-belt-stand")) { await tapTestId("window-close-belt-stand::belt-stand"); await sleep(1000); }
  const via = await descendAndPark();
  if (!via) return fail(`she never parked (mode=${await shipMode()})`);
  let note = null;
  const t1 = Date.now();
  while (Date.now() - t1 < 20000 && !note) { note = await vehNote(); if (!note) await sleep(1500); }
  const chip = await testIdPresent("belt-where");
  await sleep(1000);
  if (!(await tapTestId("veh-jump-out"))) return fail("parked, but no Step out door in the seat");
  await sleep(2000);
  const foot = (await seatProbe().catch(() => null))?.mode === "foot";
  await screenshot(page, `${OUT}/13-parked-home.png`);
  return note && /Home again/i.test(note) && !chip && foot
    ? pass(`parked via ${via}; parking settled the belt visit in plain words ("${note.trim().slice(0, 80)}"), the belt read is gone, and he stepped out`)
    : fail(`parked via ${via} + stepped out (foot=${foot}) but the belt's end was never spoken: note=${JSON.stringify(note)} belt-where still stands=${chip} — BEFORE, the belt fiction simply lingers in the session, unowned`);
});

// ---------- B2 — reboard and climb again ----------
await step("B2", "reboard at the parked ship and climb back to orbit", async () => {
  const walked = await walkToDoor("veh-take-ship", 6).catch(() => false);
  const boardVisible = await tidVisible("ground-board-prompt");
  let seated = false;
  if (boardVisible) { await tapCareful("ground-board-prompt"); await sleep(2500); seated = !!(await altRead()); }
  if (!seated) seated = await boardShip();
  if (!seated) return fail(`could not reboard (walked=${walked}, board door=${boardVisible})`);
  await closeVehPanel();
  if (!(await setThrottleHigh())) return fail("throttle would not rise for the second flight");
  const ok = await takeOffAndClimb();
  return ok ? pass("orbit again") : fail(`the second climb fell short (alt=${await shipAlt()})`);
});

// ---------- T2 — the Victor destination ----------
let victorReachable = false;
await step("T2", "pick a Victor rock — arrival in landing reach, the Land door live", async () => {
  if (!(await standOpen())) return fail("the belt stand never stood for the second pick");
  await clearNudge();
  const victorRow = await findRowPoint("^belt-jump-rock-.*-v\\d+$");
  if (victorRow && !victorRow.covered) {
    await tap(page, victorRow.x, victorRow.y);
    const r = await rideTransit("victor");
    if (r.status !== "PASS") return r;
    const landDisabled = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="belt-land"]'); return e ? !!e.disabled : null; })()`).catch(() => null);
    const claim = await tidText("belt-victor-claim");
    await screenshot(page, `${OUT}/14-victor-reach.png`);
    victorReachable = landDisabled === false;
    return victorReachable
      ? pass(`the picked Victor is in landing reach — Land is live; the stand reads "${(claim || "").trim()}"`)
      : fail(`arrived, but Land is dead (disabled=${landDisabled}, claim="${(claim || "").trim()}")`);
  }
  const beltRow = await findRowPoint("^belt-jump-0$");
  if (!beltRow) return fail("no destination row at all for the second pick");
  await tap(page, beltRow.x, beltRow.y);
  const r = await rideTransit("victor");
  if (r.status !== "PASS") return r;
  const landDisabled = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="belt-land"]'); return e ? !!e.disabled : null; })()`).catch(() => null);
  return fail(`CONVICTED: no Victor row exists to pick; after a belt-only arrival the Land door reads disabled=${landDisabled} — a Victor rock can never be reached by the stand, only stumbled into`);
});

// ---------- R2 — the rock page ----------
await step("R2", "land on the Victor: the claim, the work, the door out", async () => {
  if (!victorReachable) return fail("blocked: no Victor was reachable (T2)");
  if (!(await tapCareful("belt-land"))) return fail("the Land door would not tap");
  await sleep(1500);
  if (await testIdPresent("window-belt-stand")) { await tapTestId("window-close-belt-stand::belt-stand"); await sleep(800); }
  if (!(await waitTestId("rock-ground-page", 40000))) return fail("the rock ground never stood");
  await sleep(4000);
  const claim = await tidText("rock-claim-line");
  const hold0 = await tidText("rock-hold-line");
  await screenshot(page, `${OUT}/15-rock-ground.png`);
  await camSample("rock-ground");
  if (!(await tapCareful("rock-cut"))) return fail("the rock's Start cutting door is missing");
  let grew = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 50000 && !grew) {
    await sleep(4000);
    const now = await tidText("rock-hold-line");
    const m = /Hold\s+([\d,]+)/.exec(now || "");
    if (m && Number(m[1].replace(/,/g, "")) > 0) grew = true;
  }
  await tapCareful("rock-cut").catch(() => {});
  if (!grew) return fail(`the landed cut never filled the ship (hold reads "${(await tidText("rock-hold-line") || "").trim()}")`);
  // Out by the door: the Return walks the guide to the door shore.
  await tapTestId("rock-ground-return");
  await sleep(1500);
  const dr = await doorAt().catch(() => null);
  if (dr) {
    const nav = makeNav();
    let d = null;
    for (let i = 0; i < 40; i++) {
      const p = await pose();
      if (!p) break;
      d = Math.hypot(dr.x - p.x, dr.z - p.z);
      if (d <= 3.2) break;
      d = await nav(dr.x, dr.z, 800);
    }
  }
  const stepBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-door-step"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && cs.display !== 'none' ? { x: r.x + r.width/2, y: r.y + r.height/2 } : null; })()`).catch(() => null);
  if (!stepBtn) return fail("no door step stood on the rock ground — a stranded player again");
  await tap(page, stepBtn.x, stepBtn.y);
  await sleep(3000);
  if (await testIdPresent("rock-ground-page")) return fail("the door step did not close the rock page");
  return pass(`claimed ground worked (claim: "${(claim || "").trim()}"; hold "${(hold0 || "").trim()}" → filled) and the door took him home`);
});

// ---------- J1 — off the home ground ----------
await step("J1", "leave the home ground by its door", async () => {
  await sleep(4000);
  if (!(await testIdPresent("home-ground-page"))) return fail("the home ground is not standing after the rock page");
  // RECOVERY: if a belt visit still stands (the BEFORE product's
  // park leaves the fiction up; only its Leave door settles it),
  // leave the belt by that door, land, and step out first.
  if (await testIdPresent("belt-rock-read")) {
    await tapCareful("belt-leave");
    await sleep(2500);
  }
  if (await altRead()) {
    if (await testIdPresent("window-belt-stand")) { await tapTestId("window-close-belt-stand::belt-stand"); await sleep(800); }
    await descendAndPark();
    await tapTestId("veh-jump-out");
    await sleep(2000);
  }
  const dr = await doorAt().catch(() => null);
  if (!dr) return fail("the ground probe lost the door");
  const nav = makeNav();
  let d = null;
  for (let i = 0; i < 50; i++) {
    const p = await pose();
    if (!p) break;
    d = Math.hypot(dr.x - p.x, dr.z - p.z);
    if (d <= 3.0) break;
    d = await nav(dr.x, dr.z, 800);
  }
  const stepBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-door-step"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && cs.display !== 'none' ? { x: r.x + r.width/2, y: r.y + r.height/2 } : null; })()`).catch(() => null);
  if (!stepBtn) return fail(`the home door step never stood (doorDist=${d?.toFixed?.(1)})`);
  await tap(page, stepBtn.x, stepBtn.y);
  await sleep(3000);
  if (await testIdPresent("home-ground-page")) return fail("the step did not close the home ground");
  return pass("out by the door, back in the shell");
});

// ---------- J2 — the Circuit to a site ground ----------
let zoneId = null;
await step("J2", "Circuit: a site node's sheet carries the Walk-this-site door", async () => {
  await evaluate(page, `(() => { try { localStorage.setItem("unbound-door-first-load", "1"); localStorage.setItem("unbound-door-prologue-seen", "1"); } catch {} return true; })()`).catch(() => {});
  if (!(await tapTestId("nav-circuit"))) return fail("no nav-circuit door on the shell");
  await sleep(3500);
  const nodes = await evaluate(page, `document.querySelectorAll('g.circuit-node').length`).catch(() => 0);
  if (!(nodes > 3)) return fail(`Circuit map thin: ${nodes} nodes`);
  const labels = await evaluate(page, `[...document.querySelectorAll('g.circuit-node')].map(n => n.getAttribute('aria-label') || '')`);
  for (const label of labels) {
    const pt = await evaluate(page, `(() => {
      const g = [...document.querySelectorAll('g.circuit-node')].find(n => (n.getAttribute('aria-label') || '') === ${JSON.stringify(label)});
      if (!g) return null;
      const r = g.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!pt) continue;
    await tap(page, pt.x, pt.y);
    const door = await waitTestId("site-enter-door", 6000);
    if (door) return pass(`node "${label}" carries the door`);
    await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.textContent.trim() === '✕' || /close/i.test(x.getAttribute('aria-label') || ''))); if (b) b.click(); return true; })()`).catch(() => {});
    await sleep(800);
  }
  return fail(`no site node carried the door (tried ${labels.length} nodes)`);
});
await step("J3", "through the door: the site ground stands, spawn at the pickup point", async () => {
  if (!(await tapTestId("site-enter-door"))) return fail("the door would not tap");
  if (!(await waitTestId("site-ground-page", 30000))) return fail("site-ground-page never stood");
  if (!(await waitTestId("site-deposit-list", 30000))) return fail("the bench never read the deposits");
  const g = await readGame();
  zoneId = g?.siteVisit?.zoneId ?? null;
  const dr = await doorAt().catch(() => null);
  const p = await pose().catch(() => null);
  const d = dr && p ? Math.hypot(dr.x - p.x, dr.z - p.z) : null;
  if (d === null || d > 4) return fail(`spawn not at the pickup point: doorDist=${d}`);
  return pass(`spawned ${d.toFixed(1)} m from the door (zone ${zoneId})`);
});

// ---------- P1 — the plant ----------
await step("P1", "at a lawful deposit: the carry read, the deposit seen, the plant", async () => {
  // The deposits, from the bench itself — each row ends with its
  // ground coordinates (the site-extractor drive's proven parse).
  const rows = await evaluate(page, `[...document.querySelectorAll('[data-testid="site-deposit-list"] li')].map(li => li.textContent)`).catch(() => []);
  const deps = rows.map((txt, idx) => {
    const m = /(-?\d+)\s*,\s*(-?\d+)\s*$/.exec(txt || "");
    return m ? { idx, x: Number(m[1]), z: Number(m[2]), txt } : null;
  }).filter(Boolean);
  if (!deps.length) return fail(`no deposit rows with coordinates on the bench (${rows.length} rows read)`);
  const door0 = await doorAt();
  deps.sort((a, b) => Math.hypot(a.x - door0.x, a.z - door0.z) - Math.hypot(b.x - door0.x, b.z - door0.z));
  const target = deps[0];
  console.log(`[bl] P1 walking to deposit ${target.idx} at (${target.x}, ${target.z}) — ${(target.txt || "").trim().slice(0, 50)}`);
  const nav = makeNav();
  let d = null;
  for (let i = 0; i < 60; i++) {
    const p = await pose();
    if (!p) break;
    d = Math.hypot(target.x - p.x, target.z - p.z);
    if (d <= 8) break;
    d = await nav(target.x, target.z, 900);
  }
  const visible = async (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; })()`).catch(() => false);
  let promptUp = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 20000 && !promptUp) { promptUp = await visible("ground-site-plant"); if (!promptUp) await sleep(1000); }
  if (!promptUp) return fail(`the plant offer never stood at the deposit (walk ended d=${d?.toFixed?.(1)})`);
  const carryLine = await tidText("ground-plant-carry");
  await screenshot(page, `${OUT}/16-at-deposit.png`);
  const before = await readGame();
  const personBefore = before?.packsOnPerson?.extractor ?? 0;
  const rackBefore = (before?.vehicleFits?.ship?.rack ?? []).some((e) => e && e.type === "pack" && e.id === "extractor");
  await tapCareful("ground-site-plant");
  await sleep(3500);
  let after = await readGame();
  let extractors = after?.siteWorks?.[zoneId]?.extractors?.length ?? 0;
  if (extractors < 1) {
    const body = await bodyText().catch(() => "");
    const refused = /No extractor pack aboard/.test(body);
    if (!refused) return fail(`the plant did not take and no refusal spoke (carry line="${(carryLine || "").trim()}")`);
    // BEFORE's shape: the pack sits in colony inventory (unloaded at
    // R1) — unreachable. Stage the rack carriage the OLD grain
    // demands and plant again, proving the refusal was the wall.
    const raw = JSON.parse(await readFile(savePath, "utf-8"));
    const st2 = raw.games[raw.activeGameId];
    st2.vehicleFits = st2.vehicleFits ?? {};
    st2.vehicleFits.ship = st2.vehicleFits.ship ?? {};
    const rack = Array.isArray(st2.vehicleFits.ship.rack) ? st2.vehicleFits.ship.rack : [];
    if (!rack.some((e) => e && e.type === "pack" && e.id === "extractor")) rack.push({ type: "pack", id: "extractor", qty: 1 });
    st2.vehicleFits.ship.rack = rack;
    await writeFile(savePath, JSON.stringify(raw));
    await sleep(500);
    await tapCareful("ground-site-plant");
    await sleep(3500);
    after = await readGame();
    extractors = after?.siteWorks?.[zoneId]?.extractors?.length ?? 0;
    if (extractors < 1) return fail("even with the pack staged on the rack, the plant did not take");
    await screenshot(page, `${OUT}/17-planted.png`);
    return fail(`CONVICTED (owner's break #4): at the deposit the plant fired and was REFUSED — "No extractor pack aboard" — because his pack sat in colony inventory where no ground can see it (carry line at the deposit: ${JSON.stringify(carryLine)}; the deposit itself painted nothing — see 16-at-deposit.png). With the pack staged on the rack the same tap planted fine.`);
  }
  const personAfter = after?.packsOnPerson?.extractor ?? 0;
  const invAfter = after?.turretPacks?.packs?.extractor ?? null;
  await screenshot(page, `${OUT}/17-planted.png`);
  const spentFrom = personBefore > personAfter ? "his back" : rackBefore ? "the ship's rack" : "carriage";
  return pass(`planted at the deposit — the pack spent from ${spentFrom} (person ${personBefore}→${personAfter}, inventory packs now ${invAfter}); the carry read at the deposit stood: "${(carryLine || "").trim()}"`);
});

// ---------- P2 — leave the site by its door ----------
await step("P2", "leave through the pickup point — the visit closes, the machine stands", async () => {
  const dr = await doorAt();
  const nav = makeNav();
  let d = null;
  for (let i = 0; i < 50; i++) {
    const p = await pose();
    if (!p) break;
    d = Math.hypot(dr.x - p.x, dr.z - p.z);
    if (d <= 2.8) break;
    d = await nav(dr.x, dr.z, 800);
  }
  if ((d ?? 99) > 3.2) return fail(`the walk home stalled: doorDist=${d?.toFixed?.(1)}`);
  const stepBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-door-step"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && cs.display !== 'none' ? { x: r.x + r.width/2, y: r.y + r.height/2 } : null; })()`).catch(() => null);
  if (!stepBtn) return fail("the door step never stood");
  await tap(page, stepBtn.x, stepBtn.y);
  await sleep(3000);
  if (await testIdPresent("site-ground-page")) return fail("the step did not close the page");
  await sleep(2500);
  const g = await readGame();
  if (g?.siteVisit) return fail("the visit still stands after the step");
  const ex = g?.siteWorks?.[zoneId]?.extractors?.[0];
  if (!ex) return fail("the machine vanished when the party left");
  return pass("out only at the step; the extractor stands on the site for the next visit");
});

// ---------- finish ----------
await writeFile(`${OUT}/verdicts.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, results, exceptions, camSamples }, null, 2));
console.log(`\n[bl] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  JS: ${e}`);
const fails = results.filter((r) => r.status !== "PASS");
console.log(`[bl] ${results.length - fails.length}/${results.length} legs PASS`);
process.exit(fails.length || exceptions.length ? 1 : 0);
