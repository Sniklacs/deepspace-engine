// engine-hardening-drive.mjs — ENGINE-HARDENING CREW (Nov 21 2026).
//
// Hans's walk verdict: the NEW (GPU) ground engine is still not right
// on his moto g play 2026; Classic works. This drive measures the GPU
// engine IN MOTION on the weak profile — a sustained corridor drive
// plus a real fight — with a frame-rate ledger (rAF deltas + the
// view's own fps/gpu probes at 1 Hz), then a Classic frame at the
// same spawn for the side-by-side.
//
// Legs (HARD_LEG):
//   gpu      device record = New engine, dials 0.3, moto emulation
//            (360×820 CSS, dpr 2.625), CPU throttle 4×. Drive + fight.
//   classic  same profile, device record = Classic. Spawn frame +
//            short drive sample (reference), for the side-by-side.
//
// Own loopback 127.0.0.165 · CDP 9795 · dist port 4865. DO NOT POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9795";
process.env.FLOW_BIND_IP = "127.0.0.165";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");
const sharp = (await import("sharp")).default;

const LEG = process.env.HARD_LEG || "gpu";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = new URL("./hardening-evidence/", import.meta.url).pathname;
const PORT = 4865;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-hardening";
const PW = "test1234";
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
let page;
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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[hard] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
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
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
let probeErr = null;
const probeEval = (expr) => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); if (!c) return null; const g = c.__ground; return (${expr})(g); })()`).catch((e) => { if (!probeErr) probeErr = String(e.message || e).slice(0, 200); return null; });
const poseProbe = () => probeEval((g) => (g.pose ? g.pose() : null));
const fpsProbe = () => probeEval((g) => (g.fps ? g.fps() : null));
const gpuProbe = () => probeEval((g) => (g.gpu ? g.gpu() : null));
const fightProbe = () => probeEval((g) => (g.fight ? g.fight() : null));
const packProbe = () => probeEval((g) => (g.pack ? g.pack() : null));
const shotsProbe = () => probeEval((g) => (g.shotsFired ? g.shotsFired() : null));
const bufferProbe = async () => { const b = await probeEval((g) => (g.buffer ? g.buffer() : null)); return b ? { ...b, px: b.w * b.h } : null; };
const sceneProbe = () => probeEval((g) => {
  const s = g.scene;
  if (!s) return null;
  const kinds = {};
  for (const b of s.boxes || []) kinds[b.kind] = (kinds[b.kind] || 0) + 1;
  return { boxes: (s.boxes || []).length, kinds };
});
const patchDevice = (patch) => evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); Object.assign(r, ${JSON.stringify(patch)}); localStorage.setItem('dse.device.v1', JSON.stringify(r)); return true; } catch { return false; } })()`).catch(() => false);

async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) {
      await tapTestId("door-prologue-skip");
      await sleep(800);
      continue;
    }
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it"]) {
      if (await testIdPresent(tid).catch(() => false)) {
        await tapTestId(tid);
        await sleep(900);
        return dismissOverlays(rounds - 1);
      }
    }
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
    const next = await findBtn(/Next/i).catch(() => null);
    if (next && /tutorial|first visit/i.test(t)) { await T(next.x, next.y); await sleep(1200); continue; }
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

async function picGrid() {
  const rect = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); if (!c) return null; const r = c.getBoundingClientRect(); return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(innerWidth, r.width), height: Math.min(innerHeight, r.height) }; })()`).catch(() => null);
  if (!rect || rect.width < 50 || rect.height < 50) return null;
  const shot = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true, clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1 } }).catch(() => null);
  if (!shot?.data) return null;
  try {
    const raw = await sharp(Buffer.from(shot.data, "base64")).resize(48, 48, { fit: "fill" }).raw().toBuffer();
    const out = [];
    for (let i = 0; i < raw.length; i += 3) out.push(raw[i] >> 4, raw[i + 1] >> 4, raw[i + 2] >> 4);
    return out;
  } catch { return null; }
}
const gridDiff = (a, b) => {
  if (!a || !b || a.length !== b.length) return null;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return +(s / a.length).toFixed(3);
};
const shot = async (name) => {
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(`${OUT}${name}`, Buffer.from(s.data, "base64"));
  return !!s?.data;
};

// ---------- boot ------------------------------------------------------
await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });
console.log(`[hard] leg=${LEG} build=${EXPECT_BUILD}`);
execFileSync("bun", ["flow-check/dead-glass-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[hard] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.165" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[hard] /api/health serverBuild=${shellHealth?.serverBuild} (expected ${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
});

// Moto profile: 360×820 CSS at the phone's DPR, CPU throttled 4×
// (the rig's standing weak-device proxy; WebGL rides SwiftShader).
// The "-nt" legs skip the throttle (diagnostic: separates the GL
// stack's own cost from the compounded throttle cost).
await emulate(page, { width: 360, height: 820, dpr: 2.625 });
if (!LEG.endsWith("-nt")) await page.send("Emulation.setCPUThrottlingRate", { rate: 4 }).catch(() => {});

const summary = { leg: LEG, build: EXPECT_BUILD, healthBuild: shellHealth?.serverBuild ?? null };
const keyEvt = (type, code, vk) => page.send("Input.dispatchKeyEvent", { type, code, key: code.replace("Key", "").replace("Arrow", "").toLowerCase(), windowsVirtualKeyCode: vk }).catch(() => null);
const KEYS = { KeyW: 87, KeyS: 83, ArrowLeft: 37, ArrowRight: 39, Space: 32 };
const down = async (code) => keyEvt("keyDown", code, KEYS[code]);
const upKey = async (code) => keyEvt("keyUp", code, KEYS[code]);

try {
  const logged = await loginAs("retvet");
  summary.loggedIn = logged;
  if (!logged) throw new Error("login failed");

  // The device record: engine under test + Hans's dials at 0.3.
  const GPU_LEG = LEG.startsWith("gpu") || LEG === "capscan";
  const patch = GPU_LEG
    ? { groundEngine: "new", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 }
    : { groundEngine: "classic", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 };
  summary.devicePatched = await patchDevice(patch);
  await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
  await sleep(4000);
  summary.reloginAfterPatch = await loginAs("retvet");

  const inGround = await enterGround();
  summary.enteredGround = inGround;
  if (!inGround) throw new Error("never entered the ground");

  if (GPU_LEG) {
    const g = await waitFor(async () => { const s = await gpuProbe(); return s && s.state === "on" ? s : null; }, 90000, "gpu on");
    summary.gpuState = g ? "on" : (await gpuProbe())?.state ?? "unknown";
    summary.depthBits = g?.depthBits ?? null;
  } else {
    await sleep(3000);
    summary.gpuState = (await gpuProbe())?.state ?? "unknown";
  }
  summary.buffer = await bufferProbe();

  // ---------- CAP SCAN (diagnostic leg): fps vs buffer pixels -----
  // Holds the hero still with a slow turn at each forced cap rung.
  // If fps scales with pixels, the scene is fill-bound; if it does
  // not move, the main thread is the wall. Decides where fixes aim.
  if (LEG === "capscan") {
    const setCap = (px) => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); if (!c || !c.__ground.setGpuCapPx) return false; c.__ground.setGpuCapPx(${px}); return true; })()`).catch(() => false);
    const scan = [];
    await down("ArrowRight");
    for (const capPx of [800000, 500000, 350000, 150000]) {
      await setCap(capPx);
      await sleep(2500);
      const f0 = await evaluate(page, `new Promise((res) => { let n = 0; const t0 = performance.now(); const tick = () => { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(tick); else res({ frames: n, ms: Math.round(performance.now() - t0) }); }; requestAnimationFrame(tick); })`, true).catch(() => null);
      const buf = await bufferProbe();
      const gpu = await gpuProbe();
      scan.push({ capPx, bufferPx: buf?.px ?? null, rafFps: f0 ? +(f0.frames / (f0.ms / 1000)).toFixed(2) : null, viewFps: await fpsProbe(), submitMs: gpu?.submitMs ?? null });
      console.log(`[hard] capscan ${JSON.stringify(scan[scan.length - 1])}`);
    }
    await upKey("ArrowRight");
    await setCap(null);
    summary.capScan = scan;
    summary.exceptions = exceptions.slice(0, 10);
    await writeFile(`${OUT}${LEG}-${EXPECT_BUILD}.json`, JSON.stringify(summary, null, 2));
    console.log(JSON.stringify({ leg: LEG, capScan: scan }, null, 2));
    process.exit(0);
  }
  // The height-window rebake's core cost, measured in the page
  // itself: 193×193 groundHeightAt calls is one full rebake.
  summary.rebakeHeightMs = await probeEval((g) => {
    const t = g.terrain ? g.terrain() : null;
    if (!t || !t.heightAt) return null;
    const t0 = performance.now();
    let acc = 0;
    for (let j = 0; j < 193; j++) for (let i = 0; i < 193; i++) acc += t.heightAt(i * 2.5 - 240, j * 2.5 - 240);
    return { ms: Math.round(performance.now() - t0), acc: Math.round(acc) };
  });
  summary.sceneAtSpawn = await sceneProbe();
  summary.firePadAtSpawn = await auditEl("ground-fire");
  summary.spawnPose = await poseProbe();
  // Clear the adjutant card / coach marks so the spawn frame is the
  // bare ground — the side-by-side Hans grades must be scene vs scene.
  await dismissOverlays(4);
  await sleep(1500);
  await shot(`${LEG}-${EXPECT_BUILD}-spawn.png`);

  // rAF ledger: every frame delta with its elapsed offset.
  await evaluate(page, `(() => { window.__hard = { d: [], t0: performance.now(), last: performance.now() }; const tick = (now) => { const a = window.__hard; a.d.push([Math.round(now - a.t0), Math.round((now - a.last) * 10) / 10]); a.last = now; if (a.d.length < 30000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return true; })()`).catch(() => null);
  const ledgerStart = Date.now();

  // Idle picture pair — the scene's own noise floor.
  const idle0 = await picGrid();
  await sleep(2500);
  const idle1 = await picGrid();
  summary.idlePicDiff = gridDiff(idle0, idle1);

  // ---------- DRIVE phase: corridor run, out-and-back legs ---------
  // W forward, 180° turn (yaw rate 1.9 rad/s → ~1.65 s of ArrowRight),
  // W forward… Distance accrues in both directions; the height-window
  // rebake fires every 40 m of travel, so spikes in the rAF ledger
  // can be counted against metres travelled.
  const DRIVE_MS = LEG.startsWith("gpu") ? (LEG.endsWith("-nt") ? 45000 : 84000) : 24000;
  const samples = [];
  const driveT0 = Date.now();
  let legIdx = 0;
  await down("KeyW");
  let nextTurnAt = 14000;
  let lastPose = await poseProbe();
  let distM = 0;
  const gridMarks = [];
  let nextGridAt = 20000;
  while (Date.now() - driveT0 < DRIVE_MS) {
    await sleep(1000);
    const el = Date.now() - driveT0;
    if (el >= nextTurnAt) {
      await upKey("KeyW");
      await down("ArrowRight");
      await sleep(1700);
      await upKey("ArrowRight");
      await down("KeyW");
      legIdx++;
      nextTurnAt += 14000;
    }
    const [pose, fps, gpu, buf] = await Promise.all([poseProbe(), fpsProbe(), gpuProbe(), bufferProbe()]);
    if (pose && lastPose) distM += Math.hypot(pose.x - lastPose.x, pose.z - lastPose.z);
    if (pose) lastPose = pose;
    samples.push({ t: el, phase: "drive", leg: legIdx, pose: pose ? { x: +pose.x.toFixed(1), z: +pose.z.toFixed(1) } : null, distM: +distM.toFixed(1), fps, submitMs: gpu?.submitMs ?? null, gpuState: gpu?.state ?? null, autoCap: gpu?.autoCap ?? null, cap: gpu?.cap ?? null, bufferPx: buf?.px ?? null });
    if (el >= nextGridAt) { gridMarks.push({ at: el, grid: await picGrid() }); nextGridAt += 20000; }
  }
  await upKey("KeyW");
  summary.drive = { ms: DRIVE_MS, distM: +distM.toFixed(1), samples };
  summary.drivePicDiffs = gridMarks.map((m, i) => ({ at: m.at, vsIdle: gridDiff(idle1, m.grid), vsPrev: i ? gridDiff(gridMarks[i - 1].grid, m.grid) : null }));
  await shot(`${LEG}-${EXPECT_BUILD}-drive-end.png`);

  // ---------- FIGHT phase (gpu legs only): the First-fight door ---
  // The ground carries a fight-start door; tapping it spawns five
  // Chorus outside the weapons band and they advance on the hero.
  if (LEG.startsWith("gpu")) {
    // Coverage-aware door taps with retries: a bare centre tap was
    // eaten in the baseline run (adjutant card / slow frame).
    let live = null;
    for (let attempt = 0; attempt < 4 && !live; attempt++) {
      await dismissOverlays(3);
      const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-fight-start"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, covered: !!top && top !== e && !e.contains(top) }; })()`).catch(() => null);
      summary.fightDoor = door ? { present: true, covered: door.covered } : { present: false };
      if (door && !door.covered) await T(door.x, door.y);
      live = await waitFor(async () => { const f = await fightProbe(); return f && f.phase === "fighting" ? f : null; }, 15000, `fight live (attempt ${attempt})`);
    }
    summary.fightWentLive = !!live;
    const fight0 = live || await fightProbe();
    summary.fightAtStart = fight0 ? { phase: fight0.phase, alive: fight0.alive, members: fight0.members.length } : null;
    summary.packAtFight = await packProbe();
    const fsamples = [];
    const fT0 = Date.now();
    const FIGHT_MS = 36000;
    let shots0 = await shotsProbe();
    let hailed = false;
    let nearestEver = null;
    while (Date.now() - fT0 < FIGHT_MS) {
      const [pose, f] = await Promise.all([poseProbe(), fightProbe()]);
      let nearest = null;
      if (pose && f && f.members) {
        for (const m of f.members) {
          if (m.hp01 <= 0) continue;
          const d = Math.hypot(m.x - pose.x, m.z - pose.z);
          if (!nearest || d < nearest.d) nearest = { d, m };
        }
      }
      if (nearest) {
        nearestEver = nearestEver === null ? nearest.d : Math.min(nearestEver, nearest.d);
        const desired = Math.atan2(nearest.m.x - pose.x, nearest.m.z - pose.z);
        let err = desired - pose.yaw;
        while (err > Math.PI) err -= 2 * Math.PI;
        while (err < -Math.PI) err += 2 * Math.PI;
        if (err > 0.25) { await down("ArrowRight"); await upKey("ArrowLeft"); }
        else if (err < -0.25) { await down("ArrowLeft"); await upKey("ArrowRight"); }
        else { await upKey("ArrowLeft"); await upKey("ArrowRight"); }
        if (nearest.d > 12 && Math.abs(err) < 0.7) await down("KeyW"); else await upKey("KeyW");
        // Fire by HOLDING THE PAD (fps-fight-check's proven input):
        // a touch hold on the ground-fire pad's centre inside the
        // weapons band. The Chorus standoff ring sits ~40 m, so the
        // band edge — not 35 m — is the trigger.
        if (nearest.d < 48) {
          const pad = await auditEl("ground-fire");
          if (pad.present && !summary.padHeld) {
            await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pad.cx, y: pad.cy, id: 9 }] }).catch(() => null);
            summary.padHeld = true;
          }
        } else if (summary.padHeld) {
          await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => null);
          summary.padHeld = false;
        }
        if (!hailed && nearest.d < 40) {
          hailed = true;
          await probeEval((g) => (g.hail ? g.hail("attack my target") : null)).catch(() => null);
        }
      }
      await sleep(700);
      const [fps, gpu, f2, shots, buf2] = await Promise.all([fpsProbe(), gpuProbe(), fightProbe(), shotsProbe(), bufferProbe()]);
      fsamples.push({ t: Date.now() - fT0, fps, submitMs: gpu?.submitMs ?? null, autoCap: gpu?.autoCap ?? null, cap: gpu?.cap ?? null, bufferPx: buf2?.px ?? null, phase: f2?.phase ?? null, alive: f2?.alive ?? null, heroHp01: f2?.heroHp01 ?? null, heroShots: f2?.heroShots ?? null, heroHits: f2?.heroHits ?? null, shotsFired: shots, nearestM: nearest ? +nearest.d.toFixed(1) : null });
    }
    for (const k of ["KeyW", "ArrowLeft", "ArrowRight", "Space"]) await upKey(k);
    if (summary.padHeld) { await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => null); summary.padHeld = false; }
    summary.fight = { ms: FIGHT_MS, samples: fsamples, nearestEverM: nearestEver, shotsDelta: (await shotsProbe()) - (shots0 ?? 0) };
    summary.fightGateText = ((await bodyText().catch(() => "")) || "").split("\n").filter((l) => /suppl|pack|load/i.test(l)).slice(0, 4);
    summary.firePadAfterFight = await auditEl("ground-fire");
    summary.sceneAfterFight = await sceneProbe();
    await shot(`${LEG}-${EXPECT_BUILD}-fight-end.png`);
  }

  const raf = await evaluate(page, `window.__hard ? window.__hard.d : []`).catch(() => []);
  summary.rafLedgerMs = Date.now() - ledgerStart;
  const deltas = raf.map(([, d]) => d);
  const sorted = [...deltas].sort((a, b) => a - b);
  const pct = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null;
  const spikes = raf.filter(([, d]) => d > 34);
  summary.raf = {
    frames: deltas.length,
    meanDelta: deltas.length ? +(deltas.reduce((a, b) => a + b, 0) / deltas.length).toFixed(2) : null,
    p50: pct(0.5), p90: pct(0.9), p99: pct(0.99),
    worst5: [...deltas].sort((a, b) => b - a).slice(0, 5),
    spikeCount34: spikes.length,
    spikes: spikes.slice(0, 60),
  };
  summary.probeErr = probeErr;
} catch (e) {
  summary.error = String(e && e.message || e).slice(0, 300);
}
summary.exceptions = exceptions.slice(0, 10);
await writeFile(`${OUT}${LEG}-${EXPECT_BUILD}.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ leg: summary.leg, build: summary.build, loggedIn: summary.loggedIn, enteredGround: summary.enteredGround, gpuState: summary.gpuState, buffer: summary.buffer, driveDistM: summary.drive?.distM, fight: summary.fight ? { nearest: summary.fight.nearestEverM, shotsDelta: summary.fight.shotsDelta } : undefined, raf: summary.raf, error: summary.error ?? null }, null, 2));
process.exit(0);
