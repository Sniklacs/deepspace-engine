// engine-freeze-drive.mjs — ENGINE-FREEZE CREW (Nov 20 2026).
//
// Hans's phone report: on the home ground (production 681bc11, moto g
// play 2026) the hero does NOT move — footstep SFX play, the picture
// is frozen — while every SwiftShader harness drive walked fine.
// This drive discriminates the four suspects on the SAME live build:
//   backend (settled by source: Pixi 8.23 picks WebGL first) ·
//   input path (keyboard vs the real touch stick) · render-loop
//   cadence (rAF deltas + the view's own fps + submitMs) ·
//   state-vs-render (probe pose/body vs a perceptual grid of the
//   composited ground canvas — does the PICTURE move when the
//   STATE moves?).
//
// One leg per invocation (FREEZE_LEG), fresh profile each leg:
//   gpu390        390×844 dpr 2.625, no throttle — Stage 2 conditions
//   gpu-moto      360×820 dpr 2 (720×1640 buffer), CPU throttle 4×
//   gpu-moto-300k gpu-moto + probe cap forced to 300k px
//   classic-moto  gpu-moto conditions, device record = Classic
//   gpu-moto-touch gpu-moto, but the drive input is the TOUCH STICK
// Own loopback 127.0.0.150 · CDP 9780 · dist port 4820. DO NOT POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9780";
process.env.FLOW_BIND_IP = "127.0.0.150";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");
const sharp = (await import("sharp")).default;

const LEG = process.env.FREEZE_LEG || "gpu390";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = new URL("./freeze-evidence/", import.meta.url).pathname;
const PORT = 4820;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-freeze";
const PW = "test1234";
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const HOLD_MS = 14000;

const exceptions = [];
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
  console.log(`[fz] waitFor TIMEOUT: ${label}`);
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
const aliveProbe = () => evaluate(page, `(() => ({ canvases: document.querySelectorAll('canvas').length, ground: !![...document.querySelectorAll('canvas')].find(x => x.__ground), path: location.pathname, title: document.title }))()`).catch((e) => ({ error: String(e.message || e).slice(0, 120) }));
const seatProbe = () => probeEval((g) => (g.seat ? g.seat() : null));
const poseProbe = () => probeEval((g) => (g.pose ? g.pose() : null));
const bodyProbe = () => probeEval((g) => (g.body ? g.body() : null));
const fpsProbe = () => probeEval((g) => (g.fps ? g.fps() : null));
const gpuProbe = () => probeEval((g) => (g.gpu ? g.gpu() : null));
const bufferProbe = async () => { const b = await probeEval((g) => (g.buffer ? g.buffer() : null)); return b ? { ...b, px: b.w * b.h } : null; };
const setGpuCap = (px) => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); if (!c || !c.__ground.setGpuCapPx) return false; c.__ground.setGpuCapPx(${px}); return true; })()`).catch((e) => { if (!probeErr) probeErr = String(e.message || e).slice(0, 200); return null; });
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
  if ((await seatProbe())?.pose) return true;
  await dismissOverlays();
  const findDoor = async () => {
    const d = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, covered: !!top && top !== e && !e.contains(top) }; })()`).catch(() => null);
    if (d) return d;
    return await findBtn(/Step onto the home ground/i).catch(() => null);
  };
  let inG = null;
  for (let round = 0; round < 6 && !inG; round++) {
    if ((await seatProbe())?.pose) return true;
    await dismissOverlays(3);
    const door = await findDoor().catch(() => null);
    if (!door) { await sleep(3000); continue; }
    if (door.covered) { await sleep(1500); continue; }
    await T(door.x, door.y);
    inG = await waitFor(async () => (await seatProbe())?.pose ? true : null, 25000, `ground pose (round ${round})`);
  }
  if (inG) await sleep(2500);
  return !!inG;
}

// ---------- picture truth: a 24×24 quantized grid of the ground
// canvas's composited rect. Mean-abs-diff between grids is the
// motion signal; the idle pair measures the scene's own noise floor
// (ember breathing, flags) so a "frozen" call has a baseline.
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
console.log(`[fz] leg=${LEG} build=${EXPECT_BUILD} (dist prebuilt; FLOW_SKIP_BUILD honored)`);
execFileSync("bun", ["flow-check/dead-glass-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[fz] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.150" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[fz] /api/health serverBuild=${shellHealth?.serverBuild} (expected ${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
var page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
});

// ---------- leg configuration -----------------------------------------
const MOTO = LEG !== "gpu390";
if (LEG === "gpu390") await emulate(page, { width: 390, height: 844, dpr: 2.625 });
else await emulate(page, { width: 360, height: 820, dpr: 2 });
if (MOTO) await page.send("Emulation.setCPUThrottlingRate", { rate: 4 }).catch(() => {});

const summary = { leg: LEG, build: EXPECT_BUILD, healthBuild: shellHealth?.serverBuild ?? null };
try {
  const logged = await loginAs("retvet");
  summary.loggedIn = logged;
  if (!logged) throw new Error("login failed");

  if (LEG === "classic-moto") {
    const patched = await patchDevice({ groundEngine: "classic" });
    summary.devicePatched = patched;
    await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
    await sleep(4000);
    const back = await loginAs("retvet");
    summary.reloginAfterPatch = back;
  }

  const inGround = await enterGround();
  summary.enteredGround = inGround;
  if (!inGround) throw new Error("never entered the ground");

  if (LEG.startsWith("gpu")) {
    const g = await waitFor(async () => { const s = await gpuProbe(); return s && s.state === "on" ? s : null; }, 90000, "gpu on");
    summary.gpuState = g ? "on" : (await gpuProbe())?.state ?? "unknown";
    if (LEG === "gpu-moto-300k") {
      // The setter evaluate can lose a race with a multi-second
      // frame on the throttled page (CDP timeout) — re-assert until
      // the buffer itself confirms the cap landed.
      let b = null;
      for (let i = 0; i < 6 && !b; i++) {
        summary.capSetResult = await setGpuCap(300000);
        b = await waitFor(async () => { const bb = await bufferProbe(); return bb && bb.px <= 330000 ? bb : null; }, 12000, "300k buffer");
      }
      summary.bufferAfterCap = b;
    }
  } else {
    await sleep(3000);
    summary.gpuState = (await gpuProbe())?.state ?? "unknown";
  }
  summary.buffer = await bufferProbe();

  if (LEG === "gpu-moto-auto") {
    // THE FREEZE-GUARD PROOF: stand on the ground and watch the
    // working cap. Under moto-class starvation the guard should
    // walk the ladder down on its own (grace + sustained windows),
    // the buffer should follow, and the hold below then runs at
    // whatever cap the device earned.
    const steps = [];
    const w0 = Date.now();
    let lastCap = null;
    while (Date.now() - w0 < 60000) {
      const g = await gpuProbe();
      const b = await bufferProbe();
      const rec = { t: Date.now() - w0, autoCap: g?.autoCap ?? null, cap: g?.cap ?? null, bufferPx: b?.px ?? null, fps: await fpsProbe() };
      if (rec.autoCap !== lastCap) { steps.push(rec); lastCap = rec.autoCap; }
      if (rec.autoCap === 350000) { steps.push({ ...rec, floor: true }); break; }
      await sleep(2000);
    }
    summary.autoSteps = steps;
    summary.bufferAfterAuto = await bufferProbe();
  }

  // rAF cadence recorder (the page's own clock, independent of the view).
  await evaluate(page, `(() => { window.__fz = { d: [], last: performance.now() }; const tick = (now) => { const a = window.__fz.d; a.push(Math.round((now - window.__fz.last) * 10) / 10); window.__fz.last = now; if (a.length < 4000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return true; })()`).catch(() => null);

  // Idle picture pair — the scene's own noise floor.
  const idle0 = await picGrid();
  await sleep(2500);
  const idle1 = await picGrid();
  summary.idlePicDiff = gridDiff(idle0, idle1);

  // The hold — TWO phases: forward 10 s, then REVERSE 10 s back
  // toward the start framing. The picture grids ride along: a LIVE
  // picture's diff-vs-first rises on the way out and FALLS BACK
  // toward the idle floor on the way home; a FROZEN picture's diff
  // stays wherever it stopped. State path is segmented the same way
  // so the two truths can be laid side by side.
  const PHASE_MS = 10000;
  const TOTAL_MS = PHASE_MS * 2;
  const useTouch = LEG === "gpu-moto-touch";
  let stickC = null;
  const keyEvt = (type, code, vk) => page.send("Input.dispatchKeyEvent", { type, code, key: code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: vk }).catch(() => null);
  const stickTo = (dy) => stickC ? page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: stickC.x, y: stickC.y + dy, id: 7 }] }).catch(() => null) : Promise.resolve();
  if (useTouch) {
    stickC = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-stick"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    summary.stickFound = !!stickC;
    if (stickC) {
      await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: stickC.x, y: stickC.y, id: 7 }] }).catch(() => null);
      await sleep(150);
      await stickTo(-55);
    }
  } else {
    await keyEvt("keyDown", "KeyW", 87);
  }
  const samples = [];
  const grids = [{ at: 0, grid: idle1 }];
  const t0 = Date.now();
  let nextGridAt = 5000;
  let reversed = false;
  while (Date.now() - t0 < TOTAL_MS) {
    await sleep(1000);
    const el = Date.now() - t0;
    if (!reversed && el >= PHASE_MS) {
      reversed = true;
      if (useTouch) await stickTo(55);
      else { await keyEvt("keyUp", "KeyW", 87); await keyEvt("keyDown", "KeyS", 83); }
    }
    const [pose, body, fps, gpu] = await Promise.all([poseProbe(), bodyProbe(), fpsProbe(), gpuProbe()]);
    const alive = pose ? undefined : await aliveProbe();
    samples.push({ t: el, phase: reversed ? "S" : "W", pose: pose ? { x: +pose.x.toFixed(2), z: +pose.z.toFixed(2), yaw: +pose.yaw.toFixed(2) } : null, body: body ? { x: +body.x.toFixed(2), z: +body.z.toFixed(2), vx: +body.vx.toFixed(2), vz: +body.vz.toFixed(2) } : null, fps, submitMs: gpu?.submitMs ?? null, gpuState: gpu?.state ?? null, autoCap: gpu?.autoCap ?? null, cap: gpu?.cap ?? null, ...(alive ? { alive } : {}) });
    if (el >= nextGridAt) { grids.push({ at: el, grid: await picGrid() }); nextGridAt += 5000; }
    if (useTouch && stickC && el % 3000 < 1100) await stickTo(reversed ? 55 : -55);
  }
  if (useTouch) await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => null);
  else await keyEvt("keyUp", "KeyS", 83);
  grids.push({ at: TOTAL_MS, grid: await picGrid() });

  const raf = await evaluate(page, `window.__fz ? window.__fz.d : []`).catch(() => []);
  summary.samples = samples;
  const poses = samples.filter((s) => s.pose);
  if (poses.length >= 2) {
    let path = 0;
    for (let i = 1; i < poses.length; i++) path += Math.hypot(poses[i].pose.x - poses[i - 1].pose.x, poses[i].pose.z - poses[i - 1].pose.z);
    const a = poses[0].pose, b = poses[poses.length - 1].pose;
    summary.pathM = +path.toFixed(2);
    summary.displacementM = +Math.hypot(b.x - a.x, b.z - a.z).toFixed(2);
    summary.meanSpeedMps = +(path / (TOTAL_MS / 1000)).toFixed(3);
    const seg = (ph) => { const ss = samples.filter((s) => s.pose && s.phase === ph); let p = 0; for (let i = 1; i < ss.length; i++) p += Math.hypot(ss[i].pose.x - ss[i - 1].pose.x, ss[i].pose.z - ss[i - 1].pose.z); return +p.toFixed(2); };
    summary.pathW = seg("W");
    summary.pathS = seg("S");
  }
  const fpsVals = samples.map((s) => s.fps).filter((v) => typeof v === "number");
  if (fpsVals.length) summary.fpsMedian = fpsVals.sort((a, b) => a - b)[Math.floor(fpsVals.length / 2)];
  const subVals = samples.map((s) => s.submitMs).filter((v) => typeof v === "number" && v > 0);
  if (subVals.length) summary.submitMsMedian = subVals.sort((a, b) => a - b)[Math.floor(subVals.length / 2)];
  if (raf.length > 5) {
    const s = [...raf].sort((a, b) => a - b);
    summary.raf = { n: s.length, p50: s[Math.floor(s.length * 0.5)], p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1], over100msPct: +((s.filter((v) => v > 100).length / s.length) * 100).toFixed(1), over500ms: s.filter((v) => v > 500).length };
  }
  summary.probeErr = probeErr;
  summary.picDiffs = grids.slice(1).map((g, i) => ({ atMs: g.at, vsPrev: gridDiff(grids[i].grid, g.grid), vsFirst: gridDiff(grids[0].grid, g.grid) }));
  summary.exceptions = exceptions.slice(0, 10);
  summary.exceptionCount = exceptions.length;
} catch (err) {
  summary.error = String(err.message || err).slice(0, 300);
  summary.exceptions = exceptions.slice(0, 10);
  summary.exceptionCount = exceptions.length;
}
await writeFile(`${OUT}/leg-${LEG}.json`, JSON.stringify(summary, null, 2));
console.log(`[fz] LEG ${LEG} DONE`);
console.log(JSON.stringify({ ...summary, samples: undefined, picDiffs: summary.picDiffs, raf: summary.raf }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
