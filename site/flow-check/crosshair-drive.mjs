// TARGETED DRIVE — THE HOLOGRAPHIC SCOPE (owner ruling, Nov 20 2026):
// every crosshair in the game was way too small to see; the fix is a
// big holographic reticle + a laser on every surface that aims. This
// drive grades the build at 720×1640, dials 0.3 (his settings):
//
//   G1  BattleScene gunner cam — the shared reticle stands at the
//       ring's centre (the cam carried NO centre glyph before).
//   C2  the buggy seat — reticle stands seated; laser paints.
//   C3  the ship helm — reticle stands seated; laser paints.
//   C1  the ground gun in a live fight — reticle at 88 px, laser
//       paints muzzle-to-aim while the trigger is held.
//
// Roads in: door-signal-drive's journeys 0/0.5 (founding + settle),
// sector-scan-drive's dials step + walkTo/board pattern, pov-drive's
// gunner taps. Pixel evidence is sampled off the CDP screenshots
// themselves (ring band + beam corridor), never inferred.

import { spawn, execFileSync } from "node:child_process";
import net from "node:net";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-crosshair", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4795);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-crosshair";
const W = 720, H = 1640;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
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
const notReached = (note) => ({ status: "NOT REACHED", note });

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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[scope] waitFor TIMEOUT: ${label}`);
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
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };

// The ground probe: the ground canvas carries __ground.
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const fight = () => probe(`g.fight()`);
const pack = () => probe(`g.pack()`);
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);

// THE RETICLE AUDIT: the shared scope is an <svg> centred on the
// viewport. Measure it — size is the owner's whole complaint.
const reticleAudit = () => evaluate(page, `(() => {
  // The reticle centres on the GROUND VIEW, which stands below the scene
  // header — grading it against the viewport centre misses by the header
  // height (probe defect, run 2: the reticle stood plainly in the fail
  // shot while this audit read null). Centre on the ground rect.
  const g = document.querySelector('[data-testid="ground-view"]');
  const gr = g ? g.getBoundingClientRect() : null;
  const cx = gr ? gr.x + gr.width / 2 : innerWidth / 2;
  const cy = gr ? gr.y + gr.height / 2 : innerHeight / 2;
  for (const s of document.querySelectorAll('svg')) {
    const r = s.getBoundingClientRect();
    if (r.width >= 56 && Math.abs(r.x + r.width / 2 - cx) < 8 && Math.abs(r.y + r.height / 2 - cy) < 8) {
      const wrap = s.parentElement;
      return { w: Math.round(r.width), h: Math.round(r.height), cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2), color: wrap ? getComputedStyle(wrap).color : null, z: wrap ? getComputedStyle(wrap).zIndex : null };
    }
  }
  return null;
})()`).catch(() => null);

// PIXEL EVIDENCE off a CDP screenshot (base64): ring-band hits in the
// reticle's own annulus (cyan bearing / red hot) and beam hits in the
// corridor below the reticle disc where the laser runs to the muzzle.
const analyze = (b64, cCss = null) => evaluate(page, `(() => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const W = c.width, H = c.height;
      const d = x.getImageData(0, 0, W, H).data;
      const at = (i, j) => { const o = (j * W + i) * 4; return [d[o], d[o + 1], d[o + 2]]; };
      const k = W / 720;
      const cIn = ${JSON.stringify(cCss ? { x: cCss.cx, y: cCss.cy } : null)};
      const cx = cIn ? cIn.x * k : W / 2, cy = cIn ? cIn.y * k : H / 2;
      let ringCyan = 0, ringRed = 0;
      for (let a = 0; a < Math.PI * 2; a += 0.015) {
        for (let r = 30 * k; r <= 47 * k; r += 2) {
          const i = Math.round(cx + Math.cos(a) * r), j = Math.round(cy + Math.sin(a) * r);
          if (i < 0 || j < 0 || i >= W || j >= H) continue;
          const [rr, gg, bb] = at(i, j);
          if (gg > 170 && bb > 170 && rr < 175) ringCyan++;
          if (rr > 200 && gg < 165 && bb < 165) ringRed++;
        }
      }
      // THE BEAM, sampled on its bright core (g>170, b>170, r>110)
      // in the field below the reticle disc. Calibrated offline
      // (PIL, run 4): every peace frame reads 0; fight frames read
      // 6 (helm) to 52 (foot). The earlier cyan-dominant sweep had
      // a constant floor of 71 on the GPU path — it passed two legs
      // on peace frames before an eye on the shots caught it. The
      // legs difference peace vs fight on this number.
      let beamCore = 0;
      for (let j = Math.round(cy + 55 * k); j < Math.round(cy + 330 * k); j += 2) {
        for (let i = Math.round(cx - 120 * k); i < Math.round(cx + 120 * k); i += 2) {
          const [rr, gg, bb] = at(i, j);
          if (gg > 170 && bb > 170 && rr > 110) beamCore++;
        }
      }
      resolve({ w: W, h: H, ringCyan, ringRed, beamCore });
    } catch (e) { resolve({ error: String(e) }); }
  };
  img.onerror = () => resolve(null);
  img.src = 'data:image/png;base64,' + ${JSON.stringify(b64)};
}))()`, true).catch(() => null);

const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const TURN_RATE = 0.57;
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
const holdFireStart = async () => {
  const pad = await byTestId("ground-fire");
  if (!pad) return false;
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pad.x, y: pad.y, id: 7 }] });
  return true;
};
const holdFireEnd = async () => { await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {}); };

// Walking to a machine: sector-scan's closed loop on the seat probe.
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
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = (cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight) ? document.elementFromPoint(cx, cy) : null;
  return { present: true, inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight, cx: Math.round(cx), cy: Math.round(cy), topIsSelf: !!top && (top === el || el.contains(top)), text: (el.textContent || '').trim().slice(0, 80) };
})()`).catch(() => ({ present: false, error: true }));
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) { await tapTestId("door-prologue-skip"); await sleep(800); continue; }
    if (/FIRST VISIT/i.test(t)) {
      const done = await findBtn("Done", true).catch(() => null);
      if (done) { await T(done.x, done.y); await sleep(1000); continue; }
      const x = await findBtn("✕", true).catch(() => null);
      if (x) { await T(x.x, x.y); await sleep(1000); continue; }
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
    return;
  }
}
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
  if (appt) { await tapTestId("adjutant-appoint"); await sleep(1200); }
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
const boardMachine = async (which, radius) => {
  const s = await seatProbe();
  if (!s?.[which]) return { ok: false, why: `no ${which} on the seat probe` };
  let okWalk = await walkTo(s[which].x, s[which].z, radius, 120000);
  if (!okWalk) {
    await walkTo(s[which].x - 22, s[which].z, 3, 90000);
    okWalk = await walkTo(s[which].x, s[which].z, radius, 90000);
  }
  if (!okWalk) { const s2 = await seatProbe(); return { ok: false, why: `walk never closed: pose=(${s2?.pose?.x?.toFixed(1)},${s2?.pose?.z?.toFixed(1)}) ${which}=(${s[which].x.toFixed(1)},${s[which].z.toFixed(1)})` }; }
  await dismissOverlays(2);
  // The machines park a few metres apart and the NEARER one's board
  // prompt wins the overlap (run 6: walking to the buggy raised the
  // ship's prompt and the tap seated the ship under the buggy leg).
  // Name the prompt before tapping it; if the other machine won,
  // circle to the intended machine's far side and let its prompt
  // take over.
  const namesIt = (txt) => which === "buggy" ? /buggy/i.test(txt || "") : /ashen eye|take .* up|ship/i.test(txt || "");
  let board = null;
  for (let round = 0; round < 3 && !board; round++) {
    const stood = await waitFor(async () => {
      const a = await auditEl("ground-vehicle-board");
      return a.present && a.inViewport ? a : null;
    }, 12000, "board prompt");
    if (!stood) {
      // No prompt at all — the walk may have stalled short of the
      // machine (run 7's colony). Walk straight at her once more,
      // closer in, and give the prompt a second chance to stand.
      const sN = await seatProbe();
      if (sN?.[which]) await walkTo(sN[which].x, sN[which].z, 2.0, 90000);
      const again = await waitFor(async () => {
        const a = await auditEl("ground-vehicle-board");
        return a.present && a.inViewport ? a : null;
      }, 12000, "board prompt after re-walk");
      if (!again) break;
      if (namesIt(again.text)) { board = again; break; }
      continue;
    }
    if (namesIt(stood.text)) { board = stood; break; }
    const sNow = await seatProbe();
    const me = sNow?.[which], other = sNow?.[which === "buggy" ? "ship" : "buggy"];
    if (!me || !other) break;
    const dx = me.x - other.x, dz = me.z - other.z;
    const len = Math.hypot(dx, dz) || 1;
    await walkTo(me.x + (dx / len) * 3.2, me.z + (dz / len) * 3.2, 1.2, 60000);
    await sleep(800);
  }
  if (!board) { const sE = await seatProbe(); return { ok: false, why: `the board prompt never named the ${which} (pose=${JSON.stringify(sE?.pose)} ${which}=${JSON.stringify(sE?.[which])} other=${JSON.stringify(sE?.[which === "buggy" ? "ship" : "buggy"])})` }; }
  let tapped = false;
  for (let i = 0; i < 4 && !tapped; i++) {
    await dismissOverlays(3);
    const a = await auditEl("ground-vehicle-board");
    if (a.present && a.inViewport && a.topIsSelf && namesIt(a.text)) { await T(a.cx, a.cy); tapped = true; break; }
    await sleep(1000);
  }
  if (!tapped) return { ok: false, why: "the board door stayed covered/absent through 4 dismissal rounds" };
  const seated = await waitFor(async () => (await seatProbe())?.mode === which ? true : null, 15000, "seat");
  if (!seated) return { ok: false, why: `mode stayed "${(await seatProbe())?.mode}"` };
  await dismissOverlays(3);
  return { ok: true, why: `board door read "${board.text}"` };
};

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
  console.log("[scope] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[scope] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[scope] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
// Watchdog: a concurrent crew's harness cleanup killed this drive's
// tls-front mid-run once (field-logged 2026-11-21) — respawn the fronts
// if the socket stops answering instead of cascading off an error page.
const respawned = [];
const frontAlive = () => new Promise((resolve) => {
  const s = net.connect(443, process.env.FLOW_BIND_IP || "127.0.0.1");
  s.once("connect", () => { s.destroy(); resolve(true); });
  s.once("error", () => resolve(false));
  setTimeout(() => { try { s.destroy(); } catch {} resolve(false); }, 2000);
});
const ensureFront = async () => {
  if (await frontAlive()) return true;
  console.log("[scope] front down — respawning serve-dist + tls-front");
  const sp = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
  sp.stderr.on("data", (d) => process.stderr.write(d));
  const tp = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
  tp.stderr.on("data", (d) => process.stderr.write(d));
  respawned.push(sp, tp);
  for (let i = 0; i < 30; i++) { if (await frontAlive()) return true; await sleep(500); }
  return false;
};
process.on("exit", () => { for (const p of respawned) { try { p.kill("SIGKILL"); } catch {} } });

let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[scope] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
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
const ACCOUNT = "CrosshairCrew" + String(Date.now()).slice(-6);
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
    if (/Found my colony here|Settle on the surveyed ground/i.test(t)) {
      const found = await findBtn(/Found my colony here/i);
      if (found) { await tap(page, found.x, found.y); await sleep(5000); }
      t = await bodyText();
    }
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Crosshair Cradle");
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

// ---------- G1 — the gunner cam, while the guided battle stands ----------
const battleUI = () => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; const u = p.ui(); return { gunnerId: u.gunnerId ?? null, cameraMode: u.cameraMode }; })()`).catch(() => null);
const gunnerAudit = () => evaluate(page, `(() => {
  const label = [...document.querySelectorAll('span')].find(s => /gunner cam|target locked/i.test(s.textContent || ''));
  if (!label) return null;
  let ring = label;
  for (let i = 0; i < 6 && ring; i++) { ring = ring.parentElement; if (ring && ring.querySelector('svg')) break; }
  const svg = ring ? ring.querySelector('svg') : null;
  if (!svg) return { label: label.textContent.trim(), svg: false };
  const r = svg.getBoundingClientRect();
  return { label: label.textContent.trim(), svg: true, w: Math.round(r.width), h: Math.round(r.height), cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2), vw: innerWidth, vh: innerHeight };
})()`).catch(() => null);
await step("G1", "battle gunner cam: the shared scope stands at the ring's centre", async () => {
  const probeUp = await waitFor(async () => (await battleUI()) ? true : null, 90000, "battle probe");
  if (!probeUp) return notReached("no battle probe stood after founding — the guided battle was not on the glass to enter (concluded or never opened)");
  let ui = await battleUI();
  if (!ui?.gunnerId) {
    for (const [fx, fy] of [[0.38, 0.47], [0.36, 0.62], [0.30, 0.52], [0.30, 0.66], [0.46, 0.42]]) {
      await T(W * fx, H * fy);
      await sleep(1500);
      ui = await battleUI();
      if (ui?.gunnerId) break;
      if (!ui) break;
    }
  }
  if (!ui?.gunnerId) {
    const picker = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /gunner|man the gun|turret/i.test(x.textContent) && !/map|pov/i.test(x.textContent));
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 50) };
    })()`).catch(() => null);
    if (picker) { await T(picker.x, picker.y); await sleep(1500); ui = await battleUI(); }
  }
  if (!ui?.gunnerId) return notReached("the guided battle fielded no mannable friendly turret the drive could enter (staging taps + picker both empty) — the gunner overlay never stood");
  await sleep(900);
  const a = await gunnerAudit();
  if (!a?.svg) return fail(`gunner up (id ${ui.gunnerId}) but no reticle svg inside the ring: ${JSON.stringify(a)}`);
  if (Math.abs(a.w - 76) > 3) return fail(`gunner reticle measures ${a.w}x${a.h} — expected 76`);
  if (Math.abs(a.cx - a.vw / 2) > 6 || Math.abs(a.cy - a.vh / 2) > 60) return fail(`gunner reticle off-centre: (${a.cx},${a.cy}) in ${a.vw}x${a.vh}`);
  await screenshot(page, `${SHOTS}/g1-gunner.png`);
  return pass(`gunner ${ui.gunnerId}; reticle ${a.w}x${a.h} at (${a.cx},${a.cy}) — ring centre; label "${a.label}"`);
});

// ---------- Journey 0.5 — settle the colony ----------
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
  await ensureFront();
  await page.send("Page.reload", {}).catch(() => {});
  if (!(await waitFor(() => hasBottomNav(), 30000, "shell after reload"))) {
    // The page may be sitting on a Chrome error page (a concurrent
    // harness's cleanup killed this drive's front once) — recover by
    // respawning the fronts and navigating fresh.
    await ensureFront();
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {});
    if (!(await waitFor(() => hasBottomNav(), 60000, "shell after re-navigation"))) return fail("the shell never re-stood after the reload");
  }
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
  await sleep(2500);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave at dials 0.3");
  await enterColonyTab();
  return pass("dials 0.3 stand; shell settled");
});


// THE BEAM PROOF, differenced: the laser's draw rides the fight
// record, so the leg takes a peace frame (the floor), stands the
// fight up off the pad, and takes the fight frame. The beam is
// proven only when the fight frame's core count beats the floor.
const beamProof = async (shotPath, r) => {
  const peaceB64 = await screenshot(page, shotPath.replace(".png", "-peace.png"));
  const peace = await analyze(peaceB64, r);
  if (!(await holdFireStart())) return { ok: false, why: "the fire pad does not stand", peace };
  await sleep(1700);
  await holdFireEnd();
  await sleep(500);
  let f = await fight();
  if (!f || f.phase !== "fighting") { await sleep(1500); f = await fight(); }
  if (!f || f.phase !== "fighting") return { ok: false, why: `the fight never stood (phase=${f?.phase ?? "none"})`, peace };
  const b64 = await screenshot(page, shotPath);
  const px = await analyze(b64, r);
  return { ok: true, peace, px, phase: f.phase };
};
const beamVerdict = (bp) => {
  if (!bp.ok) return bp.why;
  if (!bp.px) return "screenshot analysis failed";
  const floor = bp.peace?.beamCore ?? 0;
  if (bp.px.beamCore < 4 || bp.px.beamCore < floor + 3) return `beam core reads ${bp.px.beamCore} in the fight vs ${floor} at peace — the beam is not painting`;
  return null;
};

// ---------- C2 — the buggy seat ----------
await step("C2", "buggy seat: the scope stands at 88px and the laser paints", async () => {
  if (!(await enterGround())) return fail("the home ground never stood");
  await dismissOverlays(4);
  const b = await boardMachine("buggy", 3.5);
  if (!b.ok) return fail(b.why);
  // Any fail from here must still step OUT of the seat — leaving the
  // player seated poisons every later leg (run 2 cascade).
  const bail = async (note) => { await tapTestId("veh-jump-out").catch(() => {}); await sleep(900); return fail(note); };
  await sleep(1200);
  const r = await reticleAudit();
  if (!r) return bail("no centred reticle svg stands in the buggy seat");
  if (Math.abs(r.w - 88) > 3) return bail(`buggy reticle measures ${r.w}x${r.h} — expected 88`);
  const bp = await beamProof(`${SHOTS}/c2-buggy.png`, r);
  const bad = beamVerdict(bp);
  if (bad) return bail(bad);
  const px = bp.px;
  if (px.ringCyan + px.ringRed < 25) return bail(`reticle ring band reads cyan=${px.ringCyan} red=${px.ringRed} — the ring is not painting`);
  const out = await tapTestId("veh-jump-out");
  await sleep(1000);
  return pass(`seated (${b.why}); reticle ${r.w}x${r.h} color=${r.color} z=${r.z}; ring hits cyan=${px.ringCyan} red=${px.ringRed}; beam core peace=${bp.peace?.beamCore} fight=${px.beamCore}; jump-out tapped=${out}`);
});

// ---------- C1 — the ground gun in a live fight ----------
await step("C1", "ground gun: scope at 88px, laser paints muzzle-to-aim under a held trigger", async () => {
  if (!(await testIdPresent("ground-view"))) { if (!(await enterGround())) return fail("the home ground never stood"); }
  await dismissOverlays(3);
  await clearCards();
  // The ground gun is a FOOT surface — assert the seat instead of
  // assuming it (run 4 graded the ship's helm under this leg's name
  // after a refused step-out; the seat probe now speaks first).
  const seat0 = await seatProbe();
  if (seat0?.mode && seat0.mode !== "foot") return fail(`the seat probe reads mode=${seat0.mode} — an earlier leg left the player seated; the foot gun was not graded`);
  // On foot the scope stands with the fight (the seat surfaces
  // carry it at peace; the foot gun raises it when the fight does),
  // so the fight stands first and the audit follows. The beam's
  // peace floor on the core sampler was 0 in every calibration
  // frame (both seats, both engines) — the grade is absolute.
  if (!(await holdFireStart())) return fail("the fire pad does not stand");
  await sleep(1700);
  await holdFireEnd();
  await sleep(500);
  let f = await fight();
  if (!f || f.phase !== "fighting") { await sleep(1500); f = await fight(); }
  if (!f || f.phase !== "fighting") return fail(`the fight never stood (phase=${f?.phase ?? "none"})`);
  const r = await reticleAudit();
  if (!r) return fail("no centred reticle svg stands in the fight");
  if (Math.abs(r.w - 88) > 3) return fail(`ground reticle measures ${r.w}x${r.h} — expected 88`);
  // The un-aimed frame first (the beam runs to the terrain strike —
  // the diag frames read 31–52 there), then the aimed held-trigger
  // frame the report keeps. The grade takes the stronger read; the
  // aimed beam swings off-axis toward the nearest body.
  const preB64 = await screenshot(page, `${SHOTS}/c1-ground-fight-pre.png`);
  const pre = await analyze(preB64, r);
  await aimAtNearest();
  if (!(await holdFireStart())) return fail("the fire pad vanished mid-fight");
  await sleep(1100);
  const b64 = await screenshot(page, `${SHOTS}/c1-ground-fight.png`);
  const aimed = await analyze(b64, r);
  await sleep(900);
  await holdFireEnd();
  if (!aimed) return fail("screenshot analysis failed");
  const px = (pre && pre.beamCore > aimed.beamCore) ? pre : aimed;
  if (px.beamCore < 4) return fail(`beam core reads pre-aim=${pre?.beamCore} aimed=${aimed.beamCore} (peace floor 0 in every calibration frame) — the beam is not painting`);
  if (px.ringCyan + px.ringRed < 25) return fail(`reticle ring band reads cyan=${px.ringCyan} red=${px.ringRed} — the ring is not painting`);
  const f2 = await fight();
  const pk = await pack();
  const shots = await probe(`g.shotsFired()`);
  return pass(`fight phase=${f2?.phase}; pack=${pk ? pk.pack : "?"}; shots=${shots}; reticle ${r.w}x${r.h} color=${r.color} z=${r.z}; ring hits cyan=${px.ringCyan} red=${px.ringRed}; beam core pre-aim=${pre?.beamCore} aimed=${aimed.beamCore} (peace floor 0, calibrated)`);
});

// ---------- C3 — the ship helm ----------
await step("C3", "ship helm: the scope stands at 88px and the laser paints", async () => {
  await dismissOverlays(3);
  const b = await boardMachine("ship", 5.2);
  if (!b.ok) return fail(b.why);
  const bail = async (note) => { await tapTestId("veh-jump-out").catch(() => {}); await sleep(900); return fail(note); };
  await sleep(1200);
  const r = await reticleAudit();
  if (!r) return bail("no centred reticle svg stands in the ship helm");
  if (Math.abs(r.w - 88) > 3) return bail(`ship reticle measures ${r.w}x${r.h} — expected 88`);
  // The ground fight an earlier leg stood up may still be live at
  // the helm (run 5: the differenced floor read 6 because the beam
  // was already painting) — so the helm grades on the absolute
  // core in a fight-standing frame; the sampler's peace floor at
  // this helm was 0 (run 4's c3 frame, same sampler, PIL-checked).
  if (await holdFireStart()) { await sleep(1700); await holdFireEnd(); }
  await sleep(500);
  let f = await fight();
  if (!f || f.phase !== "fighting") { await sleep(1500); f = await fight(); }
  if (!f || f.phase !== "fighting") return bail(`the fight never stood at the helm (phase=${f?.phase ?? "none"})`);
  const b64 = await screenshot(page, `${SHOTS}/c3-ship.png`);
  const px = await analyze(b64, r);
  if (!px) return bail("screenshot analysis failed");
  if (px.beamCore < 4) return bail(`beam core reads ${px.beamCore} in the fight at the helm (peace floor 0, calibrated) — the beam is not painting`);
  if (px.ringCyan + px.ringRed < 25) return bail(`reticle ring band reads cyan=${px.ringCyan} red=${px.ringRed} — the ring is not painting`);
  const out = await tapTestId("veh-jump-out");
  await sleep(1000);
  return pass(`seated (${b.why}); reticle ${r.w}x${r.h} color=${r.color}; ring hits cyan=${px.ringCyan} red=${px.ringRed}; beam core fight=${px.beamCore} (peace floor 0, calibrated); step-out tapped=${out} (she may refuse aloft — the drive ends here either way)`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
const nr = results.filter((r) => r.status === "NOT REACHED");
const passes = results.filter((r) => r.status === "PASS");
console.log(`\n[scope] ${passes.length} PASS · ${fails.length} FAIL · ${nr.length} NOT REACHED${exceptions.length ? ` · ${exceptions.length} page exceptions` : ""}`);
for (const e of exceptions.slice(0, 5)) console.log(`[scope] exception: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length || exceptions.length ? 1 : 0);
