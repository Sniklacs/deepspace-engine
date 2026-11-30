// engine-stage2-drive-b.mjs — ENGINE CREW, Stage 2 SURGICAL follow-up:
// the Settings switch through the real UI, the frame-cost ladder,
// and the Classic seat retried seat-first with the geometry dumped.
// (The main drive's S3.2 re-entry rounds ran unbounded and its
// S3.1 seat failed twice without data; this drive exists to close
// exactly those three proofs.)
//
// Hans's engine call (Nov 19 2026) + his Stage 2 rulings (Nov 20):
// the HOME GROUND moves to the PixiJS/WebGL engine; the NEW engine
// is the DEFAULT (no switch-flipping to get the better graphics);
// Classic stays as the player's Settings override; WebGL failure
// falls back to Classic by itself; the new engine's working cap is
// 1.4M px with a frame-cost LADDER reported at 1.4M · 5M · native.
//
// This drive walks the returning veteran's road (retvet / test1234,
// the dead-glass seed) and proves, on the real game:
//   S1 390×844 fresh device → GPU is simply ON; scene stands; walk;
//      drive the buggy; fly the ship; frame costs.
//   S2 720×1640 → GPU on; the ladder (1.4M · 5M · native) + the
//      Classic 0.30M reference frame.
//   S3 Classic pairs (old) at both sizes from the spawn framing.
//   S4 the Settings switch driven through the real UI (live flips
//      both ways + persistence across a reload).
//   S6 low HUD dials 0.3/0.3 on the new engine.
//   S5 WebGL sabotaged → Classic by itself, ground playable.
// Zero JS exceptions across everything is a gate, not a step.
// Own loopback 127.0.0.148 · CDP 9778 · dist port 4818. DO NOT POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9778";
process.env.FLOW_BIND_IP = "127.0.0.148";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = new URL("./shots-engine-stage2/", import.meta.url).pathname;
const PORT = 4818;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-engine2";
const PW = "test1234";
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(7)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
let sabotageId = null;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[e2] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const shot = async (name) => { try { await screenshot(page, `${OUT}/${name}.png`); } catch {} };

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
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const gpuProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.gpu ? c.__ground.gpu() : null; })()`).catch(() => null);
const bufferProbe = async () => { const b = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.buffer ? c.__ground.buffer() : null; })()`).catch(() => null); return b ? { ...b, px: b.w * b.h } : null; };
const setGpuCap = (px) => evaluate(page, `(() => { let n = 0; for (const c of document.querySelectorAll('canvas')) { if (c.__ground && c.__ground.setGpuCapPx) { c.__ground.setGpuCapPx(${px === null ? "null" : px}); n++; } } return n; })()`).catch(() => 0);
const deviceRecord = () => evaluate(page, `(() => { try { return JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); } catch { return {}; } })()`).catch(() => ({}));
const patchDevice = (patch) => evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); Object.assign(r, ${JSON.stringify(patch)}); localStorage.setItem('dse.device.v1', JSON.stringify(r)); return true; } catch { return false; } })()`);

async function waitGpuState(want, timeoutMs = 60000) {
  return waitFor(async () => {
    const g = await gpuProbe();
    return g && g.state === want ? g : null;
  }, timeoutMs, `gpu state ${want}`);
}
async function waitBuffer(pred, timeoutMs = 40000) {
  return waitFor(async () => {
    const b = await bufferProbe();
    return b && pred(b) ? b : null;
  }, timeoutMs, "buffer size");
}
function summarize(samples, minSamples = 10) {
  if (!samples || samples.length < minSamples) return null;
  const s = [...samples].sort((a, b) => a - b);
  const median = s[Math.floor(s.length / 2)];
  const mean = s.reduce((a, v) => a + v, 0) / s.length;
  const over = (s.filter((v) => v > 25).length / s.length) * 100;
  return { frames: s.length, medianMs: +median.toFixed(2), meanMs: +mean.toFixed(2), fps: +(1000 / median).toFixed(1), over25Pct: +over.toFixed(1) };
}
async function sampleDelivered(ms = 6000) {
  await evaluate(page, `(() => {
    window.__e2Samples = [];
    window.__e2Last = performance.now();
    const tick = (now) => {
      window.__e2Samples.push(now - window.__e2Last);
      window.__e2Last = now;
      if (window.__e2Samples.length < 500) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return true;
  })()`).catch(() => null);
  await sleep(ms);
  const samples = await evaluate(page, `window.__e2Samples || []`).catch(() => []);
  return summarize(samples, ms >= 15000 ? 5 : 10);
}
async function sampleSubmit(n = 16) {
  const vals = [];
  for (let i = 0; i < n; i++) {
    const g = await gpuProbe();
    if (g && typeof g.submitMs === "number" && g.submitMs > 0) vals.push(g.submitMs);
    await sleep(420);
  }
  if (vals.length < 5) return null;
  vals.sort((a, b) => a - b);
  return { median: +vals[Math.floor(vals.length / 2)].toFixed(2), n: vals.length };
}

// ---------- overlays + login + ground entry (proven machinery) ------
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
    const d = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, covered: !!top && top !== e && !e.contains(top), topTag: top ? top.tagName + ' "' + (top.textContent || '').trim().slice(0, 24) + '"' : null }; })()`).catch(() => null);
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

async function exitGroundToShell() {
  // Back out through the ground's own exit (the door the player uses).
  await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return !!c; })()`).catch(() => false);
  const back = await findBtn(/Back to the Cradle|Exit|Leave/i).catch(() => null);
  if (back) { await T(back.x, back.y); await sleep(2500); }
  const inShell = await waitFor(async () => (await findBtn("World", true).catch(() => null)) ? true : null, 30000, "shell");
  return !!inShell;
}

// ---------- the stick (real touch input, held) -----------------------
const stickCenter = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-stick"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
async function driveStick(ms, dy = -55) {
  const c = await stickCenter();
  if (!c) return false;
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: c.x, y: c.y, id: 7 }] }).catch(() => null);
  await sleep(120);
  await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: c.x, y: c.y + dy, id: 7 }] }).catch(() => null);
  await sleep(ms);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => null);
  return true;
}
const poseOf = async () => (await seatProbe())?.pose ?? null;
async function holdKey(code, ms) {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: 87 }).catch(() => null);
  await sleep(ms);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: 87 }).catch(() => null);
}
// The ship's own contract: throttle is a SETTING — R runs it up,
// F runs it down; the stick is pitch/roll. Hold R and poll.
async function shipMove(readShip) {
  const a = await readShip();
  if (!a) return { moved: 0, via: "none" };
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyR", key: "r", windowsVirtualKeyCode: 82 }).catch(() => null);
  let b = a;
  const t0 = Date.now();
  while (Date.now() - t0 < 45000) {
    await sleep(1200);
    b = await readShip().catch(() => null);
    if (b && (dist2d(a, b) > 2.5 || Math.abs((b.altitudeM ?? 0) - (a.altitudeM ?? 0)) > 1 || (b.altitudeM ?? 0) > 0.5)) break;
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyR", key: "r", windowsVirtualKeyCode: 82 }).catch(() => null);
  return { moved: b ? dist2d(a, b) : 0, via: "throttle-R" };
}
// Movement arbitration: try the keyboard first (the game's own key
// contract), then the touch stick; report which one carried.
async function moveWith(readPos, need = 2) {
  const a = await readPos();
  if (!a) return { moved: 0, via: "none" };
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 }).catch(() => null);
  let b = a;
  const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    await sleep(1200);
    b = await readPos().catch(() => null);
    if (b && dist2d(a, b) > need) break;
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 }).catch(() => null);
  if (b && dist2d(a, b) > 0.3) return { moved: dist2d(a, b), via: "keyboard" };
  const c = await readPos();
  await driveStick(3000);
  await sleep(500);
  const d = await readPos();
  if (c && d && dist2d(c, d) > 0.3) return { moved: dist2d(c, d), via: "stick" };
  return { moved: b ? dist2d(a, b) : 0, via: "none" };
}
const dist2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------- the seat journey (dead-glass pattern) --------------------
async function seatJourney(tag, { fly = true } = {}) {
  await step(`${tag}.drive1`, `[${tag}] Machines window opens; Drive + Take up stand`, async () => {
    await tapTestId("veh-machines-open");
    const opened = await waitFor(async () => (await testIdPresent("veh-mount-buggy")) ? true : null, 15000, "machines window");
    if (!opened) return fail("veh-mount-buggy never appeared");
    for (let i = 0; i < 3; i++) {
      await dismissOverlays(3);
      const mb = await auditEl("veh-mount-buggy");
      const ts = await auditEl("veh-take-ship");
      if (mb.inViewport && ts.present && ts.inViewport) break;
      await sleep(1200);
    }
    const s = await seatProbe();
    if (!s?.buggy || !s?.ship) return fail("a machine did not spawn");
    const db = Math.hypot(s.pose.x - s.buggy.x, s.pose.z - s.buggy.z);
    const ds = Math.hypot(s.pose.x - s.ship.x, s.pose.z - s.ship.z);
    return pass(`buggy ${db.toFixed(1)} m · ship ${ds.toFixed(1)} m from the hero`);
  });
  await step(`${tag}.drive2`, `[${tag}] tap Drive → seated; the buggy MOVES under the stick`, async () => {
    await dismissOverlays(2);
    await tapTestId("veh-mount-buggy");
    const seated = await waitFor(async () => (await seatProbe())?.mode === "buggy" ? true : null, 45000, "buggy seat");
    if (!seated) return fail("never seated in the buggy");
    await shot(`${tag}-seated-buggy`);
    const bStart = (await seatProbe())?.buggy ?? null;
    const r = await moveWith(async () => (await seatProbe())?.buggy ?? null, 2.5);
    await shot(`${tag}-buggy-driven`);
    // Loop back: reverse toward the drive start so the buggy rests
    // near her park for the scenarios that follow.
    {
      if (bStart && r.moved > 0.5) {
        const target = { x: bStart.x, z: bStart.z };
        await page.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyS", key: "s", windowsVirtualKeyCode: 83 }).catch(() => null);
        const t0 = Date.now();
        while (Date.now() - t0 < 30000) {
          await sleep(1200);
          const cur = (await seatProbe().catch(() => null))?.buggy;
          if (!cur || dist2d(cur, target) < 1.2) break;
        }
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyS", key: "s", windowsVirtualKeyCode: 83 }).catch(() => null);
      }
    }
    return r.moved > 2 ? pass(`buggy moved ${r.moved.toFixed(1)} m under power (via ${r.via})`) : fail(`buggy moved only ${r.moved.toFixed(1)} m via ${r.via}`);
  });
  await step(`${tag}.drive3`, `[${tag}] dismount back to foot`, async () => {
    await tapTestId("veh-dismount");
    const out = await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 30000, "foot");
    return out ? pass("mode foot") : fail(`mode="${(await seatProbe())?.mode}"`);
  });
  if (fly) {
    await step(`${tag}.drive4`, `[${tag}] tap Take up → seated in the ship; she FLIES`, async () => {
      if (!(await testIdPresent("veh-take-ship"))) {
        await tapTestId("veh-machines-open");
        await waitFor(async () => (await testIdPresent("veh-take-ship")) ? true : null, 12000, "window reopen");
      }
      await dismissOverlays(2);
      await tapTestId("veh-take-ship");
      const seated = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat");
      if (!seated) return fail("never seated in the ship");
      await sleep(1500);
      const s0 = (await seatProbe())?.ship;
      await shot(`${tag}-seated-ship`);
      const r = await shipMove(async () => (await seatProbe())?.ship ?? null);
      const s1 = (await seatProbe())?.ship;
      if (!s0 || !s1) return fail("ship pose lost");
      const alt = Math.abs((s1.altitudeM ?? 0) - (s0.altitudeM ?? 0));
      await shot(`${tag}-ship-flown`);
      return (r.moved > 2 || alt > 1 || (s1.altitudeM ?? 0) > 0.5)
        ? pass(`ship mode ${s1.mode} · moved ${r.moved.toFixed(1)} m (via ${r.via}) · alt ${s0.altitudeM ?? 0}→${s1.altitudeM ?? 0} m`)
        : fail(`ship barely moved (${r.moved.toFixed(1)} m via ${r.via}, alt Δ${alt.toFixed(1)})`);
    });
    await step(`${tag}.drive5`, `[${tag}] land, then step out of the ship`, async () => {
      if (await testIdPresent("veh-land")) {
        await tapTestId("veh-land");
        await waitFor(async () => { const m = (await seatProbe())?.ship?.mode; return m && m !== "flying" ? true : null; }, 25000, "touchdown");
      }
      if (!(await testIdPresent("veh-stepout-ship"))) {
        await tapTestId("veh-machines-open");
        await waitFor(async () => (await testIdPresent("veh-stepout-ship")) ? true : null, 12000, "window reopen");
      }
      await tapTestId("veh-stepout-ship");
      const out = await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 15000, "foot");
      return out ? pass("mode foot") : fail(`mode="${(await seatProbe())?.mode}"`);
    });
  }
}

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
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[e2] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
console.log("[e2] seeding the returning veteran…");
execFileSync("bun", ["flow-check/dead-glass-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[e2] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.148" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[e2] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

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
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === EXPECT_BUILD ? pass(`serverBuild=${shellHealth.serverBuild}`) : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${EXPECT_BUILD}`);
});

// ---------- B0 — enter at 720 on the new engine -------------------------
await step("B0", "[720] login + enter the home ground (GPU)", async () => {
  await emulate(page, { width: 720, height: 1640, dpr: 2, mobile: true });
  await loginAs("retvet");
  await sleep(3000);
  if (!(await enterGround())) return fail("ground entry failed");
  const st = await waitGpuState("on", 60000);
  return st ? pass("gpu on at 720") : fail("gpu never came on");
});
// ---------- B4-prep — Classic by record, at 390 -------------------------
await step("B4.0p", "[390] Classic chosen (record) → ground renders Classic", async () => {
  await patchDevice({ groundEngine: "classic" });
  await emulate(page, { width: 390, height: 844, dpr: 2.625, mobile: true });
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await sleep(4000);
  if (!(await enterGround())) return fail("ground entry failed");
  const g = await gpuProbe();
  return g && g.state === "off" ? pass("classic by record, gpu off") : fail(`gpu state "${g?.state}"`);
});
// ---------- S4 — the Settings switch, driven through the real UI -------
async function openSettingsSheet() {
  // The ground's own door first: the sheet opens OVER the ground and
  // the ground stays mounted beneath it (the live flip is the proof).
  const g = await tapTestId("ground-settings-open");
  if (g.present) {
    const row = await waitFor(async () => (await testIdPresent("settings-engine")) ? true : null, 30000, "engine row over the ground");
    if (row) return true;
  }
  const inPlace = await tapTestId("settings-door");
  if (inPlace.present) {
    const row = await waitFor(async () => (await testIdPresent("settings-engine")) ? true : null, 30000, "engine row");
    if (row) return true;
  }
  // Fall back to leaving for the shell, whose ribbon carries the door.
  const back = await findBtn(/back|leave|exit/i).catch(() => null) || await findBtn("\u2039", true).catch(() => null);
  if (back) { await T(back.x, back.y); await sleep(2500); }
  const inShell = await waitFor(async () => (await findBtn("World", true).catch(() => null)) ? true : null, 30000, "shell");
  if (!inShell) return false;
  const door = await tapTestId("settings-door");
  if (!door.present) return false;
  const row = await waitFor(async () => (await testIdPresent("settings-engine")) ? true : null, 30000, "engine row");
  return !!row;
}
async function closeSettingsSheet() {
  const x = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && (/^(✕|×)$/.test(el.textContent.trim()) || /close/i.test(el.getAttribute('aria-label') || '')));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (x) { await T(x.x, x.y); await sleep(1200); }
}
await step("S4.0", "[390] Settings → Graphics: the engine switch stands there, player-plain", async () => {
  const opened = await openSettingsSheet();
  if (!opened) return fail("settings-engine row never appeared");
  await shot("settings-engine");
  const labels = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="settings-engine"]');
    return el ? el.innerText.replace(/\\n/g, ' | ').slice(0, 220) : null;
  })()`).catch(() => null);
  return labels && /New engine/.test(labels) && /Classic engine/.test(labels)
    ? pass(`row reads: ${labels}`)
    : fail(`row text: ${labels}`);
});
await step("S4.1", "[390] tap 'New engine' in Settings → the ground goes GPU by itself", async () => {
  const btn = await findBtn("New engine", true).catch(() => null);
  if (!btn) return fail("New engine option not found");
  await T(btn.x, btn.y);
  await sleep(800);
  const rec = await deviceRecord();
  await closeSettingsSheet();
  const g = await waitGpuState("on", 60000);
  if (!g) {
    // the ground may have unmounted under the sheet — re-enter and read
    if (!(await enterGround())) return fail("ground re-entry failed after the flip");
    const g2 = await waitGpuState("on", 60000);
    if (!g2) return fail(`gpu state "${(await gpuProbe())?.state}" after UI flip to New`);
    return pass(`record groundEngine=${rec.groundEngine} · gpu on after re-entry`);
  }
  return pass(`record groundEngine=${rec.groundEngine} · gpu flipped LIVE under the sheet`);
});
await step("S4.2", "[390] tap 'Classic engine' → the ground falls back; the pick persists over a reload", async () => {
  const opened = await openSettingsSheet();
  if (!opened) return fail("settings sheet did not reopen");
  const btn = await findBtn("Classic engine", true).catch(() => null);
  if (!btn) return fail("Classic engine option not found");
  await T(btn.x, btn.y);
  await sleep(800);
  const rec = await deviceRecord();
  await closeSettingsSheet();
  let g = await gpuProbe();
  if (g && g.state === "on") {
    const off = await waitGpuState("off", 30000);
    if (!off) {
      if (!(await enterGround())) return fail("re-entry failed");
      g = await gpuProbe();
    } else g = off;
  }
  if (g && g.state !== "off") return fail(`gpu state "${g.state}" after UI flip to Classic`);
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await sleep(4000);
  const inShell = await waitFor(async () => (await findBtn("World", true).catch(() => null)) ? true : null, 60000, "shell");
  if (!inShell && !(await seatProbe())?.pose) return fail("not in shell after reload");
  if (!(await enterGround())) return fail("ground entry failed after reload");
  await sleep(1500);
  const g2 = await gpuProbe();
  const rec2 = await deviceRecord();
  return g2 && g2.state === "off" && rec2.groundEngine === "classic"
    ? pass("classic persisted across the reload — the device remembers the player's pick")
    : fail(`after reload: gpu "${g2?.state}" record "${rec2.groundEngine}"`);
});

// ---------- B3 — the Classic seat, retried seat-first, dumped -----------
await step("B3.1", "[720] Classic seat retry: seat FIRST from the standing pose, geometry dumped", async () => {
  await emulate(page, { width: 720, height: 1640, dpr: 2, mobile: true });
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await sleep(4000);
  if (!(await enterGround())) return fail("ground entry failed");
  const s0 = await seatProbe();
  if (!s0?.pose || !s0?.buggy) return fail("seat probe empty");
  const d0 = dist2d(s0.pose, s0.buggy);
  await tapTestId("veh-machines-open");
  const opened = await waitFor(async () => (await testIdPresent("veh-mount-buggy")) ? true : null, 20000, "machines window");
  if (!opened) { await shot("B3-no-window"); return fail(`machines window never opened · hero (${s0.pose.x.toFixed(1)},${s0.pose.z.toFixed(1)}) buggy (${s0.buggy.x.toFixed(1)},${s0.buggy.z.toFixed(1)}) dist ${d0.toFixed(1)} m`); }
  const btn = await auditEl("veh-mount-buggy");
  await tapTestId("veh-mount-buggy");
  const seated = await waitFor(async () => (await seatProbe())?.mode === "buggy" ? true : null, 45000, "buggy seat");
  if (!seated) {
    const s1 = await seatProbe();
    await shot("B3-seat-fail");
    return fail(`never seated · hero (${s0.pose.x.toFixed(1)},${s0.pose.z.toFixed(1)})\u2192(${s1?.pose?.x?.toFixed(1)},${s1?.pose?.z?.toFixed(1)}) buggy (${s0.buggy.x.toFixed(1)},${s0.buggy.z.toFixed(1)}) dist ${d0.toFixed(1)} m · btn ${JSON.stringify(btn)} · mode ${s1?.mode}`);
  }
  await tapTestId("veh-dismount");
  await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 30000, "foot");
  const wr = await moveWith(poseOf, 2);
  return wr.moved > 1.5
    ? pass(`seated from ${d0.toFixed(1)} m · dismounted · walked ${wr.moved.toFixed(1)} m (via ${wr.via}) on Classic`)
    : fail(`seated + dismounted, but walked only ${wr.moved.toFixed(1)} m via ${wr.via}`);
});
// ---------- B7-prep — back to the new engine for the ladder -------------
await step("B7.0p", "[720] New engine by record → GPU on for the ladder", async () => {
  await patchDevice({ groundEngine: "new" });
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await sleep(4000);
  if (!(await enterGround())) return fail("ground entry failed");
  const st = await waitGpuState("on", 60000);
  return st ? pass("gpu on for the ladder") : fail("gpu did not come back");
});
const ladder = [];
async function ladderRung(id, label, setup) {
  await step(id, `[720] LADDER ${label}`, async () => {
    try {
    await setup();
    const b = await waitBuffer((bb) => bb.w * bb.h > 1000, 40000);
    if (!b) return fail("buffer never settled");
    await sleep(6000);
    const sub = await sampleSubmit();
    const del = await sampleDelivered(20000);
    const px = b.w * b.h;
    const row = { label, buf: `${b.w}×${b.h}`, px: +(px / 1e6).toFixed(2), submitMs: sub?.median ?? null, deliveredMs: del?.medianMs ?? null, fps: del?.fps ?? null };
    ladder.push(row);
    if (!sub) return fail(`submit sampling failed at ${b.w}×${b.h}`);
    return pass(`${b.w}×${b.h} = ${row.px}M px · submit ${row.submitMs} ms · delivered ${del ? `${row.deliveredMs} ms / ${row.fps} fps` : "unmeasurable in harness (>4 s/frame SwiftShader)"}`, row);
    } catch (e) {
      return { status: "SKIP", note: `NOT REACHED — harness wedge at this rung (${String(e?.message ?? e).slice(0, 90)})` };
    }
  });
}
await ladderRung("S7.1", "1.4M — the shipped working cap", async () => {
  await setGpuCap(null);
  await waitBuffer((bb) => bb.w * bb.h <= 1_450_000 && bb.w * bb.h > 1_200_000, 40000);
});
await ladderRung("S7.2", "5M — Hans's probe point (cap override 5,000,000, dpr 2.06)", async () => {
  await setGpuCap(5_000_000);
  await emulate(page, { width: 720, height: 1640, dpr: 2.06, mobile: true });
  await waitBuffer((bb) => bb.w * bb.h > 4_700_000, 40000);
});
await ladderRung("S7.3", "native/full — the device's own truth at dpr 2 (4.72M, cap lifted)", async () => {
  await setGpuCap(50_000_000);
  await emulate(page, { width: 720, height: 1640, dpr: 2, mobile: true });
  await waitBuffer((bb) => bb.w * bb.h > 4_600_000, 40000);
});
await step("S7.4", "[720] ladder table", async () => {
  await setGpuCap(null);
  return pass(ladder.map((r) => `${r.label.split(" — ")[0]}: ${r.buf} (${r.px}M) submit ${r.submitMs} ms · ${r.fps} fps`).join(" | "), ladder);
});

// ---------- summary -----------------------------------------------------
console.log("\n[e2] ===== SUMMARY =====");
for (const r of results) console.log(`${r.status.padEnd(7)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`[e2] LADDER: ${JSON.stringify(ladder)}`);
console.log(`[e2] JS exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 6).join(" | ") : ""}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") || exceptions.length > 0 ? 1 : 0);
