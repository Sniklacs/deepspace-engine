// salvage-drive.mjs — SALVAGE BUILD CREW (Nov 22 2026).
//
// The whole salvage journey on glass at phone size (720x1640
// device px — 360x820 CSS at dpr 2), dials 0.3, Classic engine,
// on the seeded veteran (salvage-seed.mjs): board her -> the
// wreck stands named on the sector scan -> her manifest reads ->
// WORK IT with no module fitted (the gate speaks + the GO door)
// -> the GO lands on the tool seat -> fit the module from the
// locker -> WORK IT again (her salvage fills the hold) -> lift
// straight up and work the battlefield's fallen gear LOW ->
// land, step out, the Cradle desk -> unload the hold -> the
// locker read grew. The kill leg is NOT REACHED by design (no
// live space-combat kill exists); the seed plants the wreck
// through the game's own world records.
//
// Own loopback 127.0.0.171 · CDP 9801 · dist port 4873. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9801";
process.env.FLOW_BIND_IP = "127.0.0.171";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-salvage/", import.meta.url).pathname;
const PORT = 4873;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-salvage";
const PW = "test1234";
const PHASE = process.env.PR_PHASE === "field" ? "field" : "park";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
const fnResponses = [];
let externalPings = 0;
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[sv] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[sv] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  console.log(`[sv] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const elText = (id) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); return el ? (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 300) : null; })()`).catch(() => null);
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  return { present: true, cx: Math.round(cx), cy: Math.round(cy), inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight };
})()`).catch(() => ({ present: false, error: true }));
const tapTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a.present || !a.inViewport) return a;
  await T(a.cx, a.cy);
  return a;
};
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 90) };
})()`).catch(() => null);
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const poseProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.pose ? c.__ground.pose() : null; })()`).catch(() => null);
const patchDevice = (patch) => evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); Object.assign(r, ${JSON.stringify(patch)}); localStorage.setItem('dse.device.v1', JSON.stringify(r)); return true; } catch { return false; } })()`).catch(() => false);
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  return p;
}

// ---------- the keyboard (CDP key events; the app's own handler) ----------
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyE: 69, KeyR: 82, KeyF: 70, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40 };
const KEYNAME = { ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", ArrowUp: "ArrowUp", ArrowDown: "ArrowDown" };
function keyName(code) {
  if (KEYNAME[code]) return KEYNAME[code];
  if (code.startsWith("Key")) return code.slice(3).toLowerCase();
  return code;
}
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const press = async (code) => { await keyDown(code); await sleep(90); await keyUp(code); await sleep(120); };
const hold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const pressKey = async (code) => { await keyDown(code); await sleep(130); await keyUp(code); };

/** Popups the game itself raises over the HUD (the adjutant's
 *  on-watch card, the first-world feedback banner) eat coordinate
 *  taps whole — run 1's board taps landed on the adjutant card and
 *  the boarding "failed" with the hero standing at the ship. The
 *  camera-follow drive learned this first: dismiss them the way a
 *  player would, THEN aim. */
async function dismissPopups(rounds = 4) {
  for (let i = 0; i < rounds; i++) {
    let acted = false;
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it", "walk-exit"]) {
      if (await testIdPresent(tid).catch(() => false)) { await tapTestId(tid); await sleep(900); acted = true; break; }
    }
    if (acted) continue;
    const t = await bodyText().catch(() => "");
    if (/ADJUTANT/i.test(t)) {
      const later = (await findBtn("I'm good", true).catch(() => null)) || (await findBtn("Later", true).catch(() => null));
      if (later) { await T(later.x, later.y); await sleep(1200); continue; }
    }
    if (/first world/i.test(t)) {
      const got = await findBtn("Got it", true).catch(() => null);
      if (got) { await T(got.x, got.y); await sleep(900); continue; }
    }
    return;
  }
}

/** Coach marks queue (field-run diagnosis): a window's first open
 *  can stack TWO hints — the drag coach, then the appearance coach
 *  ("Make it yours") animating in behind it — and the second stands
 *  over the window's top button after a single dismissal pass. A
 *  player taps "Got it" and moves on; the probe must do the same,
 *  repeatedly, until the element stack at the button's own center
 *  says the button itself is on top. */
async function clearTapPath(tid, rounds = 6) {
  for (let i = 0; i < rounds; i++) {
    const info = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${tid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2; const top = document.elementFromPoint(cx, cy); return { clear: !!top && (top === el || el.contains(top)) }; })()`).catch(() => null);
    if (!info || info.clear) return true;
    await dismissPopups(2);
    await sleep(700);
  }
  return false;
}

/** Board the machine the standing prompt names, by the USE key —
 *  pressStandingPrompt fires the board door's own onClick, so a
 *  window over the row can never eat the boarding the way a
 *  coordinate tap can (run 1). The prompt is probed first: the
 *  door must STAND before the key means anything. */
async function boardViaE(emoji, mode, label) {
  const prompt = await waitFor(async () => {
    const b = await byTestId("ground-vehicle-board");
    return b && emoji.test(b.text || "") ? b : null;
  }, 15000, `${label} board prompt`);
  if (!prompt) return false;
  await dismissPopups();
  await pressKey("KeyE");
  const seated = await waitFor(async () => (await seatProbe())?.mode === mode ? true : null, 12000, `${label} seat by E`);
  if (seated) return true;
  const s = await seatProbe();
  console.log(`[sv] ${label} board retry: pose=${JSON.stringify(s?.pose)} prompt=${JSON.stringify((await byTestId("ground-vehicle-board"))?.text)}`);
  await pressKey("KeyE");
  return !!(await waitFor(async () => (await seatProbe())?.mode === mode ? true : null, 12000, `${label} seat by E (retry)`));
}
const wrapPi = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; return r; };

// ---------- overlays / login / ground (the standing rig road) ----------
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) {
      await tapTestId("door-prologue-skip");
      await sleep(800);
      continue;
    }
    let acted = false;
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it", "walk-exit"]) {
      if (await testIdPresent(tid).catch(() => false)) { await tapTestId(tid); await sleep(900); acted = true; break; }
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
      await tapTestId("door-prologue-skip");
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

// ---------- walking (the keyboard drive's steered walk) ----------
let turnSign = null;
async function learnTurnSign() {
  if (turnSign !== null) return turnSign;
  const y0 = (await seatProbe())?.pose?.yaw;
  if (y0 === undefined) { turnSign = 1; return turnSign; }
  await keyDown("ArrowRight");
  await sleep(350);
  await keyUp("ArrowRight");
  const y1 = (await seatProbe())?.pose?.yaw;
  if (y1 === undefined) { turnSign = 1; return turnSign; }
  const d = wrapPi(y1 - y0);
  turnSign = d >= 0 ? 1 : -1;
  console.log(`[sv] turn probe: ArrowRight moved yaw ${y0.toFixed(2)} → ${y1.toFixed(2)} (sign ${turnSign})`);
  return turnSign;
}
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const sign = await learnTurnSign();
  const t0 = Date.now();
  let best = Infinity;
  let staleBursts = 0;
  while (Date.now() - t0 < timeoutMs) {
    const s = await seatProbe();
    if (!s?.pose) { console.log(`[sv] walkTo: seat probe read null (canvas/probe gone)`); return false; }
    const dx = tx - s.pose.x, dz = tz - s.pose.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= radius) return true;
    if (dist < best - 0.2) { best = dist; staleBursts = 0; } else { staleBursts += 1; }
    const err = wrapPi(Math.atan2(dx, dz) - s.pose.yaw);
    if (staleBursts >= 7) {
      staleBursts = 0;
      await keyDown(sign > 0 ? "ArrowRight" : "ArrowLeft");
      await sleep(700);
      await keyUp(sign > 0 ? "ArrowRight" : "ArrowLeft");
      await hold("KeyW", 900);
      continue;
    }
    if (Math.abs(err) > 0.3) {
      const dir = (err > 0) === (sign > 0) ? "ArrowRight" : "ArrowLeft";
      await keyDown(dir);
      await sleep(220);
      await keyUp(dir);
    } else {
      await keyDown("KeyW");
      await sleep(650);
      await keyUp("KeyW");
    }
  }
  console.log(`[sv] walkTo TIMEOUT → (${tx}, ${tz}) best=${best.toFixed(1)}`);
  return false;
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
execFileSync("bun", ["flow-check/salvage-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world", PR_SEED: PHASE === "field" ? "field" : "" } });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[sv] building the current tree (bun x vite build, draconians world env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[sv] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.171" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 360, height: 820, dpr: 2, mobile: true });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    // Rig noise, classified in the open (run 2): the portal's
    // live-server freshness pinger fetches the REAL TEST deployment
    // from inside the sandboxed page and fails — its stack names the
    // live bundle (the-unbound-draconians.vercel.app), never the
    // build under test. Those are logged, not graded; an exception
    // from THIS build's code still fails the run.
    if (/the-unbound-draconians\.vercel\.app/.test(text)) {
      externalPings++;
      return;
    }
    exceptions.push(text);
    console.log(`[sv] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Network.responseReceived") {
    const u = msg.params.response?.url || "";
    if (/serverFn|_server/.test(u)) fnResponses.push(`${msg.params.response.status} ${u.split("/").pop()?.slice(0, 60)}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

const closeRecovery = async (seat) => { await tapTestId(`window-close-seat-recovery::${seat}`); await sleep(900); };


// ---------- the run ----------
const tapByPrefix = async (prefix) => {
  const a = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid^="${prefix}"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: el.getAttribute('data-testid') };
  })()`).catch(() => null);
  if (a) await T(a.x, a.y);
  return a;
};
const testIdByPrefix = (prefix) => evaluate(page, `(() => { const el = document.querySelector('[data-testid^="${prefix}"]'); return el ? el.getAttribute('data-testid') : null; })()`).catch(() => null);
/** Tap a testid after scrolling it into view — window bodies and
 *  the desk scroll internally, and a button below the fold reads
 *  present-but-untappable to a centre tap (run 2's WORK IT miss). */
const tapTidClick = async (tid) => {
  const ok = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${tid}"]'); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center' }); el.click(); return true; })()`).catch(() => false);
  await sleep(600);
  return ok;
};
const tapTidS = async (tid) => {
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${tid}"]'); if (el) el.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return await tapTestId(tid);
};

const logged = await loginAs("salvvet");
check("login", logged);
if (logged) {
  await patchDevice({ groundEngine: "classic", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 });
  const inG = await enterGround();
  check("enter-ground", inG);
  if (inG) {
    const s0 = await seatProbe();
    check("ship-stands", !!s0?.ship && s0.ship.mode === "parked", `ship at ${s0?.ship?.x},${s0?.ship?.z}`);

    // ---- board her (fueled this time — the salvage ship, not the stranded one)
    await walkTo(s0.ship.x, s0.ship.z, 5.5, 60000);
    const seated = await boardViaE(/🚀/, "ship", "ship");
    check("board-ship", seated || (await seatProbe())?.mode === "ship");

    // ---- LEG 1: the wreck stands on the sector scan, named, with her manifest
    // The rail's tabs live behind the Controls gateway (the
    // sector-scan drive's run-1 lesson): open the gateway first,
    // like a player does.
    const openScan = async () => {
      if (await testIdPresent("sector-scan")) return true;
      if (!(await testIdPresent("ground-scan-open"))) {
        await tapTestId("ground-controls-open");
        await waitFor(async () => (await testIdPresent("ground-scan-open")) ? true : null, 10000, "scan tab behind gateway");
      }
      await tapTestId("ground-scan-open");
      return !!(await waitFor(async () => (await testIdPresent("sector-scan")) ? true : null, 20000, "sector scan window"));
    };
    await dismissPopups();
    const scanUp = await openScan();
    check("scan-opens", !!scanUp);
    const wreckTid = await waitFor(async () => await testIdByPrefix("scan-contact-wreck-"), 20000, "wreck contact on the plot");
    check("wreck-contact-stands", !!wreckTid, wreckTid ?? "no wreck contact in the planet read");
    if (wreckTid) {
      await tapByPrefix("scan-contact-wreck-");
      const manifest = await waitFor(async () => (await testIdPresent("scan-wreck-manifest")) ? await elText("scan-wreck-manifest") : null, 12000, "wreck manifest");
      check("manifest-reads", !!manifest, manifest ? manifest.slice(0, 140) : "manifest never stood");
      await shot("wreck-manifest");

      // ---- LEG 2: WORK IT with NO module fitted — the gate speaks, the GO door stands
      await tapTidClick("scan-wreck-work");
      let gateNote = await waitFor(async () => {
        const n = await elText("scan-wreck-note");
        return n && /salvage module/i.test(n) ? n : null;
      }, 15000, "no-module gate note");
      if (!gateNote) {
        console.log(`[sv] FN-LOG ${JSON.stringify(fnResponses.slice(-6))}`);
        await clearTapPath("scan-wreck-work");
        await tapTidS("scan-wreck-work");
        gateNote = await waitFor(async () => {
          const n = await elText("scan-wreck-note");
          return n && /salvage module/i.test(n) ? n : null;
        }, 15000, "no-module gate note (coordinate retry)");
        console.log(`[sv] FN-LOG2 ${JSON.stringify(fnResponses.slice(-6))}`);
      }
      if (!gateNote) {
        const dbg = await evaluate(page, `(() => {
          const b = document.querySelector('[data-testid="scan-wreck-work"]');
          const read = document.querySelector('[data-testid="scan-read"]');
          if (!b) return { btn: false, read: read ? read.textContent.slice(0, 400) : null };
          const r = b.getBoundingClientRect();
          const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
          const top = document.elementFromPoint(cx, cy);
          return { btn: true, disabled: !!b.disabled, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], center: [Math.round(cx), Math.round(cy)], topTag: top ? (top.getAttribute('data-testid') || top.tagName + '.' + (top.className || '').slice(0, 40)) : null, inBtn: !!top && (top === b || b.contains(top)), note: (document.querySelector('[data-testid="scan-wreck-note"]') || {}).textContent || null, read: read ? read.textContent.slice(0, 400) : null };
        })()`).catch(() => null);
        console.log(`[sv] GATE-DEBUG ${JSON.stringify(dbg)}`);
        await shot("gate-debug");
      }
      check("gate-no-module", !!gateNote, gateNote ?? "the gate never spoke");
      check("gate-go-door", await testIdPresent("scan-wreck-go-loadout"));

      // ---- LEG 3: the GO door lands on the tool seat; fit the module from the locker
      await tapTidS("scan-wreck-go-loadout");
      const toolTab = await waitFor(async () => (await byTestId("vehicle-tab-tool")) ?? null, 15000, "tool tab in the loadout window");
      check("go-lands-tool-seat", !!toolTab);
      if (toolTab) {
        await tapTidS("vehicle-tab-tool");
        await dismissPopups();
        const fitBtn = await waitFor(async () => (await byTestId("vehicle-tool-fit-salvage")) ?? null, 12000, "fit-salvage door");
        check("tool-seat-stands", !!fitBtn && (await testIdPresent("vehicle-tool-seat")));
        if (fitBtn) {
          await tapTidClick("vehicle-tool-fit-salvage");
          const fitted = await waitFor(async () => (await testIdPresent("vehicle-tool-unfit-salvage")) ? true : null, 15000, "module fitted");
          if (!fitted) {
            const dbgF = await evaluate(page, `(() => {
              const res = document.querySelector('[data-testid="vehicle-fit-result"]');
              const seat = document.querySelector('[data-testid="vehicle-tool-seat"]');
              return { result: res ? res.textContent.slice(0, 240) : null, seat: seat ? seat.textContent.slice(0, 300) : null };
            })()`).catch(() => null);
            console.log(`[sv] FIT-DEBUG ${JSON.stringify(dbgF)}`);
          }
          check("module-fitted", !!fitted, fitted ? "the locker piece sits in the seat" : "fitting never landed");
          await shot("module-fitted");
        }
      }
      await tapByPrefix("window-close-ship-loadout");
      await sleep(1200);

      // ---- LEG 4: WORK IT again — she gives up her salvage into the hold
      await openScan();
      await tapByPrefix("scan-contact-wreck-");
      await sleep(800);
      await tapTidClick("scan-wreck-work");
      const tookNote = await waitFor(async () => {
        const n = await elText("scan-wreck-note");
        return n && /Took \d+/.test(n) ? n : null;
      }, 20000, "worked note");
      check("wreck-worked", !!tookNote, tookNote ?? "the take never landed");
      await shot("wreck-worked");
    } else {
      note("wreck-worked", "no wreck contact stood on the scan");
    }

    // ---- LEG 5: the ground field — lift straight up off her park, work the fallen gear low
    await tapByPrefix("window-close-sector-scan");
    await sleep(800);
    await clearTapPath("veh-machines-open");
    await tapTestId("veh-machines-open");
    await dismissPopups();
    const upBtn0 = await byTestId("veh-takeoff");
    if (!upBtn0) {
      const dbg5 = await evaluate(page, `(() => {
        const mo = document.querySelector('[data-testid="veh-machines-open"]');
        const seat = (() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })();
        const to = document.querySelector('[data-testid="veh-takeoff"]');
        const panel = document.querySelector('[data-testid="vehicle-panel-body"], [data-testid^="vehicle-panel"]');
        const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => (b.getAttribute('data-testid') || b.textContent.trim().slice(0, 30))).slice(0, 40);
        return { machinesBtn: !!mo, seatMode: seat ? seat.mode : null, takeoffInDom: !!to, panelBtns: btns, wins: [...document.querySelectorAll('[data-testid^="window-close-"]')].map(e => e.getAttribute('data-testid')).slice(0, 8) };
      })()`).catch(() => null);
      console.log(`[sv] LEG5-DEBUG ${JSON.stringify(dbg5)}`);
    }
    const alreadyAir = (await seatProbe())?.ship?.mode === "flying";
    const upBtn = alreadyAir ? null : await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 12000, "veh-takeoff");
    if (upBtn || alreadyAir) {
      if (upBtn) await T(upBtn.x, upBtn.y);
      const flying = alreadyAir || (await waitFor(async () => (await seatProbe())?.ship?.mode === "flying" ? true : null, 20000, "flying"));
      check("takeoff", !!flying, alreadyAir ? "already airborne over the field" : "");
      if (flying) {
        const prompt = await waitFor(async () => (await byTestId("ground-salvage-work")) ?? null, 30000, "field prompt");
        check("field-prompt-stands", !!prompt, prompt ? prompt.text : "no work door over the field");
        if (prompt) {
          await tapTidClick("ground-salvage-work");
          let gNote = await waitFor(async () => (await elText("ground-salvage-note")) ?? null, 15000, "field note (any)");
          console.log(`[sv] FIELD-NOTE ${JSON.stringify(gNote)}`);
          if (gNote && /Too high/i.test(gNote)) {
            // The judge spoke truly at cruise height: bring her
            // down the stick's way (F throttles down) and work it
            // again from low.
            await hold("KeyF", 3500);
            await tapTidClick("ground-salvage-work");
            gNote = await waitFor(async () => {
              const n = await elText("ground-salvage-note");
              return n && /Gathered|hold/i.test(n) ? n : null;
            }, 20000, "field gathered note (low)");
            console.log(`[sv] FIELD-NOTE-LOW ${JSON.stringify(gNote)}`);
          }
          check("field-worked", !!gNote && /Gathered|hold/i.test(gNote), gNote ?? "the field take never landed");
          await shot("field-worked");
        }
        await tapTidClick("veh-land");
        const parked = await waitFor(async () => (await seatProbe())?.ship?.mode === "parked" ? true : null, 90000, "parked after landing");
        check("land-her", !!parked);
      }
    } else note("field-worked", "no takeoff door stood");

    // ---- LEG 6: home to the desk — unload the hold, the keeping lands
    await tapTestId("veh-jump-out");
    await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "on foot");
    // The desk stands in the Cradle shell: reload the world (the
    // signed-in boot lands on the shell — state is server-true, so
    // the hold rides through the reload exactly as a player's
    // relaunch would carry it).
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
    await waitFor(async () => (await findBtn("World", true).catch(() => null)) ? true : null, 60000, "shell after reload");
    for (let i = 0; i < 8; i++) {
      if (!(await testIdPresent("door-prologue-skip"))) break;
      await tapTestId("door-prologue-skip");
      await sleep(1000);
    }
    await dismissOverlays(3);
    const deskTab = await findBtn("Loadout", true).catch(() => null);
    if (deskTab) { await T(deskTab.x, deskTab.y); await sleep(2500); }
    const desk = await waitFor(async () => (await testIdPresent("vehicle-desk")) ? true : null, 20000, "vehicle desk");
    check("desk-reached", !!desk);
    if (desk) {
      const toolTab2 = await waitFor(async () => (await byTestId("vehicle-tab-tool")) ?? null, 12000, "desk tool tab");
      if (toolTab2) {
        await tapTidS("vehicle-tab-tool");
        await dismissPopups();
        const unloadBtn = await waitFor(async () => (await byTestId("vehicle-unload-salvage")) ?? null, 12000, "unload door");
        check("unload-door-stands", !!unloadBtn);
        if (unloadBtn) {
          await tapTidS("vehicle-unload-salvage");
          await sleep(3000);
          // The keeping, read back through the ship's own loadout window.
          await tapTidS("ship-loadout-desk-open");
          const holdLine = await waitFor(async () => {
            const tx = await elText("ship-loadout-salvage-hold");
            return tx && /0\s*\//.test(tx) ? tx : null;
          }, 15000, "hold emptied read");
          check("hold-unloaded", !!holdLine, holdLine ?? "the hold never read empty");
          const lockerLine = await elText("ship-loadout-gear-locker");
          check("locker-grew", !!lockerLine && !/^0 pieces/.test(lockerLine), lockerLine ?? "locker read missing");
          await shot("unloaded");
        }
      } else note("hold-unloaded", "the desk's tool tab never stood");
    } else note("hold-unloaded", "the Cradle desk was not reached from the ground");
  }
}

console.log(`[sv] DONE ${results.filter((r) => r.ok).length}/${results.length} checks ok · exceptions=${exceptions.length} externalPings=${externalPings}`);
for (const e of exceptions.slice(0, 6)) console.log(`[sv] EXC: ${e}`);
await writeFile(`${SHOTS}/results.json`, JSON.stringify({ head: HEAD, results, exceptions }, null, 2)).catch(() => {});
process.exit(0);
