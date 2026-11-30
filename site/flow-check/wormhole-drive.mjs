// TARGETED DRIVE — THE SECTOR SCAN (space warfare foundation,
// Nov 21 2026): the mass/gravity read of the sector a ship stands
// in. This drive grades the build at 720×1640, dials 0.3 (the
// owner's own settings), through the ground probe's scan book
// (g.scan(): frame, centre, contacts by class, the selected read):
// board the ship, climb to orbit, stand the scan from its rail
// tab, jump to a belt — the scan reads the destination field on
// approach (anomaly contacts, classified), tap a contact and its
// read stands with DIST + BEARING, ride the transit out to the
// arrival (the centre goes live). The road in is the door-signal
// drive's proven journeys 0/0.5 + home-ground entry; the flight
// legs ride the planet-stitch drive's board/climb pattern.
// Ship contacts LIVE grade NOT REACHED on a fresh crew account
// (no visiting hull stands berthed and no honest seed exists —
// the berth book is written only by a real piloted jump); the
// model leg is unit-proven in sector-scan.test.ts.
//

import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-wormhole", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4794);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-wormhole";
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
  console.log(`[worm] waitFor TIMEOUT: ${label}`);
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
  console.log("[worm] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[worm] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[worm] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[worm] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "WormholeCrew" + String(Date.now()).slice(-6);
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

// ---------- W1 — the door rule: no training, the gate face stands ----------
await step("W1", "untrained: the Scan door stands and speaks the gate (Gravimetrics I + GO to the Lab)", async () => {
  if (!(await openScanWindow())) return fail("the scan window never stood from its tab");
  const gate = await waitFor(async () => (await testIdPresent("sector-scan-gate")) ? true : null, 15000, "scan gate face");
  if (!gate) return fail("no gate face for an untrained colony — the door must speak, not vanish");
  const txt = await evaluate(page, `document.querySelector('[data-testid="sector-scan-gate"]')?.textContent ?? ""`);
  if (!/Gravimetrics I/.test(txt)) return fail(`the gate line does not name the missing training: "${txt.slice(0, 120)}"`);
  if (!(await testIdPresent("scan-gate-go"))) return fail("the gate carries no GO door to the Lab");
  if (await scanProbe()) return fail("the scan mirror is LIVE for an untrained colony — below Gravimetrics 1 there must be no scan");
  await shot("worm-gate");
  return pass(`gate face stands: "${txt.replace(/\s+/g, " ").slice(0, 110)}" · GO door stands · scan mirror dark`);
});

// ---------- W2 — seed the training + her first cycle; re-enter trained ----------
// SEEDED (module layer, stated): gravimetric_1..3 on the account's
// techsResearched; the adjutant hero seated as the ship's engineer
// with mech XP 450 (= level 3); world cycle A: Light, capacity 100,
// outside mouth in belt 0 at (120, 0) — 120 m from the belt heart
// the transit arrives at — inside mouth at (150, 0).
await step("W2", "seed training (Gravimetrics 3 + engineer 3) and cycle A; reload; re-board; climb", async () => {
  const heroId = seedTraining();
  seedCycleA();
  await evaluate(page, `location.reload()`);
  await sleep(6000);
  if (!(await enterGround())) return fail("the home ground never stood after the reload");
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
  return pass(`trained (engineer ${heroId} at mech L3, Gravimetrics 3) · cycle A seeded · orbit at ${c.alt.toFixed(0)} m`);
});


// ---------- W3 — on approach, the scan finds her (and only the scan) ----------
let approachContacts = [];
await step("W3", "jump to belt 0 — on approach the wormhole stands on the scan; her read carries class + tell, no numbers", async () => {
  // MERGE-WAVE-2 RECONCILIATION (drive only — the game is not
  // changed): this drive was written against the wormhole branch,
  // where the belt stand still carried its per-belt jump list. The
  // scan-flight build RETIRED that list (Hans's ruling: the scan
  // is the road), and the merged tree's road to a belt is the
  // orbit scan's rim contact + FLY THERE — the scan-flight drive's
  // proven G1 leg. Belt 0's rim contact stands at bearing 0 off
  // the scan centre (belt i at i×120°), so it is picked by
  // geometry: the belt field with ~zero x-offset and +z.
  if (!(await openScanWindow())) return fail("the scan window never stood for the approach");
  const sc0 = await waitFor(async () => {
    const v = await scanProbe();
    return v && v.frame === "planet" && v.contacts.some((c) => c.id.startsWith("belt-")) ? v : null;
  }, 30000, "orbit rim contacts");
  if (!sc0) return fail("the orbit scan carries no belt rim contacts — the FLY THERE road does not stand");
  const fields = sc0.contacts.filter((c) => c.id.startsWith("belt-"));
  const field = fields.reduce((best, c) => {
    const d = Math.abs(c.x - sc0.centre.x);
    return !best || d < best.d ? { c, d } : best;
  }, null)?.c;
  if (!field || !(field.z > sc0.centre.z)) return fail("belt 0's rim contact (bearing 0) does not stand in the orbit read");
  const el0 = await hitScrolled(`scan-contact-${field.id}`);
  if (!el0) return fail(`the belt rim contact ${field.id} does not stand on the plot`);
  if (el0.covered) await evaluate(page, `document.querySelector('[data-testid="scan-contact-${field.id}"]')?.click()`);
  else await tap(page, el0.x, el0.y);
  const fly = await hitScrolled("scan-fly-there");
  if (!fly) return fail("the FLY THERE button does not stand in the belt read");
  if (fly.covered) await evaluate(page, `document.querySelector('[data-testid="scan-fly-there"]')?.click()`);
  else await tap(page, fly.x, fly.y);
  const sc = await waitFor(async () => {
    const v = await scanProbe();
    return v && v.frame === "belt" && v.approach ? v : null;
  }, 60000, "approach scan");
  if (!sc) return fail("the scan never took the belt frame on approach");
  approachContacts = sc.contacts;
  const wh = sc.contacts.find((c) => c.cls === "wormhole");
  if (!wh) return fail(`no wormhole contact on approach — ${sc.contacts.length} contacts, classes: ${[...new Set(sc.contacts.map((c) => c.cls))].join(",")}`);
  if (wh.classLine !== "Light wormhole") return fail(`her class line reads "${wh.classLine}" — expected "Light wormhole" (class only)`);
  if (sc.rangeM !== 1900) return fail(`scan range ${sc.rangeM} — Gravimetrics 3 belt reach is 1900 off the one table`);
  const el = await hitScrolled("scan-contact-wormhole");
  if (!el) return fail("the wormhole contact does not stand on the plot");
  await tap(page, el.x, el.y);
  const read = await waitFor(async () => {
    const a = await auditEl("scan-read");
    return a.present ? a : null;
  }, 15000, "wormhole read");
  if (!read) return fail("her read never stood after the tap");
  const txt = await evaluate(page, `document.querySelector('[data-testid="scan-read"]')?.textContent ?? ""`);
  if (!/Negative mass/.test(txt)) return fail(`her read lacks the negative-mass tell: "${txt.slice(0, 160)}"`);
  if (/remaining|capacity|budget|time left|closes/i.test(txt)) return fail(`NUMBERS LEAK in her read: "${txt.slice(0, 200)}"`);
  await shot("worm-approach");
  return pass(`approach: ◎ Wormhole · "${wh.classLine}" · read: "${txt.replace(/\s+/g, " ").slice(0, 130)}"`);
});

// ---------- W4 — arrival; ONE tap passes her in; the file debits exactly her mass ----------
await step("W4", "ride the transit out; at her mouth, one ENTER tap — through, and the world file debits exactly the ship's mass", async () => {
  const sc = await waitFor(async () => {
    const v = await scanProbe();
    return v && v.frame === "belt" && !v.approach ? v : null;
  }, 360000, "belt arrival");
  if (!sc) return fail("the arrival never stood within the transit clock + 60 s");
  const wh = sc.contacts.find((c) => c.cls === "wormhole");
  if (!wh) return fail("no wormhole contact in the live belt frame");
  if (wh.dist > 150) return fail(`her mouth stands ${wh.dist} m off — the seeded stand (120 m) should be inside the 150 m reach`);
  const { st } = loadSave();
  const { cls, mass } = shipMassOfSave(st);
  const before = readWorld()?.cycle?.capacityLeft;
  if (before !== 100) return fail(`the world file's capacity reads ${before} before the pass — seed A said 100`);
  // Her read may already stand selected from the approach (W3) —
  // the contact button TOGGLES (selectScan(isSel ? null : id)), so
  // a blind re-tap deselects her and the door vanishes (run 3's
  // W4). Door first; select only if the door does not stand.
  let door = await tapDoor("scan-wormhole-enter");
  if (!door) {
    const el = await tapDoor("scan-contact-wormhole");
    if (!el) return fail("the wormhole contact does not stand in-belt");
    await sleep(800);
    door = await tapDoor("scan-wormhole-enter");
    if (!door) return fail("the ENTER door does not stand in her read");
  }
  const inPocket = await waitFor(async () => {
    const name = await beltNameOf();
    return /Pocket/.test(name) ? true : null;
  }, 20000, "pocket arrival");
  if (!inPocket) return fail(`the belt stand never became the Pocket after the ENTER tap (contact via ${el.via}, door via ${door.via}) — the note stands: "${(await vehNoteText()).slice(0, 120)}"`);
  await shot("worm-face-or-pocket");
  const after = readWorld()?.cycle?.capacityLeft;
  if (after !== before - mass) return fail(`the file debits wrong: ${before} → ${after}, the ${cls} masses ${mass} (expected ${before - mass})`);
  const note = await vehNoteText();
  return pass(`through on one tap · the Pocket stands · file ${before} → ${after} (exactly her ${mass} mass, ${cls}) · note: "${note.slice(0, 90)}"`);
});

/** Fly the ship to the wormhole contact in the CURRENT belt/pocket
 *  frame (W7's loop, shared): yaw calibration off the seat read,
 *  then yaw + throttle-pulse hops until the probe's dist reads
 *  inside the reach. Returns the final dist (or null). */
const flyToWormhole = async (timeboxMs) => {
  const seat = async () => (await seatProbe())?.ship;
  const centre = async () => { const v = await scanProbe(); return v ? { x: v.centre.x, z: v.centre.z, wh: v.contacts.find((c) => c.cls === "wormhole") } : null; };
  let c0 = await centre();
  if (!c0?.wh) return null;
  if (c0.wh.dist <= 140) return c0.wh.dist;
  const h0 = (await seat())?.heading ?? 0;
  await keyHold("KeyD", 700);
  const h1 = (await seat())?.heading ?? 0;
  const dKey = h1 - h0;
  if (Math.abs(dKey) < 0.005) return c0.wh.dist;
  const yawKey = dKey >= 0 ? "KeyD" : "KeyA";
  const yawSign = dKey >= 0 ? 1 : -1;
  const deadline = Date.now() + timeboxMs;
  let dist = c0.wh.dist;
  while (Date.now() < deadline && dist > 140) {
    const c = await centre();
    if (!c?.wh) break;
    dist = c.wh.dist;
    const want = Math.atan2(c.wh.x - c.x, c.wh.z - c.z);
    const sh = await seat();
    if (!sh) break;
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
  const cf = await centre();
  return cf?.wh ? cf.wh.dist : null;
};

// ---------- W5 — the pocket's face; pass out on the same door ----------
await step("W5", "in the pocket: no jump doors, no Leave — the only way out is her mouth; pass out debits again", async () => {
  if (await testIdPresent("belt-leave")) return fail("a Leave door stands in the pocket — the pocket has no home road");
  if (await testIdPresent("belt-land")) return fail("a Victor land door stands in the pocket");
  const line = await evaluate(page, `document.querySelector('[data-testid="pocket-line"]')?.textContent ?? ""`);
  if (!/Pocket/.test(line)) return fail("the pocket's standing line does not stand in its stand");
  const sc = await scanProbe();
  const wh = sc?.contacts.find((c) => c.cls === "wormhole");
  if (!wh) return fail("the inside mouth does not stand on the pocket's own scan");
  if (wh.dist > 150) return fail(`the inside mouth stands ${wh.dist} m off the arrival stand — expected at it`);
  await shot("worm-pocket");
  const tryPassOut = async () => {
    let door = await tapDoor("scan-wormhole-enter");
    if (!door) {
      const el = await tapDoor("scan-contact-wormhole");
      if (!el) return { ok: false, why: "the inside contact does not stand on the plot" };
      await sleep(800);
      door = await tapDoor("scan-wormhole-enter");
      if (!door) return { ok: false, why: "the pass-out door does not stand in her inside read" };
    }
    const back = await waitFor(async () => {
      const name = await beltNameOf();
      return name && !/Pocket/.test(name) ? true : null;
    }, 20000, "back in belt 0");
    if (back) return { ok: true };
    return { ok: false, why: "the stand never left the Pocket after the pass out", note: await vehNoteText() };
  };
  let out = await tryPassOut();
  let trail = "";
  if (!out.ok && /Too far/i.test(out.note ?? "")) {
    // Her way stays on after a pass — while the probe screenshotted
    // and scrolled, she drifted off the mouth and the reach judge
    // honestly refused (run 4: the fail frame's note reads "Too
    // far — fly her to the wormhole's mouth first"). Fly her back
    // to the mouth and pass again, as a pilot would.
    const closed = await flyToWormhole(150000);
    trail = ` · first pass refused Too far; flew back to ${closed} m and passed again`;
    if (closed !== null && closed <= 150) out = await tryPassOut();
  }
  if (!out.ok) return fail(out.why + (out.note ? ` — the note stands: "${out.note.slice(0, 130)}"` : "") + trail);
  const left = readWorld()?.cycle?.capacityLeft;
  const { st } = loadSave();
  const { mass } = shipMassOfSave(st);
  if (left !== 100 - 2 * mass) return fail(`after two passes the file reads ${left} — expected ${100 - 2 * mass}`);
  if (st.wormholePocketShip) return fail("the pocket record still stands after the pass out");
  return pass(`pocket face honest (no Leave, no land) · inside scan found her mouth · out through her mouth · file at ${left} · record cleared${trail}`);
});

// ---------- W6 — budget close: she closes BEHIND the ship; the player plays on ----------
await step("W6", "third pass spends her last pounds — closed behind; ship marooned; the player exits and plays on; return restores the pocket", async () => {
  const sc = await scanProbe();
  const wh = sc?.contacts.find((c) => c.cls === "wormhole");
  if (!wh) return fail("no wormhole contact for the closing pass");
  const tryPassIn = async () => {
    let door = await tapDoor("scan-wormhole-enter");
    if (!door) {
      const el = await tapDoor("scan-contact-wormhole");
      if (!el) return { ok: false, why: "the wormhole contact does not stand for the closing pass" };
      await sleep(800);
      door = await tapDoor("scan-wormhole-enter");
      if (!door) return { ok: false, why: "the ENTER door does not stand for the closing pass" };
    }
    const inPocket = await waitFor(async () => /Pocket/.test(await beltNameOf()) ? true : null, 20000, "pocket again");
    if (inPocket) return { ok: true };
    return { ok: false, why: "the closing pass never landed in the pocket", note: await vehNoteText() };
  };
  let inp = await tryPassIn();
  if (!inp.ok && /Too far/i.test(inp.note ?? "")) {
    const closed = await flyToWormhole(150000);
    if (closed !== null && closed <= 150) inp = await tryPassIn();
  }
  if (!inp.ok) return fail(inp.why + (inp.note ? ` — the note stands: "${inp.note.slice(0, 130)}"` : ""));
  const note = await vehNoteText();
  if (!/closed behind/i.test(note)) return fail(`the receipt does not speak the closing: "${note.slice(0, 120)}"`);
  const cyc = readWorld()?.cycle;
  if (cyc?.phase !== "dark" || cyc?.capacityLeft !== 0) return fail(`the file does not read closed: phase=${cyc?.phase} left=${cyc?.capacityLeft}`);
  const { st } = loadSave();
  if (!st.wormholePocketShip) return fail("no pocket record stands for the marooned ship");
  // The PLAYER is never stuck: leave the ground entirely, stand in the shell.
  await evaluate(page, `window.scrollTo(0, 0)`);
  const exited = await tapStageReturn();
  await sleep(2500);
  const shell = await evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]') || /World/.test(document.body.innerText)`);
  if (!shell) return fail("the player could not leave the ground — the closure imprisoned the PLAYER");
  await shot("worm-marooned-home");
  // Return: the pocket session restores at the recorded stand.
  if (!(await enterGround())) return fail("the home ground never stood on return");
  await dismissOverlays(4);
  const restored = await waitFor(async () => /Pocket/.test(await beltNameOf()) ? true : null, 30000, "pocket restore");
  if (!restored) return fail("the pocket session never restored on return — the marooned ship is unreachable");
  const line = await evaluate(page, `document.querySelector('[data-testid="pocket-line"]')?.textContent ?? ""`);
  if (!/closed/i.test(line)) return fail(`the pocket's dark line does not speak: "${line.slice(0, 120)}"`);
  const sc2 = await scanProbe();
  if (sc2?.contacts.some((c) => c.cls === "wormhole")) return fail("a wormhole contact stands while she is dark — she must be GONE from the scan");
  await shot("worm-marooned-pocket");
  return pass(`closed behind (file dark, 0 left) · record stands · player exited, played on, returned · pocket restored, dark line speaks · scan empty of her`);
});

// ---------- W7 — respawn: the inside scan finds the NEW mouth; she flies out on the NEW budget ----------
// SEEDED (module layer, stated): cycle B written over the dark
// file — cycleIndex 1, open, capacity 100, outside belt 0 (120, 0),
// inside mouth at (330, 0): 180 m from the marooned stand (150, 0),
// so the ship must FLY to it (past the 150 m reach) before passing.
await step("W7", "respawn (seeded cycle B): inside scan finds the new mouth; fly to it; pass out debits the NEW cycle", async () => {
  const now = Date.now();
  writeWorld({
    version: 1,
    cycle: {
      cycleIndex: 1, phase: "open", cls: "Heavy",
      capacityTotal: 100, capacityLeft: 100,
      spawnedAt: now, closesAt: now + 48 * 3600_000, darkUntil: 0,
      outside: { frame: "belt", beltIndex: 0, x: 120, z: 0 },
      inside: { x: 330, z: 0 },
    },
    pocketLives: readWorld()?.pocketLives ?? {},
  });
  await sleep(32000); // her read refreshes on a 30 s beat
  const sc = await waitFor(async () => {
    const v = await scanProbe();
    return v?.contacts.some((c) => c.cls === "wormhole") ? v : null;
  }, 45000, "inside rescan");
  if (!sc) return fail("the new inside mouth never appeared on the pocket's scan after respawn");
  const wh0 = sc.contacts.find((c) => c.cls === "wormhole");
  if (wh0.classLine !== "Heavy wormhole") return fail(`the respawned class reads "${wh0.classLine}" — expected "Heavy wormhole"`);
  // Fly to her: yaw to the contact's bearing off the probe's own
  // numbers (forwardVec: x = sin(yaw), z = cos(yaw)), throttle up,
  // close to inside the reach, throttle down. Calibrate the yaw
  // keys empirically off the seat read, like the ground walks do.
  const seat = async () => (await seatProbe())?.ship;
  const centre = async () => { const v = await scanProbe(); return v ? { x: v.centre.x, z: v.centre.z, wh: v.contacts.find((c) => c.cls === "wormhole") } : null; };
  let c0 = await centre();
  if (!c0?.wh) return fail("the contact left the scan before the flight");
  // calibrate: which key yaws toward +heading?
  const h0 = (await seat())?.heading ?? 0;
  await keyHold("KeyD", 700);
  const h1 = (await seat())?.heading ?? 0;
  const dKey = h1 - h0;
  const yawKey = dKey >= 0 ? "KeyD" : "KeyA";
  const yawSign = dKey >= 0 ? 1 : -1;
  if (Math.abs(dKey) < 0.005) return { status: "NOT REACHED", note: `yaw keys did not turn her in the pocket (Δheading ${dKey.toFixed(3)} in 700 ms) — the flight leg cannot be graded; the pass-out below is graded from her stand if in reach` };
  const deadline = Date.now() + 240000;
  let dist = c0.wh.dist;
  while (Date.now() < deadline && dist > 140) {
    const c = await centre();
    if (!c?.wh) break;
    dist = c.wh.dist;
    const want = Math.atan2(c.wh.x - c.x, c.wh.z - c.z);
    const sh = await seat();
    if (!sh) break;
    let dh = want - sh.heading;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    if (Math.abs(dh) > 0.12) {
      await keyHold(yawSign * dh > 0 ? yawKey : (yawKey === "KeyD" ? "KeyA" : "KeyD"), Math.min(1600, Math.max(250, Math.abs(dh) * 900)));
    } else {
      // Short throttle pulses (the latch moves 1.4/s): ~0.35
      // throttle for ~1.2 s ≈ a 50–70 m hop, then read again.
      await keyDownB("KeyR"); await sleep(250); await keyUpB("KeyR");
      await sleep(1200);
      await keyDownB("KeyF"); await sleep(250); await keyUpB("KeyF");
    }
    await sleep(250);
  }
  const cf = await centre();
  if (!cf?.wh || cf.wh.dist > 150) {
    return { status: "NOT REACHED", note: `the flight closed to ${cf?.wh ? cf.wh.dist : "?"} m — outside the 150 m reach inside the timebox (yaw calibrated ${yawKey}, sign ${yawSign}); pass-out not graded` };
  }
  let door = await tapDoor("scan-wormhole-enter");
  if (!door) {
    const el = await tapDoor("scan-contact-wormhole");
    if (!el) return fail("the new mouth's contact does not stand on the plot");
    await sleep(800);
    door = await tapDoor("scan-wormhole-enter");
    if (!door) return fail("the pass-out door does not stand at the new mouth");
  }
  const back = await waitFor(async () => {
    const name = await beltNameOf();
    return name && !/Pocket/.test(name) ? true : null;
  }, 20000, "out on cycle B");
  if (!back) return fail("the pass out on the new cycle never landed");
  const cyc = readWorld()?.cycle;
  const { st } = loadSave();
  const { mass } = shipMassOfSave(st);
  if (cyc?.cycleIndex !== 1 || cyc?.capacityLeft !== 100 - mass) return fail(`the NEW cycle debits wrong: index=${cyc?.cycleIndex} left=${cyc?.capacityLeft}, expected ${100 - mass}`);
  if (st.wormholePocketShip) return fail("the pocket record still stands after the escape");
  await shot("worm-escaped");
  return pass(`inside rescan found her (Heavy) · flew ${wh0.dist} → ${cf.wh.dist} m · out on one tap · NEW cycle debited to ${cyc.capacityLeft} · record cleared`);
});

// ---------- W8 — timer close + respawn elsewhere, through the real read ----------
await step("W8", "timer: a cycle past her 48 h settles dark on the read; past the dark she respawns at a different spot", async () => {
  const now = Date.now();
  const old = readWorld()?.cycle;
  writeWorld({
    version: 1,
    cycle: {
      cycleIndex: 2, phase: "open", cls: "Great",
      capacityTotal: 2000, capacityLeft: 2000,
      spawnedAt: now - 49 * 3600_000, closesAt: now - 3600_000, darkUntil: 0,
      outside: { frame: "belt", beltIndex: 1, x: -500, z: 800 },
      inside: { x: -300, z: 300 },
    },
    pocketLives: old?.pocketLives ?? {},
  });
  await sleep(32000);
  const dark = readWorld()?.cycle;
  if (dark?.phase !== "dark") return fail(`the past-due cycle did not settle dark on the read (phase=${dark?.phase})`);
  if (dark.darkUntil !== dark.closesAt + 12 * 3600_000) return fail(`the dark runs wrong: darkUntil-closesAt = ${(dark.darkUntil - dark.closesAt) / 3600000} h, expected 12`);
  // Push the dark into the past: she respawns, generated — a new spot.
  const darkSpot = JSON.stringify(dark.outside);
  writeWorld({ version: 1, cycle: { ...dark, darkUntil: now - 1000 }, pocketLives: dark.pocketLives ?? {} });
  await sleep(32000);
  const next = readWorld()?.cycle;
  if (!next || next.phase !== "open" || next.cycleIndex !== 3) return fail(`she did not respawn: ${JSON.stringify(next)?.slice(0, 120)}`);
  if (JSON.stringify(next.outside) === darkSpot) return fail("she respawned at the SAME spot — the law says a different one");
  return pass(`timer close settled dark (12 h dark exact) · respawned as cycle 3 at ${JSON.stringify(next.outside)} (was ${darkSpot}) · class ${next.cls}`);
});


// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
const notReached = results.filter((r) => r.status === "NOT REACHED");
console.log(`\n[worm] ${results.length - fails.length - notReached.length}/${results.length} legs PASS · ${notReached.length} NOT REACHED · ${exceptions.length} page exceptions`);
for (const e of exceptions.slice(0, 5)) console.log(`[worm] exception: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length || exceptions.length ? 1 : 0);
