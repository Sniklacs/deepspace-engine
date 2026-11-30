// TARGETED DRIVE — SCAN FLIGHT (Nov 21 2026, the owner's ruling:
// "make scan contacts flyable — retire the belt list"): the sector
// scan is the travel surface now. This drive grades the build at
// 720×1640, dials 0.3 (the owner's own settings), through the
// ground probe's scan book (g.scan(): frame, centre, contacts,
// the selected read, and now the FLIGHT book — engaged target +
// live distance): board the ship, climb to orbit, prove the belt
// stand stands LIST-FREE, read the belts as rim contacts in the
// scan, FLY THERE on one — the crossing starts; on approach,
// FLY THERE on an anomaly speaks the transit gate; ride the
// crossing out; in the belt, FLY THERE on a mining rock and she
// FLIES — the probe's flight distance closes into the arrival
// band, the autopilot stands down with its arrival note, and the
// belt stand's rock read names the rock she arrived at. The
// stand's in-belt body is inventoried standing. The road in is
// the sector-scan drive's proven journeys 0/0.5 + home-ground
// entry and board/climb pattern (this file is its clone, legs
// G0–G4 added, F5's jump re-routed through the scan).
// Ship contacts LIVE grade NOT REACHED on a fresh crew account
// (no visiting hull stands berthed and no honest seed exists —
// the berth book is written only by a real piloted jump); the
// model leg is unit-proven in sector-scan.test.ts, and the berth
// flight's verb is the standing autopilot the belt leg proves.
//

import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-scan-flight", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4797);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-scanflight";
const W = 720, H = 1640;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    if (r?.status === "FAIL") { try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {} }
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 200) };
})()`);
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
const tapTestId = async (id) => { const el = await hitScrolled(id); if (!el || el.covered) return false; await tap(page, el.x, el.y).catch(() => {}); return true; };
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[scanflight] waitFor TIMEOUT: ${label}`);
  return null;
}
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await testIdPresent(id)) return true;
    await sleep(2000);
  }
  return false;
};
const VK = { KeyW: 87, KeyS: 83, Escape: 27, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { KeyW: "w", KeyS: "s", Escape: "Escape", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const keyTap = async (code) => { await keyDown(code); await sleep(120); await keyUp(code); };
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

// The ground probe: the ground canvas carries __ground (pose/fight/scene).
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const fight = () => probe(`g.fight()`);
const doorAt = () => probe(`({ x: g.scene.door.x, z: g.scene.door.z })`);
const doorDist = async () => {
  const p = await pose(); const d = await doorAt();
  if (!p || !d) return null;
  return Math.hypot(d.x - p.x, d.z - p.z);
};
const doorGlyph = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="ground-radar-door"]');
  if (!el) return null;
  return { x: Number(el.getAttribute('data-disc-x')), y: Number(el.getAttribute('data-disc-y')) };
})()`).catch(() => null);
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
// Turn onto a target point, then hold W. The turn rides the ARROW
// KEYS (diag 5's measurement: exactly 0.57 rad/s, deterministic,
// and independent of whatever window stands on the glass — touch
// drags from a panel-covered point drag the panel, not the view,
// which is how runs 1–5 walked a straight line into the central
// bunker's face and called it a wall). Position is read from the
// probe every cycle — ground covered, not speed.
const TURN_RATE = 0.57; // rad/s, measured on the probe (diag 5)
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
// JOINING THE FIGHT (diag 3's education): the first-fight patrol
// holds at ~12 m and never fires at a hero who has not joined the
// battle — the taught fight's law (nobody fires until the player's
// first order, Nov 6 2026). fps-fight-check's road is the honest
// one: aim at the nearest foe with measured drags and hold the
// fire pad; the return fire is what "under fire" means.
async function aimAtNearest() {
  for (let i = 0; i < 5; i++) {
    const f = await fight();
    if (!f) return false;
    const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
    if (!alive.length) return false;
    const target = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
    const p = await pose();
    if (!p) return false;
    const dyaw = wrapA(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw);
    if (Math.abs(dyaw) < 0.05) return true;
    await turnToward(target.x, target.z);
  }
  return true;
}
const holdFire = async (ms) => {
  const pad = await byTestId("ground-fire");
  if (!pad) return false;
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pad.x, y: pad.y, id: 7 }] });
  await sleep(ms);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return true;
};

// THE NAVIGATOR (diag 4's education): the home ground's central
// bunker (0, 89.6 — 19 m × 13 m) stands dead on the spawn line; its
// north face is a hard stop 28.45 m from the door, and its shadow
// breaks the patrol's line of sight. A player walks AROUND it. This
// navigator does the same: steer at the target; when progress
// stalls (three cycles without closing), commit to ONE detour
// heading ~54° off the target line and hold it for 16 m of ground
// before re-aiming — never oscillating, never grinding a wall.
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
const walkOutTo = async (targetDist, maxCycles = 80) => {
  // Walk AWAY from the door along the spawn line's bearing, around
  // whatever stands on it, until the door is targetDist behind him.
  const nav = makeNav();
  const p0 = await pose(); const dr0 = await doorAt();
  if (!p0 || !dr0) return null;
  const d0 = Math.hypot(p0.x - dr0.x, p0.z - dr0.z) || 1;
  const ax = dr0.x + ((p0.x - dr0.x) / d0) * (targetDist + 25);
  const az = dr0.z + ((p0.z - dr0.z) / d0) * (targetDist + 25);
  for (let i = 0; i < maxCycles; i++) {
    const d = await doorDist();
    if (d !== null && d >= targetDist) return d;
    await nav(ax, az, 1000);
  }
  return doorDist();
};

const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = (await byTestId("cradle-home-ground-door").catch(() => null)) || (await byTestId("cradle-home-ground-door-fallback").catch(() => null));
  if (!door) return { ok: false, method: "no-door" };
  if (!door.covered) await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click (tap did not take)" };
  return { ok: false, method: "neither" };
};
const enterGround = async () => {
  // A standing down-report means the last stand ended in a fall:
  // the page is open but the ground view is gone. Drop back in
  // first — that is the report's own door.
  if (await testIdPresent("home-ground-down-report")) {
    const drop = await byTestId("home-ground-drop-back-in");
    if (drop && !drop.covered) { await tap(page, drop.x, drop.y); await sleep(1500); }
  }
  const opened = await openHomeGround();
  if (!opened.ok) return false;
  // 90 s, not the inherited 40 (scan-flight run 5's education:
  // the ground view's mount is the heaviest init on this rig —
  // WebGL in SwiftShader under a spiky shared box — and 40 s
  // starved it once in five runs; the leg's grade is unchanged).
  const gv = await waitFor(() => byTestId("ground-view"), 90000, "ground view");
  if (!gv) return false;
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt && !gotIt.disabled) { await tap(page, gotIt.x, gotIt.y); await sleep(700); }
  await clearCards();
  return true;
};
// THE LATE CARDS (run 1's education, the HUD crew's too): the
// Cradle walkthrough can fire LATE, floating over the ground and
// covering the center of the glass — prompts and doors under it
// cannot be tapped; the Adjutant's appointment card can follow it
// (it stood over run 6's down-report). Walk the one through by its
// own next button and take the other whenever either stands,
// before any leg grades the ground beneath.
const clearCards = async () => {
  for (let i = 0; i < 14; i++) {
    const card = await byTestId("walkthrough-card").catch(() => null);
    if (!card) break;
    const next = await hitScrolled("walk-next").catch(() => null);
    if (next && !next.covered) await tap(page, next.x, next.y);
    else await sleep(900);
    await sleep(700);
  }
  const appt = await byTestId("adjutant-appointment").catch(() => null);
  if (appt) {
    await tapTestId("adjutant-appoint");
    await sleep(1200);
  }
};
// The stage chrome's ◀ Return — the page header's first button.
const tapStageReturn = async () => {
  const pt = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="home-ground-page"] header button');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!pt) return false;
  await tap(page, pt.x, pt.y).catch(() => {});
  return true;
};
const gateVisible = async () => !!(await byTestId("ground-door-gate").catch(() => null));

// ---------- boot (house pattern; this crew's ports only) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
const { writeFile } = await import("node:fs/promises");
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[scanflight] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[scanflight] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[scanflight] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[scanflight] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2, mobile: true });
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

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "ScanFlightCrew" + String(Date.now()).slice(-6);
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
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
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
    // THE SURVEY STEP (planet-stitch era founding): the survey gives
    // a section and the founding is ONE tap on it — "Found my colony
    // here". The inherited journey predates this screen and walked
    // past it; take the tap when it stands.
    if (/Found my colony here|Settle on the surveyed ground/i.test(t)) {
      const found = await findBtn(/Found my colony here/i);
      if (found) { await tap(page, found.x, found.y); await sleep(5000); }
      t = await bodyText();
    }
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Scan Flight Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle the colony (the HUD drive's road) ----------
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    if (!closeBtn.covered) await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await byTestId("battle-scene-close").catch(() => null);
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
const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
await step("0.5", "settle: battle left, shell steady", async () => {
  if (!(await waitFor(() => hasBottomNav(), 90000, "game shell"))) return fail("the game shell never stood after founding");
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  if (!(await waitFor(() => hasBottomNav(), 60000, "shell after reload"))) return fail("the shell never re-stood after the reload");
  await sleep(3000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  return pass("battle left twice around a reload; shell settled");
});


// ---------- 0.6 — the owner's dials (0.3), then re-settle ----------
await step("0.6", "set dials 0.3 (his settings), reload, shell re-settles", async () => {
  const set = await evaluate(page, `(() => { try { localStorage.setItem('dse.device.v1', JSON.stringify({ hudScale: 0.3, hudText: 0.3 })); return true; } catch { return false; } })()`).catch(() => false);
  if (!set) return fail("the device record would not take the dials");
  await page.send("Page.reload", {});
  if (!(await waitFor(() => hasBottomNav(), 60000, "shell after dial reload"))) return fail("the shell never re-stood at dials 0.3");
  await sleep(3000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave at dials 0.3");
  await enterColonyTab();
  return pass("dials 0.3 stand; shell settled");
});

// ---------- flight helpers (the planet-stitch drive's pattern) ----------
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const shot = async (name) => { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} };
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const scanProbe = () => probe(`g.scan()`);
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = (cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight) ? document.elementFromPoint(cx, cy) : null;
  return {
    present: true,
    inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight,
    cx: Math.round(cx), cy: Math.round(cy),
    topIsSelf: !!top && (top === el || el.contains(top)),
    text: (el.textContent || '').trim().slice(0, 80),
  };
})()`).catch(() => ({ present: false, error: true }));
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) {
      await tapTestId("door-prologue-skip");
      await sleep(800);
      continue;
    }
    if (/FIRST VISIT/i.test(t)) {
      const done = await findBtn("Done", true).catch(() => null);
      if (done) { await T(done.x, done.y); await sleep(1000); continue; }
      const x = await findBtn("✕", true).catch(() => null);
      if (x) { await T(x.x, x.y); await sleep(1000); continue; }
    }
    let acted = false;
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it"]) {
      if (await testIdPresent(tid).catch(() => false)) {
        await tapTestId(tid);
        await sleep(900);
        acted = true;
        break;
      }
    }
    if (acted) continue;
    if (/Choose your language/i.test(t)) {
      const cont = await findBtn(/Continue/i).catch(() => null);
      if (cont) { await T(cont.x, cont.y); await sleep(1500); continue; }
    }
    if (/ADJUTANT/i.test(t)) {
      const later = await findBtn("Later", true).catch(() => null) || await findBtn("I'm good", true).catch(() => null);
      if (later) { await T(later.x, later.y); await sleep(1200); continue; }
    }
    return;
  }
}
// Walking: the stitch drive's closed loop on the seat probe —
// turns are learned on this build, stalls wall-follow.
let turnDir = null;
const wrapPi = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; return r; };
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const t0 = Date.now();
  let lastD = null, stallBursts = 0;
  let sideDir = 1, sideMs = 1200, sideEpisodes = 0;
  while (Date.now() - t0 < timeoutMs) {
    const s = await seatProbe();
    if (!s?.pose) return false;
    const dx = tx - s.pose.x, dz = tz - s.pose.z;
    const d = Math.hypot(dx, dz);
    if (d <= radius) return true;
    if (lastD !== null) stallBursts = lastD - d < 0.8 ? stallBursts + 1 : 0;
    lastD = d;
    if (stallBursts >= 3) {
      stallBursts = 0;
      sideEpisodes++;
      if (sideEpisodes > 2) { sideDir = -sideDir; sideEpisodes = 1; sideMs = 1200; }
      if (turnDir !== null) await keyHold((sideDir > 0) === (turnDir > 0) ? "ArrowRight" : "ArrowLeft", 620);
      await keyHold("KeyW", sideMs);
      sideMs = Math.min(4200, Math.round(sideMs * 1.6));
      continue;
    }
    const err = wrapPi(Math.atan2(dx, dz) - s.pose.yaw);
    if (Math.abs(err) > 0.3) {
      if (turnDir === null) {
        const y0 = s.pose.yaw;
        await keyHold("ArrowRight", 350);
        const s2 = await seatProbe();
        if (s2?.pose) turnDir = wrapPi(s2.pose.yaw - y0) >= 0 ? 1 : -1;
        continue;
      }
      const code = (err > 0) === (turnDir > 0) ? "ArrowRight" : "ArrowLeft";
      await keyHold(code, Math.min(600, Math.max(180, Math.abs(err) * 450)));
    } else {
      await keyHold("KeyW", 750);
    }
    await sleep(120);
  }
  const s = await seatProbe();
  return !!s?.pose && Math.hypot(tx - s.pose.x, tz - s.pose.z) <= radius;
}
// Throttle keys (the head's VK map carries no R/F).
const VKB = { KeyR: 82, KeyF: 70 };
const keyDownB = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: code === "KeyR" ? "r" : "f", code, windowsVirtualKeyCode: VKB[code] ?? 0 }).catch(() => {});
const keyUpB = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: code === "KeyR" ? "r" : "f", code, windowsVirtualKeyCode: VKB[code] ?? 0 }).catch(() => {});
const throttlePct = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-throttle"]'); return e ? Number(e.value) : null; })()`).catch(() => null);

// ---------- scan-flight helpers ----------
// Every veh-note the HUD carries (the note renders on more than
// one branch of the ground chrome; read them all).
const vehNoteText = () => evaluate(page, `(() => [...document.querySelectorAll('[data-testid="veh-note"]')].map(e => e.textContent.trim()).join(" | "))()`).catch(() => "");
// The note PILL on the glass (run 2's education: in the ship's
// seat the vehicle's note renders as a toast pill over the
// console cluster, NOT under the veh-note testid — the gate line
// stood on the glass in the fail-G2 frame while the testid read
// empty). Grade notes off the whole glass text, the way a pilot
// reads them.
const glassText = () => evaluate(page, `(() => document.body ? document.body.innerText : "")()`).catch(() => "");
// The most isolated contact on the plot, by the probe's own x/z —
// the tap a pilot can actually make (the sector-scan drive's F6
// education: cluster taps land on neighbours).
async function pickIsolated(contacts, sc) {
  const plot = await byTestId("scan-plot");
  if (!plot) return null;
  const scale = (plot.w / 2) / sc.rangeM;
  const px = contacts.map((c) => ({ c, px: (c.x - sc.centre.x) * scale, py: -(c.z - sc.centre.z) * scale }));
  let target = null, bestIso = -1;
  for (const a of px) {
    let iso = Infinity;
    for (const b of px) {
      if (b === a) continue;
      iso = Math.min(iso, Math.hypot(a.px - b.px, a.py - b.py));
    }
    if (iso > bestIso) { bestIso = iso; target = a.c; }
  }
  return target ? { c: target, iso: bestIso } : null;
}
// Tap a contact's plot button — a real tap when its glass is
// clear; the house DOM-click fallback when another window covers
// it (the product receives the same click either way).
async function tapContact(c) {
  const el = await hitScrolled(`scan-contact-${c.id}`);
  if (!el) return null;
  if (el.covered) {
    await evaluate(page, `document.querySelector('[data-testid="scan-contact-${c.id}"]')?.click()`);
    return "dom-click (covered)";
  }
  await tap(page, el.x, el.y);
  return "tap";
}
// Select a contact and wait for its read to stand; returns the
// read's text.
async function selectContact(c) {
  const method = await tapContact(c);
  if (!method) return null;
  const read = await waitFor(async () => {
    const a = await auditEl("scan-read");
    return a.present ? a : null;
  }, 15000, "contact read");
  if (!read) return null;
  const txt = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="scan-read"]'); return e ? e.textContent.trim() : ""; })()`).catch(() => "");
  return { method, txt };
}

// ---------- F1 — the home ground at his dials ----------
await step("F1", "enter the home ground (720×1640, dials 0.3)", async () => {
  if (!(await enterGround())) return fail("the home ground never stood");
  await dismissOverlays(4);
  const s = await seatProbe();
  if (!s?.pose) return fail("no pose on the ground probe");
  if (!s.ship) return fail("the colony has no command ship on the probe");
  return pass(`on the ground · ship stands at (${s.ship.x.toFixed(0)}, ${s.ship.z.toFixed(0)})`);
});

// ---------- F2 — board the ship at her stand ----------
await step("F2", "walk to the ship — board AT her side", async () => {
  const s = await seatProbe();
  if (!s?.ship) return fail("no ship to walk to");
  let okWalk = await walkTo(s.ship.x, s.ship.z, 5.2, 120000);
  if (!okWalk) {
    await walkTo(s.ship.x - 22, s.ship.z, 3, 90000);
    okWalk = await walkTo(s.ship.x, s.ship.z, 5.2, 90000);
  }
  if (!okWalk) { const s2 = await seatProbe(); return fail(`walk never closed on the ship: pose=(${s2?.pose?.x?.toFixed(1)},${s2?.pose?.z?.toFixed(1)}) ship=(${s.ship.x.toFixed(1)},${s.ship.z.toFixed(1)})`); }
  await dismissOverlays(2);
  // 60 s, not the inherited 12 (scan-flight runs 7–8's education:
  // the prompt stands on frame-loop proximity state, and at this
  // rig's starved frame rate 12 wall-seconds can pass before the
  // loop has run the check enough times — the door stood covered
  // in run 7 and "never stood" inside 12 s in run 8, on the same
  // build where runs 1/2/4 boarded clean).
  const board = await waitFor(async () => {
    const a = await auditEl("ground-vehicle-board");
    return a.present && a.inViewport ? a : null;
  }, 60000, "ship board prompt");
  if (!board) return fail("ground-vehicle-board never stood at the ship");
  let tapped = false;
  for (let i = 0; i < 4 && !tapped; i++) {
    await dismissOverlays(3);
    const a = await auditEl("ground-vehicle-board");
    if (a.present && a.inViewport && a.topIsSelf) { await T(a.cx, a.cy); tapped = true; break; }
    await sleep(1000);
  }
  if (!tapped) {
    // The house fallback (the same one the ground door takes in
    // openHomeGround): a prompt that STANDS but stays covered by
    // a late card through every dismissal round takes its own
    // DOM click — the product receives the same press; tapping
    // THROUGH the covering glass is what is forbidden. Run 7's
    // education: the door stood covered for four rounds while
    // the box crawled; the seat check below grades the outcome,
    // not the click.
    const a = await auditEl("ground-vehicle-board");
    if (a.present) {
      await evaluate(page, `document.querySelector('[data-testid="ground-vehicle-board"]')?.click()`);
      tapped = true;
    }
  }
  if (!tapped) return fail("the ship's board door stayed covered/absent through 4 dismissal rounds and the DOM fallback");
  const seated = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat");
  if (!seated) return fail(`mode stayed "${(await seatProbe())?.mode}"`);
  await dismissOverlays(3);
  return pass(`seated in the command ship · board door read "${board.text}"`);
});

// ---------- F3 — climb to orbit: the belt gate stands ----------
let orbitAlt = 0;
await step("F3", "climb to orbit (altitude >= 400) — belt stand's gate stands", async () => {
  await keyDownB("KeyR");
  for (let i = 0; i < 10; i++) { await sleep(350); const v = await throttlePct(); if (v !== null && v >= 90) break; }
  await keyUpB("KeyR");
  const t0 = Date.now();
  let stalls = 0, lastAlt = -1;
  while (Date.now() - t0 < 300000) {
    await keyHold("KeyS", 3000); // pull — nose up, she climbs
    const sh = (await seatProbe())?.ship;
    if (!sh) return fail("the ship left the probe mid-climb");
    orbitAlt = sh.altitudeM;
    if (orbitAlt >= 400) break;
    if (orbitAlt <= lastAlt + 0.5) {
      stalls++;
      if (stalls >= 4) {
        await keyDownB("KeyR"); await sleep(700); await keyUpB("KeyR");
        stalls = 0;
      }
    } else stalls = 0;
    lastAlt = orbitAlt;
  }
  if (orbitAlt < 400) return fail(`she never reached orbit (alt ${orbitAlt.toFixed(0)} m after 300 s of climb)`);
  const gate = await waitFor(async () => {
    if (await testIdPresent("belt-stand")) return "stand";
    if (await testIdPresent("ground-belts-open")) return "tab";
    return null;
  }, 30000, "belt gate");
  if (!gate) return fail("neither the belt stand nor its rail tab stood in orbit");
  return pass(`orbit at ${orbitAlt.toFixed(0)} m · belt gate stands (${gate})`);
});

// ---------- G0 — the belt stand in orbit stands LIST-FREE ----------
await step("G0", "the belt stand in orbit: header stands, the jump list is retired", async () => {
  if (!(await testIdPresent("belt-stand"))) {
    await tapTestId("ground-belts-open");
    if (!(await waitTestId("belt-stand", 20000))) return fail("the belt stand never stood in orbit");
  }
  const listed = await evaluate(page, `(() => ["belt-jump-0", "belt-jump-1", "belt-jump-2"].filter((id) => document.querySelector('[data-testid="' + id + '"]')).length)()`);
  if (listed !== 0) return fail(`${listed} belt jump buttons still stand in the belt stand — the list is not retired`);
  const head = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="belt-stand"]'); return e ? e.textContent.trim().slice(0, 80) : ""; })()`).catch(() => "");
  if (!/Asteroid belts/i.test(head)) return fail(`the stand's header does not stand in orbit: "${head}"`);
  await shot("stand-orbit-listfree");
  return pass(`the stand stands in orbit with its header alone ("${head.slice(0, 40)}") and NO jump buttons — travel moved to the scan`);
});

// ---------- F4 — the planet-frame scan from its rail tab ----------
await step("F4", "Scan tab — the planet-frame sector read stands in flight", async () => {
  // The rail's tabs live behind the Controls gateway (the Retreat,
  // Nov 8 2026) — the Belts tab's same door. Run 1 audited for the
  // tab with the rail shut and graded the product for the probe's
  // miss; open the gateway first, like a player does.
  await dismissOverlays(3);
  if (!(await testIdPresent("ground-scan-open"))) {
    const gw = await auditEl("ground-controls-open");
    if (!gw.present) return fail("the rail's Controls gateway does not stand in the ship's seat");
    await tapTestId("ground-controls-open");
    const tabStood = await waitFor(async () => (await testIdPresent("ground-scan-open")) ? true : null, 10000, "scan tab");
    if (!tabStood) return fail("the Scan tab never stood behind the Controls gateway");
  }
  await tapTestId("ground-scan-open");
  const stood = await waitTestId("sector-scan", 20000);
  if (!stood) return fail("the sector-scan window never stood from its tab");
  const sc = await waitFor(async () => { const v = await scanProbe(); return v ? v : null; }, 20000, "scan probe");
  if (!sc) return fail("the ground probe carries no scan book — g.scan() missing");
  if (sc.frame !== "planet") return fail(`scan frame is "${sc.frame}" in plain orbit flight — expected "planet"`);
  const beltFields = sc.contacts.filter((c) => c.id.startsWith("belt-"));
  if (beltFields.length !== 3) return fail(`the orbit read carries ${beltFields.length} belt contacts — the world's 3 belts should stand as rim contacts`);
  if (!beltFields.every((c) => c.classLine.endsWith("asteroid belt"))) return fail("a belt contact's class line does not read as an asteroid belt");
  const hulls = sc.contacts.filter((c) => c.cls === "ship");
  await shot("scan-orbit");
  return pass(`planet frame · sector ${sc.sector ? `${sc.sector.col} × ${sc.sector.row}` : "?"} · the 3 belt fields stand on the rim (${beltFields.map((c) => c.name).join(" · ")}) · ${hulls.length} berthed hulls`);
});

// ---------- G1 — FLY THERE on a belt contact starts the crossing ----------
let beltContacts = [];
let beltName = "";
let g2ContactId = "";
await step("G1", "tap a belt field in the scan — FLY THERE starts the crossing", async () => {
  const sc0 = await scanProbe();
  if (!sc0) return fail("the scan probe went silent before the jump");
  const field = sc0.contacts.find((c) => c.id.startsWith("belt-"));
  if (!field) return fail("no belt contact stands in the orbit read");
  beltName = field.name;
  const sel = await selectContact(field);
  if (!sel) return fail(`the belt contact ${field.id} would not select`);
  if (!/FLY THERE/.test(sel.txt)) return fail(`the belt read carries no FLY THERE: "${sel.txt.slice(0, 160)}"`);
  if (!/Field/.test(sel.txt) || !/Crossing/.test(sel.txt)) return fail(`the belt read does not name its field/crossing: "${sel.txt.slice(0, 160)}"`);
  await shot("scan-belt-read");
  const fly = await hitScrolled("scan-fly-there");
  if (!fly) return fail("the FLY THERE button does not stand in the belt read");
  if (fly.covered) {
    await evaluate(page, `document.querySelector('[data-testid="scan-fly-there"]')?.click()`);
  } else {
    await tap(page, fly.x, fly.y);
  }
  const transit = await waitFor(async () => (await testIdPresent("belt-transit")) ? true : null, 20000, "transit HUD");
  if (!transit) return fail("FLY THERE on the belt contact started no crossing (no transit HUD)");
  const sc = await waitFor(async () => {
    const v = await scanProbe();
    return v && v.frame === "belt" ? v : null;
  }, 60000, "belt-frame scan");
  if (!sc) return fail("the scan never took the belt frame after FLY THERE");
  if (!sc.approach) return fail("the scan does not read APPROACH during the transit");
  if (sc.beltName !== beltName) return fail(`the approach reads "${sc.beltName}" — the tapped field was "${beltName}"`);
  beltContacts = sc.contacts;
  const anomalies = beltContacts.filter((c) => c.cls === "anomaly");
  if (anomalies.length < 20) return fail(`only ${anomalies.length} anomaly contacts on the glass — the field carries 27 rocks`);
  if (anomalies.length !== beltContacts.length) return fail("a non-anomaly contact stands in the belt frame");
  if (!anomalies.some((c) => c.classLine.startsWith("Great mass"))) return fail("no Great mass contact — the Victor rocks are not classified");
  if (!anomalies.some((c) => c.classLine.startsWith("Light mass"))) return fail("no Light mass contact — the mining field is not classified");
  await shot("scan-belt-approach");
  return pass(`${sc.beltName} on approach via the scan's FLY THERE (select by ${sel.method}) · ${anomalies.length} anomalies (Light/Heavy/Great all stand) · centre (${sc.centre.x}, ${sc.centre.z}) = the field heart`);
});

// ---------- G2 — FLY THERE on approach: the transit gate speaks ----------
await step("G2", "on approach, FLY THERE on an anomaly speaks the transit gate", async () => {
  if (!beltContacts.length) return fail("no contacts carried from G1");
  const sc = await scanProbe();
  if (!sc) return fail("the scan probe went silent");
  const pick = await pickIsolated(beltContacts, sc);
  if (!pick || pick.iso < 50) return fail(`no isolated anomaly to tap on approach (best ${pick ? pick.iso.toFixed(0) : "?"} px)`);
  g2ContactId = pick.c.id;
  const sel = await selectContact(pick.c);
  if (!sel) return fail("the approach contact would not select");
  if (!/FLY THERE/.test(sel.txt)) return fail("the approach read carries no FLY THERE");
  const fly = await hitScrolled("scan-fly-there");
  if (!fly) return fail("the FLY THERE button does not stand in the approach read");
  if (fly.covered) {
    await evaluate(page, `document.querySelector('[data-testid="scan-fly-there"]')?.click()`);
  } else {
    await tap(page, fly.x, fly.y);
  }
  const note = await waitFor(async () => {
    const n = await glassText();
    // The GATE sentence specifically ("…the crossing ends in
    // {belt}. FLY THERE flies her to it once she's in the
    // field.") — the transit HUD's own "In transit — {belt}"
    // chip stands for the whole crossing and proves nothing
    // about the tap; run 4's first pass matched the chip.
    const line = n.split("\n").map((s) => s.trim()).find((s) => /crossing ends in/i.test(s));
    return line ?? null;
  }, 15000, "transit gate note");
  if (!note) return fail(`FLY THERE on approach spoke no transit gate on the glass (veh-note testid: "${await vehNoteText()}")`);
  const still = await scanProbe();
  if (!still?.approach) return fail("the crossing ended early — the gate was a lie");
  if (still.flight) return fail("a flight engaged during the transit — the gate did not hold");
  await shot("scan-gate-transit");
  return pass(`gate stands in words: "${note.slice(0, 130)}" · no flight engaged · the crossing runs on`);
});

// ---------- F6 — tap a contact: its read stands ----------
await step("F6", "tap an isolated contact — its read shows DIST + BEARING and names it", async () => {
  if (!beltContacts.length) return fail("no contacts carried from F5");
  // Run 1 tapped the NEAREST contact: its 44 px target is overlapped
  // by its neighbours near the plot's centre, and the tap honestly
  // landed on the neighbour (whose read stood, complete — the frame
  // is kept as evidence). Grade the tap on an ISOLATED contact, the
  // way a pilot taps the one he can actually touch: compute every
  // contact's plot position from the probe's own x/z and pick the
  // one with the most clear glass around it.
  const plot = await byTestId("scan-plot");
  if (!plot) return fail("the scan plot does not stand");
  const sc = await scanProbe();
  if (!sc) return fail("the scan probe went silent");
  const scale = (plot.w / 2) / sc.rangeM;
  // NOT G2's contact: tapping the selected contact again toggles
  // its read shut (run 2's education — F6 re-picked G2's rock and
  // graded the empty glass its own tap made).
  const px = beltContacts.filter((c) => c.id !== g2ContactId).map((c) => ({ c, px: (c.x - sc.centre.x) * scale, py: -(c.z - sc.centre.z) * scale }));
  let target = null, bestIso = -1;
  for (const a of px) {
    let iso = Infinity;
    for (const b of px) {
      if (b === a) continue;
      iso = Math.min(iso, Math.hypot(a.px - b.px, a.py - b.py));
    }
    if (iso > bestIso) { bestIso = iso; target = a.c; }
  }
  if (!target || bestIso < 50) return fail(`no contact stands isolated on the glass (best ${bestIso.toFixed(0)} px) — the tap cannot be graded cleanly`);
  const el = await hitScrolled(`scan-contact-${target.id}`);
  if (!el) return fail(`the contact button scan-contact-${target.id} does not stand on the plot`);
  await tap(page, el.x, el.y);
  const read = await waitFor(async () => {
    const a = await auditEl("scan-read");
    return a.present ? a : null;
  }, 15000, "contact read");
  if (!read) return fail("the contact's read never stood after the tap");
  const txt = await testIdTextScan();
  if (!/Dist/.test(txt)) return fail(`the read carries no DIST line: "${txt.slice(0, 160)}"`);
  if (!/Bearing/.test(txt)) return fail(`the read carries no BEARING line: "${txt.slice(0, 160)}"`);
  if (!txt.includes(target.name)) return fail(`the read does not name the tapped contact (${target.name})`);
  await shot("scan-read");
  return pass(`read for ${target.name}: "${txt.replace(/\s+/g, " ").slice(0, 150)}"`);
});
async function testIdTextScan() {
  return (await evaluate(page, `(() => { const e = document.querySelector('[data-testid="scan-read"]'); return e ? e.textContent.trim() : ""; })()`).catch(() => "")) ?? "";
}

// ---------- F7 — ship contacts, the live leg ----------
await step("F7", "ship contacts on the live glass", async () => {
  const seen = [];
  for (const c of beltContacts) if (c.cls === "ship") seen.push(c);
  const sc = await scanProbe().catch(() => null);
  if (sc) for (const c of sc.contacts) if (c.cls === "ship" && !seen.some((s) => s.id === c.id)) seen.push(c);
  if (!seen.length) {
    return { status: "NOT REACHED", note: "no visiting hull stands berthed on a fresh crew account and no honest seed exists (the berth book is written only by a real piloted jump); the ship-contact leg is unit-proven in sector-scan.test.ts" };
  }
  return pass(`ship contact stands: ${seen.map((s) => `${s.name} (${s.classLine}, ${s.standing})`).join("; ")}`);
});

// ---------- F8 — the arrival: the centre goes live ----------
await step("F8", "ride the transit out — arrival stands, the scan's centre is the ship", async () => {
  const sc = await waitFor(async () => {
    const v = await scanProbe();
    return v && v.frame === "belt" && !v.approach ? v : null;
  }, 360000, "belt arrival");
  if (!sc) return fail("the arrival never stood within the transit clock + 60 s");
  if (!sc.contacts.length) return fail("the in-belt scan reads no contacts at the field heart");
  await shot("scan-inbelt");
  return pass(`arrived · in-belt frame live · ${sc.contacts.length} contacts in range of the heart`);
});

// ---------- G3 — FLY THERE in the belt: she flies to the rock ----------
await step("G3", "in-belt FLY THERE — she flies to a mining rock and arrives at work", async () => {
  const sc = await scanProbe();
  if (!sc || sc.frame !== "belt" || sc.approach) return fail("the in-belt scan does not stand");
  // A real flight, not a hop: a mining rock 400–1,000 m out, the
  // most isolated of that set on the glass. (Run 4's education:
  // the frame loop's dt is the real delta clamped at 50 ms, so
  // under this rig's SwiftShader fps the sim clock dilates —
  // a ~1,900 m flight at full 483 km/h sim speed closed at the
  // rig's frame rate and outran a 150 s wall budget. The band
  // and the budget below are sized for the rig's clock; on a
  // real phone at full frame rate this flight is ~10 s.)
  const candidates = sc.contacts.filter((c) => c.cls === "anomaly" && c.classLine.includes("mining rock") && c.dist >= 400 && c.dist <= 1000);
  if (!candidates.length) return fail("no mining rock stands 400–1000 m out to fly to");
  const pick = await pickIsolated(candidates, sc);
  if (!pick) return fail("no plottable target among the flight candidates");
  const target = pick.c;
  const sel = await selectContact(target);
  if (!sel) return fail(`the target ${target.name} would not select`);
  if (!/FLY THERE/.test(sel.txt)) return fail("the in-belt read carries no FLY THERE");
  await shot("scan-fly-target");
  const fly = await hitScrolled("scan-fly-there");
  if (!fly) return fail("the FLY THERE button does not stand in the in-belt read");
  if (fly.covered) {
    await evaluate(page, `document.querySelector('[data-testid="scan-fly-there"]')?.click()`);
  } else {
    await tap(page, fly.x, fly.y);
  }
  const engaged = await waitFor(async () => {
    const v = await scanProbe();
    return v?.flight?.scan === "belt" && v.flight.targetName === target.name ? v.flight : null;
  }, 20000, "belt flight engaged");
  if (!engaged) return fail(`no belt flight engaged for ${target.name} (probe flight: ${JSON.stringify((await scanProbe())?.flight ?? null)})`);
  // Ride her in on the probe's own numbers: the flight distance
  // must close; the flight stands down inside the arrival band;
  // the arrival note must have stood.
  const series = [];
  let arrivedNote = "";
  let stoodDown = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 420000) {
    const v = await scanProbe().catch(() => null);
    const gt = await glassText().catch(() => "");
    const line = gt.split("\n").map((s) => s.trim()).find((s) => /she's here/i.test(s) && s.includes(target.name));
    if (line) arrivedNote = line;
    if (v?.flight) {
      series.push(v.flight.distM);
    } else if (v) {
      const now = v.contacts.find((c) => c.id === target.id);
      stoodDown = now ? now.dist : null;
      break;
    }
    await sleep(2000);
  }
  if (stoodDown === null) return fail(`the flight never stood down within 420 s (series tail: ${series.slice(-4).join(" → ")})`);
  if (series.length < 2) return fail("the flight distance series is too short to grade the closing");
  if (!(series[series.length - 1] <= 40)) return fail(`the flight's last engaged distance reads ${series[series.length - 1]} m — she never closed into the approach's endgame`);
  if (stoodDown > 120) return fail(`she settled ${stoodDown} m from ${target.name} — outside the 120 m work range`);
  if (!arrivedNote) return fail(`the arrival note never stood (last veh-note: "${await vehNoteText()}")`);
  await shot("scan-arrived");
  return pass(`flew to ${target.name} (${sel.method} select): engaged at ${series[0]} m → closed ${series.slice(0, 6).join(" → ")}${series.length > 6 ? " → …" : ""} → stood down; settled ${stoodDown} m out (work range 120 m) · note: "${arrivedNote.slice(0, 90)}"`);
});

// ---------- G4 — the belt stand in-belt: the work body stands ----------
await step("G4", "the belt stand in-belt: rock read, hold, cut, land, worlds, leave all stand", async () => {
  if (!(await testIdPresent("belt-stand"))) {
    await tapTestId("ground-belts-open");
    if (!(await waitTestId("belt-stand", 20000))) return fail("the belt stand never stood in the belt");
  }
  const want = ["belt-rock-read", "belt-hold-read", "belt-cut", "belt-land", "belt-worlds", "belt-leave"];
  const missing = [];
  for (const id of want) if (!(await testIdPresent(id))) missing.push(id);
  if (missing.length) return fail(`the stand's in-belt body is missing: ${missing.join(", ")}`);
  const rock = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="belt-rock-read"]'); return e ? e.textContent.trim() : ""; })()`).catch(() => "");
  if (/No rock in cutting range/.test(rock)) return fail(`after the G3 arrival the stand reads no rock in range: "${rock}"`);
  await shot("stand-inbelt");
  return pass(`stand's work body complete (${want.join(" · ")}) · rock read: "${rock.slice(0, 90)}"`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
const notReached = results.filter((r) => r.status === "NOT REACHED");
console.log(`\n[scanflight] ${results.length - fails.length - notReached.length}/${results.length} legs PASS · ${notReached.length} NOT REACHED · ${exceptions.length} page exceptions`);
for (const e of exceptions.slice(0, 5)) console.log(`[scanflight] exception: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length || exceptions.length ? 1 : 0);
