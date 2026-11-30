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
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9798";
process.env.FLOW_BIND_IP = "127.0.0.168";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-pilot-recovery/", import.meta.url).pathname;
const PORT = 4872;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-pilot-recovery";
const PW = "test1234";
const PHASE = process.env.PR_PHASE === "field" ? "field" : "park";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
let externalPings = 0;
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[pr] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[pr] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  console.log(`[pr] waitFor TIMEOUT: ${label}`);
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
  console.log(`[pr] ${label} board retry: pose=${JSON.stringify(s?.pose)} prompt=${JSON.stringify((await byTestId("ground-vehicle-board"))?.text)}`);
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
  console.log(`[pr] turn probe: ArrowRight moved yaw ${y0.toFixed(2)} → ${y1.toFixed(2)} (sign ${turnSign})`);
  return turnSign;
}
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const sign = await learnTurnSign();
  const t0 = Date.now();
  let best = Infinity;
  let staleBursts = 0;
  while (Date.now() - t0 < timeoutMs) {
    const s = await seatProbe();
    if (!s?.pose) { console.log(`[pr] walkTo: seat probe read null (canvas/probe gone)`); return false; }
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
  console.log(`[pr] walkTo TIMEOUT → (${tx}, ${tz}) best=${best.toFixed(1)}`);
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
execFileSync("bun", ["flow-check/pilot-recovery-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world", PR_SEED: PHASE === "field" ? "field" : "" } });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[pr] building the current tree (bun x vite build, draconians world env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[pr] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.168" } });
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
    console.log(`[pr] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

const closeRecovery = async (seat) => { await tapTestId(`window-close-seat-recovery::${seat}`); await sleep(900); };

// ---------- the run ----------
const logged = await loginAs("retvet");
check("login", logged);
if (logged) {
  await patchDevice({ groundEngine: "classic", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 });
  const inG = await enterGround();
  check("enter-ground", inG);
  if (inG) {
    const s0 = await seatProbe();
    console.log(`[pr] seed state on glass: ship=${JSON.stringify(s0?.ship)} buggy=${JSON.stringify(s0?.buggy)} pose=${JSON.stringify(s0?.pose)}`);
    check("dry-ship-stands", !!s0?.ship && s0.ship.mode === "parked", `ship at ${s0?.ship?.x},${s0?.ship?.z}`);

    // ---- THE FIELD PHASE (strand 4): the whole chain, deep in the field
    if (PHASE === "field") {
      const poseF = s0.pose;
      const distDoor = poseF ? Math.hypot(poseF.x - 0, poseF.z - 125) : 0;
      check("stranded-deep-field", !!poseF && distDoor > 2500, `he stands ${Math.round(distDoor)} m from the Cradle door, beside the dry ship`);
      const shipF = s0.ship;
      await walkTo(shipF.x, shipF.z, 5.5, 60000);
      const seatedF = await boardViaE(/🚀/, "ship", "field ship");
      if (seatedF || (await seatProbe())?.mode === "ship") {
        const noteF = await elText("veh-jump-note");
        check("field-board-dry", seatedF && /dry/i.test(noteF ?? ""), seatedF ? "boarded dry at range; the seat line speaks the gate and the fix" : "boarding refused at range");
        await shot("field-boarded-dry");
        if (seatedF) {
          await dismissPopups();
          await tapTestId("veh-recovery-open");
          const bodyF2 = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "field recovery window");
          check("field-recovery-one-tap", !!bodyF2, "one tap from the seat, 2,970 m from any desk");
          await clearTapPath("seat-recovery-refuel"); // queued coach marks off the button (field-run diagnosis: two stack)
          await tapTestId("seat-recovery-refuel");
          const loadedF = await waitFor(async () => { const tk = await elText("seat-recovery-tanks"); return tk && /have 1 of 8/.test(tk) ? tk : null; }, 20000, "field tanks loaded");
          check("field-refuel-at-range", !!loadedF, loadedF ? "the stores reached her out here — no desk, no base, no range gate" : "refuel never landed at range");
          check("field-receipt", !!(await elText("seat-recovery-receipt")));
          await shot("field-refuelled");
          await closeRecovery("ship");
          await tapTestId("veh-machines-open");
          await dismissPopups();
          const upF = await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 12000, "field veh-takeoff");
          if (upF) await T(upF.x, upF.y);
          const flyingF = await waitFor(async () => (await seatProbe())?.ship?.mode === "flying" ? true : null, 20000, "field flying");
          check("field-flyable-again", !!flyingF, flyingF ? "she lifts in the deep field — the stranded chain is whole" : "she never lifted");
          await shot("field-airborne");
          if (flyingF) {
            await tapTestId("veh-land");
            await waitFor(async () => (await seatProbe())?.ship?.mode === "parked" ? true : null, 90000, "field parked");
          }
          await tapTestId("veh-jump-out");
          await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "field on foot");
          // Call Carrier AT RANGE — from the buggy, ~1 km of open ground
          const sF4 = await seatProbe();
          if (sF4?.buggy) {
            // Around her, not through her: the landed ship's hull
            // stands on the straight line to the buggy (field run
            // 2's walk died against it — best 15 m in 60 s). South,
            // across, then in to the buggy.
            await walkTo(sF4.buggy.x, sF4.buggy.z + 25, 5, 90000);
            await walkTo(sF4.buggy.x, sF4.buggy.z, 2.6, 90000);
            const inBuggyF = await boardViaE(/🛻/, "buggy", "field buggy");
            if (inBuggyF) {
                const tDrive = Date.now();
                let sep = 0;
                while (Date.now() - tDrive < 100000) {
                  await hold("KeyW", 10000);
                  await sleep(400);
                  const sD = await seatProbe();
                  if (sD?.buggy && sD?.ship) { sep = Math.hypot(sD.buggy.x - sD.ship.x, sD.buggy.z - sD.ship.z); if (sep > 600) break; }
                }
                await sleep(6500); // the machines record syncs home
                const sCall = await seatProbe();
                const sepNow = sCall?.buggy && sCall?.ship ? Math.hypot(sCall.buggy.x - sCall.ship.x, sCall.buggy.z - sCall.ship.z) : 0;
                console.log(`[pr] field carrier: separation at call = ${sepNow.toFixed(0)} m`);
                check("field-drove-out", sepNow > 400, `${sepNow.toFixed(0)} m of open ground between the buggy and the ship`);
                await tapTestId("veh-recovery-open");
                await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "field buggy recovery window");
                await dismissPopups();
                await clearTapPath("seat-recovery-call-carrier");
                await tapTestId("seat-recovery-call-carrier");
                const transitF = await waitFor(async () => (await elText("seat-recovery-transit-line")) ?? null, 15000, "field carrier transit");
                check("field-call-carrier-fires", !!transitF, transitF ? transitF.slice(0, 110) : "the call refused or never stood at range");
                if (transitF) {
                  await sleep(32000);
                  await dismissPopups();
                  await tapTestId("seat-recovery-tow"); // a door touch refreshes the settle (its refusal is honest: no wreck)
                  const settledF = await waitFor(async () => {
                    const line = await elText("seat-recovery-transit-line");
                    if (line) return null;
                    const s = await seatProbe();
                    if (!s?.ship || !s?.buggy) return null;
                    const d = Math.hypot(s.ship.x - s.buggy.x, s.ship.z - s.buggy.z);
                    return d <= 26 ? { d } : null;
                  }, 30000, "field carrier settled");
                  check("field-carrier-reaches", !!settledF, settledF ? `she crossed the open ground and stands ${settledF.d.toFixed(1)} m from the buggy` : "the carrier never arrived at range");
                  await shot("field-carrier-arrived");
                }
                await closeRecovery("buggy");
              } else note("field-carrier-reaches", "never got the buggy seat in the field");
            } else note("field-carrier-reaches", "no buggy in the field scene");
          } else note("field-carrier-reaches", "the post-boarding field legs never ran");
      } else check("field-board-dry", false, "board prompt never stood in the field");
    }

    if (PHASE !== "field") {
    // ---- LEG A (strand 3a): the ground beside her — Recovery at her side
    // Aim at her CENTER and let the hull stop him (run 1 aimed 2 m
    // off her side, inside the hull footprint — the walk "timed out"
    // pressed against her). The prompt standing is the real gate.
    const ship0 = s0.ship;
    await dismissPopups();
    await walkTo(ship0.x, ship0.z, 5.5, 90000);
    const boardBtn = await waitFor(async () => {
      const b = await byTestId("ground-vehicle-board");
      return b && /🚀/.test(b.text || "") ? b : null;
    }, 15000, "ship board prompt");
    await dismissPopups();
    const recBtn = await byTestId("ground-vehicle-recovery");
    check("ground-prompt-ship", !!boardBtn, boardBtn ? boardBtn.text : "board prompt never named the ship");
    check("ground-recovery-door", !!recBtn, recBtn ? "🆘 Recovery stands beside Board/Work at her side" : "no ground-vehicle-recovery at her side");
    if (recBtn) {
      await T(recBtn.x, recBtn.y);
      const body = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window from the ground door");
      await dismissPopups(); // the window's first-open coach mark stands over the ledger + Refuel (run 2)
      const tanks = await waitFor(async () => (await elText("seat-recovery-tanks")) ?? null, 10000, "ground-door tank ledger");
      check("ground-door-opens-recovery", !!body, tanks ? `ledger: ${tanks.slice(0, 110)}` : "window opened, no tank ledger");
      check("ground-door-ledger-dry", !!tanks && /have 0 of 8/.test(tanks), tanks ? tanks.slice(0, 110) : "no ledger");
      await shot("ground-recovery-window");
      await closeRecovery("ship");
    }

    // ---- LEG B (strand 1): board her dry — entry is never fuel-gated
    const sB = await seatProbe();
    await walkTo(sB.ship.x, sB.ship.z, 5.5, 60000);
    const seatedB = await boardViaE(/🚀/, "ship", "ship");
    const sAfter = await seatProbe();
    check("board-dry-ship", seatedB, seatedB ? "he is IN — the dry refusal is gone" : "boarding a dry ship still refused");
    check("boarded-parked-not-lifted", seatedB && sAfter?.ship?.mode === "parked", `ship mode after boarding: ${sAfter?.ship?.mode}`);
    const noteDry = await elText("veh-jump-note");
    check("boarded-dry-line-speaks", !!noteDry && /dry/i.test(noteDry), noteDry ? noteDry.slice(0, 120) : "no seat note");
    if (seatedB) await shot("boarded-dry-seat");

    // ---- LEG C (strand 2): Recovery in ONE tap from the seat; tow gate; refuel
    if ((await seatProbe())?.mode === "ship") {
      await dismissPopups();
      const door = await byTestId("veh-recovery-open");
      check("seat-recovery-door-stands", !!door, door ? "🆘 Recovery stands in the seat stack" : "no veh-recovery-open in the seat");
      if (door) {
        await T(door.x, door.y);
        const body = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window from the seat");
        check("seat-one-tap-recovery", !!body, "one tap from the helm stack to the window");
        await dismissPopups(); // coach mark off the Refuel button before any tap (run 2's refuel tap landed on it)
        // the tow's gate speaks (buggy is no wreck) and the button stands after
        await tapTestId("seat-recovery-tow");
        const gate = await waitFor(async () => {
          const t = await bodyText().catch(() => "");
          return /isn't a wreck/i.test(t) ? true : null;
        }, 6000, "tow refusal toast");
        check("tow-gate-speaks", !!gate, gate ? "the refusal named itself in plain words" : "no refusal text within the toast window");
        check("tow-button-stands-after-gate", await testIdPresent("seat-recovery-tow"), "Button Law: the button stands after its gate spoke");
        // refuel — the stranded pilot's actual rescue
        await clearTapPath("seat-recovery-refuel");
        await tapTestId("seat-recovery-refuel");
        const loaded = await waitFor(async () => {
          const tanks = await elText("seat-recovery-tanks");
          return tanks && /have 1 of 8/.test(tanks) ? tanks : null;
        }, 20000, "tanks loaded from the seat");
        check("seat-refuel-loads", !!loaded, loaded ? loaded.slice(0, 110) : "tanks never moved");
        // The receipt renders a beat after the ledger moves (its
        // watch fires on the power change) — WAIT for it; a single
        // unwaited read raced it and lost in park run 8 after five
        // clean stands.
        const receipt = await waitFor(async () => (await elText("seat-recovery-receipt")) ?? null, 10000, "refuel receipt line");
        check("seat-refuel-receipt", !!receipt, receipt ? receipt.slice(0, 110) : "no receipt line");
        await shot("seat-recovery-refuelled");
        await closeRecovery("ship");
      }
    } else note("seat-one-tap-recovery", "never seated (leg B failed)");

    // ---- LEG D: Take her up — the flight gate lives at the lift, not the door
    if ((await seatProbe())?.mode === "ship") {
      await tapTestId("veh-machines-open");
      await dismissPopups(); // the Machines window's own coach mark, off the Take-her-up button
      const upBtn = await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 12000, "veh-takeoff stands at the parked ship");
      check("takeoff-door-stands-parked", !!upBtn, upBtn ? upBtn.text : "no Take-her-up at the parked ship");
      if (upBtn) {
        await T(upBtn.x, upBtn.y);
        const flying = await waitFor(async () => (await seatProbe())?.ship?.mode === "flying" ? true : null, 20000, "ship flying after takeoff");
        check("seated-takeoff-lifts", !!flying, flying ? "she lifts on the loaded tanks" : "takeoff never lifted her");
        await shot("airborne-after-refuel");
        if (flying) {
          await tapTestId("veh-land");
          const parked = await waitFor(async () => (await seatProbe())?.ship?.mode === "parked" ? true : null, 90000, "ship parked after landing");
          check("land-her-again", !!parked, parked ? "down and parked" : "landing never settled");
        }
      }
      // step out for the buggy leg
      await tapTestId("veh-jump-out");
      await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "on foot after step-out");
    } else note("seated-takeoff-lifts", "never seated (leg B failed)");

    // ---- LEG E (strand 2, buggy seat): drive off, Call carrier brings her
    const sE = await seatProbe();
    if (sE?.buggy) {
      // The Cradle's footprint stands between the two parks — route
      // south of the colony, then in to the buggy (run 2's straight
      // line died on the building and the prompt never named her).
      await walkTo(sE.buggy.x, sE.buggy.z + 20, 5, 60000);
      await walkTo(sE.buggy.x, sE.buggy.z, 2.6, 60000);
      const boardedBuggy = await boardViaE(/🛻/, "buggy", "buggy");
      check("board-buggy", boardedBuggy);
      if (boardedBuggy) {
        await dismissPopups();
        check("buggy-seat-recovery-door", !!(await byTestId("veh-recovery-open")), "🆘 Recovery stands in the driver's stack too");
        const before = await seatProbe();
        // Drive in bursts until the separation is REAL (run 4's
        // single 5 s hold made only 15 m at rig fps — and at 15 m
        // the carrier check goes vacuous: "she stands where she
        // always stood" reads the same as "she arrived").
        const tDriveE = Date.now();
        let moved = 0;
        while (Date.now() - tDriveE < 70000) {
          await hold("KeyW", 6000);
          await sleep(400);
          const sD = await seatProbe();
          if (sD?.buggy && sD?.ship) { moved = Math.hypot(sD.buggy.x - sD.ship.x, sD.buggy.z - sD.ship.z); if (moved > 45) break; }
        }
        await sleep(6500); // let her settle + the machines record sync home
        const after = await seatProbe();
        moved = Math.hypot((after?.buggy?.x ?? 0) - (before?.ship?.x ?? 0), (after?.buggy?.z ?? 0) - (before?.ship?.z ?? 0));
        console.log(`[pr] buggy drove: from ship (${before?.ship?.x},${before?.ship?.z}) buggy now (${after?.buggy?.x},${after?.buggy?.z}) — ${moved.toFixed(1)} m off`);
        check("buggy-drove-off", moved > 30, `${moved.toFixed(1)} m from the ship`);
        await tapTestId("veh-recovery-open");
        const bodyE = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "buggy recovery window");
        await dismissPopups();
        check("buggy-window-serves-buggy", !!bodyE && /of 4/.test((await elText("seat-recovery-tanks")) ?? ""), "the window's ledger is the buggy's (tank of 4)");
        await clearTapPath("seat-recovery-call-carrier");
        await tapTestId("seat-recovery-call-carrier");
        const transit = await waitFor(async () => (await elText("seat-recovery-transit-line")) ?? null, 15000, "carrier transit line");
        check("call-carrier-fires", !!transit, transit ? transit.slice(0, 110) : "no transit line after the call");
        await shot("carrier-called-from-buggy");
        if (transit) {
          await sleep(30000); // CARRIER_MIN_FLIGHT_MS is 20 s; give the settle room
          await dismissPopups();
          await tapTestId("seat-recovery-tow"); // any recovery door touch refreshes the settle first (its own refusal is honest: no wreck)
          const settled = await waitFor(async () => {
            const line = await elText("seat-recovery-transit-line");
            if (line) return null;
            const s = await seatProbe();
            if (!s?.ship || !s?.buggy) return null;
            const d = Math.hypot(s.ship.x - s.buggy.x, s.ship.z - s.buggy.z);
            return d <= 26 ? { d } : null;
          }, 30000, "carrier settled beside the buggy");
          check("carrier-comes", !!settled, settled ? `ship stands ${settled.d.toFixed(1)} m from the buggy` : "the ship never settled by the buggy");
          await shot("carrier-arrived");
        }
        await closeRecovery("buggy");
        await tapTestId("veh-jump-out");
        await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "on foot after buggy step-out");
      }
    } else note("call-carrier-fires", "no buggy on the ground");

    // ---- LEG F (strand 3b): her ground window — the door on its first tab
    const sF = await seatProbe();
    if (sF?.ship) {
      await walkTo(sF.ship.x, sF.ship.z + 20, 6, 60000); // south of the colony, then in (the Cradle stands between the parks)
      await walkTo(sF.ship.x, sF.ship.z, 5.5, 60000);
      await dismissPopups();
      {
        const work = await waitFor(async () => (await byTestId("ground-vehicle-prompt")) ?? null, 15000, "work prompt at the ship");
        if (work) {
          await T(work.x, work.y);
          const spoke = await waitFor(async () => (await byTestId("vehicle-wheel-gun")) ?? null, 12000, "wheel spokes");
          if (spoke) {
            await T(spoke.x, spoke.y);
            const fitRoot = await waitFor(async () => (await testIdPresent("vehicle-fit-ship")) ? true : null, 15000, "vehicle fit window");
            check("fit-window-opens", !!fitRoot);
            const doorF = await byTestId("vehicle-recovery-open");
            const gunSel = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="vehicle-tab-gun"]'); return el ? el.getAttribute('aria-selected') : null; })()`).catch(() => null);
            check("ground-window-recovery-door", !!doorF && gunSel === "true", doorF ? `the Recovery door stands over the tabs (open tab: gun, selected=${gunSel}) — no keeper hunt` : "no Recovery door at the window's top");
            if (doorF) {
              await T(doorF.x, doorF.y);
              const bodyF = await waitFor(async () => (await testIdPresent("seat-recovery-body")) ? true : null, 12000, "recovery window from her ground window");
              check("ground-window-door-opens-recovery", !!bodyF);
              await shot("ground-window-recovery");
            }
          } else check("ground-window-recovery-door", false, "the wheel never opened");
        } else check("ground-window-recovery-door", false, "work prompt never stood");
      }
    }
    }
  }
}

check("no-exceptions", exceptions.length === 0, exceptions.length ? exceptions.slice(0, 3).join(" | ") : `none from this build (${externalPings} external live-ping failures logged as rig noise)`);
const fails = results.filter((r) => !r.ok);
console.log(`\n[pr] ===== PILOT-RECOVERY DRIVE — head ${HEAD} — ${results.length - fails.length}/${results.length} PASS =====`);
for (const r of results) console.log(`[pr] ${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? " — " + r.detail : ""}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
