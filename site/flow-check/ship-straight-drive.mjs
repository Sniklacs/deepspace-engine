// ship-straight-drive.mjs — THE SHIP-STRAIGHT drive (Nov 14 2026).
// Adapted from jet-stick-drive.mjs (Nov 10 2026): same found →
// settle → seed → board journey; the flight legs are replaced by
// the heading set (N/E/S/W chase frames + mid-turn + flank look),
// each frame probe-stamped with heading vs camera yaw.
//
// The ship helm's FIRST real drive: found → settle → seed a ready
// scout → home ground → board → THE JET TAKEOFF (R runs the throttle
// up, S pulls the stick — a roll and a climb-out, not a pop) → pitch
// climb through the ceiling to ORBIT → a MEASURED BANKED TURN (D
// rolls her; the probe reads bank + heading swing) → descend via
// the orbit stand → telegraphed landing → parked. The SOUND legs
// read the engine voice's live key in the ship seat: she must speak
// with her SHIP pair, never the buggy's.
// Own loopback pattern: the space-orbit drive's (127.0.0.81).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/ship-straight-2026-11-14/${process.env.SS_SET || "before"}`;
const PORT = 4801;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-ship-straight";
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
// SHOT: a full ground-canvas capture at DPR 3 can outlast the CDP
// 25 s ceiling on a loaded box (run 2: one wedged capture aborted
// the ground-entry leg before it ever tapped the door). Retry once,
// then let the leg live on its probes alone.
const shot = async (pg, path) => {
  for (let i = 0; i < 2; i++) { try { return await screenshot(pg, path); } catch { await sleep(3000); } }
  return null;
};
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
const seatProbe = () => evaluate(page, `(() => { const host = document.querySelector('[data-testid="home-ground-page"]'); const cs = host ? [...host.querySelectorAll('canvas')] : [...document.querySelectorAll('canvas')]; const c = cs.find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const engineProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.engine ? c.__ground.engine() : null; })()`).catch(() => null);

// ---------- boot ----------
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
  console.log("[jet] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[jet] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.121" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[jet] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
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

const ACCOUNT = "Shipst" + String(Date.now()).slice(-6);

// ---------- 0 — stamp assert ----------
await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === EXPECT_BUILD
    ? pass(`serverBuild=${shellHealth.serverBuild}`)
    : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${EXPECT_BUILD}`);
});


// ---------- the world-wrap placement step (Nov 10) ----------
// After "Found The Cradle" the founder CHOOSES GROUND on the 11x11
// patch (the world-wrap build's step, proven by its own drive). The
// pre-wrap journey this drive was adapted from never met it — probe
// defect, found on run 2's frame: the step stood waiting while the
// drive hunted for the shell. Place honestly: pick a surveyed chip
// if one stands, then press the step's own settle button.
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Orbit Cradle");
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

// ---------- seed a ready scout into the personal shipyard ----------
// Save discovery is not assumed: find this account's save by scanning
// the store for its account name (saves may not be name-keyed).
const { readdir } = await import("node:fs/promises");
async function findSavePath() {
  // Saves are account-named files (data/saves/<account>.json); the
  // in-game playerName is the COLONY name, not the account — match on
  // the filename and on the account-shaped top-level fields only.
  const dir = `${SITE_DIR}data/saves`;
  const byName = `${dir}/${ACCOUNT.toLowerCase()}.json`;
  try { await readFile(byName, "utf-8"); return byName; } catch {}
  // The colony save may not exist on disk YET: founding persists
  // lazily (the first saveAccountSaves lands on a later verb), and
  // run 5 proved the account record can exist while the save file
  // does not. Poll briefly for the file before judging.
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
await step("0.7", "seed: a ready manufactured scout in the personal shipyard", async () => {
  const savePath = await findSavePath();
  if (!savePath) return fail(`no save file found for ${ACCOUNT} under data/saves`);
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
  // PARK HER AT THE DOOR (runs 7–13 post-mortem): the default door
  // park stands ~16 m off — OUTSIDE the 12 m boarding gate — and the
  // synthetic approach walk never lands in this harness. A returning
  // player's ship stands where she was left (vehicleMachines): seed
  // that record at the door park itself (spawn (−9, +6) off the door
  // threshold (0, 122.6)), so she boards like a ship that was flown
  // home and parked at the door. The gate-vs-park seam is field-logged.
  st.vehicleMachines = {
    buggy: null,
    ship: { groundId: "bh-home", x: 0, z: 122.6, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 },
  };
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await inGame())) return fail("not in game after seed reload");
  return pass("scout seeded + reloaded (parked at the door by her record)");
});

// ---------- enter the home ground ----------
// DISMISS STANDING CARDS FIRST (ship-straight run 1, probe defect):
// a first-visit coach card (the beta-feedback card: "This is the
// first world — tell us what broke", one "Got it") stands over the
// Cradle and its backdrop eats the door tap — the frame showed the
// door standing clear while every tap missed. Coach/sheet covers
// eat door taps (the standing Nov 13 lesson); dismiss by the card's
// own buttons, like a player.
const dismissCards = async () => {
  for (let i = 0; i < 5; i++) {
    const b = await findBtn("Got it", true).catch(() => null) || await findBtn("Not now", true).catch(() => null);
    if (!b) return;
    await tap(page, b.x, b.y).catch(() => {});
    await sleep(1100);
  }
};
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  await dismissCards();
  // Tap the point elementFromPoint proves is the door itself (the
  // take-ship leg's lesson: a center tap can land on a cover).
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fy of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) return { x, y }; } return null; })()`).catch(() => null);
  if (pt) {
    await tap(page, pt.x, pt.y).catch(() => {});
    if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "verified-tap" };
  }
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click" };
  return { ok: false, method: "neither" };
};
await step("0.8", "enter the home ground; the ship stands on it", async () => {
  const nav = await tapTestId("nav-colony").catch(() => null);
  if (nav) await sleep(3000);
  // Dismiss the first-visit teaching card if it stands (it COVERS the
  // door on the Cradle — its "Not now" is the honest dismissal).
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
  await shot(page, `${OUT}/00b-before-ground.png`);
  let opened = await openHomeGround();
  if (!opened.ok) {
    // PROBE RETRY (run 6 lesson): the frame SHOWED the door standing
    // ("Step onto the home ground") while the testid hunt read
    // "neither" — the Cradle's scene can remount under the hunt
    // (actOne/scene swap), stranding the tap on a dead node. One
    // text-aimed retry at the VISIBLE door before judging.
    const byText = await evaluate(page, `(() => { const e = [...document.querySelectorAll('button')].find(b => b.offsetParent && /Step onto the home ground/.test(b.textContent || '')); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (byText) {
      await tap(page, byText.x, byText.y).catch(() => {});
      if (await waitTestId("home-ground-page", 30000)) opened = { ok: true, method: "text-retry" };
    }
  }
  if (!opened.ok) return fail(`home ground never opened (${opened.method})`);
  await sleep(6000);
  await shot(page, `${OUT}/00-home-ground.png`);
  // THE MACHINES DOOR (Machines window build, Nov 10 2026): Take-up
  // no longer stands on the ground — the standing panel died and its
  // contents live behind the Machines door, in a real window. Open
  // the door like a player; the window then stays up for the
  // boarding legs (its reads — distance, veh-note — are this drive's
  // instruments, and the altitude read ALSO stands bare in the seat
  // stack once seated, where later legs read it).
  const doorBtn = await tapTestId("veh-machines-open");
  if (!doorBtn) return fail("no Machines door (veh-machines-open) on the ground");
  await sleep(1500);
  const take = await testIdPresent("veh-take-ship");
  return take ? pass(`ground open (${opened.method}); Machines door opened the window; Take-up stands`) : fail("no veh-take-ship behind the Machines door — seeded ship not read");
});

// ---------- 1 — take her up ----------
await step("1.1", "board + take off", async () => {
  // APPROACH FIRST (run 7 frame-proven): the seeded hull stands ~16 m
  // off and vehTakeShip honestly refuses past 12 m ("walk to her") —
  // the drive must WALK to the ship like a player: hold the stick
  // toward her until the panel's own distance read closes, then tap.
  // The approach walks with the KEYBOARD (runs 8–9 post-mortem):
  // two touch-stick attempts never moved the body — the stick's
  // engagement under synthetic CDP touch is unproven in this
  // harness, while the house drives walk by keys (doom-buggy-drive's
  // keyDown pattern, the desktop map: W forward). Four directions
  // are tried in turn; the one that CLOSES the panel distance is
  // kept — the probe reads the ground's own number, never assumes.
  const keyEvt = (type, code, key, vk) => page.send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk }).catch(() => {});
  const walkKey = async (code, key, vk, ms) => { await keyEvt("keyDown", code, key, vk); await sleep(ms); await keyEvt("keyUp", code, key, vk); };
  const DIRS = [
    ["KeyW", "w", 87], ["KeyS", "s", 83], ["KeyA", "a", 65], ["KeyD", "d", 68],
  ];
  let walkDir = null;
  const distNow = () => evaluate(page, `(() => { const e = [...document.querySelectorAll('[data-testid="veh-take-ship"]')].find(x => x.offsetParent); const m = e ? (e.textContent || '').match(/(\d+)\s*m/) : null; return m ? Number(m[1]) : 0; })()`).catch(() => 0);
  const holdStick = async (ms) => {
    if (!walkDir) {
      for (const [code, key, vk] of DIRS) {
        const before = await distNow();
        await walkKey(code, key, vk, 1100);
        await sleep(300);
        const after = await distNow();
        if (after > 0 && after < before) { walkDir = [code, key, vk]; break; }
      }
      if (!walkDir) return;
    }
    await walkKey(walkDir[0], walkDir[1], walkDir[2], ms);
  };
  for (let i = 0; i < 10; i++) {
    const d = await distNow();
    if (!d || d <= 12) break;
    await holdStick(1800);
    await sleep(400);
  }
  // CONFIRM THE WALK LANDED (run 12's veh-note): the panel's distance
  // can read stale-zero (the regex misses the wrapped two-line label)
  // while vehHud still reads 16 m — the GROUND's refusal note is the
  // truth. If a take attempt refuses on distance, walk more and
  // retry here, before the judged tap below.
  for (let attempt = 0; attempt < 3; attempt++) {
    const pt0 = await evaluate(page, `(() => { const el = [...document.querySelectorAll('[data-testid="veh-take-ship"]')].find(x => x.offsetParent); if (!el) return null; const r = el.getBoundingClientRect(); for (const fx of [0.3, 0.5, 0.15]) for (const fy of [0.5, 0.3]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) return { x, y }; } return null; })()`).catch(() => null);
    if (pt0) await tap(page, pt0.x, pt0.y).catch(() => {});
    await sleep(1200);
    const note0 = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-note"]'); return e ? e.textContent : null; })()`).catch(() => null);
    if (!note0 || !/away — walk to her/.test(note0)) break;
    await holdStick(2200);
    await sleep(400);
  }
  // ALREADY SEATED? (jet run 3): the confirm tap above can complete
  // the boarding — then the take button is gone and a "judged tap"
  // would fail a boarding that already happened. The altitude read
  // is the truth.
  if (await altRead()) return pass("seated + airborne (the confirm tap boarded her); panel reads altitude");
  // TAP THE UNCOVERED POINT (tapSmart's lesson): the take button's
  // center sits under the rail's Radar button at this size — tap
  // the point elementFromPoint proves is the button itself.
  const tapPt = await evaluate(page, `(() => { const el = [...document.querySelectorAll('[data-testid="veh-take-ship"]')].find(x => x.offsetParent); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fy of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) return { x, y }; } return null; })()`).catch(() => null);
  if (tapPt) await tap(page, tapPt.x, tapPt.y).catch(() => {});
  else {
    const el = await tapTestId("veh-take-ship");
    if (!el) return fail("Take-up button not tappable");
  }
  await sleep(2500);
  const alt = await altRead();
  if (alt) return pass(`seated + airborne; panel reads: ${alt}`);
  // DIAGNOSTIC (runs 7–11): read the ground's own state before
  // judging — the take's refusal note, whether the altitude line
  // exists at all, and a frame at THIS moment (not 0.8's).
  const note = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-note"]'); return e ? e.textContent : null; })()`).catch(() => null);
  const distNow2 = await distNow().catch(() => -1);
  await shot(page, `${OUT}/01-after-take.png`);
  return fail(`no altitude read after takeoff — veh-note: ${JSON.stringify(note)} · panel distance now: ${distNow2}`);
});

// ---------- 1.2 — HER OWN SOUND in the ship seat ----------
// ---------- SHIP-STRAIGHT legs (Nov 14 2026) ----------
// The conviction set: fly the four compass headings in the chase
// seat and photograph her on each, plus a mid-turn pair and one
// free-look flank frame. The seat() probe is read at every frame:
// heading, camera yaw, their difference (the bearing the renderer
// SHOULD be painting for), speed, altitude, bank. The frames are
// graded by eye against the probe numbers — a frame that shows the
// side elevation while the probe reads bearing ≈ 0° convicts the
// painting, not the camera.
const keyEvt3 = (type, code, key, vk) => page.send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk }).catch(() => {});
const wrapPi = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const deg = (r) => Math.round(((r * 180) / Math.PI) % 360 + 360) % 360;
const probeLine = (seat) => seat?.ship ? `hdg=${deg(seat.ship.heading)}° yaw=${deg(seat.pose.yaw)}° rel=${Math.round(wrapPi(seat.ship.heading - seat.pose.yaw) * 180 / Math.PI)}° spd=${seat.ship.speed} alt=${seat.ship.altitudeM} bank=${seat.ship.bank}` : "no-ship-probe";
const holdKey = async (code, key, vk, ms) => { await keyEvt3("keyDown", code, key, vk); await sleep(ms); await keyEvt3("keyUp", code, key, vk); };
// Steer to a compass heading by bank taps: D (roll right) swings
// the heading UP (bankTurn ∝ sin(bank)), A swings it down. Short
// taps, probe-read after each — never assumed.
const flyHeading = async (targetRad) => {
  for (let i = 0; i < 60; i++) {
    const seat = await seatProbe().catch(() => null);
    if (!seat?.ship) return false;
    const diff = wrapPi(targetRad - seat.ship.heading);
    if (Math.abs(diff) < 0.05) return true;
    if (diff > 0) await holdKey("KeyD", "d", 68, 300); else await holdKey("KeyA", "a", 65, 300);
    await sleep(120);
  }
  const seat = await seatProbe().catch(() => null);
  return !!seat?.ship && Math.abs(wrapPi(targetRad - seat.ship.heading)) < 0.12;
};
const keepPace = async () => {
  const seat = await seatProbe().catch(() => null);
  if (seat?.ship && seat.ship.speed < 14) await holdKey("KeyR", "r", 82, 900);
};

await step("2.1", "climb out to a working altitude, level, at pace", async () => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-climb"]'); return !!e; })()`).catch(() => false);
  if (!el) return fail("climb button not found");
  await keyEvt3("keyDown", "KeyR", "r", 82);
  await keyEvt3("keyDown", "KeyS", "s", 83);
  await sleep(14000);
  await keyEvt3("keyUp", "KeyS", "s", 83);
  await keyEvt3("keyUp", "KeyR", "r", 82);
  await sleep(2500);
  const seat = await seatProbe();
  await shot(page, `${OUT}/climb-out.png`);
  return seat?.ship && seat.ship.altitudeM > 25 && seat.ship.speed > 8
    ? pass(probeLine(seat))
    : fail(`not established: ${probeLine(seat)}`);
});

const headingShots = [];
// CLEAR THE STAGE (run 3 lesson): the heading frames came back with
// the Machines window standing FULL-SCREEN over the scene — the ship
// was flying behind a panel. A player folds it; so does the drive:
// dismiss the standing coach card, thank the adjutant ("I'm good"
// snoozes him), fold Machines to its tray button, prove the flight
// controls left the screen.
await step("2.0", "clear the stage: cards dismissed, adjutant thanked, Machines folded to its tray button", async () => {
  await dismissCards();
  const ig = await findBtn("I'm good", true).catch(() => null);
  if (ig) { await tap(page, ig.x, ig.y).catch(() => {}); await sleep(900); }
  await dismissCards();
  const min = await evaluate(page, `(() => { const b = document.querySelector('[data-testid^="window-min-"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (min) await tap(page, min.x, min.y).catch(() => {});
  await sleep(1300);
  const stillUp = await testIdPresent("veh-climb");
  await shot(page, `${OUT}/stage-clear.png`);
  return !stillUp ? pass("Machines folded; the scene stands clear") : fail("Machines window still stands over the scene");
});

for (const [label, rad] of [["000-north", 0], ["090-east", Math.PI / 2], ["180-south", Math.PI], ["270-west", -Math.PI / 2]]) {
  await step(`2.${label}`, `heading ${label}: chase frame on the compass point`, async () => {
    if (!(await flyHeading(rad))) { const s = await seatProbe().catch(() => null); return fail(`could not settle on heading: ${probeLine(s)}`); }
    await keepPace();
    await sleep(2600); // hands off: the snapback settles the look behind her
    const seat = await seatProbe();
    await shot(page, `${OUT}/heading-${label}.png`);
    headingShots.push({ label, probe: seat?.ship ?? null, pose: seat?.pose ?? null });
    return seat?.ship && seat.ship.speed > 6 ? pass(probeLine(seat)) : fail(`not flying: ${probeLine(seat)}`);
  });
}

await step("3.1", "mid-turn pair: hard bank, frames inside the swing", async () => {
  const before = await seatProbe();
  if (!before?.ship) return fail("no ship probe");
  await keyEvt3("keyDown", "KeyD", "d", 68);
  await sleep(1600);
  const mid1 = await seatProbe();
  await shot(page, `${OUT}/mid-turn-1.png`);
  await sleep(1000);
  const mid2 = await seatProbe();
  await shot(page, `${OUT}/mid-turn-2.png`);
  await keyEvt3("keyUp", "KeyD", "d", 68);
  headingShots.push({ label: "mid-turn-1", probe: mid1?.ship ?? null, pose: mid1?.pose ?? null }, { label: "mid-turn-2", probe: mid2?.ship ?? null, pose: mid2?.pose ?? null });
  const bankStood = Math.max(Math.abs(mid1?.ship?.bank ?? 0), Math.abs(mid2?.ship?.bank ?? 0));
  return mid1?.ship && bankStood > 0.35
    ? pass(`bank=${mid1.ship.bank}/${mid2?.ship?.bank} · turn1 ${probeLine(mid1)} · turn2 ${probeLine(mid2)}`)
    : fail(`no bank stood: ${probeLine(mid1)} / ${probeLine(mid2)}`);
});

await step("3.2", "free-look flank frame: look 90° off the nose, photograph her profile honestly", async () => {
  if (!(await flyHeading(0))) return fail("could not re-settle north");
  await keepPace();
  await sleep(1500);
  const { drag } = await import("./lib.mjs");
  await drag(page, W * 0.5, H * 0.45, W * 0.16, H * 0.45, 10);
  await sleep(300);
  let seat = await seatProbe();
  const relNow = () => seat?.ship ? Math.abs(Math.round(wrapPi(seat.ship.heading - seat.pose.yaw) * 180 / Math.PI)) : 0;
  if (relNow() < 40) { // the first drag didn't take — sweep wider, shoot inside the grace
    await drag(page, W * 0.62, H * 0.45, W * 0.06, H * 0.45, 12);
    await sleep(300);
    seat = await seatProbe();
  }
  await shot(page, `${OUT}/flank-look.png`);
  headingShots.push({ label: "flank-look", probe: seat?.ship ?? null, pose: seat?.pose ?? null });
  return seat?.ship && seat.ship.speed > 3 ? pass(probeLine(seat)) : fail(`not flying: ${probeLine(seat)}`);
});

await writeFile(`${OUT}/heading-probes.json`, JSON.stringify(headingShots, null, 2));
console.log(`\n[ship-straight] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status !== "PASS").length;
console.log(`[ship-straight] ${results.length - fails}/${results.length} legs PASS`);
await writeFile(`${OUT}/verdicts.json`, JSON.stringify({ build: EXPECT_BUILD, set: process.env.SS_SET || "before", results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails ? 1 : 0);
