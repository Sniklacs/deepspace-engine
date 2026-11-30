// machines-window-drive.mjs — THE MACHINES WINDOW drive (Nov 10 2026).
//
// The standing vehicle panel is dead; this drive proves what stands
// instead, with TOUCH legs at phone size (lib tap/drag ARE touch
// events): a fresh ground carries NO panel and NO window — only the
// Machines door; the door opens a REAL window (frame drags by its
// header under a finger — the rect is asserted, not a class — it
// minimizes to the tray bar, restores, closes); a reload starts
// closed again. Then the seats: the buggy's speed read stands bare
// with the window shut, and THE ADDENDUM LEG (the owner's live
// conviction of the jet seat, Nov 10 ~20:16 EST — "no joystick, the
// ship did not move at all"): board the ship, CLOSE the window,
// raise the throttle on the SEAT's own lever by touch, PULL THE
// REAL STICK by touch, and she rolls and lifts — no keys, no probe
// inputs, no window.
// Journey scaffolding (found/settle/seed/ground entry) is the
// jet-stick drive's, proven on this tree. Own loopback (127.0.0.81).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/machines-window-2026-11-10";
const PORT = 4807;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-machines-window";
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
  console.log("[mw] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[mw] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.81" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[mw] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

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

const ACCOUNT = "Machwnd" + String(Date.now()).slice(-6);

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
  await screenshot(page, `${OUT}/00b-before-ground.png`);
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
  await screenshot(page, `${OUT}/00-home-ground.png`);
  // The ground stands; the door/window legs below take it from here.
  const door = await testIdPresent("veh-machines-open");
  return door ? pass(`ground open (${opened.method}); the Machines door stands`) : fail("no Machines door (veh-machines-open) on the ground");
});

// ---------- helpers for the window + seat legs ----------
const rectOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`).catch(() => null);
const visibleOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden"; })()`).catch(() => false);
const touchStart = (x, y) => page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
const touchMove = (x, y) => page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y, id: 1 }] });
const touchEnd = () => page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
const distOf = (id) => evaluate(page, `(() => { const e = [...document.querySelectorAll('[data-testid="${id}"]')].find(x => x.offsetParent); const m = e ? (e.textContent || '').match(/(\\d+)\\s*m/) : null; return m ? Number(m[1]) : 0; })()`).catch(() => 0);
const keyEvt = (type, code, key, vk) => page.send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk }).catch(() => {});
const walkKey = async (code, key, vk, ms) => { await keyEvt("keyDown", code, key, vk); await sleep(ms); await keyEvt("keyUp", code, key, vk); };
const WALK_DIRS = [["KeyW", "w", 87], ["KeyS", "s", 83], ["KeyA", "a", 65], ["KeyD", "d", 68]];
// Walk toward a machine until its door button's own distance read is
// inside `gate` (the jet drive's pattern: try the four keys, keep the
// one that closes — the ground's number is the truth, never assumed).
// Run 3 taught the stall rule: the ship's park yielded to one axis,
// the buggy's (24 m, around the Cradle's corner) did not — a locked
// direction ground against a wall forever. When a kept walk stops
// closing, unlock and re-probe from the new spot.
const walkToDoor = async (id, gate) => {
  // PROBE NAVIGATION (run 15's conviction): the text servo judged
  // by a whole-metre rounded read and orbited or pinned against
  // hulls — kept walks moved the read not one metre across four
  // runs. The canvas probe (canvas.__ground.seat()) carries the
  // hero's exact pose and both machines' exact positions, so this
  // walk steers by bearing: calibrate W's world vector once from
  // the hero's own displacement, then repeatedly hold whichever
  // key points most nearly at the machine, re-aiming every hold.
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
  if (wl < 0.15) return false; // W did not move him — cannot calibrate
  wx /= wl; wz /= wl;
  let perp = { x: -wz, z: wx }; // A := perp, D := -perp (a guess)
  let swapped = false;
  const deadline = Date.now() + 150000;
  while (Date.now() < deadline) {
    cur = await read();
    if (!cur) return false;
    console.log(`[mw] nav ${id}: dist=${cur.d.toFixed(1)}`);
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

// ---------- A — a fresh ground: NO panel, NO window, only the door ----------
// THE NUDGE CLEAR (the ground-window crew's lesson, field-logged
// Nov 10): the shell's first-run nudge ("This is the first world —
// tell us what broke") is a fixed banner over the ground's top band
// until its "Got it" is pressed, and it eats taps meant for ground
// chrome — in runs 1–4 it stood over the Machines window's dragged
// title bar and ate the minimize (and once the close) taps. A player
// presses Got it once; the drive does the same, before judging any
// top-band tap. Window coach cards carry their own "Got it" — the
// loop clears whichever stands.
const clearNudge = async () => {
  for (let i = 0; i < 4; i++) {
    const pt = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.textContent || '').trim() === 'Got it'); if (!b) return null; b.scrollIntoView({block:'center'}); const r = b.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2; const top = document.elementFromPoint(cx, cy); return (top === b || b.contains(top)) ? { x: cx, y: cy } : null; })()`).catch(() => null);
    if (!pt) return;
    await tap(page, pt.x, pt.y).catch(() => {});
    await sleep(800);
  }
};
await step("1.1", "fresh ground: the standing panel is GONE; the Machines door stands", async () => {
  await sleep(2500);
  await clearNudge();
  const panel = await testIdPresent("vehicle-panel");
  const win = await testIdPresent("window-vehicle-panel");
  const doorR = await rectOf("veh-machines-open");
  await screenshot(page, `${OUT}/01-fresh-ground.png`);
  if (panel) return fail("the old vehicle-panel still stands in the DOM");
  if (win) return fail("the Machines window stands uninvited on a fresh ground");
  if (!doorR) return fail("no Machines door on the ground");
  if (doorR.w < 44 || doorR.h < 44) return fail(`door under the tap floor: ${doorR.w}x${doorR.h}`);
  return pass(`door at (${Math.round(doorR.x)},${Math.round(doorR.y)}) ${Math.round(doorR.w)}x${Math.round(doorR.h)}; no panel, no window`);
});

// ---------- B — the door opens a REAL window ----------
await step("1.2", "tap the Machines door → the window opens with the panel's contents", async () => {
  const d = await rectOf("veh-machines-open");
  if (!d) return fail("door gone");
  await tap(page, d.x + d.w / 2, d.y + d.h / 2);
  await sleep(1500);
  const win = await testIdPresent("window-vehicle-panel");
  const mount = await testIdPresent("veh-mount-buggy");
  const take = await testIdPresent("veh-take-ship");
  await clearNudge(); // the frame's own coach card ("Resize here") — dismiss it like a player
  await screenshot(page, `${OUT}/02-window-open.png`);
  const buggyFromSpawn = await distOf("veh-mount-buggy").catch(() => 0);
  return win && mount && take
    ? pass(`window stands; mount + take-ship inside it (layout read: the buggy parks ${buggyFromSpawn} m from spawn)`)
    : fail(`window=${win} mount=${mount} take=${take}`);
});

// ---------- C — the header DRAGS under a finger (rect asserted) ----------
await step("1.3", "touch-drag the title bar → the frame MOVES; its chrome stays on the glass", async () => {
  const before = await rectOf("window-vehicle-panel");
  if (!before) return fail("no frame to drag");
  const { drag } = await import("./lib.mjs");
  // Start on the title bar's left stretch (title text — the chrome
  // buttons live at the right), drag down-right. Run 1's +60,+60 drag
  // moved the frame the full +52,+52 — and stranded the ✕ past the
  // 390 px edge. The store now clamps a phone-wide frame's x so the
  // whole title bar stays on the glass; the leg asserts BOTH: the
  // frame follows the finger down, and the close button's rect ends
  // fully inside the viewport.
  await drag(page, before.x + 52, before.y + 20, before.x + 52 + 50, before.y + 20 + 80, 14);
  await sleep(900);
  const after = await rectOf("window-vehicle-panel");
  if (!after) return fail("frame lost after drag");
  const closeR = await rectOf("window-close-vehicle-panel::vehicle-panel");
  const dx = after.x - before.x, dy = after.y - before.y;
  const chromeOnGlass = !!closeR && closeR.x >= 0 && closeR.x + closeR.w <= 390.5;
  await screenshot(page, `${OUT}/03-window-dragged.png`);
  return dy >= 45 && chromeOnGlass
    ? pass(`rect moved ${Math.round(dx)},${Math.round(dy)} (from ${Math.round(before.x)},${Math.round(before.y)} to ${Math.round(after.x)},${Math.round(after.y)}); close button at ${Math.round(closeR.x)}..${Math.round(closeR.x + closeR.w)} of 390 — chrome on the glass`)
    : fail(`dy=${Math.round(dy)} chromeOnGlass=${chromeOnGlass} (close=${JSON.stringify(closeR)}) — drag or clamp broken at phone width`);
});

// ---------- D — minimize to the tray bar, restore from the bar ----------
await step("1.4", "minimize → tray bar; tap the bar → the window restores", async () => {
  // Name whatever sits on top of the minimize button's centre before
  // tapping it — run 3's plain tap landed somewhere that was not the
  // button (the frame stood on), and the note should have said where.
  const cover = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="window-min-vehicle-panel::vehicle-panel"]'); if (!el) return "missing"; const b = el.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); if (!top) return "nothing"; if (top === el || el.contains(top)) return "the button itself"; return top.tagName + " testid=" + (top.getAttribute("data-testid") || "-"); })()`).catch(() => "?");
  const min = await tapTestId("window-min-vehicle-panel::vehicle-panel");
  if (!min) return fail("no minimize button on the frame");
  await sleep(900);
  // A minimized frame is not rendered at all (GroundView hosts only
  // standing frames) — DOM presence is the honest read.
  const gone = !(await testIdPresent("window-vehicle-panel"));
  const chip = await rectOf("window-tray-vehicle-panel::vehicle-panel");
  if (!gone) return fail(`frame still visible after minimize (cover check: ${cover})`);
  if (!chip) return fail("no tray bar chip for the minimized window");
  await tap(page, chip.x + chip.w / 2, chip.y + chip.h / 2);
  await sleep(1200);
  const back = await visibleOf("window-vehicle-panel");
  return back ? pass("parked in the tray; the bar restored it where it was") : fail("tray tap did not restore the window");
});

// ---------- E — close ✕: gone, and the door still stands ----------
await step("1.5", "close ✕ → the window is gone; the door stands", async () => {
  const x = await tapTestId("window-close-vehicle-panel::vehicle-panel");
  if (!x) return fail("no close button on the frame");
  await sleep(900);
  const gone = !(await testIdPresent("window-vehicle-panel"));
  const door = await testIdPresent("veh-machines-open");
  return gone && door ? pass("closed; fresh ground rules restored by one tap when wanted") : fail(`gone=${gone} door=${door}`);
});

// ---------- F — the buggy seat: speed stands bare with the window shut ----------
// ---------- G — the ship seat, then THE ADDENDUM LEG ----------
// ---------- ORDER NOTE (run 14's lesson) ----------
// Execution order: window legs, buggy (2.1), ship (3.1-3.3),
// reload (4.1) LAST. Both machine walks then start from a proven
// spot: the buggy from spawn (12 m in every layout read), the
// ship from the buggy's park — the corner route that stalled the
// old servo at 12-13 m, now armed with the diagonal
// stall-breaker. The reload runs last because a reloaded session
// restores the hero at the ship's rest spot, ~240 m from the
// buggy with the hero effectively pinned (runs 8/13/14: kept
// walks moved the read not one metre) — no leg may start there.

await step("2.1", "buggy seat: mount through the window, close it — the speed read stands bare", async () => {
  const d = await rectOf("veh-machines-open");
  await tap(page, d.x + d.w / 2, d.y + d.h / 2);
  await sleep(1200);
  if (!(await testIdPresent("veh-mount-buggy"))) return fail("no mount button in the window");
  // The mount judge refuses past 9 m of TRUE distance while the
  // button's text rounds (a "9 m" read can be 9.4 m of truth) — walk
  // to 7 so the taps land inside the judge's line, not on it.
  await walkToDoor("veh-mount-buggy", 7).catch(() => false);
  // Seat proof is DOM truth: veh-speed stands in the seat stack only
  // in the buggy seat. (Run 1 proved against the supply chip, which
  // needs the machine's power record to stand — too narrow a gate,
  // and its window never closed: the stranded ✕. Both fixed.)
  const tapUncoveredBtn = async (id) => {
    const pt = await evaluate(page, `(() => { const el = [...document.querySelectorAll('[data-testid="${id}"]')].find(x => x.offsetParent); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fy of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) return { x, y }; } return null; })()`).catch(() => null);
    if (pt) { await tap(page, pt.x, pt.y).catch(() => {}); return true; }
    return !!(await tapTestId(id).catch(() => null));
  };
  let diag = "";
  for (let attempt = 0; attempt < 3 && !(await testIdPresent("veh-speed")); attempt++) {
    await tapUncoveredBtn("veh-mount-buggy");
    await sleep(1800);
    diag = await evaluate(page, `(() => { const n = document.querySelector('[data-testid="veh-note"]'); const b = document.querySelector('[data-testid="veh-mount-buggy"]'); return "note=" + (n ? n.textContent : "-") + " mount=" + (b ? b.textContent : "gone"); })()`).catch(() => "?");
    if (!(await testIdPresent("veh-speed"))) await walkToDoor("veh-mount-buggy", 7).catch(() => false);
  }
  if (!(await testIdPresent("veh-speed"))) return fail(`never seated in the buggy — ${diag}`);
  const x = await tapTestId("window-close-vehicle-panel::vehicle-panel");
  if (!x) return fail("window would not close from the buggy seat");
  await sleep(900);
  if (await testIdPresent("window-vehicle-panel")) return fail("window still standing after the close tap");
  const speed = await rectOf("veh-speed");
  const speedTxt = await evaluate(page, `document.querySelector('[data-testid="veh-speed"]')?.textContent ?? null`).catch(() => null);
  await screenshot(page, `${OUT}/04-buggy-seat-read.png`);
  return speed && /km\/h/.test(speedTxt || "")
    ? pass(`window shut; bare speed read stands: "${speedTxt.trim()}"`)
    : fail(`no standing veh-speed with the window shut (rect=${JSON.stringify(speed)}, text=${JSON.stringify(speedTxt)})`);
});

await step("3.1", "ship seat: board through the window; altitude + throttle stand in the seat", async () => {
  // In the run-7 order the hero starts this leg on foot at spawn;
  // the jump-out stands only if a seat is somehow still held.
  if (await testIdPresent("veh-jump-out")) { await tapTestId("veh-jump-out"); await sleep(1500); }
  const d = await rectOf("veh-machines-open");
  if (!d) return fail("Machines door gone after stepping out");
  await tap(page, d.x + d.w / 2, d.y + d.h / 2);
  await sleep(1200);
  if (!(await testIdPresent("veh-take-ship"))) return fail("no take-ship in the window");
  await walkToDoor("veh-take-ship", 12).catch(() => false);
  let seated = false;
  let lastNote = "";
  for (let attempt = 0; attempt < 5 && !seated; attempt++) {
    const pt = await evaluate(page, `(() => { const el = [...document.querySelectorAll('[data-testid="veh-take-ship"]')].find(x => x.offsetParent); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fy of [0.5, 0.3, 0.7]) { const x = r.x + r.width * fx, y = r.y + r.height * fy; const top = document.elementFromPoint(x, y); if (top === el || el.contains(top)) return { x, y }; } return null; })()`).catch(() => null);
    if (pt) await tap(page, pt.x, pt.y).catch(() => {});
    else await tapTestId("veh-take-ship");
    await sleep(2200);
    seated = !!(await altRead());
    if (!seated) {
      const note = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-note"]'); return e ? e.textContent : null; })()`).catch(() => null);
      lastNote = note || lastNote;
      if (note && /away — walk to her/.test(note)) await walkToDoor("veh-take-ship", 12).catch(() => false);
    }
  }
  if (!seated) return fail(`never seated in the ship — last window note: ${lastNote || "(none)"}`);
  const x = await tapTestId("window-close-vehicle-panel::vehicle-panel");
  if (!x) return fail("window would not close from the ship seat");
  await sleep(900);
  // Run 1's close tap missed (the dragged frame's ✕ was off-glass)
  // and the leg passed on DOM presence alone — assert the window is
  // REALLY gone: the seat legs after this one touch what it covered.
  if (await testIdPresent("window-vehicle-panel")) return fail("window still standing after the close tap — the seat is covered");
  const alt = await altRead();
  const thr = await rectOf("veh-throttle");
  await screenshot(page, `${OUT}/05-ship-seat.png`);
  return alt && thr
    ? pass(`window shut for real; seat stands alone — altitude read: "${alt.trim()}", seat throttle present`)
    : fail(`alt=${JSON.stringify(alt)} throttleRect=${JSON.stringify(thr)}`);
});

await step("3.2", "seat throttle BY TOUCH: drag the seat lever — the setting rises", async () => {
  const r = await rectOf("veh-throttle");
  if (!r) return fail("no seat throttle to touch");
  // Name whatever sits on top of the lever's centre before touching
  // it — run 1's drag landed on the never-closed window's body, and
  // the note should have said so at the scene.
  const cover = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); if (!el) return "missing"; const b = el.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); if (!top) return "nothing"; if (top === el) return "the lever itself"; const lbl = el.closest("label"); if (lbl && lbl.contains(top)) return "the lever's own label"; return top.tagName + " testid=" + (top.getAttribute("data-testid") || "-"); })()`).catch(() => "?");
  const cy = r.y + r.h / 2;
  await touchStart(r.x + 4, cy);
  for (let i = 1; i <= 8; i++) { await touchMove(r.x + 4 + ((r.w - 8) * i) / 8, cy); await sleep(45); }
  await touchEnd();
  await sleep(1200);
  const v = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-throttle"]'); return e ? Number(e.value) : null; })()`).catch(() => null);
  return v !== null && v >= 80 ? pass(`seat lever dragged by touch → throttle ${v}% (cover check: ${cover})`) : fail(`throttle value after touch drag: ${v} (cover check: ${cover})`);
});

await step("3.3", "TOUCH TAKEOFF: pull the real stick — she rolls and lifts (no keys, no window)", async () => {
  const stick = await rectOf("ground-stick");
  if (!stick) return fail("no stick on the glass");
  const cx = stick.x + stick.w / 2, cy = stick.y + stick.h / 2;
  // The press-point stack BEFORE pressing (runs 1–9 only autopsied
  // the end state — a drifted home indicts furniture the press
  // never met).
  const startStack = await evaluate(page, `(() => { const els = document.elementsFromPoint(${Math.round(cx)}, ${Math.round(cy)}); return els.slice(0, 5).map(e => e.tagName + " testid=" + (e.getAttribute("data-testid") || "-") + " pe=" + getComputedStyle(e).pointerEvents).join(" | "); })()`).catch(() => "?");
  // THE ZOMBIE (convicted by run 13's forensics): the carrying
  // caption stood ALREADY UP 408 ms after the pull's touchStart —
  // before the pickup's 550 ms window could open for this press.
  // An earlier harness touch (every one carries id 1) had claimed
  // the stick, converted to a carry, and lost its release to a
  // surface change; every later "pull" steered that zombie carry —
  // base obediently following, knob centred, pitch 0.000, five runs
  // running. The (200,380) flush tap of runs 5–13 cleared LOOK
  // claims only. The cure is the one a real finger gives for free:
  // a tap ON THE STICK — its release fires the game's onUp for
  // that id, and a carrying set-down at the stick's own centre is
  // a no-op (the home is already there).
  const carryAtStart = await evaluate(page, `(() => !!document.querySelector('[data-testid="ground-stick-carrying"]'))()`).catch(() => "?");
  // THE POINTER LOG (run 16's conviction): two crews' touch pulls
  // claim, carry and set down — but never deflect. Inference is
  // exhausted; record what the page itself receives, on the
  // ground root in capture phase, and print it in the verdict.
  await evaluate(page, `(() => { window.__ptrLog = []; const el = document.querySelector('[data-testid="ground-view"]'); if (!el) return; const rec = (e) => { if (window.__ptrLog.length < 90) window.__ptrLog.push(e.type.replace("pointer", "") + "#" + e.pointerId + "@" + Math.round(e.clientX) + "," + Math.round(e.clientY) + "t" + Math.round(e.timeStamp)); }; for (const t of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) el.addEventListener(t, rec, true); })()`).catch(() => {});
  await tap(page, cx, cy).catch(() => {});
  await sleep(600);
  const carryAfterTap = await evaluate(page, `(() => !!document.querySelector('[data-testid="ground-stick-carrying"]'))()`).catch(() => "?");
  // Pull DOWN first (the jet law: pull = nose up at a fresh record's
  // invertY=false — pitch = +dy/r through the seat's wiring). If the
  // pitch answers the WRONG way, release and pull UP for the rest of
  // the window: the trace, not a comment, decides the direction.
  let alt = 0, mode = null, lifted = false;
  let maxPitch = 0, minPitch = 0, lastPitch = 0, lastSpeed = 0, knobT = "";
  let knobDyMax = 0, baseDriftAt = -1, forensic = "";
  const holdPull = async (pullY, budgetMs) => {
    const sample = () => evaluate(page, `(() => { const k = document.querySelector('[data-testid="ground-stick-knob"]'); const b = document.querySelector('[data-testid="ground-stick"]'); const cap = document.querySelector('[data-testid="ground-stick-carrying"]'); return { knob: k ? k.style.transform : "?", baseY: b ? Math.round(b.getBoundingClientRect().y) : -1, carrying: !!cap }; })()`).catch(() => null);
    await touchStart(cx, cy);
    // THE THUMB STREAMS (run 14's conviction): the bench renderer
    // runs saturated (the game loop plus the harness), CDP moves
    // queue behind the frame clock, and the pickup — judged on
    // rAF time against event timeStamps — fired while the pull's
    // displacement still sat in the input queue: carrying stood
    // by the first 407 ms sample, the knob never deflected, the
    // base obediently followed the "pull" as a carry. A real
    // thumb in contact reports at display rate; the queue then
    // never holds a 550 ms backlog for the pickup to find. So
    // the pull below is a CONTINUOUS 50 ms move stream for the
    // whole hold — the real gesture, at the real cadence.
    const t0 = Date.now();
    let tick = 0;
    let lastProbe = 0;
    while (Date.now() - t0 < budgetMs) {
      await touchMove(cx + (tick % 2 ? 2 : -2), pullY);
      tick++;
      if (Date.now() - lastProbe >= 800) {
        lastProbe = Date.now();
        const s = await sample();
        if (s && forensic.split(" ").length < 14) forensic += `${Date.now() - t0}:${s.knob.replace("translate(calc(-50% + ", "").replace("calc(-50% + ", "").replace("))", "")}@${s.baseY}${s.carrying ? " CARRY" : ""} `;
        const seat = await seatProbe().catch(() => null);
        if (seat?.ship) {
          alt = seat.ship.altitudeM; mode = seat.ship.mode;
          lastPitch = seat.ship.pitch ?? 0; lastSpeed = seat.ship.speed ?? 0;
          if (lastPitch > maxPitch) maxPitch = lastPitch;
          if (lastPitch < minPitch) minPitch = lastPitch;
        }
        knobT = s ? s.knob : knobT;
        const kd = /\+ (-?[\d.]+)px\)$/.exec(knobT || "");
        if (kd && Math.abs(parseFloat(kd[1])) > knobDyMax) knobDyMax = Math.abs(parseFloat(kd[1]));
        if (baseDriftAt < 0 && s && Math.abs(s.baseY - stick.y) > 3) baseDriftAt = Date.now() - t0;
        if (alt > 1) { lifted = true; break; }
      }
      await sleep(50);
    }
    await touchEnd();
    await sleep(400);
  };
  await holdPull(cy + 52, 30000);
  if (!lifted && maxPitch < 0.05 && minPitch < -0.1) {
    // The nose answered DOWN to a pull — the stick's live direction
    // is the other way on this build; pull UP and let her climb.
    await holdPull(cy - 52, 90000);
  } else if (!lifted && maxPitch >= 0.05) {
    // Pitch answered the pull but the roll hadn't finished — hold
    // the same pull for the remainder of the window.
    await holdPull(cy + 52, 85000);
  }
  await screenshot(page, `${OUT}/06-touch-takeoff.png`);
  const altTxt = await altRead().catch(() => null);
  const stickEnd = await rectOf("ground-stick");
  const drift = stickEnd ? `stick home ${Math.round(stick.x)},${Math.round(stick.y)} → ${Math.round(stickEnd.x)},${Math.round(stickEnd.y)}` : "stick gone";
  const trace = `pitch: max=${maxPitch.toFixed(3)} min=${minPitch.toFixed(3)} last=${lastPitch.toFixed(3)} speed=${lastSpeed.toFixed(1)} knob="${knobT}" knobDyMax=${knobDyMax.toFixed(0)} baseDriftAt=${baseDriftAt}ms; ${drift}; carry at start=${carryAtStart} after tap=${carryAfterTap}; ptr: ${await evaluate(page, `(() => (window.__ptrLog || []).slice(-40).join(" "))()`).catch(() => "?")}; start stack: ${startStack}; forensic: ${forensic}`;
  if (lifted && mode === "flying") {
    return pass(`stick pull by touch → AIRBORNE: probe alt=${alt.toFixed(1)} m, mode=${mode}; seat read: "${(altTxt || "").trim()}"; ${trace}`);
  }
  // In-state autopsy: name whatever is stacked on the stick NOW.
  const layers = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-stick"]'); if (!e) return "no stick"; const r = e.getBoundingClientRect(); const stack = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).slice(0, 5).map(el => el.tagName + (el.getAttribute("data-testid") ? " testid=" + el.getAttribute("data-testid") : "") + " pe=" + getComputedStyle(el).pointerEvents); return stack.join(" | "); })()`).catch(() => "?");
  return fail(`no liftoff — probe alt=${alt} mode=${mode}; seat read: ${JSON.stringify(altTxt)}; ${trace}; stick stack: ${layers}`);
});

// ---------- H — reload: a fresh ground starts CLOSED ----------
await step("4.1", "reload + re-enter: the window stays shut, the door stands", async () => {
  await page.send("Page.reload", {});
  await sleep(12000);
  // The reload lands wherever the session restores to — the ground
  // itself, the colony tab, or the shell. If the Machines door
  // already stands we ARE on the ground; otherwise walk the doors.
  let onGround = await testIdPresent("veh-machines-open");
  if (!onGround) {
    await enterColonyTab();
    const opened = await openHomeGround();
    if (!opened.ok) {
      const scan = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 40).join(","))()`).catch(() => "?");
      const where = await evaluate(page, `(() => location.href + " | " + document.title + " | " + (document.body ? document.body.innerText.slice(0, 120).replace(/\\n/g, " ") : "no body"))()`).catch(() => "?");
      await screenshot(page, `${OUT}/07-reload-stuck.png`).catch(() => {});
      return fail(`home ground would not re-open (${opened.method}) — testids standing: ${scan} — page: ${where}`);
    }
    onGround = true;
  }
  await sleep(4000);
  const win = await testIdPresent("window-vehicle-panel");
  const panel = await testIdPresent("vehicle-panel");
  const door = await testIdPresent("veh-machines-open");
  return !win && !panel && door
    ? pass("fresh ground after reload: no window, no panel, door stands")
    : fail(`win=${win} panel=${panel} door=${door}`);
});

// ---------- ORDER NOTE (run 7's lesson) ----------
// The buggy leg runs LAST, after the reload: both machine walks
// start in the spawn neighbourhood, where the key servo is proven
// (buggy from spawn: runs 6/7; ship from spawn: runs 3/4/5). The
// cross-ground walk from the buggy's far park back to the ship's
// door park defeated the greedy four-axis servo three runs running
// (stalls at 12–13 m behind the Cradle's corner) — a bench-walker
// limit, named here, not a product one: a player's own feet steer
// a continuous bearing, the probe only knocks on four doors.

console.log(`\n[mw] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status !== "PASS").length;
console.log(`[mw] ${results.length - fails}/${results.length} legs PASS`);
await writeFile(`${OUT}/verdicts.json`, JSON.stringify({ build: EXPECT_BUILD, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails ? 1 : 0);
