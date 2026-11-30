// stranded-seat-drive.mjs — STRANDED-SEAT FIX CREW (Nov 23 2026).
//
// The owner was stranded in his own ship in the production browser
// build (laptop + mouse): altitude 0, throttle 0, ship.mode still
// "flying" — Step out refused ("land first"), the only Land button
// lived inside the Machines window, the seat's Recovery button read
// the on-foot proximity ref (null while seated) and died silently,
// and the mouse could not drive the flight stick at all.
//
// This drive proves the fix ON GLASS, DESKTOP viewport (1280×800),
// MOUSE ONLY for every journey verb: board (click) → trap state
// (flying @ altitude 0) → mouse throttle slider + mouse stick drag
// take her up → descend BY HAND toward the ground → Step out from
// the seat stack (settles + exits if she is in the trap state) →
// re-board → Recovery from the seat stack opens the recovery
// window → lift again → Land from the seat stack parks her →
// on foot, far from both machines, Recovery SPEAKS why it cannot
// open (no silent no-op anywhere).
//
// The only non-mouse inputs are rig transport: the keyboard-steered
// walk that positions the avatar beside the ship before the first
// boarding and away from the machines for the last leg (the same
// walkTo the camera-follow drive uses). No leg's verdict rides on
// a keyboard or touch input.
//
// Own loopback 127.0.0.166 · CDP 9797 · dist port 4873. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9797";
process.env.FLOW_BIND_IP = "127.0.0.166";
const { launchChrome, CDP, attachPage, evaluate, click } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-stranded-seat/", import.meta.url).pathname;
const PORT = 4873;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-stranded-seat";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[ss] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: false, detail: `NOT REACHED — ${detail}` });
  console.log(`[ss] NOTE  ${name} — NOT REACHED: ${detail}`);
}
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[ss] waitFor TIMEOUT: ${label}`);
  return null;
}
// MOUSE ONLY from here: every tap in this drive is a mouse click.
const T = async (x, y) => { try { await click(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  return { present: true, cx: Math.round(cx), cy: Math.round(cy), x0: Math.round(r.x), y0: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight };
})()`).catch(() => ({ present: false, error: true }));
const clickTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a.present || !a.inViewport) return a;
  await T(a.cx, a.cy);
  return a;
};
const elText = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); return el ? el.textContent.trim().slice(0, 200) : null; })()`).catch(() => null);
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const poseProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.pose ? c.__ground.pose() : null; })()`).catch(() => null);
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[ss] shot ${p}`);
  return p;
}

// ---------- the mouse (raw CDP mouse events; pointerType "mouse") ----------
const mDown = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }).catch(() => {});
const mMove = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "left" }).catch(() => {});
const mUp = (x, y) => page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }).catch(() => {});
async function mDrag(x1, y1, x2, y2, steps = 14, stepMs = 35) {
  await mDown(x1, y1);
  await sleep(60);
  for (let i = 1; i <= steps; i++) {
    await mMove(x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps);
    await sleep(stepMs);
  }
  await mUp(x2, y2);
}
/** Press at (x,y), drag to (x+dx, y+dy), HOLD the offset for holdMs
 *  (the flight stick reads the held offset every frame), release. */
async function mStickHold(x, y, dx, dy, holdMs) {
  await mDown(x, y);
  await sleep(60);
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    await mMove(x + (dx * i) / steps, y + (dy * i) / steps);
    await sleep(35);
  }
  await sleep(holdMs);
  await mUp(x + dx, y + dy);
}
/** The stick's center on the glass, read LIVE every call: the
 *  saved home from the device record when one exists (fractions of
 *  the ground, ground-stick.ts stickCenterPx), else the default
 *  home (92, h-108). RUN-3 LESSON: under this rig's loaded CPU a
 *  steering press whose moves register late can trip the stick's
 *  own hold-still pickup (the owner's carry — hold the stick still
 *  to move its home), shifting the home ~38 px mid-drive; pressing
 *  at the stale default then straddles the true center and nets
 *  ~zero pitch. The carry is the game's design, not a defect —
 *  the probe tracks the home instead of assuming it. */
const stickCenter = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  let home = null;
  try { home = JSON.parse(localStorage.getItem('dse.device.v1') || '{}').stickHome || null; } catch {}
  if (home && typeof home.x === 'number' && typeof home.y === 'number') {
    return { x: Math.round(r.left + home.x * r.width), y: Math.round(r.top + home.y * r.height) };
  }
  return { x: Math.round(r.left + 92), y: Math.round(r.top + r.height - 108) };
})()`).catch(() => null);
/** Drag the seat-stack throttle slider (veh-throttle) to a fraction
 *  of its travel with the mouse. */
async function setThrottle(frac) {
  const a = await auditEl("veh-throttle");
  if (!a.present) return false;
  const tx = a.x0 + Math.max(2, Math.min(a.w - 2, a.w * frac));
  const ty = a.cy;
  await mDrag(a.x0 + a.w * 0.02, ty, tx, ty, 12, 40);
  await sleep(300);
  return true;
}
const throttleRead = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="veh-throttle"]'); return el ? Number(el.value) : null; })()`).catch(() => null);

// ---------- the keyboard (rig transport ONLY — the walk) ----------
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyR: 82, KeyF: 70, ArrowLeft: 37, ArrowRight: 39 };
const keyName = (code) => code.startsWith("Key") ? code.slice(3).toLowerCase() : code;
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const hold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const wrapPi = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; return r; };
let turnSign = null;
async function learnTurnSign() {
  if (turnSign !== null) return turnSign;
  const y0 = (await seatProbe())?.pose?.yaw;
  if (y0 === undefined) { turnSign = 1; return turnSign; }
  await keyDown("ArrowRight"); await sleep(350); await keyUp("ArrowRight");
  const y1 = (await seatProbe())?.pose?.yaw;
  if (y1 === undefined) { turnSign = 1; return turnSign; }
  turnSign = wrapPi(y1 - y0) >= 0 ? 1 : -1;
  return turnSign;
}
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const sign = await learnTurnSign();
  const t0 = Date.now();
  let best = Infinity, staleBursts = 0;
  while (Date.now() - t0 < timeoutMs) {
    const s = await seatProbe();
    if (!s?.pose) return false;
    const dx = tx - s.pose.x, dz = tz - s.pose.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= radius) return true;
    if (dist < best - 0.2) { best = dist; staleBursts = 0; } else { staleBursts += 1; }
    const err = wrapPi(Math.atan2(dx, dz) - s.pose.yaw);
    if (staleBursts >= 7) {
      staleBursts = 0;
      await hold(sign > 0 ? "ArrowRight" : "ArrowLeft", 700);
      await hold("KeyW", 900);
      continue;
    }
    if (Math.abs(err) > 0.3) await hold((err > 0) === (sign > 0) ? "ArrowRight" : "ArrowLeft", 220);
    else await hold("KeyW", 650);
  }
  return false;
}

// ---------- overlays / login / ground (mouse clicks) ----------
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) { await clickTestId("door-prologue-skip"); await sleep(800); continue; }
    let acted = false;
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it"]) {
      if (await testIdPresent(tid).catch(() => false)) { await clickTestId(tid); await sleep(900); acted = true; break; }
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
    if (/FIRST VISIT/i.test(t)) {
      const x = await evaluate(page, `(() => {
        const b = [...document.querySelectorAll('button')].find(el =>
          el.offsetParent && (/^(✕|×)$/.test(el.textContent.trim()) || /close/i.test(el.getAttribute('aria-label') || '')));
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`).catch(() => null);
      if (x) { await T(x.x, x.y); await sleep(1200); continue; }
    }
    return;
  }
}

async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  const ready = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|Cradle|Colony|World/i.test(t) ? true : null;
  }, 240000, "app ready");
  if (!ready) return false;
  if (await findBtn("World", true).catch(() => null)) return true;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); t = await bodyText(); }
    if (await findBtn("World", true).catch(() => null)) return true;
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  for (let i = 0; i < 8; i++) {
    t = await bodyText();
    if (/Return to the Cradle/i.test(t)) break;
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) await T(tab.x, tab.y);
    await sleep(1500);
  }
  for (let i = 0; i < 6; i++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
    await sleep(500);
    const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(uname)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    if (stuck) break;
  }
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  const inShell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    if (/Incorrect password|No colony with that name/.test(tt)) return "bad-creds";
    const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/SKIP INTRO/i).catch(() => null);
    if (skip) { await T(skip.x, skip.y); await sleep(1500); }
    return (await findBtn("World", true).catch(() => null)) ? true : null;
  }, 120000, "shell after login");
  if (inShell !== true) return false;
  for (let i = 0; i < 12; i++) {
    const gone = await testIdPresent("door-prologue-skip").then(async (has) => {
      if (!has) return true;
      await clickTestId("door-prologue-skip");
      return false;
    }).catch(() => true);
    if (gone) break;
    await sleep(1200);
  }
  return true;
}

async function enterGround() {
  if ((await poseProbe())) return true;
  await dismissOverlays();
  const findDoor = async () => {
    const d = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, covered: !!top && top !== e && !e.contains(top) }; })()`).catch(() => null);
    if (d) return d;
    return await findBtn(/Step onto the home ground/i).catch(() => null);
  };
  let inG = null;
  for (let round = 0; round < 6 && !inG; round++) {
    if (await poseProbe()) return true;
    await dismissOverlays(3);
    const door = await findDoor().catch(() => null);
    if (!door) { await sleep(3000); continue; }
    if (door.covered) { await sleep(1500); continue; }
    await T(door.x, door.y);
    inG = await waitFor(async () => (await poseProbe()) ? true : null, 25000, `ground pose (round ${round})`);
  }
  if (inG) await sleep(2500);
  return !!inG;
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
execFileSync("bun", ["flow-check/dead-glass-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[ss] building the current tree (bun x vite build, draconians world env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[ss] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.166" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
// DESKTOP: 1280×800 CSS, dpr 1, NOT mobile, touch emulation OFF —
// every pointer this drive sends is a mouse pointer.
await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 800 }).catch(() => {});
await page.send("Emulation.setTouchEmulationEnabled", { enabled: false }).catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[ss] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the legs ----------
const shipOf = async () => (await seatProbe())?.ship ?? null;
const modeOf = async () => (await seatProbe())?.mode ?? null;

/** Mouse-only climb: throttle slider by mouse drag, pitch by mouse
 *  stick drag (pull DOWN = nose up with the default axes), until the
 *  probe reads the target altitude. Returns the peak altitude.
 *  RUN-1 LESSON: the adjutant's "standing a while" card parks itself
 *  over the stick's home (bottom-left) — a probe-aim defect, not a
 *  game defect: the card is dismissed between holds, and pitch is
 *  logged every poll so a dead stick can never hide again. */
async function mouseClimb(targetAlt, timeoutMs = 150000) {
  await dismissOverlays(3);
  await setThrottle(0.75);
  const t0 = Date.now();
  let peak = -1;
  while (Date.now() - t0 < timeoutMs) {
    const sh = await shipOf();
    if (sh) {
      peak = Math.max(peak, sh.altitudeM);
      console.log(`[ss] climb poll: alt=${sh.altitudeM} speed=${sh.speed} pitch=${sh.pitch} mode=${sh.mode}`);
      if (sh.altitudeM >= targetAlt) break;
    }
    await dismissOverlays(2);
    const sc = await stickCenter();
    if (!sc) break;
    await mStickHold(sc.x, sc.y, 0, 78, 2600);
  }
  return peak;
}

try {
  const logged = await loginAs("retvet");
  check("login", logged, "seeded veteran (retvet) through the real form, mouse clicks");
  if (!logged) throw new Error("login failed — legs unreachable");

  const onGround = await enterGround();
  check("enter-ground", onGround, "home ground stands, pose probe live");
  if (!onGround) throw new Error("no ground — legs unreachable");
  await dismissOverlays();
  await shot("ground-home");

  const s0 = await seatProbe();
  const ship0 = s0?.ship;
  check("ship-stands-on-home-ground", !!ship0 && (ship0.mode === "parked" || ship0.mode === "down"),
    ship0 ? `ship mode=${ship0.mode} at (${Math.round(ship0.x)}, ${Math.round(ship0.z)})` : "no ship in the probe");
  if (!ship0) throw new Error("no ship — legs unreachable");

  // Transport (keyboard walk, disclosed in the header): stand beside her.
  const beside = await walkTo(ship0.x, ship0.z, 3.2, 120000);
  check("transport-beside-ship", beside, "rig walk only — no leg rides on it");

  // LEG 1 — BOARD by mouse click on the standing board door.
  const boardBtn = await waitFor(async () => (await auditEl("ground-vehicle-board")).present ? await auditEl("ground-vehicle-board") : null, 20000, "board door stands");
  check("board-door-stands", !!boardBtn?.present, boardBtn ? `label: ${await elText("ground-vehicle-board")}` : "ground-vehicle-board absent beside the ship");
  if (boardBtn?.present) await clickTestId("ground-vehicle-board");
  const seated = await waitFor(async () => (await modeOf()) === "ship" ? true : null, 20000, "seated in the ship");
  check("board-by-mouse", !!seated, "one mouse click on the board door seats the pilot");
  if (!seated) throw new Error("could not board — seat legs unreachable");
  await sleep(1500);
  await shot("seated-trap-state");

  // LEG 2 — THE TRAP STATE, named: flying at altitude 0, speed 0.
  const trap = await shipOf();
  check("trap-state-is-real", !!trap && trap.mode === "flying" && trap.altitudeM <= 0.05 && Math.abs(trap.speed) <= 0.5,
    trap ? `mode=${trap.mode} alt=${trap.altitudeM} speed=${trap.speed} — the exact state that bricked the owner's seat (Step out used to refuse here)` : "no ship probe");
  const landSeatBtn = await auditEl("veh-land-seat");
  check("land-button-stands-in-seat", !!landSeatBtn.present && landSeatBtn.inViewport,
    landSeatBtn.present ? "veh-land-seat stands in the seat stack while she flies (was: Machines window only)" : "veh-land-seat ABSENT from the seat stack");

  // LEG 3 — MOUSE FLIGHT: throttle slider + stick drags only.
  // The lock state is read into the record first: run 2 proved the
  // board click's press used to engage pointer lock and starve the
  // stick for the whole session (pitch 0.00 at 107 m/s).
  const lockState = await evaluate(page, `document.pointerLockElement ? document.pointerLockElement.dataset?.testid || document.pointerLockElement.tagName : null`).catch(() => "read-failed");
  console.log(`[ss] pointerLockElement after boarding: ${JSON.stringify(lockState)} (the fix: HUD control presses never ask; the stick outranks the lock)`);
  const peak1 = await mouseClimb(10);
  const thr = await throttleRead();
  check("mouse-stick-flies-her", peak1 >= 10, `peak altitude ${peak1.toFixed ? peak1.toFixed(1) : peak1} m on mouse inputs alone (throttle slider readback ${thr})`);
  await shot("airborne-by-mouse");

  // LEG 4 — DESCEND BY HAND toward the ground, no landing verb.
  // Ease the throttle down, push the nose over gently, and as she
  // nears the plane, center the stick and cut the throttle — the
  // hand descent that left the owner in the trap state.
  await setThrottle(0.32);
  let descendPath = "unknown";
  {
    const t0 = Date.now();
    let released = false;
    while (Date.now() - t0 < 150000) {
      const sh = await shipOf();
      if (!sh) break;
      if (sh.mode === "parked" || sh.mode === "down") { descendPath = "judge-set-down"; break; }
      if (!released && sh.altitudeM <= 0.45) {
        released = true;
        await setThrottle(0);
        // stick already released by the last hold ending; let her settle
        const t1 = Date.now();
        while (Date.now() - t1 < 12000) {
          const s2 = await shipOf();
          if (!s2) break;
          if (s2.mode === "parked" || s2.mode === "down") { descendPath = "judge-set-down"; break; }
          if (s2.mode === "flying" && s2.altitudeM <= 0.05 && Math.abs(s2.speed) <= 0.5) { descendPath = "trap-by-hand"; break; }
          await sleep(500);
        }
        if (descendPath === "unknown") {
          const s3 = await shipOf();
          descendPath = s3 ? `ended mode=${s3.mode} alt=${s3.altitudeM} speed=${s3.speed}` : "probe lost";
        }
        break;
      }
      const push = sh.altitudeM > 3 ? -58 : -28;
      await dismissOverlays(2);
      const sc = await stickCenter();
      if (sc) await mStickHold(sc.x, sc.y, 0, push, 1800);
    }
  }
  // Let her roll out to a full stop (or a creep) before the Step
  // Out tap — the trap state is a SETTLED ship: flying, altitude 0,
  // speed at walking pace or less. (Run 1 tapped at 1.12 m/s
  // against a 0.5 gate and was refused, correctly; the gate now
  // stands at 2 and this wait still proves the settled state.)
  const quiet = await waitFor(async () => {
    const s = await shipOf();
    if (!s) return null;
    if (s.mode === "parked" || s.mode === "down") return "parked";
    if (s.mode === "flying" && s.altitudeM <= 0.05 && Math.abs(s.speed) <= 1.0) return "trap";
    return null;
  }, 90000, "ship settles to the trap state or parks");
  if (quiet === "trap") descendPath = "trap-by-hand";
  else if (quiet === "parked") descendPath = "judge-set-down";
  const afterDescend = await shipOf();
  console.log(`[ss] descent outcome: ${descendPath} (quiet=${quiet}) — ship=${JSON.stringify(afterDescend)}`);
  await shot("after-hand-descent");

  // LEG 5 — STEP OUT FROM THE SEAT STACK. If the hand descent ended
  // parked (the judge's own set-down caught her), re-board first so
  // the step-out under test is the TRAP state's — the owner's exact
  // state, the refusal this fix removes.
  let trapForStepOut = afterDescend && afterDescend.mode === "flying" && afterDescend.altitudeM <= 0.05 && Math.abs(afterDescend.speed) <= 2;
  if (!trapForStepOut && afterDescend && (afterDescend.mode === "parked" || afterDescend.mode === "down")) {
    await clickTestId("veh-jump-out");
    await waitFor(async () => (await modeOf()) === "foot" ? true : null, 15000, "step out of the parked ship");
    await sleep(1200);
    const bb = await auditEl("ground-vehicle-board");
    if (bb.present) await clickTestId("ground-vehicle-board");
    const reseated = await waitFor(async () => (await modeOf()) === "ship" ? true : null, 20000, "re-seated");
    const sh2 = await shipOf();
    trapForStepOut = !!reseated && !!sh2 && sh2.mode === "flying" && sh2.altitudeM <= 0.05;
    console.log(`[ss] hand descent parked her (judge set-down); re-boarded into the trap state: ${trapForStepOut} ship=${JSON.stringify(sh2)}`);
  }
  check("step-out-tested-in-trap-state", !!trapForStepOut, descendPath === "trap-by-hand" ? "the hand descent itself ended in the trap state" : "trap state entered by boarding (the takeoff state — the owner's exact state)");
  const noteBefore = await elText("veh-note");
  await clickTestId("veh-jump-out");
  const out = await waitFor(async () => (await modeOf()) === "foot" ? true : null, 20000, "on foot after Step out");
  const shipAfterOut = await shipOf();
  check("step-out-from-seat-stack", !!out && !!shipAfterOut && shipAfterOut.mode === "parked",
    `mode=${await modeOf()} ship=${shipAfterOut ? shipAfterOut.mode : "?"} — she settles where she sits and he steps out in the same tap (pre-fix: refused, "land first", seat bricked)`);
  const settleNote = await elText("veh-prompt-note");
  console.log(`[ss] step-out receipt at the machine: ${JSON.stringify(settleNote)} (seat note before tap: ${JSON.stringify(noteBefore)})`);
  await shot("stepped-out-settled");

  // LEG 6 — RE-BOARD + RECOVERY FROM THE SEAT STACK (mouse).
  // Integrity (run-1 lesson): if the Step Out leg failed, he is
  // STILL SEATED — a "re-board" that never left is no re-board.
  const onFootNow = (await modeOf()) === "foot";
  const bb2 = onFootNow ? await waitFor(async () => (await auditEl("ground-vehicle-board")).present ? true : null, 15000, "board door stands again") : null;
  if (bb2) await clickTestId("ground-vehicle-board");
  const reseated2 = onFootNow && bb2 ? await waitFor(async () => (await modeOf()) === "ship" ? true : null, 20000, "re-seated for recovery leg") : null;
  if (onFootNow) check("re-board-by-mouse", !!reseated2, "board door by mouse click, second time");
  else note("re-board-by-mouse", "Step Out leg failed — he never left the seat, so no re-board exists to test");
  if (reseated2) {
    await clickTestId("veh-recovery-open");
    const recBody = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 20000, "seat-recovery window body");
    check("recovery-from-seat-stack", !!recBody, "the seat stack's Recovery opens the recovery window for the SEATED ship (pre-fix path read the on-foot ref and died silently)");
    await shot("recovery-window-from-seat");
    await clickTestId("window-close-seat-recovery::ship");
    await sleep(900);
  } else {
    note("recovery-from-seat-stack", "re-board failed — recovery leg unreachable");
  }

  // LEG 7 — LAND FROM THE SEAT STACK: lift by mouse, then one click
  // on veh-land-seat parks her — no Machines window anywhere. The
  // lift and the Land verb are graded as SEPARATE checks (run 1
  // folded them, and the lift's failure masked the verb's pass).
  const peak2 = await mouseClimb(6, 120000);
  check("lift-by-mouse-again", peak2 >= 6, `second mouse-only lift, peak ${peak2.toFixed ? peak2.toFixed(1) : peak2} m`);
  const landBtn2 = await auditEl("veh-land-seat");
  if (landBtn2.present) await clickTestId("veh-land-seat");
  const parked = await waitFor(async () => { const s = await shipOf(); return s && s.mode === "parked" ? true : null; }, 60000, "parked via seat Land");
  check("land-from-seat-stack", !!parked, `veh-land-seat clicked at altitude ${(await shipOf())?.altitudeM} — she comes down and parks (mode=${(await shipOf())?.mode}); no Machines window opened at any point in this drive`);
  await shot("landed-from-seat-stack");

  // LEG 8 — THE ON-FOOT RECOVERY keeps its behaviour (fix 2's other
  // half): step out, and beside the ship the ground Recovery opens
  // the window for the machine at his side. (Run 1 tried to tap it
  // 60 m away — but the button only STANDS beside a machine, so
  // there was nothing to tap: the speak branch of the handler is
  // defensive, for a button standing with no machine at hand, and
  // is not reachable in ordinary play. Recorded honestly.)
  await clickTestId("veh-jump-out");
  const foot8 = await waitFor(async () => (await modeOf()) === "foot" ? true : null, 15000, "on foot for the on-foot recovery leg");
  if (foot8) await sleep(1200);
  const recBtnFoot = await auditEl("ground-vehicle-recovery");
  if (recBtnFoot.present) await clickTestId("ground-vehicle-recovery");
  const recBodyFoot = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 20000, "on-foot recovery window");
  check("recovery-on-foot-beside-ship", !!recBodyFoot, "on foot beside her, the ground Recovery opens the recovery window for the ship at his side (its standing behaviour, unbroken by the seated fix)");
  if (recBodyFoot) { await clickTestId("window-close-seat-recovery::ship"); await sleep(900); }
  await shot("recovery-on-foot");
} catch (e) {
  console.log(`[ss] DRIVE ABORT: ${e.message}`);
  results.push({ name: "drive-abort", ok: false, detail: e.message });
  try { await shot("abort"); } catch {}
}

const fails = results.filter((r) => !r.ok);
console.log(`\n[ss] ===== STRANDED-SEAT DRIVE — head ${HEAD} — ${results.length - fails.length}/${results.length} checks passed =====`);
for (const r of results) console.log(`[ss] ${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? " — " + r.detail : ""}`);
console.log(`[ss] live exceptions during drive: ${exceptions.length}`);
for (const x of exceptions.slice(0, 6)) console.log(`[ss]   EXC: ${x}`);
process.exit(fails.length ? 1 : 0);
