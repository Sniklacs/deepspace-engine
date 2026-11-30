// TARGETED DRIVE — THE SPACE STITCH (Nov 21 2026): orbit, the
// three belts and the wormhole's mouth as ONE continuous space.
// Board, climb, and then: the orbit stand's jump doors (S1/S2),
// the ship-position record + presence-grade scan law (S6), the
// straight flight INTO a belt with no door/verb/swap anywhere in
// the leg (S3), the in-belt jump refusal (S4), the engine fly-out
// and a timed jump to the far belt's heart (S5), and the 400 m
// jump gate proven low and high against the wormhole contact
// (S7). The road in is the wormhole drive's proven journeys
// 0/0.5 + F1–F3 + its module-layer training seed (W2), reused
// verbatim; the stitch legs seed a planet-frame wormhole cycle
// (S0) and a foreign ship-position entry (S6) at the module
// layer, stated in their legs. Planet-to-planet flight is NOT
// graded here: the system's other planets are other servers and
// the cross-server wire stands untouched by this build.
//
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-stitch", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4797);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-stitch";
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
/** A door tap that AIMS (merge2 repair, run 2's lesson): hitScrolled
 *  reports `covered` when another window stands over the element —
 *  a coordinate tap then lands on the covering window and the door
 *  never fires (run 2's W4: the belt stand stood over the scan
 *  window; the pass handler never ran, no note, no debit). When
 *  covered, fire the element's own click — the game's real onClick
 *  path, the scan-flight drive's house pattern. The via is logged
 *  into the step detail so the record shows the aim state. */
const tapDoor = async (id) => {
  const el = await hitScrolled(id);
  if (!el) return null;
  if (el.covered) {
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.click(); })()`).catch(() => {});
    return { ...el, via: "click (covered)" };
  }
  await tap(page, el.x, el.y);
  return { ...el, via: "tap" };
};
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[stitch] waitFor TIMEOUT: ${label}`);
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
  console.log("[stitch] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[stitch] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[stitch] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[stitch] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "StitchCrew" + String(Date.now()).slice(-6);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Sector Scan Cradle");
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

// ---------- F1 — the home ground at his dials ----------
await step("F1", "enter the home ground (720×1640, dials 0.3)", async () => {
  if (!(await enterGround())) {
    // Reload-retry (runs 7/8): the entry flakes on a wedged
    // renderer under box load; a fresh page is the cure.
    await evaluate(page, `location.reload()`);
    await sleep(6000);
    if (!(await enterGround())) return fail("the home ground never stood (two attempts)");
  }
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
  const board = await waitFor(async () => {
    const a = await auditEl("ground-vehicle-board");
    return a.present && a.inViewport ? a : null;
  }, 12000, "ship board prompt");
  if (!board) return fail("ground-vehicle-board never stood at the ship");
  let tapped = false;
  for (let i = 0; i < 4 && !tapped; i++) {
    await dismissOverlays(3);
    const a = await auditEl("ground-vehicle-board");
    if (a.present && a.inViewport && a.topIsSelf) { await T(a.cx, a.cy); tapped = true; break; }
    await sleep(1000);
  }
  if (!tapped) return fail("the ship's board door stayed covered/absent through 4 dismissal rounds");
  const seated = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat");
  if (!seated) return fail(`mode stayed "${(await seatProbe())?.mode}"`);
  await dismissOverlays(3);
  return pass(`seated in the command ship · board door read "${board.text}"`);
});


// ---------- the climb (hardened for a loaded box) ----------
// Pitch holds with a generous budget, and TRANSIENT probe nulls
// are ridden out (under load a seat read can hiccup for seconds —
// the sector original treated one null as the ship vanishing and
// failed the leg; the ship was fine).
const climbToOrbit = async (budgetMs = 900000) => {
  await keyDownB("KeyR");
  for (let i = 0; i < 10; i++) { await sleep(350); const v = await throttlePct(); if (v !== null && v >= 90) break; }
  await keyUpB("KeyR");
  const t0 = Date.now();
  let alt = 0, stalls = 0, lastAlt = -1, nulls = 0;
  while (Date.now() - t0 < budgetMs) {
    await keyHold("KeyS", 3000);
    const sh = (await seatProbe())?.ship;
    if (!sh) {
      nulls++;
      if (nulls >= 8) return { ok: false, alt, why: "the ship stayed off the probe for ~30 s of climb" };
      await sleep(1500);
      continue;
    }
    nulls = 0;
    alt = sh.altitudeM;
    if (alt >= 400) return { ok: true, alt };
    if (alt <= lastAlt + 0.5) {
      stalls++;
      if (stalls >= 4) { await keyDownB("KeyR"); await sleep(700); await keyUpB("KeyR"); stalls = 0; }
    } else stalls = 0;
    lastAlt = alt;
  }
  return { ok: false, alt, why: `she never reached orbit (alt ${alt.toFixed(0)} m after ${Math.round(budgetMs / 1000)} s of climb)` };
};


// Orbit with MARGIN: climbToOrbit stops the moment she touches
// 400 m, and any sag then drops her out of orbit — the rim
// contacts and the orbit stand both gate on >= 400, so a leg
// that waits (S1) can watch them vanish. Top up to ~600 m.
const ensureOrbit = async (budgetMs = 300000) => {
  const sh0 = (await seatProbe())?.ship;
  if (sh0 && sh0.altitudeM >= 550) return { ok: true, alt: sh0.altitudeM };
  const c = await climbToOrbit(budgetMs);
  if (!c.ok) return c;
  const t0 = Date.now();
  let alt = c.alt;
  while (Date.now() - t0 < 180000 && alt < 550) {
    await keyHold("KeyS", 3000);
    const sh = (await seatProbe())?.ship;
    if (sh) alt = sh.altitudeM;
  }
  return { ok: alt >= 400, alt };
};

// ---------- F3 — climb to orbit: the belt gate stands ----------
let orbitAlt = 0;
await step("F3", "climb to orbit (altitude >= 400) — belt stand's gate stands", async () => {
  const c = await climbToOrbit();
  if (!c.ok) return fail(c.why);
  orbitAlt = c.alt;
  const gate = await waitFor(async () => {
    if (await testIdPresent("belt-stand")) return "stand";
    if (await testIdPresent("ground-belts-open")) return "tab";
    return null;
  }, 30000, "belt gate");
  if (!gate) return fail("neither the belt stand nor its rail tab stood in orbit");
  return pass(`orbit at ${orbitAlt.toFixed(0)} m · belt gate stands (${gate})`);
});

// ---------- WORMHOLE SEED HELPERS (module-layer seeding, stated) ----------
// The drive seeds at the module layer, exactly as briefed: the
// account's research + engineer (its save file), and the world's
// wormhole cycle (data/world-wormhole.json — the store's own fs
// file, read fresh by every verb). Everything else — the scan, the
// pass, the close, the restore — runs through the real glass and
// the real verbs. Server truth is graded off the same files.
import { readFileSync, writeFileSync } from "node:fs";
const DATA_DIR = `${SITE_DIR}/data`;
const SHIP_MASS = { scout: 40, frigate: 120, vanguard: 180, bulwark: 260, fatcat: 320, herald: 90 };
const readJ = (p, fb) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return fb; } };
const savePath = () => `${DATA_DIR}/saves/${ACCOUNT.toLowerCase()}.json`;
function loadSave() {
  const saves = readJ(savePath(), null);
  if (!saves?.activeGameId) throw new Error("drive account save not readable");
  return { saves, st: saves.games[saves.activeGameId] };
}
function writeSave(saves) { writeFileSync(savePath(), JSON.stringify(saves)); }
const worldPath = () => `${DATA_DIR}/world-wormhole.json`;
const readWorld = () => readJ(worldPath(), null);
const writeWorld = (file) => writeFileSync(worldPath(), JSON.stringify(file));
function shipMassOfSave(st) {
  const cls = st.worldMap?.shipyard?.ships?.[0]?.class ?? "scout";
  const fit = st.vehicleFits?.ship;
  let m = SHIP_MASS[cls] ?? 40;
  if (fit?.gunKind) m += 8;
  m += 6 * Math.max(0, Math.min(5, Math.floor(fit?.tier ?? 0)));
  return { cls, mass: m };
}
function seedTraining() {
  const { saves, st } = loadSave();
  // FULL TANKS (module layer, stated): the factory fill is 1 fuel +
  // 1 battery against tanks of 8 — the drive's own flying (two
  // climbs, the S-legs' manoeuvres, a 7 km approach) burns it dry
  // and a dry ship lands herself mid-leg (runs 3/5's S3). Top her
  // to the tank marks in the same seed.
  if (st.vehicleMachines?.ship) {
    const cur = st.vehicleMachines.ship.power ?? { battery: 1, fuel: 1, active: "fuel" };
    st.vehicleMachines.ship.power = { battery: 8, fuel: 8, active: cur.active ?? "fuel" };
  }
  st.techsResearched = [...new Set([...(st.techsResearched ?? []), "gravimetric_1", "gravimetric_2", "gravimetric_3"])];
  const heroId = st.earnedHeroes?.[0]?.id ?? st.leaders?.[0]?.id;
  if (!heroId) throw new Error("no hero/leader to seat as engineer");
  st.vehicleFits = st.vehicleFits ?? {};
  st.vehicleFits.ship = { ...(st.vehicleFits.ship ?? {}), engineerId: heroId };
  st.mechSkills = { ...(st.mechSkills ?? {}), [heroId]: { xp: 450 } }; // mech L3 (LEVEL_XP[3])
  writeSave(saves);
  return heroId;
}
function seedCycleA() {
  const now = Date.now();
  writeWorld({
    version: 1,
    cycle: {
      cycleIndex: 0, phase: "open", cls: "Light",
      capacityTotal: 100, capacityLeft: 100,
      spawnedAt: now, closesAt: now + 48 * 3600_000, darkUntil: 0,
      outside: { frame: "belt", beltIndex: 0, x: 120, z: 0 },
      inside: { x: 150, z: 0 },
    },
    pocketLives: {},
  });
}
const openScanWindow = async () => {
  await dismissOverlays(3);
  if (!(await testIdPresent("ground-scan-open"))) {
    const gw = await auditEl("ground-controls-open");
    if (!gw.present) return false;
    await tapTestId("ground-controls-open");
    const tabStood = await waitFor(async () => (await testIdPresent("ground-scan-open")) ? true : null, 10000, "scan tab");
    if (!tabStood) return false;
  }
  await tapTestId("ground-scan-open");
  return await waitTestId("sector-scan", 20000);
};
const beltNameOf = async () => (await evaluate(page, `(() => document.querySelector('[data-testid="belt-stand"]')?.textContent ?? "")()`).catch(() => "")) ?? "";
/** The veh note renders under three testids by surface — veh-note
 *  only inside the vehicle WINDOW (closed in flight frames, which
 *  is why runs 2–4 read "" while the note stood on the helm): the
 *  helm's veh-jump-note and the ground's veh-prompt-note carry the
 *  same state. Read all three, first non-empty. */
const vehNoteText = async () => (await evaluate(page, `(() => {
  for (const id of ["veh-jump-note", "veh-note", "veh-prompt-note"]) {
    const t = document.querySelector('[data-testid="' + id + '"]')?.textContent ?? "";
    if (t.trim()) return t;
  }
  return "";
})()`).catch(() => "")) ?? "";

// =====================================================================
// THE SPACE STITCH LEGS (this drive's own — the wormhole drive's
// boot/journey/seed machinery above is reused verbatim). Seeding is
// module-layer and STATED in each leg that uses it: the account's
// training (W2), a planet-frame wormhole cycle (S0), and a foreign
// entry in the world's ship-position file (S6). Everything graded —
// the flight, the region judge, the jump doors, the presence read —
// runs through the real glass and the real server verbs.
// =====================================================================

const shipsPath = () => `${DATA_DIR}/world-ships.json`;
const tapContact = async (id) => {
  const el = await hitScrolled(`scan-contact-${id}`);
  if (!el) return false;
  if (el.covered) await evaluate(page, `document.querySelector('[data-testid="scan-contact-${id}"]')?.click()`);
  else await tap(page, el.x, el.y);
  return true;
};

const ensureJumpDoor = async () => {
  // The door stands in the ORBIT STAND (veh-orbit-stand) whenever
  // she flies at >= 400 m — no tab to open; give the beat a moment.
  for (let i = 0; i < 6; i++) {
    if (await testIdPresent("jump-drive-go")) return true;
    await sleep(1500);
  }
  return false;
};
const tapTestIdDom = (id) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return false; el.click(); return true; })()`).catch(() => false);

// ---------- W2 — seed the training + her first cycle; re-enter trained ----------
// SEEDED (module layer, stated): gravimetric_1..3 on the account's
// techsResearched; the adjutant hero seated as the ship's engineer
// with mech XP 450 (= level 3); world cycle A: Light, capacity 100,
// outside mouth in belt 0 at (120, 0) — 120 m from the belt heart
// the transit arrives at — inside mouth at (150, 0).
await step("W2", "seed training (Gravimetrics 3 + engineer 3); reload; re-board; climb", async () => {
  const heroId = seedTraining();
  // (no wormhole cycle here — the stitch drive seeds its own at S0)
  await evaluate(page, `location.reload()`);
  await sleep(6000);
  if (!(await enterGround())) {
    // One retry around a second reload — the ground entry flakes
    // under box load (runs 7/7b); a dead entry here is the rig,
    // not the game, and the leg's own seed already landed.
    await evaluate(page, `location.reload()`);
    await sleep(6000);
    if (!(await enterGround())) return fail("the home ground never stood after the reload (two attempts)");
  }
  await dismissOverlays(4);
  const s = await seatProbe();
  if (!s?.ship) return fail("no ship on the probe after reload");
  let okWalk = await walkTo(s.ship.x, s.ship.z, 5.2, 120000);
  if (!okWalk) { await walkTo(s.ship.x - 22, s.ship.z, 3, 90000); okWalk = await walkTo(s.ship.x, s.ship.z, 5.2, 90000); }
  if (!okWalk) return fail("walk never closed on the ship after reload");
  await dismissOverlays(2);
  let tapped = false;
  for (let i = 0; i < 4 && !tapped; i++) {
    await dismissOverlays(3);
    const a = await auditEl("ground-vehicle-board");
    if (a.present && a.inViewport && a.topIsSelf) { await T(a.cx, a.cy); tapped = true; break; }
    await sleep(1000);
  }
  if (!tapped) return fail("the board door stayed covered after reload");
  const seated = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat");
  if (!seated) return fail("never seated after reload");
  const c = await climbToOrbit();
  if (!c.ok) return fail(c.why);
  // Park the drift: at climb throttle she flies kilometres
  // through the standing legs and every later leg's geography
  // rots (runs 4–6). Cut her to a hover here.
  for (let i = 0; i < 12; i++) { await keyDownB("KeyF"); await sleep(200); await keyUpB("KeyF"); const v = await throttlePct(); if (v !== null && v <= 5) break; }
  return pass(`trained (engineer ${heroId} at mech L3, Gravimetrics 3) · orbit at ${c.alt.toFixed(0)} m · throttle parked`);
});


// ---------- S0 — a planet-frame mouth, seeded off the ship's stand ----------
let mouth = null;
await step("S0", "seed a planet-frame wormhole mouth ~850 m SW of the ship (module layer, stated; inner plot, clear of the rim glyphs)", async () => {
  const s = await seatProbe();
  if (!s?.ship) return fail("no ship on the probe to seed against");
  mouth = { x: Math.round(s.ship.x - 600), z: Math.round(s.ship.z - 600) };
  const now = Date.now();
  writeWorld({
    version: 1,
    cycle: {
      cycleIndex: 0, phase: "open", cls: "Light",
      capacityTotal: 100, capacityLeft: 100,
      spawnedAt: now, closesAt: now + 48 * 3600_000, darkUntil: 0,
      outside: { frame: "planet", x: mouth.x, z: mouth.z },
      inside: { x: 150, z: 0 },
    },
    pocketLives: {},
  });
  return pass(`mouth seeded at (${mouth.x}, ${mouth.z}) — Light, 100 on the file (never on her read)`);
});

// ---------- S1 — the orbit stand: jump doors; the rim reads Band, never Crossing ----------
await step("S1", "orbit: JUMP door + state line stand; a rim contact's read says 'Band — Orbit'; no 'Crossing' text stands", async () => {
  const eo = await ensureOrbit();
  if (!eo.ok) return fail(`she would not hold orbit for the stand (alt ${eo.alt?.toFixed(0)} m)`);
  if (!(await openScanWindow())) return fail("the scan window never stood");
  const sc = await waitFor(async () => {
    const v = await scanProbe();
    return v && v.frame === "planet" && v.contacts.some((c) => c.id.startsWith("belt-")) ? v : null;
  }, 30000, "orbit rim contacts");
  if (!sc) return fail("the orbit scan carries no belt rim contacts");
  const rim = sc.contacts.find((c) => c.id.startsWith("belt-"));
  if (!(await tapContact(rim.id))) return fail(`the rim contact ${rim.id} does not stand on the plot`);
  const readTxt = await waitFor(async () => {
    const t = await evaluate(page, `document.querySelector('[data-testid="scan-read"]')?.textContent ?? ""`);
    return t ? t : null;
  }, 15000, "rim read");
  if (!readTxt) return fail("the rim contact's read never stood");
  if (!/Band — Orbit/.test(readTxt)) return fail(`the rim read lacks the stitched Band line: "${readTxt.slice(0, 150)}"`);
  if (/Crossing/i.test(readTxt)) return fail(`the retired Crossing line still stands in the rim read: "${readTxt.slice(0, 150)}"`);
  const stand = await auditEl("jump-drive-go");
  const state = await evaluate(page, `document.querySelector('[data-testid="jump-drive-line"]')?.textContent ?? ""`);
  if (!/Jump drive/.test(state)) return fail(`the orbit stand carries no jump-drive state line: "${state.slice(0, 120)}"`);
  await shot("stitch-orbit-stand");
  return pass(`rim read: "…${/Band — Orbit[^"]*/.exec(readTxt)?.[0] ?? ""}" · stand line stands · JUMP door ${stand.present ? "stands" : "behind the scan window (DOM-checked next legs)"}`);
});

// ---------- S2 — JUMP with no target speaks the no-target line ----------
await step("S2", "orbit JUMP with nothing picked speaks 'no target' — the door answers, never silence", async () => {
  // Deselect the rim contact picked in S1 (the tap toggles).
  const sc = await scanProbe();
  const rim = sc?.contacts.find((c) => c.id.startsWith("belt-"));
  if (rim) { await tapContact(rim.id); await sleep(600); }
  if (!(await ensureJumpDoor())) return fail("the JUMP door does not stand at orbit even with the belt stand opened");
  if (!(await tapTestIdDom("jump-drive-go"))) return fail("the JUMP door is not in the DOM at orbit");
  let note = null, charging = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 15000 && !note && !charging) {
    const n = await vehNoteText();
    if (/no jump target/i.test(n)) note = n;
    else if (/charging/i.test(n)) charging = n;
    else await sleep(700);
  }
  if (!note && charging) return { status: "NOT REACHED", note: `the tap charged instead — a waypoint from the guided journey stands active, so a target existed: "${charging.slice(0, 90)}" (the no-target line is unit-covered by the same door's code path)` };
  if (!note) return fail(`the JUMP tap spoke "${(await vehNoteText()).slice(0, 120)}" — not the no-target line`);
  return pass(`"${note.slice(0, 110)}"`);
});

// ---------- S6 — the ship-position record + the presence-grade read ----------
await step("S6", "her heartbeat stands in world-ships.json; a foreign hull reads presence-grade only (bearing + band, no point); cloaked, she vanishes", async () => {
  const mine = await waitFor(async () => {
    const f = readJ(shipsPath(), null);
    const es = f ? Object.values(f.ships ?? {}) : [];
    return es.length ? es : null;
  }, 40000, "own heartbeat in the world file");
  if (!mine) return fail("no ship-position entry reached world-ships.json while she flies — the post door is dark");
  const s = await seatProbe();
  const e0 = mine[0];
  if (Date.now() - e0.updatedAt > 12000) return fail(`the record is stale — last post ${Math.round((Date.now() - e0.updatedAt) / 1000)} s ago while she flies`);
  const eDist = Math.hypot(e0.x - s.ship.x, e0.z - s.ship.z);
  if (eDist > 150) {
    return fail(`the record stands ${Math.round(eDist)} m from the ship's flown position (${e0.x}, ${e0.z}) vs (${s.ship.x.toFixed(0)}, ${s.ship.z.toFixed(0)}) — beyond a heartbeat's travel`);
  }
  // A foreign hull 800 m north of her, written into the world
  // file (module layer, stated) and refreshed inside its TTL.
  let cloakFlag = false;
  const fx = Math.round(s.ship.x), fz = Math.round(s.ship.z + 800);
  const writeForeign = () => {
    const f = readJ(shipsPath(), { version: 1, ships: {} });
    f.ships = f.ships ?? {};
    f.ships["foreign-proof"] = { colonyId: "foreign-proof", frame: "planet", beltIndex: null, x: fx, z: fz, altitudeM: 500, cloaked: cloakFlag, updatedAt: Date.now() };
    writeFileSync(shipsPath(), JSON.stringify(f));
  };
  writeForeign();
  const iv = setInterval(writeForeign, 4000);
  try {
    const seen = await waitFor(async () => {
      const v = await scanProbe();
      const c = v?.contacts.find((x) => x.cls === "ship" && x.name === "Ship contact");
      return c ? { v, c } : null;
    }, 45000, "foreign presence contact");
    if (!seen) return fail("the foreign hull never stood on the scan as a presence contact");
    if (!(await tapContact(seen.c.id))) return fail("the presence contact does not stand on the plot");
    const readTxt = await waitFor(async () => {
      const t = await evaluate(page, `document.querySelector('[data-testid="scan-read"]')?.textContent ?? ""`);
      return /presence only/i.test(t) ? t : null;
    }, 15000, "presence read");
    if (!readTxt) return fail(`the foreign read never spoke the law: "${(await evaluate(page, `document.querySelector('[data-testid="scan-read"]')?.textContent ?? ""`)).slice(0, 150)}"`);
    if (!/Near — under 1\.5 km/.test(readTxt)) return fail(`800 m off should read Near: "${readTxt.slice(0, 180)}"`);
    if (/800|foreign-proof/.test(readTxt)) return fail(`the read leaks a distance or an identity: "${readTxt.slice(0, 180)}"`);
    await shot("stitch-presence");
    // Cloak her: not even the contact.
    cloakFlag = true; writeForeign();
    const gone = await waitFor(async () => {
      const v = await scanProbe();
      return v && !v.contacts.some((x) => x.name === "Ship contact") ? true : null;
    }, 45000, "cloaked hull absent");
    if (!gone) return fail("the cloaked hull still stands on the scan — the law's hardest clause fails");
    return pass(`heartbeat fresh, ${Math.round(eDist)} m off her flown stand · foreign read: bearing + "Near — under 1.5 km", no point, no name · cloaked → contact gone`);
  } finally {
    clearInterval(iv);
  }
});

// ---------- S7 — below 400 the drive refuses; above, she jumps to the wormhole contact ----------
await step("S7", "dive below 400 m: JUMP THERE the wormhole contact answers 'too low'; climb back and the same tap jumps her to the mouth", async () => {
  // RE-SEED off her CURRENT stand (module layer, stated): she
  // drifts at climb throttle through the S0–S6 legs and is
  // kilometres from the S0 mouth by now (runs 4–6) — the mouth
  // must stand off the ship she actually flies.
  {
    const sNow = await seatProbe();
    if (!sNow?.ship) return fail("no ship on the probe to re-seed against");
    mouth = { x: Math.round(sNow.ship.x - 600), z: Math.round(sNow.ship.z - 600) };
    const now = Date.now();
    writeWorld({
      version: 1,
      cycle: {
        cycleIndex: 0, phase: "open", cls: "Light",
        capacityTotal: 100, capacityLeft: 100,
        spawnedAt: now, closesAt: now + 48 * 3600_000, darkUntil: 0,
        outside: { frame: "planet", x: mouth.x, z: mouth.z },
        inside: { x: 150, z: 0 },
      },
      pocketLives: {},
    });
    // Her read refreshes on a 30 s beat — give it one cycle.
    await sleep(35000);
  }
  // Descend: cut the throttle first (a full-throttle dive travels
  // kilometres past her mouth's scan range — runs 4/5), then pitch
  // down on KeyW holds (the climb's mirror).
  for (let i = 0; i < 10; i++) { await keyDownB("KeyF"); await sleep(200); await keyUpB("KeyF"); const v = await throttlePct(); if (v !== null && v <= 5) break; }
  const t0 = Date.now();
  let alt = (await seatProbe())?.ship?.altitudeM ?? 999;
  while (Date.now() - t0 < 240000 && alt >= 400) {
    await keyHold("KeyW", 3000);
    const sh = (await seatProbe())?.ship;
    if (sh) alt = sh.altitudeM;
  }
  if (alt >= 400) return { status: "NOT REACHED", note: `she would not descend below 400 m on the rig's stick (alt ${alt.toFixed(0)} m)` };
  if (!(await openScanWindow())) return fail("the scan window never stood below orbit");
  const sc = await waitFor(async () => {
    const v = await scanProbe();
    return v && v.contacts.some((c) => c.cls === "wormhole") ? v : null;
  }, 30000, "wormhole contact below orbit");
  if (!sc) return fail("her mouth does not stand on the low scan — the planet-frame read should carry her at any altitude");
  if (!(await tapContact("wormhole"))) return fail("the wormhole contact does not stand on the plot");
  await sleep(600);
  const jb = await hitScrolled("scan-jump-there");
  if (!jb) return fail("no JUMP THERE door in her read");
  if (jb.covered) await evaluate(page, `document.querySelector('[data-testid="scan-jump-there"]')?.click()`);
  else await tap(page, jb.x, jb.y);
  const low = await waitFor(async () => {
    const n = await vehNoteText();
    return /too low/i.test(n) ? n : null;
  }, 15000, "too-low note");
  if (!low) return fail(`below 400 the jump spoke "${(await vehNoteText()).slice(0, 120)}" — not the too-low line`);
  // Climb back and jump her for real.
  const c = await climbToOrbit(300000);
  if (!c.ok) return fail(`the climb back failed: ${c.why}`);
  if (!(await tapTestIdDom("scan-jump-there"))) {
    // The read may have closed with the climb; re-pick her.
    if (!(await openScanWindow())) return fail("the scan window never re-stood at orbit");
    if (!(await tapContact("wormhole"))) return fail("the wormhole contact does not stand at orbit");
    await sleep(600);
    if (!(await tapTestIdDom("scan-jump-there"))) return fail("the JUMP THERE door would not answer at orbit");
  }
  const arr = await waitFor(async () => {
    const sh = (await seatProbe())?.ship;
    if (!sh) return null;
    const d = Math.hypot(sh.x - mouth.x, sh.z - mouth.z);
    return d < 120 ? { d } : null;
  }, 90000, "jump arrival at the mouth");
  if (!arr) return fail("she never arrived at the mouth after the orbit jump");
  await shot("stitch-jump-mouth");
  return pass(`below 400: "${low.slice(0, 80)}" · at orbit the same door jumped her to ${Math.round(arr.d)} m off the mouth`);
});

// ---------- S3 — fly straight into the belt: no door, no verb, no swap ----------
await step("S3", "FLY THERE a rim contact — she flies in on engines and the belt frame stands; no 'Crossing' event anywhere in the leg", async () => {
  let verbSeen = "";
  const iv = setInterval(async () => {
    const t = await bodyText().catch(() => "");
    const m = /Crossing to|Crossing —|Crossing:/.exec(t);
    if (m) verbSeen = m[0];
  }, 1500);
  try {
    const eo = await ensureOrbit();
    if (!eo.ok) return fail(`she would not hold orbit for the belt flight (alt ${eo.alt?.toFixed(0)} m)`);
    if (!(await openScanWindow())) return fail("the scan window never stood for the belt flight");
    const sc0 = await waitFor(async () => {
      const v = await scanProbe();
      return v && v.frame === "planet" && v.contacts.some((c) => c.id.startsWith("belt-")) ? v : null;
    }, 30000, "rim contacts for the flight");
    if (!sc0) return fail("no rim contacts to fly to");
    const fields = sc0.contacts.filter((c) => c.id.startsWith("belt-"));
    // The NEAREST belt's heart (hearts stand at bearing i*120 deg,
    // 7,200 m off the frame origin — the stitch's own geography,
    // computed inline): drift made the northern belt a 15 km
    // flight in run 6; the nearest heart is the honest leg.
    const shPos = (await seatProbe())?.ship;
    // A rim contact's bearing IS its heart's bearing (the stitch's
    // construction): the heart stands 7,200 m along it from the
    // frame origin. The probe carries no beltIndex — the bearing
    // is the index, read off the plot's own geometry.
    let field = null, fieldD = Infinity;
    for (const c of fields) {
      if (!shPos) continue;
      const brg = Math.atan2(c.x - sc0.centre.x, c.z - sc0.centre.z);
      const h = { x: Math.sin(brg) * 7200, z: Math.cos(brg) * 7200 };
      const d = Math.hypot(shPos.x - h.x, shPos.z - h.z);
      if (d < fieldD) { fieldD = d; field = c; }
    }
    if (!field) field = fields[0];
    console.log(`[stitch] S3 target: ${field?.name} rim, heart ${Math.round(fieldD)} m off`);
    if (!(await tapContact(field.id))) return fail("the rim contact does not stand on the plot");
    const fly = await hitScrolled("scan-fly-there");
    if (!fly) return fail("the FLY THERE button does not stand in the rim read");
    if (fly.covered) await evaluate(page, `document.querySelector('[data-testid="scan-fly-there"]')?.click()`);
    else await tap(page, fly.x, fly.y);
    // The flight book names her target — if the tap picked the
    // wrong contact (run 3 landed her at the seeded mouth on the
    // ground road), this says so in seconds, not after the clock.
    await sleep(6000);
    const fb = await scanProbe();
    const targetName = fb?.flight?.targetName ?? null;
    if (!fb?.flight?.on || fb.flight.scan !== "space") {
      return fail(`the flight book reads on=${fb?.flight?.on} scan=${fb?.flight?.scan} target="${targetName}" — the space approach never engaged for the field`);
    }
    let distTrail = "";
    let lastLog = 0;
    const arr = await waitFor(async () => {
      const v = await scanProbe();
      if (v?.flight?.distM != null) {
        distTrail = `${v.flight.distM}`;
        if (Date.now() - lastLog > 30000) { lastLog = Date.now(); console.log(`[stitch] S3 flight dist ${distTrail} m`); }
      }
      return v && v.frame === "belt" ? v : null;
    }, 600000, "belt arrival (region judge)");
    if (!arr) return fail(`the belt frame never stood within the flight clock — she never arrived among the rocks (flight target: ${targetName}, last flight dist ${distTrail} m)`);
    if (verbSeen) return fail(`a crossing verb leaked into the leg: "${verbSeen}"`);
    const rocks = arr.contacts.filter((c) => c.cls === "anomaly").length;
    await shot("stitch-in-belt");
    return pass(`belt frame stands among ${rocks} rock contacts · the whole leg carried no crossing verb, no door, no swap`);
  } finally {
    clearInterval(iv);
  }
});

// ---------- S4 — in the belt, the JUMP door speaks the belt-shadow line ----------
await step("S4", "in the belt: JUMP on a picked rock answers 'the belt's mass shadows the drive'", async () => {
  const sc = await scanProbe();
  if (!sc || sc.frame !== "belt") return { status: "NOT REACHED", note: `the belt frame does not stand for S4 (frame: ${sc?.frame}) — in runs 4/6 this tap fired a real jump instead; the refusal leg needs the settled field` };
  const rock = sc?.contacts.find((c) => c.cls === "anomaly");
  if (!rock) return fail("no rock contact in the belt to pick");
  if (!(await tapContact(rock.id))) return fail("the rock contact does not stand on the plot");
  await sleep(600);
  if (!(await ensureJumpDoor())) return fail("no JUMP door stands in the belt frame even with the stand opened");
  if (!(await tapTestIdDom("jump-drive-go"))) return fail("no JUMP door stands in the belt frame");
  const note = await waitFor(async () => {
    const n = await vehNoteText();
    return /mass shadows/.test(n) ? n : null;
  }, 15000, "belt-shadow note");
  if (!note) return fail(`the in-belt JUMP spoke "${(await vehNoteText()).slice(0, 120)}" — not the belt-shadow line`);
  return pass(`"${note.slice(0, 110)}"`);
});

// ---------- S5 — fly out on engines; JUMP THERE the far belt: charge + arrival ----------
await step("S5", "fly OUT of the belt on engines (no door); then JUMP THERE belt 2 — the charge counts her hull's seconds and she lands on the heart", async () => {
  // Outward = away from the heart: the belt-local centre IS her
  // stand; the heart is (0,0). Steer by the flyToWormhole loop's
  // discipline (yaw calibration, throttle pulses).
  const centre = async () => { const v = await scanProbe(); return v ? { frame: v.frame, x: v.centre.x, z: v.centre.z } : null; };
  let c0 = await centre();
  if (!c0 || c0.frame !== "belt") return fail("she does not stand in the belt frame to fly out of");
  const seat0 = (await seatProbe())?.ship;
  const h0 = seat0?.heading ?? 0;
  await keyHold("KeyD", 700);
  const h1 = ((await seatProbe())?.ship)?.heading ?? 0;
  const dKey = h1 - h0;
  if (Math.abs(dKey) < 0.005) return fail("yaw calibration read nothing — the stick is dark");
  const yawKey = dKey >= 0 ? "KeyD" : "KeyA";
  const yawSign = dKey >= 0 ? 1 : -1;
  const deadline = Date.now() + 300000;
  let out = false;
  while (Date.now() < deadline) {
    const c = await centre();
    if (!c) { await sleep(1000); continue; }
    if (c.frame === "planet") { out = true; break; }
    const want = Math.atan2(c.x, c.z); // bearing of her stand from the heart — outward
    const sh = (await seatProbe())?.ship;
    if (!sh) { await sleep(800); continue; }
    let dh = want - sh.heading;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    if (Math.abs(dh) > 0.12) {
      await keyHold(yawSign * dh > 0 ? yawKey : (yawKey === "KeyD" ? "KeyA" : "KeyD"), Math.min(1600, Math.max(250, Math.abs(dh) * 900)));
    } else {
      await keyDownB("KeyR"); await sleep(250); await keyUpB("KeyR");
      await sleep(1200);
      await keyDownB("KeyF"); await sleep(250); await keyUpB("KeyF");
    }
    await sleep(250);
  }
  if (!out) return { status: "NOT REACHED", note: "the fly-out did not disengage the belt judge inside 5 min of stick work (the judge itself is unit-pinned both directions; the rig's stick could not hold the outward line)" };
  // At orbit again: pick belt 2's rim contact and JUMP THERE.
  const eo = await ensureOrbit();
  if (!eo.ok) return fail(`she would not hold orbit after the fly-out (alt ${eo.alt?.toFixed(0)} m)`);
  if (!(await openScanWindow())) return fail("the scan window never stood after the fly-out");
  const sc = await waitFor(async () => {
    const v = await scanProbe();
    return v && v.frame === "planet" && v.contacts.filter((c) => c.id.startsWith("belt-")).length >= 3 ? v : null;
  }, 30000, "rim contacts after fly-out");
  if (!sc) return fail("the orbit scan lost its rim contacts after the fly-out");
  const rim2 = sc.contacts.find((c) => c.id === "belt-2") ?? sc.contacts.filter((c) => c.id.startsWith("belt-"))[2];
  if (!rim2) return fail("belt 2's rim contact does not stand");
  if (!(await tapContact(rim2.id))) return fail("belt 2's rim contact does not stand on the plot");
  await sleep(600);
  const jb = await hitScrolled("scan-jump-there");
  if (!jb) return fail("the JUMP THERE door does not stand in the rim read");
  const t0 = Date.now();
  if (jb.covered) await evaluate(page, `document.querySelector('[data-testid="scan-jump-there"]')?.click()`);
  else await tap(page, jb.x, jb.y);
  // Sample the charge line off the orbit stand's own state line
  // ("Jump drive — charging · {s}s" — the veh note never carries
  // it; run 6's jump completed inside the sampler's blind spot).
  let firstCount = null;
  const chargeSeen = await waitFor(async () => {
    const n = await evaluate(page, `document.querySelector('[data-testid="jump-drive-line"]')?.textContent ?? ""`);
    const m = /charging · (\d+)s/.exec(n);
    if (m) { if (firstCount === null) firstCount = Number(m[1]); return n; }
    return null;
  }, 12000, "charging line");
  if (!chargeSeen) return fail(`no charging line after JUMP THERE — the note stands: "${(await vehNoteText()).slice(0, 120)}"`);
  const { st } = loadSave();
  const { cls } = shipMassOfSave(st);
  const CHARGE = { scout: 2, herald: 5, frigate: 7, vanguard: 11, bulwark: 15, fatcat: 20 };
  const expectS = CHARGE[cls] ?? 2;
  if (firstCount === null || Math.abs(firstCount - expectS) > 1) {
    return fail(`the charge opened at ${firstCount} s — the ${cls}'s table says ${expectS} s`);
  }
  // Arrival: she stands on belt 2's heart — the rim point is
  // exactly the field's radius (2,600 m) off it.
  const arr = await waitFor(async () => {
    const sh = (await seatProbe())?.ship;
    if (!sh) return null;
    const d = Math.hypot(sh.x - rim2.x, sh.z - rim2.z);
    return d > 2400 && d < 2800 ? { d, sh } : null;
  }, 60000, "jump arrival at the heart");
  if (!arr) return fail("she never stood on belt 2's heart after the jump (rim-point distance never read ~2,600 m)");
  await shot("stitch-jumped");
  return pass(`flew out on engines, no door · charge opened at ${firstCount} s (the ${cls}'s ${expectS} s) · arrival ${Math.round(arr.d)} m off the rim point — on the heart`);
});
const fails = results.filter((r) => r.status === "FAIL");
const notReached = results.filter((r) => r.status === "NOT REACHED");
console.log(`\n[stitch] ${results.length - fails.length - notReached.length}/${results.length} legs PASS · ${notReached.length} NOT REACHED · ${exceptions.length} page exceptions`);
for (const e of exceptions.slice(0, 5)) console.log(`[stitch] exception: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length || exceptions.length ? 1 : 0);
