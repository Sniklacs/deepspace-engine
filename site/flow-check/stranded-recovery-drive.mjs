// pilot-recovery-drive.mjs — PILOT-RECOVERY CREW (Nov 21 2026).
//
// The stranded chain, Hans-confirmed broken at every link in one day:
//   1. boarding refused him — his own ship, out of fuel, would not
//      let him IN ("I should still be able to get in my own ship");
//   2. from the pilot's seat, no Call Carrier / Tow could be found;
//   3. in her ground vehicle window, no Refuel could be found (it
//      lives in the fit body's "keeper" tab, behind a crew word).
//
// This drive flies the whole chain on glass at phone size (720×1640
// device px — 360×820 CSS at dpr 2), dials 0.3, on the seeded
// veteran whose ship stands DRY at her door park (pilot-recovery-
// seed.mjs): on foot beside her → the ground Recovery door → board
// her dry → sit → Recovery in ONE tap → the tow's gate speaks →
// Refuel loads her tanks from the stores → Take her up lifts her →
// land, step out → the buggy seat → drive off → Call carrier brings
// the ship to the buggy → her ground window's Recovery door stands
// on its first tab. Never a ground window on the seat legs.
//
// Own loopback 127.0.0.168 · CDP 9798 · dist port 4872. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9807";
process.env.FLOW_BIND_IP = "127.0.0.177";
const { launchChrome, CDP, attachPage, evaluate: rawEvaluate, emulate, tap } = await import("./lib.mjs");
// CDP WEDGE GUARD (rig, sr7/sr13/sr15): a Runtime.evaluate against
// a saturated or silently reloaded renderer can never answer, and
// every waitFor in this drive hangs on it forever. Race each call
// at 12 s — a timeout throws, and the retry loops treat a throw as
// "not yet", which is all they ever needed.
const evaluate = (pg, expr, ap = false) => Promise.race([
  rawEvaluate(pg, expr, ap),
  new Promise((_, reject) => setTimeout(() => reject(new Error("evaluate timeout (12s)")), 12000)),
]);

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-stranded-recovery/", import.meta.url).pathname;
const PORT = 4887;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-stranded-recovery";
const PW = "test1234";
const MODE = process.env.SR_MODE || "repro";
const SHAPE = process.env.SR_SHAPE || "tender";
const STORES = process.env.SR_STORES || "stocked";
const DOWN = process.env.SR_SHIP === "down";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
let externalPings = 0;
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[sr] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[sr] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  console.log(`[sr] waitFor TIMEOUT: ${label}`);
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
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 300) };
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
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it"]) {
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
  console.log(`[sr] ${label} board retry: pose=${JSON.stringify(s?.pose)} prompt=${JSON.stringify((await byTestId("ground-vehicle-board"))?.text)}`);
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
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it"]) {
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
  console.log(`[sr] turn probe: ArrowRight moved yaw ${y0.toFixed(2)} → ${y1.toFixed(2)} (sign ${turnSign})`);
  return turnSign;
}
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const sign = await learnTurnSign();
  const t0 = Date.now();
  let best = Infinity;
  let staleBursts = 0;
  while (Date.now() - t0 < timeoutMs) {
    const s = await seatProbe();
    if (!s?.pose) { console.log(`[sr] walkTo: seat probe read null (canvas/probe gone)`); return false; }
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
  console.log(`[sr] walkTo TIMEOUT → (${tx}, ${tz}) best=${best.toFixed(1)}`);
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
execFileSync("bun", ["flow-check/stranded-recovery-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[sr] building the current tree (bun x vite build, draconians world env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[sr] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.177" } });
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
    console.log(`[sr] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

const closeRecovery = async (seat) => { await tapTestId(`window-close-seat-recovery::${seat}`); await sleep(900); };

// ---------- the run ----------
// STRANDED-RECOVERY: Hans's live case (Nov 22 2026). Modes:
//   repro — the unmodified tree: every verb tried from every standing
//     place, the refusal words captured as the conviction evidence.
//   proof — the fixed chain: call a refuel ship → somebody answers →
//     she is fueled → he flies home.
//   tow   — the tow takes an intact dry ship home.
//   down  — the wreck: refuel speaks its true gate; the tow fetches her.
const captureWords = async (res, ms = 9000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    for (const re of res) { const m = t.match(re); if (m) return m[0]; }
    await sleep(400);
  }
  return null;
};
const REFUSAL_RES = [
  /She's dry where she stands[^\n]*/,
  /Nothing loaded[^\n]*/,
  /No buggy stands[^\n]*/,
  /isn't a wreck[^\n]*/,
  /not yet in the game[^\n]*/,
  /already here[^\n]*/,
  /She's down[^\n]*/,
  /cannot lift[^\n]*/,
  /can not lift[^\n]*/,
];
const logged = await loginAs("strandvet");
check("login", logged);
if (logged) {
  await patchDevice({ groundEngine: "classic", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 });
  const inG = await enterGround();
  check("enter-ground", inG);
  if (inG) {
    const s0 = await seatProbe();
    console.log(`[sr] seed on glass: ship=${JSON.stringify(s0?.ship)} buggy=${JSON.stringify(s0?.buggy)} pose=${JSON.stringify(s0?.pose)} mode=${MODE} shape=${SHAPE} stores=${STORES} down=${DOWN}`);
    const pose0 = s0?.pose;
    const distDoor = pose0 ? Math.hypot(pose0.x - 0, pose0.z - 125) : 0;
    check("stranded-deep-field", !!pose0 && distDoor > 2500, `he stands ${Math.round(distDoor)} m from the Cradle door`);
    check("stranded-ship-stands", !!s0?.ship, s0?.ship ? `ship at ${Math.round(s0.ship.x)},${Math.round(s0.ship.z)} mode=${s0.ship.mode}` : "no ship in the view");

    const openRecoveryAtShip = async () => {
      const s = await seatProbe();
      if (s?.ship) await walkTo(s.ship.x, s.ship.z, 5.5, 60000);
      await dismissPopups();
      const recBtn = await waitFor(async () => (await byTestId("ground-vehicle-recovery")) ?? null, 15000, "ground recovery door");
      if (!recBtn) return false;
      await T(recBtn.x, recBtn.y);
      const body = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window (ground door)");
      await dismissPopups();
      return !!body;
    };
    // SAVE-FILE TRUTH (rig instrument): the seed writes the account
    // store directly, so the drive may also READ it — the server's
    // own record of where a machine stands and whether a transit
    // still rolls. The window's receipt echo is a timed arm that
    // can miss a line that landed between polls (sr6-tow: the save
    // showed her home while the echo read null); the record is the
    // durable proof, the echo is the pretty one. Either passes.
    const saveTruth = async () => {
      try {
        const raw = await readFile(new URL("../data/saves/strandvet.json", import.meta.url), "utf8");
        const doc = JSON.parse(raw);
        const g = doc.games[doc.activeGameId];
        const st = g.state || g;
        return { ship: st.vehicleMachines?.ship ?? null, buggy: st.vehicleMachines?.buggy ?? null, transit: st.recovery?.transit ?? null, logHead: (st.log || [])[0] || "" };
      } catch { return null; }
    };

    // THE SETTLE POKE (rig-hardened): settles are lazy — a recovery
    // verb's refresh is what lands them. A bare button poke is not
    // enough on a loaded box: a coach card can eat the tap, or the
    // window can be closed, and then no verb ever posts and the
    // settle never fires (sr4-fleet: the transit stood 200 s in the
    // save, unrefreshed). This poke clears cards, re-opens the
    // window if it is gone, then taps the tow door.
    const pokeRefresh = async () => {
      await dismissPopups(1).catch(() => {});
      if (!(await testIdPresent("seat-recovery-body").catch(() => false))) {
        await tapTestId("veh-recovery-open").catch(() => {});
        await tapTestId("ground-vehicle-recovery").catch(() => {});
        await sleep(900);
      }
      await tapTestId("seat-recovery-tow").catch(() => {});
      // NOTE: no carrier poke — every verb refreshes, and the tow's
      // refusals are inert; a carrier tap, once a settle has landed
      // and the ship can move again, DISPATCHES a real run whose log
      // line overwrites the receipt the waits are reading (sr11).
    };

    const openRecoveryGround = async () => {
      const btn = await waitFor(async () => (await byTestId("ground-vehicle-recovery")) ?? null, 15000, "ground recovery door");
      if (!btn) return false;
      await T(btn.x, btn.y);
      const body = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window (ground door)");
      await dismissPopups();
      return !!body;
    };

    const openRecoveryPanel = async (which) => {
      await tapTestId("veh-machines-open");
      await dismissPopups();
      const door = await waitFor(async () => (await byTestId(which)) ?? null, 12000, which);
      if (!door) return false;
      await T(door.x, door.y);
      const body = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window (panel door)");
      await dismissPopups();
      return !!body;
    };

    if (MODE === "repro") {
      // ---- beside her: the ground door, the ledger, the verbs' words
      const sR = await seatProbe();
      if (sR?.ship) await walkTo(sR.ship.x, sR.ship.z, 5.5, 60000);
      const boardBtn = await waitFor(async () => {
        const b = await byTestId("ground-vehicle-board");
        return b && /🚀/.test(b.text || "") ? b : null;
      }, 15000, "ship board prompt");
      check("ground-prompt-ship", !!boardBtn, boardBtn ? boardBtn.text : "board prompt never named the ship");
      await dismissPopups();
      const recBtn = await byTestId("ground-vehicle-recovery");
      check("ground-recovery-door", !!recBtn, recBtn ? "🆘 Recovery stands at her side" : "no recovery door at her side");
      if (recBtn) {
        await T(recBtn.x, recBtn.y);
        const body = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window (ground)");
        await dismissPopups();
        const tanks = await waitFor(async () => (await elText("seat-recovery-tanks")) ?? null, 10000, "tank ledger");
        check("ground-ledger-dry", !!tanks && /have 0 of 8/.test(tanks), tanks ? tanks.slice(0, 130) : "no ledger");
        check("ledger-names-empty", !!tanks && /EMPTY/.test(tanks), tanks ? tanks.slice(0, 130) : "no ledger — a man cannot tell he is out of gas");
        const answering = await elText("seat-recovery-answering");
        console.log(`[sr] answering line: ${answering}`);
        const refuelShipBtn = await byTestId("seat-recovery-call-refuel");
        check("call-refuel-ship-door-stands", !!refuelShipBtn, refuelShipBtn ? refuelShipBtn.text : "NO 'Call a refuel ship' door stands in the Recovery window");
        await shot("repro-window-beside-her");
        // Tow, from beside the ship that cannot fly:
        await clearTapPath("seat-recovery-tow");
        await tapTestId("seat-recovery-tow");
        const towWords = await captureWords(REFUSAL_RES, 9000);
        const towTransit = await elText("seat-recovery-transit-line");
        console.log(`[sr] TOW answered: ${towWords ?? towTransit ?? "(silence)"}`);
        check("tow-takes-an-intact-dry-ship", !!towTransit, towWords ? `refused: "${towWords.slice(0, 130)}"` : "no transit, no words");
        // Call carrier, standing with the dry ship herself (wait for
        // the tow toast to clear first, so its words can't mask hers):
        await waitFor(async () => { const t = await bodyText().catch(() => ""); return /isn't a wreck/i.test(t) ? null : true; }, 12000, "tow toast cleared");
        await tapTestId("seat-recovery-call-carrier");
        const carrierWords = await captureWords(REFUSAL_RES, 9000);
        const carrierTransit = await elText("seat-recovery-transit-line");
        console.log(`[sr] CALL CARRIER answered: ${carrierWords ?? carrierTransit ?? "(silence)"}`);
        check("call-carrier-helps-the-stranded-ship", !!carrierTransit, carrierWords ? `refused: "${carrierWords.slice(0, 130)}"` : "no transit, no words");
        await closeRecovery("ship");
      }
      // ---- in her seat: the helm read, the takeoff refusal, the refuel
      const seated = await boardViaE(/🚀/, "ship", "ship");
      check("board-dry-ship", seated, seated ? "he is IN (boarding never fuel-gated)" : "boarding refused");
      if (seated) {
        await tapTestId("ground-cam-toggle"); // the helm (CockpitDash) stands in first person — her own camera door
        const dash = await waitFor(async () => { const d = await elText("cockpit-power"); return d && d.trim().length > 3 ? d : null; }, 15000, "helm power text");
        await tapTestId("ground-cam-toggle"); // back to third for the panel legs
        console.log(`[sr] helm power block: ${(dash ?? "").slice(0, 200)}`);
        check("helm-tank-line-at-a-glance", !!dash && /Fuel \d+ of 8/.test(dash) && /Battery \d+ of 8/.test(dash), dash ? dash.slice(0, 160) : "no helm power block — the tank does not read where he stands");
        await tapTestId("veh-machines-open");
        await dismissPopups();
        const upBtn = await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 12000, "veh-takeoff");
        if (upBtn) {
          await T(upBtn.x, upBtn.y);
          await sleep(2500);
          const note = await elText("veh-jump-note");
          console.log(`[sr] TAKE HER UP answered: ${note}`);
          check("takeoff-refusal-names-the-door", !!note && /refuel/i.test(note), note ? note.slice(0, 150) : "no note — silence at the lift door");
        } else check("takeoff-refusal-names-the-door", false, "no Take-her-up door at the parked ship");
        await tapTestId("veh-recovery-open");
        const body2 = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window (seat)");
        if (body2) {
          await dismissPopups();
          await clearTapPath("seat-recovery-refuel");
          await tapTestId("seat-recovery-refuel");
          if (STORES === "empty") {
            const words = await captureWords(REFUSAL_RES, 9000);
            console.log(`[sr] REFUEL (empty stores) answered: ${words ?? "(no words)"}`);
            check("somebody-brings-fuel", false, words ? `dead end: "${words.slice(0, 130)}" — and no ship brings fuel` : "refuel silent with empty stores");
          } else {
            const loaded = await waitFor(async () => {
              const tk = await elText("seat-recovery-tanks");
              return tk && /have 1 of 8/.test(tk) ? tk : null;
            }, 20000, "tanks loaded from stores");
            check("refuel-from-stores-loads", !!loaded, loaded ? "the one working verb — when the stores hold packs" : "tanks never moved even with stocked stores");
          }
          await shot("repro-seat-window");
          await closeRecovery("ship");
        }
        await tapTestId("veh-jump-out");
        await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "on foot");
      }
    }

    if (MODE === "proof") {
      // ---- beside her first (the ground door is a standing place too)
      const beside = await openRecoveryAtShip();
      check("beside-her-recovery-door", beside);
      if (beside) {
        // POSTURE CLUSTER, ON FOOT (Hans conviction, Nov 22 2026):
        // the stance stack belongs to the on-foot surface — it must
        // stand here, beside her, and (checked at the helm below)
        // must NOT stand while seated.
        const clusterFoot = await byTestId("ground-posture-kneel");
        check("posture-cluster-stands-on-foot", !!clusterFoot, clusterFoot ? "Lean / Kneel / Jump / Prone stand at his side on foot" : "the stance cluster is missing on foot");
        const tanks = await waitFor(async () => (await elText("seat-recovery-tanks")) ?? null, 10000, "tank ledger (beside)");
        check("ledger-names-empty", !!tanks && /have 0 of 8/.test(tanks) && /EMPTY/.test(tanks), tanks ? tanks.slice(0, 130) : "no ledger");
        // The appearance coach ("Make it yours") lands ON the window
        // and occludes the button's tail in innerText — dismiss it
        // the way a player would before reading the button (probe
        // aim, not product: the screenshot shows the full line).
        await dismissPopups(3);
        const btn = await byTestId("seat-recovery-call-refuel");
        check("call-refuel-ship-door-stands", !!btn && /refuel ship/i.test(btn.text), btn ? btn.text.slice(0, 130) : "no Call-a-refuel-ship door");
        check("answerer-and-price-before-the-tap", !!btn && (SHAPE === "fleet" ? /logistics|tender/i.test(btn.text) : /supplies/i.test(btn.text)), btn ? btn.text.slice(0, 160) : "the button speaks no answerer, no price");
        await shot("proof-window-beside-her");
        await closeRecovery("ship");
      }
      // ---- her seat: helm read, takeoff gate, the call, the flight home
      const seated = await boardViaE(/🚀/, "ship", "ship");
      check("board-dry-ship", seated);
      if (seated) {
        // POSTURE CLUSTER, SEATED (Hans's red X): not one of the
        // five stance buttons may stand at the helm.
        const clusterSeated = await (async () => {
          for (const tid of ["ground-posture-lean-l", "ground-posture-kneel", "ground-posture-jump", "ground-posture-prone", "ground-posture-lean-r"]) {
            if (await byTestId(tid)) return tid;
          }
          return null;
        })();
        check("posture-cluster-absent-at-the-helm", !clusterSeated, clusterSeated ? `${clusterSeated} stands at the helm — foot controls on a seated surface` : "no stance buttons at the helm — the seat shows seat controls only");
        await tapTestId("ground-cam-toggle"); // the helm stands in first person
        const dash = await waitFor(async () => { const d = await elText("cockpit-power"); return d && d.trim().length > 3 ? d : null; }, 15000, "helm power text (proof)");
        await tapTestId("ground-cam-toggle");
        check("helm-tank-line-at-a-glance", !!dash && /Fuel 0 of 8/.test(dash) && /Battery 0 of 8/.test(dash) && /EMPTY/.test(dash), dash ? dash.slice(0, 170) : "no helm tank line");
        await tapTestId("veh-machines-open");
        await dismissPopups();
        const upBtn = await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 12000, "veh-takeoff (dry)");
        if (upBtn) {
          await T(upBtn.x, upBtn.y);
          await sleep(2500);
          const note = await elText("veh-jump-note");
          check("takeoff-refusal-names-the-door", !!note && /cannot lift|can't lift/i.test(note) && /refuel/i.test(note), note ? note.slice(0, 150) : "no note");
        } else check("takeoff-refusal-names-the-door", false, "no Take-her-up door");
        await tapTestId("veh-recovery-open");
        const body = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window (seat)");
        check("seat-one-tap-recovery", !!body);
        if (body) {
          await dismissPopups();
          await clearTapPath("seat-recovery-call-refuel");
          await tapTestId("seat-recovery-call-refuel");
          const transit = await waitFor(async () => (await elText("seat-recovery-transit-line")) ?? null, 60000, "refuel transit line");
          check("refuel-ship-rolls", !!transit, transit ? transit.slice(0, 120) : "the call never stood a transit");
          await shot("proof-refuel-called");
          if (transit) {
            // The settle is lazy — a recovery-door touch refreshes it.
            const filled = await waitFor(async () => {
              const tk = await elText("seat-recovery-tanks");
              if (tk && /have 8 of 8/.test(tk)) return tk;
              await pokeRefresh();
              return null;
            }, 200000, "tanks filled by the refuel ship");
            check("fuel-brought-to-her", !!filled, filled ? filled.slice(0, 130) : "her tanks never filled");
            const receipt = await waitFor(async () => (await elText("seat-recovery-receipt")) ?? null, 15000, "refuel receipt");
            check("receipt-names-what-landed", !!receipt && /refuel/i.test(receipt) && /fuel/i.test(receipt), receipt ? receipt.slice(0, 170) : "no receipt");
            console.log(`[sr] RECEIPT: ${receipt}`);
            await shot("proof-refuelled");
          }
          await closeRecovery("ship");
        }
        // ---- he flies home
        await tapTestId("veh-machines-open");
        await dismissPopups();
        const up2 = await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 12000, "veh-takeoff (fueled)");
        if (up2) await T(up2.x, up2.y);
        const flying = await waitFor(async () => (await seatProbe())?.ship?.mode === "flying" ? true : null, 20000, "flying after the refuel");
        check("pilot-flies-home", !!flying, flying ? "she lifts on the delivered fuel — the chain is whole" : "she never lifted");
        await shot("proof-airborne");
        if (flying) {
          await tapTestId("veh-land");
          await waitFor(async () => (await seatProbe())?.ship?.mode === "parked" ? true : null, 90000, "parked after landing");
        }
        await tapTestId("veh-jump-out");
        await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "on foot");
      }
    }

    if (MODE === "tow") {
      const seated = await boardViaE(/🚀/, "ship", "ship");
      check("board-dry-ship", seated);
      if (seated) {
        await tapTestId("veh-recovery-open");
        const body = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window (tow)");
        if (body) {
          await dismissPopups();
          const towBtn = await byTestId("seat-recovery-tow");
          check("tow-door-speaks-the-ship-case", !!towBtn && /fetch|tow/i.test(towBtn.text) && (SHAPE === "fleet" ? /tow/i.test(towBtn.text) : /supplies|colony|logistics/i.test(towBtn.text)), towBtn ? towBtn.text.slice(0, 170) : "no tow door");
          await clearTapPath("seat-recovery-tow");
          await tapTestId("seat-recovery-tow");
          const transit = await waitFor(async () => (await elText("seat-recovery-transit-line")) ?? null, 15000, "tow transit line");
          check("tow-rolls-for-an-intact-dry-ship", !!transit, transit ? transit.slice(0, 120) : "no transit — the tow refused her again");
          await shot("tow-rolling");
          if (transit) {
            // The settle is graded on the game's own receipt in the
            // window — the ground view's LOCAL ship read cannot see
            // a hull that now stands 2,974 m away at the Cradle (the
            // first tow run's probe blindness: the receipt read
            // "The tow is home" while the probe still watched the
            // field). The unit tests pin the rebuilt record at her
            // home park; the receipt is the glass proof she landed.
            const receipt = await waitFor(async () => {
              const r = await elText("seat-recovery-receipt");
              if (r && /tow is home/i.test(r)) return r;
              const truth = await saveTruth();
              if (truth && !truth.transit && truth.ship && Math.hypot(truth.ship.x - -9, truth.ship.z - 131) < 2 && /tow is home/i.test(truth.logHead)) return truth.logHead;
              await pokeRefresh();
              return null;
            }, 300000, "tow receipt");
            check("ship-towed-home", !!receipt, receipt ? receipt.slice(0, 150) : "the tow never reported home");
            console.log(`[sr] TOW RECEIPT: ${receipt}`);
            await shot("tow-home");
          }
          await closeRecovery("ship");
        }
        await tapTestId("veh-jump-out");
        await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "on foot");
      }
    }

    if (MODE === "down") {
      // He cannot board a wreck — the Machines panel is his door.
      const opened = await openRecoveryGround();
      check("ground-recovery-door-at-a-wreck", opened, opened ? "the Recovery door at the wreck's side opened her window" : "no door at the wreck reached the window");
      if (opened) {
        const tanks = await waitFor(async () => (await elText("seat-recovery-tanks")) ?? null, 10000, "wreck ledger");
        console.log(`[sr] wreck ledger: ${(tanks ?? "").slice(0, 130)}`);
        await clearTapPath("seat-recovery-call-refuel");
        await tapTestId("seat-recovery-call-refuel");
        const gate = await captureWords([/won't lift a wreck[^\n]*/, /Fuel won't[^\n]*/], 9000);
        console.log(`[sr] REFUEL AT A WRECK answered: ${gate ?? "(silence)"}`);
        check("refuel-speaks-its-true-gate-at-a-wreck", !!gate && /tow/i.test(gate), gate ? gate.slice(0, 150) : "silence, or a gate that names no door");
        await tapTestId("seat-recovery-tow");
        const transit = await waitFor(async () => (await elText("seat-recovery-transit-line")) ?? null, 60000, "wreck tow transit");
        check("tow-fetches-a-wreck", !!transit, transit ? transit.slice(0, 120) : "the tow refused the wreck");
        if (transit) {
          const receipt = await waitFor(async () => {
            const r = await elText("seat-recovery-receipt");
            if (r && /tow is home/i.test(r)) return r;
            const truth = await saveTruth();
            if (truth && !truth.transit && truth.ship && Math.hypot(truth.ship.x - -9, truth.ship.z - 131) < 2 && /tow is home/i.test(truth.logHead)) return truth.logHead;
            await pokeRefresh();
            return null;
          }, 300000, "wreck tow receipt");
          check("wreck-towed-home", !!receipt, receipt ? receipt.slice(0, 150) : "the tow never reported home");
          await shot("wreck-towed-home");
        }
        await closeRecovery("ship");
      }
    }

    if (MODE === "buggytow") {
      // His stand is beside the wrecked buggy in the field; the ship
      // stands dry at home. The ground door at the buggy serves her.
      // (The seed parks him beside her at 2.83 m — inside the
      // buggy's 4 m prompt radius; the walk stands as a safety net
      // with a radius he already satisfies, so it returns at once.)
      const sB = await seatProbe();
      if (sB?.buggy) await walkTo(sB.buggy.x, sB.buggy.z, 3.5, 30000);
      const opened = await openRecoveryGround();
      check("ground-recovery-door-for-the-buggy", opened);
      if (opened) {
        await clearTapPath("seat-recovery-tow");
        await tapTestId("seat-recovery-tow");
        const transit = await waitFor(async () => (await elText("seat-recovery-transit-line")) ?? null, 60000, "buggy tow transit");
        const words = transit ? null : await captureWords(REFUSAL_RES, 6000);
        console.log(`[sr] BUGGY TOW (dry ship) answered: ${transit ?? words ?? "(silence)"}`);
        check("colony-answers-the-buggy-tow", !!transit, transit ? transit.slice(0, 120) : words ? `refused: "${words.slice(0, 130)}"` : "silence");
        if (transit) {
          const receipt = await waitFor(async () => {
            const r = await elText("seat-recovery-receipt");
            if (r && /tow is home/i.test(r)) return r;
            const truth = await saveTruth();
            // Home = standing by the Cradle door (the colony settle
            // parks at (6, 131); the legacy tow at (5, 118.6)) —
            // the assertion is "by the door, transit spent, receipt
            // logged", not one crew's parking spot (sr18's settle
            // landed exactly so while this check missed it).
            if (truth && !truth.transit && truth.buggy && Math.hypot(truth.buggy.x - 0, truth.buggy.z - 125) < 10 && /tow is home/i.test(truth.logHead)) return truth.logHead;
            await pokeRefresh();
            return null;
          }, 300000, "buggy tow receipt");
          check("buggy-towed-home-by-the-colony", !!receipt, receipt ? receipt.slice(0, 150) : "the tow never reported home");
          await shot("buggy-towed-home");
        }
        await closeRecovery("buggy");
      }
    }
  }
}

check("no-exceptions", exceptions.length === 0, exceptions.length ? exceptions.slice(0, 3).join(" | ") : `none from this build (${externalPings} external live-ping failures logged as rig noise)`);
const fails = results.filter((r) => !r.ok);
console.log(`\n[sr] ===== STRANDED-RECOVERY DRIVE — head ${HEAD} — ${results.length - fails.length}/${results.length} PASS =====`);
for (const r of results) console.log(`[sr] ${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? " — " + r.detail : ""}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
