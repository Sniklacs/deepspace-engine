// TARGETED DRIVE — THE DOOR BEACON (owner correction, Nov 20 2026):
// the exit-door signal sounds CONTINUOUSLY while the player stands
// in the door's reach and stops the moment he steps out. This drive
// grades the build on the HOME GROUND through the ground probe's
// door book (g.door(): the sound layer's own counters — rung,
// mutedDrops, beaconOn, inRange), the road in being
// exit-door-drive.mjs's proven journeys 0/0.5 + home-ground entry.
//

import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-door-signal", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4793);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-doorsignal";
const W = 412, H = 915;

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
  console.log(`[beacon] waitFor TIMEOUT: ${label}`);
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
  const gv = await waitFor(() => byTestId("ground-view"), 40000, "ground view");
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
  console.log("[beacon] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[beacon] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[beacon] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[beacon] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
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
const ACCOUNT = "DoorSignalCrew" + String(Date.now()).slice(-6);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Door Signal Cradle");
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

// ---------- the door book: the sound layer's own record ----------
const door = () => probe(`g.door()`);

// ---------- S1 — dwell in range: the beacon repeats ----------
await step("S1", "dwell: beacon on in range, rings repeat (>=3 in ~4.6s)", async () => {
  if (!(await enterGround())) return fail("the home ground never stood");
  await sleep(1500);
  await clearCards();
  const d0 = await door();
  if (!d0) return fail("the ground probe carries no door book — g.door() missing");
  if (!d0.inRange) return fail(`spawn does not stand in the door's reach (inRange=${d0.inRange})`);
  if (!d0.beaconOn) return fail("the beacon is not sounding at spawn in range");
  const r0 = d0.rung;
  await sleep(4600);
  const d1 = await door();
  if (!d1 || !d1.inRange) return fail("the hero left the door's reach during a standing dwell");
  if (!d1.beaconOn) return fail("the beacon went silent mid-dwell");
  const delta = d1.rung - r0;
  if (delta < 3) return fail(`only ${delta} rings in a 4.6 s dwell — the beacon must repeat (cycle 1.4 s)`);
  await screenshot(page, `${SHOTS}/s1-dwell-beacon.png`);
  return pass(`rung ${r0} → ${d1.rung} (+${delta}) over 4.6 s in range; beaconOn throughout`);
});

// ---------- S2 — out of range: the beacon stops, no tail ----------
await step("S2", "exit: out of range the beacon stops — ring count frozen, no tail", async () => {
  const d0 = await walkOutTo(16);
  if (d0 === null || d0 < 14) return fail(`could not walk out of the door's reach (dist ${d0})`);
  const a = await door();
  if (!a) return fail("the door book vanished mid-field");
  if (a.inRange) return fail(`probe still reads in range at ${d0.toFixed(1)} m`);
  if (a.beaconOn) return fail("the beacon is still sounding out of range");
  await sleep(3400);
  const b = await door();
  if (!b) return fail("the door book vanished during the out-of-range watch");
  if (b.rung !== a.rung) return fail(`the ring count moved out of range (${a.rung} → ${b.rung}) — a tail or a leak`);
  if (b.beaconOn) return fail("the beacon restarted out of range");
  await screenshot(page, `${SHOTS}/s2-out-of-range-silent.png`);
  return pass(`walked to ${d0.toFixed(1)} m; rung frozen at ${a.rung} across 3.4 s (>2 cycles); beaconOn false`);
});

// ---------- S3 — the mute law, standing in range ----------
const walkBackIn = async (maxCycles = 70) => {
  const nav = makeNav();
  const dr = await doorAt();
  if (!dr) return false;
  for (let i = 0; i < maxCycles; i++) {
    const d = await door();
    if (d?.inRange) return true;
    await nav(dr.x, dr.z, 900);
  }
  const d = await door();
  return !!d?.inRange;
};
await step("S3", "mute: the game's own sound switch silences the beacon in range; unmute resumes it", async () => {
  if (!(await walkBackIn())) return fail("could not walk back into the door's reach");
  // Re-entry restarted the beacon, at the cycle's own pace (never stacked).
  const e0 = await door();
  if (!e0?.beaconOn) return fail("the beacon did not resume on re-entry");
  await sleep(2900);
  const e1 = await door();
  const reDelta = (e1?.rung ?? 0) - (e0?.rung ?? 0);
  if (reDelta < 1 || reDelta > 3) return fail(`re-entry rings off the cycle's pace (+${reDelta} in 2.9 s — stacked or stalled)`);
  // Mute through the game's own doors: ground rail → Settings → Sound → Off.
  const rail = await byTestId("ground-controls-open");
  if (rail && !rail.covered) { await tap(page, rail.x, rail.y); await sleep(800); }
  const setBtn = await byTestId("ground-settings-open");
  if (!setBtn) return fail("no Settings door on the ground rail");
  if (!setBtn.covered) { await tap(page, setBtn.x, setBtn.y); await sleep(1200); }
  const offTap = await evaluate(page, `(() => {
    const box = document.querySelector('[data-testid="settings-sound"]');
    if (!box) return null;
    box.scrollIntoView({ block: 'center' });
    const b = [...box.querySelectorAll('button')].find(x => x.textContent.trim() === 'Off');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!offTap) return fail("the Settings sound switch (On/Off) never stood");
  await sleep(400);
  await tap(page, offTap.x, offTap.y);
  await sleep(600);
  await keyTap("Escape"); // the sheet's own close
  await sleep(800);
  if (!(await testIdPresent("ground-view"))) return fail("the ground view did not survive the Settings round trip");
  const m0 = await door();
  if (!m0) return fail("the door book is unreachable after muting");
  if (!m0.inRange) return fail("the hero left the door's reach during the mute round trip");
  if (m0.beaconOn) return fail("the beacon still sounds after the mute");
  await sleep(3400);
  const m1 = await door();
  if (!m1 || m1.rung !== m0.rung) return fail(`rings continued while muted (${m0.rung} → ${m1?.rung})`);
  if (m1.beaconOn) return fail("the beacon restarted while muted");
  // Unmute — by the ground's own SOUND IS OFF pill if it stands
  // (run 2: it did NOT — GroundView mirrors the mute from mount
  // state and never subscribes to onMuteChange, so a mute flipped
  // in Settings mid-session leaves the pill stale; field-logged.
  // The fallback is the same Settings door, switched back On.)
  let unmuteDoor = "settings";
  const pill = await byTestId("ground-sound-on");
  if (pill && !pill.covered) {
    await tap(page, pill.x, pill.y);
    await sleep(400);
    unmuteDoor = "pill";
  } else {
    const rail2 = await byTestId("ground-controls-open");
    if (rail2 && !rail2.covered) { await tap(page, rail2.x, rail2.y); await sleep(800); }
    const setBtn2 = await byTestId("ground-settings-open");
    if (!setBtn2) return fail("no Settings door for the unmute either");
    if (!setBtn2.covered) { await tap(page, setBtn2.x, setBtn2.y); await sleep(1200); }
    const onTap = await evaluate(page, `(() => {
      const box = document.querySelector('[data-testid="settings-sound"]');
      if (!box) return null;
      box.scrollIntoView({ block: 'center' });
      const b = [...box.querySelectorAll('button')].find(x => x.textContent.trim() === 'On');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!onTap) return fail("the Settings sound switch never stood for the unmute");
    await sleep(400);
    await tap(page, onTap.x, onTap.y);
    await sleep(600);
    await keyTap("Escape");
    await sleep(800);
  }
  const u0 = await door();
  await sleep(2900);
  const u1 = await door();
  if (!u1?.beaconOn) return fail("the beacon did not resume after unmuting in range");
  const uDelta = u1.rung - (u0?.rung ?? u1.rung);
  if (uDelta < 1) return fail("no rings after unmuting in range — the beacon did not resume");
  await screenshot(page, `${SHOTS}/s3-unmuted-beacon-resumed.png`);
  return pass(`re-entry +${reDelta} rings/2.9 s (one beacon, cycle pace); muted in range: rung frozen at ${m0.rung}, beacon off; unmuted via ${unmuteDoor}: beacon on, +${uDelta} rings/2.9 s`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status !== "PASS");
console.log(`\n[beacon] ${results.length - fails.length}/${results.length} legs PASS${exceptions.length ? ` · ${exceptions.length} page exceptions` : ""}`);
for (const e of exceptions.slice(0, 5)) console.log(`[beacon] exception: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length || exceptions.length ? 1 : 0);
