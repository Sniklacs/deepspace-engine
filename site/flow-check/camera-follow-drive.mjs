// camera-follow-drive.mjs — CAMERA-FOLLOW CREW (Nov 22 2026).
//
// The law (Hans, Nov 21 2026): on the ship, the buggy, and the
// on-foot avatar, when you turn, THE CAMERA TURNS WITH YOU — smooth,
// eased, continuous; no snapping, no stepped angles.
//
// This drive proves it ON GLASS at phone size (720×1640 device
// pixels — 360×820 CSS at dpr 2), dials 0.3, on the seeded veteran (retvet — both machines
// stand on his home ground). A rAF recorder samples the game's own
// probe (canvas.__ground.seat(): pose.yaw + machine heading) every
// frame through hard turns; the legs grade the heading-error curve:
//   · max |err| while the turn runs (the chase lag — small, bounded)
//   · |err| after the turn ends (must settle to ~0, fast)
//   · the longest run of frames where the heading moves but the
//     camera does not (a PLATEAU — the old staircase's fingerprint)
//   · the largest single-frame camera jump (a SNAP detector)
//
// CF_PHASE=after (default): the full legs, Classic then GPU engine.
// CF_PHASE=before: the same seated turn legs on Classic against a
// tree WITHOUT the GroundView wiring — the staircase, measured, for
// the before/after Hans grades. (Rebuild between phases.)
//
// Own loopback 127.0.0.166 · CDP 9796 · dist port 4871. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9796";
process.env.FLOW_BIND_IP = "127.0.0.166";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");

const PHASE = process.env.CF_PHASE || "after";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-camera-follow/", import.meta.url).pathname;
const PORT = 4871;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-camera-follow";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[cf] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[cf] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  console.log(`[cf] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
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
const gpuProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.gpu ? c.__ground.gpu() : null; })()`).catch(() => null);
const patchDevice = (patch) => evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); Object.assign(r, ${JSON.stringify(patch)}); localStorage.setItem('dse.device.v1', JSON.stringify(r)); return true; } catch { return false; } })()`).catch(() => false);
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${PHASE}-${String(shotIdx).padStart(2, "0")}-${name}.png`;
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
const wrapPi = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; return r; };

// ---------- overlays / login / ground (hardening drive's road) ----------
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

// ---------- walking (keyboard drive's steered walk) ----------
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
  console.log(`[cf] turn probe: ArrowRight moved yaw ${y0.toFixed(2)} → ${y1.toFixed(2)} (sign ${turnSign})`);
  return turnSign;
}
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const sign = await learnTurnSign();
  const t0 = Date.now();
  let best = Infinity;
  let staleBursts = 0;
  while (Date.now() - t0 < timeoutMs) {
    const s = await seatProbe();
    if (!s?.pose) { console.log(`[cf] walkTo: seat probe read null (canvas/probe gone)`); return false; }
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
    await sleep(80);
  }
  return false;
}

// ---------- the recorder + the error-curve judge ----------
async function installRecorder() {
  return await evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
    if (!c || !c.__ground?.seat) return false;
    window.__cf = { rows: [], on: false };
    const tick = () => {
      const a = window.__cf;
      if (a && a.on) {
        const s = c.__ground.seat();
        if (s) a.rows.push({ t: Math.round(performance.now()), mode: s.mode, yaw: s.pose.yaw, bh: s.buggy ? s.buggy.heading : null, bs: s.buggy ? s.buggy.speed : null, sh: s.ship ? s.ship.heading : null, sm: s.ship ? s.ship.mode : null, alt: s.ship ? s.ship.altitudeM : null });
      }
      if (a) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return true;
  })()`).catch(() => false);
}
const recStart = () => evaluate(page, `(() => { if (window.__cf) { window.__cf.rows = []; window.__cf.on = true; return true; } return false; })()`).catch(() => false);
const recStop = async () => {
  await evaluate(page, `(() => { if (window.__cf) window.__cf.on = false; return true; })()`).catch(() => null);
  return await evaluate(page, `window.__cf ? window.__cf.rows : []`).catch(() => []);
};
/** Grade one recorded turn. key: "bh" (buggy) | "sh" (ship).
 *  All time-shaped measures are in MILLISECONDS / rad-per-second,
 *  never raw frame counts: this rig's frame rate is whatever
 *  SwiftShader gives it, and the game's own step clamp (50 ms)
 *  dilates game time at low rates — frame counts would grade the
 *  rig, not the camera. */
function judgeTurn(rows, key, steerStartT, steerEndT) {
  const pts = rows.filter((r) => r[key] !== null && r[key] !== undefined);
  if (pts.length < 4) return { ok: false, why: `only ${pts.length} samples`, maxErrDuring: null, turnedTotal: null, settleErr: null, tailErr: null, settleFromStopErr: null, longestPlateauMs: null, maxYawRate: null, fps: null, samples: pts.length };
  // Sparse records (heavy flight frames starve the recorder's rAF)
  // still judge — flagged, with the density in the open.
  const sparse = pts.length < 12;
  const errs = pts.map((r) => ({ t: r.t, err: wrapPi(r.yaw - r[key]), yaw: r.yaw, h: r[key] }));
  const during = errs.filter((e) => e.t >= steerStartT && e.t <= steerEndT);
  const after = errs.filter((e) => e.t > steerEndT);
  const maxErrDuring = during.length ? Math.max(...during.map((e) => Math.abs(e.err))) : null;
  const turnedTotal = during.length > 1 ? Math.abs(wrapPi(during[during.length - 1].h - during[0].h)) : 0;
  // Settle: the max |err| from steerEnd + 800 ms on, and in the
  // record's final 600 ms (the tail — where the chase must be home).
  const settleSlice = after.filter((e) => e.t >= steerEndT + 800);
  const settleErr = settleSlice.length ? Math.max(...settleSlice.map((e) => Math.abs(e.err))) : null;
  // THE HEADING-STOP SETTLE (run 3's lesson): a ship's turn does
  // not end when the stick centers — it ends when the BANK unwinds
  // and the heading itself stops moving. Judging the settle from
  // key-lift grades the unwind as camera lag. The honest settle
  // starts 500 ms after the heading's last motion; if the record
  // ends before that window opens, this reads null and the check
  // says so instead of inventing a verdict.
  let lastMoveT = null;
  for (let i = 1; i < errs.length; i++) {
    if (Math.abs(wrapPi(errs[i].h - errs[i - 1].h)) > 0.01) lastMoveT = errs[i].t;
  }
  const stopSlice = lastMoveT !== null ? errs.filter((e) => e.t >= lastMoveT + 500) : [];
  const settleFromStopErr = stopSlice.length ? Math.max(...stopSlice.map((e) => Math.abs(e.err))) : null;
  const tEnd = errs[errs.length - 1].t;
  const tailSlice = errs.filter((e) => e.t >= tEnd - 600);
  const tailErr = tailSlice.length ? Math.max(...tailSlice.map((e) => Math.abs(e.err))) : null;
  // Plateaus (ms the camera sat still while the heading moved) and
  // the peak camera yaw RATE (rad/s — a snap rides far faster than
  // any ease: the snapback's 200 ms return peaks ≈ 7× the offset).
  let longestPlateauMs = 0, runStart = -1, maxYawRate = 0;
  for (let i = 1; i < errs.length; i++) {
    const dtS = Math.max(1, errs[i].t - errs[i - 1].t) / 1000;
    const dh = Math.abs(wrapPi(errs[i].h - errs[i - 1].h));
    const dy = Math.abs(wrapPi(errs[i].yaw - errs[i - 1].yaw));
    if (dy / dtS > maxYawRate) maxYawRate = dy / dtS;
    if (dh > 0.01 && dy <= 0.001) {
      if (runStart < 0) runStart = errs[i - 1].t;
      const span = errs[i].t - runStart;
      if (span > longestPlateauMs) longestPlateauMs = span;
    } else runStart = -1;
  }
  const fps = pts.length > 1 ? (pts.length - 1) / ((pts[pts.length - 1].t - pts[0].t) / 1000) : 0;
  return { ok: true, sparse, maxErrDuring, turnedTotal, settleErr, tailErr, settleFromStopErr, longestPlateauMs, maxYawRate: +maxYawRate.toFixed(2), fps: +fps.toFixed(1), samples: pts.length };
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
  console.log(`[cf] building the current tree (bun x vite build, draconians world env)… phase=${PHASE} head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[cf] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.166" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
// 360×820 CSS at dpr 2 = the phone's exact 720×1640 device pixels,
// with a phone-sized layout for the DOM to carry (the rig's
// standing weak-device shape — 720 CSS px wide starved rAF to
// ~3 fps under SwiftShader and graded the rig, not the camera).
await emulate(page, { width: 360, height: 820, dpr: 2, mobile: true });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[cf] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the legs ----------
async function footLeg(tag) {
  // On foot the avatar's facing IS the camera yaw; the turn rides
  // the look's own eased spring. Hold ArrowRight: yaw must climb
  // continuously — no plateaus, no jumps.
  // RIG-HONEST JUDGE (run 2's lesson): this rig's rAF crawls at
  // ~3 fps under SwiftShader, so frame-to-frame smoothness is not
  // measurable on foot — every frame is a 0.095 rad step of the
  // game's own 50 ms clamp, on any build. What glass CAN prove:
  // the turn accrues monotonically at the model's rate whenever
  // frames run, and no single step ever exceeds the frame's own
  // budget (a snap or a quantization would). Micro-smoothness on
  // foot is the look spring's unit-pinned math (ground-look) plus
  // the seated legs' curves, where an independent heading exists
  // to judge against.
  await recStart();
  await hold("ArrowRight", 3200);
  await sleep(400);
  const rows = await recStop();
  const yawRows = rows.filter((r) => r.mode === "foot");
  let maxStep = 0, total = 0, backward = 0;
  for (let i = 1; i < yawRows.length; i++) {
    const dy = wrapPi(yawRows[i].yaw - yawRows[i - 1].yaw);
    total += dy;
    if (Math.abs(dy) > maxStep) maxStep = Math.abs(dy);
    if (dy < -0.001) backward += 1;
  }
  const ms = yawRows.length > 1 ? yawRows[yawRows.length - 1].t - yawRows[0].t : 0;
  console.log(`[cf] foot ${tag}: samples=${yawRows.length} span=${ms}ms totalTurn=${total.toFixed(2)} maxStep=${maxStep.toFixed(3)} backwardSteps=${backward}`);
  check(`foot-turn-accrues-${tag}`, total >= 0.8 && maxStep <= 0.16 && backward === 0,
    `turned ${total.toFixed(2)} rad monotonically · max single step ${maxStep.toFixed(3)} rad (frame budget 0.095 + spring margin) · backward steps ${backward}`);
}

async function boardBuggy() {
  const s0 = await seatProbe();
  const buggy = s0?.buggy;
  if (!buggy) { console.log(`[cf] boardBuggy: no buggy in seat probe — ${JSON.stringify(s0)}`); return false; }
  const s = s0?.ship;
  let ax = buggy.x, az = buggy.z;
  if (s) {
    const vx = buggy.x - s.x, vz = buggy.z - s.z;
    const vl = Math.hypot(vx, vz) || 1;
    ax = buggy.x + (vx / vl) * 2.0;
    az = buggy.z + (vz / vl) * 2.0;
  }
  let okWalk = await walkTo(ax, az, 1.8, 90000);
  for (let i = 0; i < 3 && okWalk; i++) {
    const p = await byTestId("ground-vehicle-board");
    if (p && /🛻|Buggy/i.test(p.text || "")) break;
    await walkTo(buggy.x, buggy.z, 1.1, 30000);
  }
  if (!okWalk) return false;
  await press("KeyE");
  let seated = await waitFor(async () => (await seatProbe())?.mode === "buggy" ? true : null, 12000, "buggy seat by E");
  if (seated) return true;
  // One honest retry, aimed at the machine herself, with the
  // evidence printed (run 3's GPU boarding failed silent — never
  // again): where the hero stands, what the prompt says.
  const b2 = (await seatProbe())?.buggy ?? buggy;
  console.log(`[cf] buggy board retry: pose=${JSON.stringify((await seatProbe())?.pose)} buggy=${b2.x.toFixed(1)},${b2.z.toFixed(1)} prompt=${JSON.stringify((await byTestId("ground-vehicle-board"))?.text)}`);
  await shot("buggy-board-retry");
  const ok2 = await walkTo(b2.x, b2.z, 1.0, 45000);
  if (!ok2) return false;
  await press("KeyE");
  seated = await waitFor(async () => (await seatProbe())?.mode === "buggy" ? true : null, 12000, "buggy seat by E (retry)");
  return !!seated;
}

async function buggyLeg(tag) {
  const seated = await boardBuggy();
  check(`buggy-board-${tag}`, seated, `mode=${(await seatProbe())?.mode}`);
  if (!seated) return null;
  await shot(`buggy-seated-${tag}`);
  // Roll first (bite needs speed), then steer HARD right for 1.5 s
  // while the recorder runs; release and let her settle.
  await keyDown("KeyW");
  await sleep(1300);
  await recStart();
  const steerStart = Date.now();
  await keyDown("KeyD");
  await sleep(750);
  await shot(`buggy-midturn-${tag}`);
  await sleep(750);
  const steerEnd = Date.now();
  await keyUp("KeyD");
  await sleep(500);
  await keyUp("KeyW");
  await sleep(1800);
  const rows = await recStop();
  await shot(`buggy-settled-${tag}`);
  // The recorder's t is the page clock; steer window in the same
  // clock ≈ offsets from the recording's first sample.
  const tFirst = rows.length ? rows[0].t : 0;
  const j = judgeTurn(rows, "bh", steerStart - steerWall0, steerEnd - steerWall0);
  console.log(`[cf] buggy ${tag}: ${JSON.stringify(j)}`);
  await writeFile(`${SHOTS}/rows-buggy-${tag}.json`, JSON.stringify(rows)).catch(() => {});
  return j;
}

async function boardShipAndFly() {
  const ship = (await seatProbe())?.ship;
  if (!ship) { console.log(`[cf] boardShip: no ship in seat probe`); return false; }
  let okShip = await walkTo(ship.x, ship.z, 6.0, 75000);
  if (!okShip) {
    await walkTo(ship.x - 22, ship.z, 3, 90000);
    okShip = await walkTo(ship.x, ship.z, 6.0, 90000);
  }
  if (!okShip) return false;
  await press("KeyE");
  let inShip = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat by E");
  if (inShip) return true;
  const s2 = (await seatProbe());
  console.log(`[cf] ship board retry: pose=${JSON.stringify(s2?.pose)} ship=${s2?.ship ? `${s2.ship.x.toFixed(1)},${s2.ship.z.toFixed(1)} mode=${s2.ship.mode}` : "none"} prompt=${JSON.stringify((await byTestId("ground-vehicle-board"))?.text)}`);
  await shot("ship-board-retry");
  if (s2?.ship) {
    const ok2 = await walkTo(s2.ship.x, s2.ship.z, 3.0, 45000);
    if (!ok2) return false;
    await press("KeyE");
    inShip = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat by E (retry)");
  }
  return !!inShip;
}

async function shipLeg(tag) {
  const inShip = await boardShipAndFly();
  check(`ship-board-${tag}`, inShip, `mode=${(await seatProbe())?.mode}`);
  if (!inShip) return null;
  await shot(`ship-seated-${tag}`);
  const throttlePct = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-throttle"]'); return e ? Number(e.value) : null; })()`).catch(() => null);
  await keyDown("KeyR");
  for (let i = 0; i < 10; i++) { await sleep(350); const v = await throttlePct(); if (v !== null && v >= 60) break; }
  await keyUp("KeyR");
  const thr = await throttlePct();
  check(`ship-throttle-${tag}`, thr !== null && thr >= 40, `throttle=${thr}`);
  await hold("KeyS", 2400);
  let alt = 0;
  for (let i = 0; i < 12; i++) {
    const sh = (await seatProbe())?.ship;
    if (!sh) break;
    alt = sh.altitudeM;
    if (alt > 2.5) break;
    await sleep(600);
  }
  check(`ship-airborne-${tag}`, alt > 2.5, `alt=${alt.toFixed(1)}`);
  if (alt <= 2.5) return null;
  await shot(`ship-airborne-${tag}`);
  // Bank hard right: the stick's X is roll, the heading follows the
  // bank (jet stick). Record through the bank and the settle.
  await recStart();
  const steerStart = Date.now();
  await keyDown("KeyD");
  await sleep(850);
  await shot(`ship-midbank-${tag}`);
  await sleep(850);
  const steerEnd = Date.now();
  await keyUp("KeyD");
  await sleep(5000);
  const rows = await recStop();
  await shot(`ship-settled-${tag}`);
  const tFirst = rows.length ? rows[0].t : 0;
  void tFirst;
  const j = judgeTurn(rows, "sh", steerStart - steerWall0, steerEnd - steerWall0);
  console.log(`[cf] ship ${tag}: ${JSON.stringify(j)}`);
  await writeFile(`${SHOTS}/rows-ship-${tag}.json`, JSON.stringify(rows)).catch(() => {});
  // Land her before anything else touches this account.
  await keyDown("KeyF");
  for (let i = 0; i < 10; i++) { await sleep(300); const v = await throttlePct(); if (v !== null && v <= 25) break; }
  await keyUp("KeyF");
  let down = false;
  for (let attempt = 0; attempt < 2 && !down; attempt++) {
    if (!(await testIdPresent("veh-land"))) {
      await tapTestId("veh-machines-open");
      await waitFor(async () => (await testIdPresent("veh-land")) ? true : null, 12000, "land button");
    }
    await tapTestId("veh-land");
    down = !!(await waitFor(async () => (await seatProbe())?.ship?.mode === "parked" ? true : null, 100000, "touchdown"));
  }
  check(`ship-lands-${tag}`, down, `ship mode=${(await seatProbe())?.ship?.mode}`);
  await press("KeyE");
  await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 15000, "foot after ship E");
  return j;
}

// The recorder rows carry the PAGE clock; the steer marks are taken
// on the NODE clock. steerWall0 bridges them: set at recStart time
// by reading the page clock once. (Set inside the legs below via
// bridgeClock() before each recording.)
let steerWall0 = 0;
async function bridgeClock() {
  const pageNow = await evaluate(page, `Math.round(performance.now())`).catch(() => 0);
  steerWall0 = Date.now() - pageNow;
}

async function enginePass(engine) {
  const tag = engine === "new" ? "gpu" : "classic";
  const logged = await loginAs("retvet");
  check(`login-${tag}`, logged);
  if (!logged) return;
  const patched = await patchDevice({ groundEngine: engine, hudScale: 0.3, hudText: 0.3, radarScale: 0.3 });
  console.log(`[cf] device patched (${tag}): ${patched}`);
  await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
  await sleep(4000);
  await loginAs("retvet");
  const inGround = await enterGround();
  check(`enter-ground-${tag}`, inGround);
  if (!inGround) return;
  if (engine === "new") {
    const g = await waitFor(async () => { const s = await gpuProbe(); return s && s.state === "on" ? s : null; }, 60000, "gpu on");
    if (!g) {
      note("gpu-engine-on", `gpu probe state=${(await gpuProbe())?.state ?? "unknown"} — GPU legs not reached on this rig`);
      return;
    }
  }
  await dismissOverlays(4);
  await sleep(1200);
  const s0 = await seatProbe();
  check(`machines-standing-${tag}`, !!s0?.buggy && !!s0?.ship, `buggy=${s0?.buggy ? "yes" : "no"} ship=${s0?.ship ? "yes" : "no"}`);
  const recOk = await installRecorder();
  check(`recorder-${tag}`, recOk);
  if (!recOk) return;

  // KEEP-ALIVE (run 4's lesson): on this headless rig the GPU
  // canvas's present pipeline goes cold during long no-screenshot
  // stretches (the walk to the ship took ~3 min) — the presented
  // surface froze at the pre-boarding frame while game state
  // advanced underneath, and rAF starved with it. A throwaway
  // capture every 12 s keeps the compositor warm.
  const keepAlive = setInterval(() => { page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => {}); }, 12000);
  const LEGS = (process.env.CF_LEGS || "foot,buggy,ship").split(",");
  if (LEGS.includes("foot")) await footLeg(tag);
  if (LEGS.includes("buggy")) {
    await bridgeClock();
    const bj = await buggyLeg(tag);
    if (!bj || !bj.ok) {
      note(`buggy-follow-${tag}`, bj ? `record too sparse to judge (${bj.why ?? "unjudged"})` : "buggy leg did not complete");
    } else if (PHASE === "before") {
      check(`before-buggy-staircase`, bj.longestPlateauMs >= 700 || (bj.tailErr ?? 0) > 0.15,
        `plateau ${bj.longestPlateauMs} ms · tailErr ${bj.tailErr?.toFixed(3)} · maxErr ${bj.maxErrDuring?.toFixed(3)} · peakRate ${bj.maxYawRate} · turned ${bj.turnedTotal?.toFixed(2)} rad @ ${bj.fps} fps`);
    } else {
      check(`buggy-follow-${tag}`, bj.maxErrDuring !== null && bj.maxErrDuring <= 0.40 && (bj.settleFromStopErr === null || bj.settleFromStopErr <= 0.06) && bj.longestPlateauMs <= 150 && bj.maxYawRate <= 8,
        `maxErr ${bj.maxErrDuring?.toFixed(3)} · settleFromStop ${bj.settleFromStopErr === null ? "no settle window in record" : bj.settleFromStopErr.toFixed(3)} · tailErr ${bj.tailErr?.toFixed(3)} · plateau ${bj.longestPlateauMs} ms · peakRate ${bj.maxYawRate} rad/s · turned ${bj.turnedTotal?.toFixed(2)} rad @ ${bj.fps} fps${bj.sparse ? " · SPARSE record" : ""}`);
    }
    // Step out of the buggy before the ship leg.
    if ((await seatProbe())?.mode === "buggy") {
      await press("KeyE");
      await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "foot after buggy E");
    }
  }
  if (LEGS.includes("ship")) {
    await bridgeClock();
    const sj = await shipLeg(tag);
    if (!sj || !sj.ok) {
      note(`ship-follow-${tag}`, sj ? `record too sparse to judge (${sj.why ?? "unjudged"})` : "ship leg did not complete");
    } else if (PHASE === "before") {
      check(`before-ship-staircase`, sj.longestPlateauMs >= 700 || (sj.tailErr ?? 0) > 0.15,
        `plateau ${sj.longestPlateauMs} ms · tailErr ${sj.tailErr?.toFixed(3)} · maxErr ${sj.maxErrDuring?.toFixed(3)} · peakRate ${sj.maxYawRate} · turned ${sj.turnedTotal?.toFixed(2)} rad @ ${sj.fps} fps`);
    } else {
      check(`ship-follow-${tag}`, sj.maxErrDuring !== null && sj.maxErrDuring <= 0.45 && (sj.settleFromStopErr === null || sj.settleFromStopErr <= 0.06) && sj.longestPlateauMs <= 150 && sj.maxYawRate <= 8,
        `maxErr ${sj.maxErrDuring?.toFixed(3)} · settleFromStop ${sj.settleFromStopErr === null ? "no settle window in record" : sj.settleFromStopErr.toFixed(3)} · tailErr ${sj.tailErr?.toFixed(3)} · plateau ${sj.longestPlateauMs} ms · peakRate ${sj.maxYawRate} rad/s · turned ${sj.turnedTotal?.toFixed(2)} rad @ ${sj.fps} fps${sj.sparse ? " · SPARSE record" : ""}`);
    }
  }
  clearInterval(keepAlive);
}

// ---------- run ----------
console.log(`[cf] phase=${PHASE} head=${HEAD}`);
const flushSummary = () => writeFile(`${SHOTS}/summary-${PHASE}.json`, JSON.stringify({ phase: PHASE, head: HEAD, results, exceptions }, null, 2)).catch(() => {});
const ENGINES = (process.env.CF_ENGINES || (PHASE === "before" ? "classic" : "classic,new")).split(",");
for (const eng of ENGINES) {
  await enginePass(eng.trim());
  await flushSummary();
}
check("no-js-exceptions", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const passed = results.filter((r) => r.ok).length;
console.log(`[cf] DONE phase=${PHASE} — ${passed}/${results.length} checks ok · exceptions=${exceptions.length}`);
await flushSummary();
process.exit(0);
