// TARGETED DRIVE — THE EXIT DOOR (NO DEATH-DODGE, owner Nov 6 2026):
// the "Back to the Cradle" button is OFF the ground. No tap anywhere
// completes a leave from where the hero stands; the only way off is
// the command center's door, walked to under fire; the books close
// at the step through, not before; death on the walk counts. This
// drive grades the build on the HOME GROUND at phone width
// (412×915), the road in being ground-hud-diet-drive.mjs's proven
// journeys 0/0.5 + home-ground entry.
//
// LEGS:
//   L1 spawn truth — no ground-exit anywhere in the DOM; the door
//      prompt stands at spawn (he enters through the door); the ▯
//      door glyph rides the radar at the door's true plot (~center
//      at spawn).
//   L2 no-leave-anywhere — from mid-field: Escape, the radar glass
//      tap, the stage chrome's ◀ Return — each ANSWERS with the
//      gate line and the page stands. The hot-switch mini carries
//      the door glyph too, and its tap restores (never leaves).
//   L3 the walk under fire — the fight started, HP already falling,
//      walk home: HP keeps falling DURING the walk and the page
//      never closes until the door prompt is tapped; the step
//      through leaves.
//   L4 death on the walk — exits attempted under fire at the door
//      itself (none leaves), then the hero stands exposed until he
//      FALLS: the Fall ejects him to the down-report; the step was
//      never tapped. The death is counted the game's own way.
//   L5 reload mid-ground — drop back in, reload the page: the hero
//      restores to the ground alive (not the Cradle, not dead, no
//      down-report), the door prompt stands again.
//
// Run: cd site && FLOW_CDP_PORT=9713 FLOW_BIND_IP=127.0.0.9 bun flow-check/exit-door-drive.mjs
// Ports are this crew's own (FLOW_PORT 4743 · CDP 9713 · bind
// 127.0.0.9); only this script's own PIDs are killed. Frames land in
// the deliverables folder, not flow-check/shots.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/exit-door-drive-2026-11-07";
const PORT = Number(process.env.FLOW_PORT || 4743);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-exitdoor";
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
  console.log(`[door] waitFor TIMEOUT: ${label}`);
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
  console.log("[door] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[door] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[door] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[door] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "ExitDoorCrew" + String(Date.now()).slice(-6);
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
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Exit Door Cradle");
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

// ---------- L1 — spawn truth ----------
await step("L1", "spawn: no exit button; the door prompt stands; the glyph plots at the door", async () => {
  if (!(await enterGround())) return fail("the home ground never stood");
  await sleep(1500);
  const exitEls = await evaluate(page, `[...document.querySelectorAll('[data-testid="ground-exit"]')].length`).catch(() => -1);
  if (exitEls !== 0) return fail(`ground-exit still in the DOM (${exitEls})`);
  const prompt = await byTestId("ground-door-step");
  if (!prompt) return fail("the step-through prompt does not stand at spawn (he enters through the door)");
  if (prompt.covered) return fail("the step-through prompt stands but is covered");
  const d = await doorDist();
  if (d === null || d > 3.5) return fail(`spawn is not at the door (probe dist ${d})`);
  const g = await doorGlyph();
  if (!g) return fail("no door glyph on the radar at spawn");
  const r = Math.hypot(g.x, g.y);
  if (r > 0.05) return fail(`the glyph should plot ~center at spawn (he stands at the door); radius ${r.toFixed(3)}`);
  await screenshot(page, `${SHOTS}/l1-spawn-door-prompt.png`);
  return pass(`no ground-exit in DOM; prompt offered at spawn (dist ${d.toFixed(1)} m); glyph radius ${r.toFixed(3)}`);
});

// ---------- L2 — no leave anywhere, from mid-field ----------
await step("L2", "mid-field: Escape / glass tap / stage Return all answer, none leaves; the mini carries the door", async () => {
  const d0 = await walkOutTo(45);
  if (d0 === null || d0 < 40) return fail(`could not walk out to mid-field (dist ${d0})`);
  const gFar = await doorGlyph();
  if (!gFar) return fail("the door glyph vanished at range");
  const rFar = Math.hypot(gFar.x, gFar.y);
  if (rFar < 0.15) return fail(`the glyph did not move out with distance (radius ${rFar.toFixed(3)})`);
  if (gFar.y > -0.05) return fail(`the door is north (rear) of the hero — the glyph should plot up the glass (y ${gFar.y.toFixed(3)})`);
  const tries = [];
  // Escape
  await keyTap("Escape");
  await sleep(900);
  tries.push(`Escape: gate=${await gateVisible()} page=${await testIdPresent("home-ground-page")}`);
  // the radar glass tap (restore the full disc first if it stands as a chip)
  if (!(await byTestId("ground-radar-disc"))) {
    const chip = await byTestId("ground-radar-chip");
    if (chip && !chip.covered) { await tap(page, chip.x, chip.y); await sleep(900); }
  }
  const glass = await byTestId("ground-radar-disc");
  if (!glass) return fail("the radar glass does not stand mid-field");
  if (!glass.covered) await tap(page, glass.x, glass.y);
  await sleep(900);
  tries.push(`glass: gate=${await gateVisible()} page=${await testIdPresent("home-ground-page")}`);
  // the stage chrome's Return
  if (!(await tapStageReturn())) return fail("the stage Return button was not found");
  await sleep(900);
  tries.push(`stage Return: gate=${await gateVisible()} page=${await testIdPresent("home-ground-page")}`);
  for (const t of tries) if (!/gate=true page=true/.test(t)) return fail(`a former exit left or failed to answer — ${tries.join(" · ")}`);
  await screenshot(page, `${SHOTS}/l2-no-leave-midfield.png`);
  // THE HOT SWITCH — H hides the chrome; the mini keeps the door.
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "h", code: "KeyH", windowsVirtualKeyCode: 72 }).catch(() => {});
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "h", code: "KeyH", windowsVirtualKeyCode: 72 }).catch(() => {});
  await sleep(1200);
  const mini = await byTestId("ground-radar-mini");
  if (!mini) return fail("the hot switch's mini radar does not stand");
  const miniDoor = await evaluate(page, `(() => {
    const m = document.querySelector('[data-testid="ground-radar-mini"]');
    return !!(m && m.querySelector('[data-testid="ground-radar-door"]'));
  })()`).catch(() => false);
  if (!miniDoor) return fail("the mini radar carries no door glyph");
  await screenshot(page, `${SHOTS}/l2-mini-door-glyph.png`);
  if (!mini.covered) await tap(page, mini.x, mini.y);
  await sleep(1000);
  if (!(await testIdPresent("home-ground-page"))) return fail("the mini tap LEFT the ground — the hot switch must never exit");
  const back = await byTestId("ground-radar-disc");
  if (!back) return fail("the mini tap did not restore the HUD");
  return pass(`walked out ${d0.toFixed(0)} m; glyph radius ${rFar.toFixed(2)} up-glass; ${tries.join(" · ")}; mini carries the door and restores`);
});

// ---------- L3 — the walk under fire ----------
await step("L3", "the walk: damage lands the whole way home; the step through is the only leave", async () => {
  // Fight the last stretch, not the whole field (run 6's education:
  // joined at ~55 m out, the hero took the patrol's fire for the
  // whole walk home and fell 90 cycles in — the law held and the
  // leg drowned). Come back to ~24 m from the door first; the
  // fight starts there, and the walk home is the fight's last
  // stretch — still under fire the whole way, still his.
  {
    const navBack = makeNav();
    const dr0 = await doorAt();
    for (let i = 0; i < 60; i++) {
      const d = await doorDist();
      if (d !== null && d <= 26) break;
      if (!dr0) break;
      await navBack(dr0.x, dr0.z, 900);
    }
  }
  const startBtn = await hitScrolled("ground-fight-start");
  if (!startBtn) return fail("no fight-start door on the ground");
  if (startBtn.covered) return fail("the fight-start door stands but is covered — the ground is not clear to grade");
  await tap(page, startBtn.x, startBtn.y);
  // Close on the patrol, then JOIN the fight: aim and fire until
  // their return fire lands. (A passive soak proves nothing — the
  // patrol holds its fire for a hero who has not joined; diag 3.)
  let hp = 1;
  const t0 = Date.now();
  const nav = makeNav();
  while (Date.now() - t0 < 60000) {
    const f = await fight();
    if (!f) { await sleep(700); continue; }
    const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
    if (!alive.length) break;
    const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
    if (near.dist <= 30) break;
    // Meet them partway — but never chase deep: the walk home must
    // stay inside ~34 m of the door or it outlasts his health
    // (runs 6/9 — he made it at 0.083 once and fell once; the
    // margin is the distance). Hold and let their advance close.
    const dd = await doorDist();
    if (dd !== null && dd > 34) { await sleep(800); continue; }
    await nav(near.x, near.z, 700);
  }
  while (Date.now() - t0 < 105000) {
    const f = await fight();
    if (!f) { await sleep(700); continue; }
    if (f.phase === "won") return fail("the hero won the first fight outright — the walk home cannot be graded under fire this run");
    if (f.heroHp01 < 0.995) { hp = f.heroHp01; break; }
    await aimAtNearest();
    await holdFire(600);
    await sleep(250);
  }
  if (hp >= 0.995) return fail("no return fire landed after joining the fight — the walk cannot be graded under fire");
  // under fire, mid-field: Escape still does not leave
  await keyTap("Escape");
  await sleep(700);
  if (!(await testIdPresent("home-ground-page"))) return fail("Escape left the ground under fire");
  const hpWalkStart = (await fight())?.heroHp01 ?? hp;
  // Let the patrol close on him before the walk, so their fire is
  // live on his back the whole way (they hold ~12–20 m when joined).
  {
    const t1 = Date.now();
    while (Date.now() - t1 < 15000) {
      const f = await fight();
      if (!f) break;
      const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
      if (!alive.length) break;
      const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
      if (near.dist <= 24) break;
      await sleep(800);
    }
  }
  const dr = await doorAt();
  if (!dr) return fail("the probe lost the door");
  let minHp = hpWalkStart;
  let leftEarly = false;
  let stepped = false;
  const navHome = makeNav();
  // The walk home is run at the burst latch (Shift held) — the
  // ground's own sprint pool is the player's tool for exactly this
  // stretch; if the latch does not take on keys, the walk is a walk
  // and the leg grades that instead. Either way he is exposed for
  // every meter of it.
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16 }).catch(() => {});
  let fellOnWalk = false;
  for (let i = 0; i < 90 && !stepped; i++) {
    const fNow = await fight();
    if (fNow?.phase === "fallen") { fellOnWalk = true; break; }
    if (!(await testIdPresent("ground-view"))) {
      // The view vanished mid-walk: either the Fall ejected him
      // between samples (his report stands — the probe reads the
      // fight as null from here on) or something else closed the
      // ground. Give the report 4 s to declare which.
      const rep = await waitFor(() => byTestId("home-ground-down-report"), 4000, "down-report after view loss");
      if (rep) fellOnWalk = true; else leftEarly = true;
      break;
    }
    const prompt = await byTestId("ground-door-step");
    if (prompt && !prompt.covered) {
      await screenshot(page, `${SHOTS}/l3-at-the-door-under-fire.png`);
      const tapped = await tapTestId("ground-door-step");
      if (!tapped) return fail("the door prompt stood but the tap did not take");
      stepped = true;
      break;
    }
    await navHome(dr.x, dr.z, 800);
    const f = await fight();
    if (f && f.heroHp01 < minHp) minHp = f.heroHp01;
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16 }).catch(() => {});
  if (fellOnWalk) return fail(`he FELL on the walk home at hp 0 (min sampled ${minHp.toFixed(3)}) — the books closed on the ground, as the law demands; the leg's pacing outlasted his health`);
  if (leftEarly) return fail("the ground view closed mid-walk without the step and without a fall — a leave completed somewhere it must not");
  if (!stepped) return fail("never reached the door prompt in 90 nav cycles");
  const gone = await waitFor(async () => ((await testIdPresent("home-ground-page")) ? null : true), 12000, "page closes at the step");
  if (!gone) return fail("the step through did not complete the leave");
  if (minHp >= hpWalkStart - 0.001) return fail(`no damage landed DURING the walk (hp ${hpWalkStart.toFixed(3)} → min ${minHp.toFixed(3)}) — the books must stay open until the step`);
  await screenshot(page, `${SHOTS}/l3-through-cradle-stands.png`);
  return pass(`soak hp ${hp.toFixed(3)}; walk hp ${hpWalkStart.toFixed(3)} → ${minHp.toFixed(3)} (damage on the walk); the page closed only at the step`);
});

// ---------- L4 — death on the walk ----------
await step("L4", "death: exits attempted at the door under fire; he falls where he stands; the Fall ejects", async () => {
  if (!(await enterGround())) return fail("could not re-enter the ground");
  await sleep(1200);
  await clearCards(); // a card can land AFTER entry (the appointment did, run 9)
  let f = await fight();
  if (!f || f.phase === "idle" || f.phase === "won") {
    const startBtn = await hitScrolled("ground-fight-start");
    if (startBtn && !startBtn.covered) { await tap(page, startBtn.x, startBtn.y); await sleep(800); }
    f = await fight();
    if (!f) {
      // The tap did not take (a late card, a covered frame) — the
      // DOM door is the diag-proven fallback.
      await evaluate(page, `document.querySelector('[data-testid="ground-fight-start"]')?.click()`).catch(() => {});
      await sleep(1000);
      f = await fight();
    }
  }
  if (!f || (f.phase !== "fighting" && f.phase !== "fallen")) return fail(`the fight is not live on re-entry (phase ${f?.phase})`);
  // AT THE DOOR, UNDER FIRE: every former exit answers, none leaves —
  // and the step prompt stands untapped the whole leg.
  await keyTap("Escape");
  await sleep(600);
  if (!(await testIdPresent("home-ground-page"))) return fail("Escape left from the doorstep");
  if (!(await tapStageReturn())) return fail("the stage Return was not found");
  await sleep(600);
  if (!(await testIdPresent("home-ground-page"))) return fail("the stage Return left from the doorstep");
  // Stand EXPOSED and let the Fall come. Route to a FIXED point in
  // the open south-east first (26 m east clears the central
  // bunker's edge by a wide margin): steering at the patrol
  // themselves never registers a stall — their own advance keeps
  // the distance shrinking while the hero grinds the bunker's face
  // with the sightline blocked both ways (runs 4–8's stalemate).
  // From open ground the patrol advances on him in the clear
  // (diag 1's pattern), the trade is joined, and he holds still.
  const dr4 = await doorAt();
  if (!dr4) return fail("the probe lost the door");
  const nav4 = makeNav();
  const openPt = { x: dr4.x + 26, z: dr4.z - 62 };
  for (let i = 0; i < 80; i++) {
    const p = await pose();
    if (p && Math.hypot(openPt.x - p.x, openPt.z - p.z) <= 6) break;
    const fx = await fight();
    if (fx?.phase === "fallen") break;
    await nav4(openPt.x, openPt.z, 800);
  }
  {
    const tj = Date.now();
    while (Date.now() - tj < 75000) {
      const fx = await fight();
      if (!fx || fx.phase === "fallen" || fx.heroHp01 < 0.98) break;
      const alive = fx.members.filter((m) => m.state !== "dead" && m.state !== "dying");
      if (!alive.length) break;
      const near = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
      if (near.dist <= 38) { await aimAtNearest(); await holdFire(800); }
      await sleep(300);
    }
  }
  const t0 = Date.now();
  let phase = (await fight())?.phase;
  let ejected = false;
  while (Date.now() - t0 < 240000 && phase !== "fallen" && !ejected) {
    await sleep(2500);
    phase = (await fight())?.phase;
    // The Fall's signature once the eject lands: the fight probe
    // goes null and the down-report stands (run 10's education —
    // a loop that only watches the phase reads "undefined" for
    // four minutes over a hero who fell in the first).
    if (phase === undefined && (await testIdPresent("home-ground-down-report"))) ejected = true;
    if (!(await testIdPresent("home-ground-page"))) break;
  }
  if (phase !== "fallen" && !ejected) return fail(`the hero never fell standing exposed (phase ${phase} after ${Math.round((Date.now() - t0) / 1000)}s)`);
  await screenshot(page, `${SHOTS}/l4-fallen-on-the-ground.png`);
  const report = await waitFor(() => byTestId("home-ground-down-report"), 20000, "down-report after the Fall");
  if (!report) return fail("the Fall did not eject to the down-report");
  if (await testIdPresent("ground-view")) return fail("the ground view still stands after the Fall's eject");
  await screenshot(page, `${SHOTS}/l4-down-report.png`);
  return pass("fell on the ground under fire with every exit attempted and none taken; the Fall's own eject carried him to the down-report — the step was never tapped");
});

// ---------- L5 — reload mid-ground ----------
await step("L5", "reload: drop back in, reload the page — he restores to the ground alive", async () => {
  const drop = await byTestId("home-ground-drop-back-in");
  if (!drop) return fail("no drop-back-in on the down-report");
  if (!drop.covered) await tap(page, drop.x, drop.y);
  if (!(await waitTestId("ground-view", 40000))) return fail("the ground never re-stood after drop-back-in");
  await sleep(1500);
  const f0 = await fight();
  if (f0 && f0.phase === "fallen") return fail("he restored fallen — the reload seam is a death");
  await page.send("Page.reload", {});
  if (!(await waitReady(90000))) return fail("the shell never re-stood after the reload");
  await sleep(3000);
  await leaveStandingBattle().catch(() => {});
  await enterColonyTab();
  if (!(await enterGround())) return fail("could not re-enter the ground after the reload");
  await sleep(1500);
  if (await testIdPresent("home-ground-down-report")) return fail("a down-report stands after the reload — the transition wrote a death");
  const p = await pose();
  const d = await doorDist();
  if (!p) return fail("no ground probe after the reload — he is not standing on the ground");
  if (d === null || d > 6) return fail(`he restored away from the door (dist ${d}) — a fresh stand begins at the door`);
  const prompt = await byTestId("ground-door-step");
  if (!prompt) return fail("the door prompt does not stand on the restored ground");
  const f = await fight();
  if (f && f.heroHp01 <= 0) return fail("he restored with no health — the transition killed him");
  await screenshot(page, `${SHOTS}/l5-restored-at-the-door.png`);
  return pass(`restored alive at the door (dist ${d.toFixed(1)} m, hp ${f ? f.heroHp01.toFixed(2) : "—"}, phase ${f?.phase ?? "none"}); no down-report`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status !== "PASS");
console.log(`\n[door] ${results.length - fails.length}/${results.length} legs PASS${exceptions.length ? ` · ${exceptions.length} page exceptions` : ""}`);
for (const e of exceptions.slice(0, 5)) console.log(`[door] exception: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
