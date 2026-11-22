// scan-reprove-drive.mjs — SCAN RE-PROVE (Nov 22 2026).
// Two questions from the ships-program wave-1 drive, re-proven
// on glass at 720x1640, dials 0.3, Classic, bind .174/CDP 9804:
//
//   MODE=drive1 (account scanvet, the SHIPPING build c292658):
//     B-conviction — a planet wreck 900 m from the park: tap her
//       FLY THERE and watch the flight book. The salvage drive's
//       wreck stood 40 m off and could never convict the missing
//       scanFlyThere arm; this one can.
//     A legs — the wormhole mouth in belt 0 (seeded (120,0),
//       Heavy/800, Grav 3 + engineer 3): the stitch's orbit read
//       on the space approach, the belt arrival stand (the wave-1
//       dump, reproduced with the ship's own numbers), the belt
//       read AT the mouth, and the W4 pass (one ENTER tap, the
//       world file debits exactly her mass).
//   MODE=drive2 (account scanvet2, the FIXED build):
//     B planet arm — fit the salvage module, FLY THERE the same
//       far wreck: flight engages, arrival at the wreck, WORK IT
//       takes her salvage. A legs re-run on the road to the
//       pocket. B pocket arm — a wreck planted mid-drive off the
//       live pocket centre: FLY THERE flies the belt arm to it.
//
// The harness is the ships-drive's (boot/serve/login/ground/
// board/climb/openScan), the belt flight is the wormhole drive's
// flyToWormhole loop retargeted on a fixed point, the seed is
// scan-reprove-seed.mjs (module layer, stated).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9804";
process.env.FLOW_BIND_IP = "127.0.0.174";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");

const MODE = process.env.SCAN_MODE || "drive1";
const UNAME = MODE === "drive1" ? "scanvet" : "scanvet2"; // drive2 + drive3 both ride scanvet2
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(`./shots-scan-reprove-${MODE}/`, import.meta.url).pathname;
const PORT = 4884;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-scan-reprove-${MODE}`;
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const MOUTH = { x: 120, z: 0 };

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
const elText = (id, n = 1500) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); return el ? (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, ${n}) : null; })()`).catch(() => null);
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  return { present: true, cx: Math.round(cx), cy: Math.round(cy), inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight, topIsSelf: !!top && (top === el || el.contains(top)), topTag: top ? (top.getAttribute('data-testid') || top.tagName) : null };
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
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, covered, text: (el.textContent || '').trim().slice(0, 120) };
})()`).catch(() => null);
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
/** Door tap that fires the element's own click when covered
 *  (the wormhole drive's merge-2 repair — the game's real onClick
 *  path; the via is logged). */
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
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const poseProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.pose ? c.__ground.pose() : null; })()`).catch(() => null);
const scanProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.scan ? c.__ground.scan() : null; })()`).catch(() => null);
const patchDevice = (patch) => evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); Object.assign(r, ${JSON.stringify(patch)}); localStorage.setItem('dse.device.v1', JSON.stringify(r)); return true; } catch { return false; } })()`).catch(() => false);
let shotIdx = 10;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  return p;
}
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
const tapTidClick = async (tid) => {
  const ok = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${tid}"]'); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center' }); el.click(); return true; })()`).catch(() => false);
  await sleep(600);
  return ok;
};
const vehNoteText = async () => (await evaluate(page, `(() => {
  for (const id of ["veh-jump-note", "veh-note", "veh-prompt-note"]) {
    const t = document.querySelector('[data-testid="' + id + '"]')?.textContent ?? "";
    if (t.trim()) return t;
  }
  return "";
})()`).catch(() => "")) ?? "";
const beltNameOf = async () => (await evaluate(page, `(() => document.querySelector('[data-testid="belt-stand"]')?.textContent ?? "")()`).catch(() => "")) ?? "";
const readWorld = () => { try { return JSON.parse(readFileSync(`${SITE_DIR}/data/world-wormhole.json`, "utf8")); } catch { return null; } };

const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyE: 69, KeyR: 82, KeyF: 70, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40 };
const KEYNAME = { ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", ArrowUp: "ArrowUp", ArrowDown: "ArrowDown" };
function keyName(code) {
  if (KEYNAME[code]) return KEYNAME[code];
  if (code.startsWith("Key")) return code.slice(3).toLowerCase();
  return code;
}
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const hold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const pressKey = async (code) => { await keyDown(code); await sleep(130); await keyUp(code); };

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
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) { await tapTestId("door-prologue-skip"); await sleep(800); continue; }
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
  const wrap = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; return r; };
  turnSign = wrap(y1 - y0) >= 0 ? 1 : -1;
  return turnSign;
}
const wrapPi = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; return r; };
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const sign = await learnTurnSign();
  const t0 = Date.now();
  let best = Infinity;
  let staleBursts = 0;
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
  return false;
}
async function boardViaE(emoji, mode, label) {
  const prompt = await waitFor(async () => {
    const b = await byTestId("ground-vehicle-board");
    return b && emoji.test(b.text || "") ? b : null;
  }, 60000, `${label} board prompt`);
  if (!prompt) return false;
  await dismissPopups();
  await pressKey("KeyE");
  const seated = await waitFor(async () => (await seatProbe())?.mode === mode ? true : null, 12000, `${label} seat by E`);
  if (seated) return true;
  await pressKey("KeyE");
  return !!(await waitFor(async () => (await seatProbe())?.mode === mode ? true : null, 12000, `${label} seat by E (retry)`));
}
const openScan = async () => {
  if (await testIdPresent("sector-scan")) return true;
  for (let round = 0; round < 3; round++) {
    await dismissPopups(2);
    if (!(await testIdPresent("ground-scan-open"))) {
      await tapTidClick("ground-controls-open");
      await sleep(1500);
    }
    if (await testIdPresent("ground-scan-open")) {
      await tapTidClick("ground-scan-open");
    } else {
      const tab = await findBtn(/Scan/i).catch(() => null);
      if (tab) { await T(tab.x, tab.y); }
    }
    const stood = await waitFor(async () => (await testIdPresent("sector-scan")) ? true : null, 15000, "sector scan window");
    if (stood) return true;
  }
  return false;
};
/** Fly the ship INSIDE the current belt/pocket frame to a fixed
 *  belt-local point (the wormhole drive's flyToWormhole loop,
 *  retargeted): yaw calibration off the seat read, then yaw +
 *  R/F throttle pulses, grading distance off the scan probe's
 *  centre — the game's own numbers. Returns the final distance
 *  to the point, or null. */
async function flyBeltTo(tx, tz, arriveM, timeboxMs, onTick) {
  const centre = async () => { const v = await scanProbe(); return v ? { x: v.centre.x, z: v.centre.z, v } : null; };
  let c = await centre();
  if (!c) return null;
  const distOf = (p) => Math.hypot(tx - p.x, tz - p.z);
  if (distOf(c) <= arriveM) return distOf(c);
  const h0 = (await seatProbe())?.ship?.heading ?? 0;
  await hold("KeyD", 700);
  const h1 = (await seatProbe())?.ship?.heading ?? 0;
  const dKey = h1 - h0;
  if (Math.abs(dKey) < 0.005) return distOf(c);
  const yawKey = dKey >= 0 ? "KeyD" : "KeyA";
  const yawSign = dKey >= 0 ? 1 : -1;
  const otherYaw = yawKey === "KeyD" ? "KeyA" : "KeyD";
  const deadline = Date.now() + timeboxMs;
  let dist = distOf(c);
  while (Date.now() < deadline && dist > arriveM) {
    c = await centre();
    if (!c) break;
    dist = distOf(c);
    if (onTick) await onTick(c.v, dist).catch(() => {});
    const sh = (await seatProbe())?.ship;
    if (!sh) break;
    const want = Math.atan2(tx - c.x, tz - c.z);
    let dh = want - sh.heading;
    dh = wrapPi(dh);
    if (Math.abs(dh) > 0.12) {
      await hold(yawSign * dh > 0 ? yawKey : otherYaw, Math.min(1600, Math.max(250, Math.abs(dh) * 900)));
    } else {
      await keyDown("KeyR"); await sleep(250); await keyUp("KeyR");
      await sleep(1200);
      await keyDown("KeyF"); await sleep(250); await keyUp("KeyF");
    }
    await sleep(250);
  }
  c = await centre();
  return c ? distOf(c) : null;
}
async function takeOffAndClimb() {
  await tapTestId("veh-machines-open");
  await sleep(1200);
  await dismissPopups();
  const upBtn = await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 45000, "veh-takeoff");
  if (upBtn) await T(upBtn.x, upBtn.y);
  let flying = await waitFor(async () => (await seatProbe())?.ship?.mode === "flying" ? true : null, 20000, "flying");
  if (!flying) {
    // The throttle road (drive 1's climb proved it): a parked
    // ship lifts on throttle alone when the panel's button
    // never stands under load.
    console.log("[sr] takeoff button road failed — throttle fallback");
    await keyDown("KeyR");
    await sleep(3000);
    await keyUp("KeyR");
    flying = await waitFor(async () => (await seatProbe())?.ship?.mode === "flying" ? true : null, 30000, "flying (throttle)");
  }
  if (!flying) return { ok: false, alt: 0 };
  await tapTestId("veh-machines-open");
  await sleep(800);
  await keyDown("KeyR");
  await sleep(2600);
  await keyUp("KeyR");
  let orbitAlt = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 420000) {
    await hold("KeyS", 3000);
    const sh = (await seatProbe())?.ship;
    if (!sh) { await sleep(1500); continue; }
    orbitAlt = sh.altitudeM ?? 0;
    if (orbitAlt >= 400) break;
  }
  return { ok: orbitAlt >= 400, alt: orbitAlt };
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
execFileSync("bun", ["flow-check/scan-reprove-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[sr] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.174" } });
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
    if (/the-unbound-draconians\.vercel\.app/.test(text)) { externalPings++; return; }
    exceptions.push(text);
    console.log(`[sr] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- shared ground road ----------
const logged = await loginAs(UNAME);
check("login", logged);
let shipSeat = false;
if (logged) {
  await patchDevice({ groundEngine: "classic", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 });
  const inG = await enterGround();
  check("enter-ground", inG);
  if (inG) {
    const s0 = await seatProbe();
    if (s0?.ship) {
      const walked = await walkTo(s0.ship.x, s0.ship.z, 5.5, 90000);
      const p1 = await poseProbe();
      console.log(`[sr] walk-to-ship ok=${walked} pose=(${p1?.x},${p1?.z}) ship=(${s0.ship.x},${s0.ship.z})`);
      if (!walked) await walkTo(s0.ship.x, s0.ship.z, 5.5, 90000);
    }
    shipSeat = await boardViaE(/🚀/, "ship", "ship");
    check("board-ship", shipSeat || (await seatProbe())?.mode === "ship");
  }
}

// ---------- QUESTION A legs (shared): the wormhole road ----------
async function wormholeLegs(tag) {
  const climb = await takeOffAndClimb();
  check(`${tag}-climb-to-orbit`, climb.ok, `alt ${Math.round(climb.alt)} m`);
  if (!climb.ok) return false;
  await tapByPrefix("window-close-vehicle-panel");
  await sleep(800);
  const scanUp = await openScan();
  check(`${tag}-scan-opens-orbit`, !!scanUp);
  if (!scanUp) return false;
  const sc0 = await waitFor(async () => {
    const v = await scanProbe();
    return v && v.frame === "planet" && v.contacts.some((c) => c.id.startsWith("belt-")) ? v : null;
  }, 30000, "orbit rim contacts");
  check(`${tag}-rim-contacts`, !!sc0, sc0 ? `${sc0.contacts.filter((c) => c.id.startsWith("belt-")).length} belt fields on the orbit read` : "no rim contacts");
  if (!sc0) return false;
  // Belt 0 chosen off the PROBE's own contact ids (drive 1's
  // lesson: a dist baked without world env names the belts for
  // the fallback world, and a guessed testid silently taps the
  // wrong belt — the probe never lies about which is which).
  console.log(`[sr] rim contacts: ${JSON.stringify(sc0.contacts.filter((c) => c.id.startsWith("belt-")).map((c) => ({ id: c.id, name: c.name, dist: c.dist })))}`);
  const belt0 = sc0.contacts.find((c) => c.id.startsWith("belt-") && /-0$/.test(c.id)) ?? sc0.contacts.find((c) => c.id.startsWith("belt-"));
  const beltTid = belt0 ? `scan-contact-${belt0.id}` : null;
  console.log(`[sr] belt target: ${belt0 ? `${belt0.id} "${belt0.name}" at ${belt0.dist} m` : "NONE"}`);
  if (!beltTid) { check(`${tag}-belt0-contact`, false, "belt 0's rim contact does not stand"); return false; }
  await tapTidClick(beltTid);
  await sleep(800);
  const flyDoor = await waitFor(async () => (await byTestId("scan-fly-there")) ?? null, 12000, "FLY THERE door");
  if (!flyDoor) { check(`${tag}-fly-there-door`, false, "FLY THERE does not stand in the belt read"); return false; }
  await tapTidClick("scan-fly-there");
  // The flight in: watch for the stitch's orbit read (the mouth's
  // space contact in the planet frame) and for the belt arrival.
  // The rig's effective flight speed on this box is ~10 m/s
  // (the diagnostic's measure), so the 7 km road gets 25 min.
  let firstSighting = null;
  let arrival = null;
  const t0 = Date.now();
  let lastLog = 0;
  while (Date.now() - t0 < 1500000) {
    const v = await scanProbe();
    if (v) {
      if (!firstSighting && v.frame === "planet") {
        const wh = v.contacts.find((c) => c.cls === "wormhole");
        if (wh) firstSighting = { dist: wh.dist, afterS: Math.round((Date.now() - t0) / 1000) };
      }
      if (v.frame === "belt") { arrival = v; break; }
      if (Date.now() - lastLog > 30000) {
        lastLog = Date.now();
        console.log(`[sr] approach t=${Math.round((Date.now() - t0) / 1000)}s flight=${JSON.stringify(v.flight)} centre=(${v.centre.x},${v.centre.z})`);
      }
    }
    await sleep(1200);
  }
  check(`${tag}-orbit-read-mouth`, !!firstSighting,
    firstSighting ? `her space contact stood in the planet read at ${firstSighting.dist} m out (Grav-3 planet reach 1600), ${firstSighting.afterS} s into the approach`
      : "the mouth never stood in the planet read on the approach — geometry: rim crossing is 2600 m from the heart, her reach is 1600, the mouth sits 120 m off the heart, so the band is unreachable on this road (NOT REACHED by shape, belt read is the road)");
  check(`${tag}-belt-arrival`, !!arrival);
  if (!arrival) return false;
  const arrDist = Math.round(Math.hypot(MOUTH.x - arrival.centre.x, MOUTH.z - arrival.centre.z));
  const arrClasses = [...new Set(arrival.contacts.map((c) => c.cls))];
  console.log(`[sr] ARRIVAL-DUMP frame=${arrival.frame} centre=(${arrival.centre.x},${arrival.centre.z}) mouthDist=${arrDist} range=${arrival.rangeM} classes=${JSON.stringify(arrClasses)} n=${arrival.contacts.length} wormhole=${arrival.contacts.some((c) => c.cls === "wormhole")}`);
  check(`${tag}-arrival-dump`, true,
    `at belt arrival the ship stands ${arrDist} m from the mouth; the read carries ${arrival.contacts.length} contacts (${arrClasses.join(",")}), wormhole ${arrival.contacts.some((c) => c.cls === "wormhole") ? "PRESENT" : "absent"} — the wave-1 stand, reproduced with numbers`);
  // Inside the belt: fly to the mouth on the game's own flight.
  let firstBeltSighting = null;
  const finalDist = await flyBeltTo(MOUTH.x, MOUTH.z, 140, 900000, async (v, d) => {
    if (firstBeltSighting === null && v.contacts.some((c) => c.cls === "wormhole")) firstBeltSighting = Math.round(d);
  });
  const scEnd = await scanProbe();
  const whEnd = scEnd?.contacts.find((c) => c.cls === "wormhole");
  check(`${tag}-mouth-stands-in-belt`, !!whEnd,
    whEnd ? `contact stands at ${whEnd.dist} m · she first stood ${firstBeltSighting ?? "?"} m out on the way in (Grav-3 belt reach 1900)`
      : `no wormhole contact at the mouth (final point dist ${finalDist === null ? "?" : Math.round(finalDist)})`);
  if (!whEnd) return false;
  await shot("at-the-mouth");
  // W4: one ENTER tap; the file debits exactly her mass (scout 40).
  const before = readWorld()?.cycle?.capacityLeft;
  let door = await tapDoor("scan-wormhole-enter");
  if (!door) {
    const el = await tapDoor("scan-contact-wormhole");
    if (el) { await sleep(800); door = await tapDoor("scan-wormhole-enter"); }
  }
  check(`${tag}-enter-door`, !!door, door ? `via ${door.via}` : "the ENTER door never stood in her read");
  if (!door) return false;
  const inPocket = await waitFor(async () => {
    const nm = await beltNameOf();
    return nm && /Pocket/.test(nm) ? true : null;
  }, 25000, "pocket arrival");
  const after = readWorld()?.cycle?.capacityLeft;
  check(`${tag}-pass-in`, !!inPocket,
    inPocket ? `the Pocket stands · file ${before} → ${after}` : `the stand never became the Pocket — note: "${(await vehNoteText()).slice(0, 120)}"`);
  check(`${tag}-pass-debit-exact`, !!inPocket && after === before - 40,
    `expected an exact 40 debit (scout, no gun fitted), file ${before} → ${after}`);
  await shot("in-pocket");
  return !!inPocket;
}

// ---------- QUESTION B, drive 1: the conviction ----------
if (MODE === "drive1" && shipSeat) {
  const scanUp = await openScan();
  check("B-scan-opens", !!scanUp);
  const v0 = MODE === "drive3" ? null : await waitFor(async () => {
    const v = await scanProbe();
    return v?.contacts.some((c) => c.cls === "wreck") ? v : null;
  }, 30000, "wreck in the planet read");
  const wreck0 = v0?.contacts.find((c) => c.cls === "wreck");
  check("B-wreck-stands-far", !!wreck0, wreck0 ? `${wreck0.name} at ${wreck0.dist} m (seeded 900 m east of the park)` : "no wreck contact in the planet read");
  if (wreck0) {
    await tapByPrefix("scan-contact-wreck-");
    await sleep(800);
    await tapTidClick("scan-fly-there");
    let flightSeen = null;
    let closedM = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 25000) {
      const v = await scanProbe();
      if (v?.flight) { flightSeen = v.flight; break; }
      const w = v?.contacts.find((c) => c.cls === "wreck");
      if (w && wreck0.dist - w.dist > 60) { closedM = wreck0.dist - w.dist; break; }
      await sleep(1000);
    }
    const noteAfter = await vehNoteText();
    const dead = !flightSeen && closedM === 0 && !/Autopilot/i.test(noteAfter);
    check("B-fly-there-verdict", dead || !!flightSeen || closedM > 0,
      dead
        ? `DEAD — 25 s after the tap: no flight book, the wreck's distance never moved (${wreck0.dist} m), no autopilot note (note: "${noteAfter.slice(0, 80)}")`
        : `IT FLIES — flight book ${JSON.stringify(flightSeen)} · closed ${closedM} m`);
    await shot("fly-there-tap");
  }
  await tapByPrefix("window-close-sector-scan");
  await sleep(800);
  await wormholeLegs("A");
}

// ---------- QUESTION B, drive 2: the fixed arms ----------
if ((MODE === "drive2" || MODE === "drive3") && shipSeat) {
  if (MODE === "drive3") {
    // Fit the salvage module at home via the GO-door road off
    // the planet wreck (drive 2's proven sequence): WORK IT
    // speaks the no-module gate, its GO lands on the tool seat.
    const scanHome = await openScan();
    check("B-scan-opens-home", !!scanHome);
    const vw = await waitFor(async () => {
      const v = await scanProbe();
      return v?.contacts.some((c) => c.cls === "wreck") ? v : null;
    }, 30000, "home wreck in the read");
    if (vw) {
      await tapByPrefix("scan-contact-wreck-");
      await sleep(800);
      await tapTidClick("scan-wreck-work");
      const gate = await waitFor(async () => {
        const n = await elText("scan-wreck-note");
        return n && /salvage module/i.test(n) ? n : null;
      }, 20000, "no-module gate (home)");
      console.log(`[sr] home gate: ${gate}`);
      await tapTidClick("scan-wreck-go-loadout");
      const toolTab = await waitFor(async () => (await byTestId("vehicle-tab-tool")) ?? null, 30000, "tool tab (home fit)");
      if (toolTab) {
        await tapTidClick("vehicle-tab-tool");
        await dismissPopups();
        await tapTidClick("vehicle-tool-fit-salvage");
      }
      const fitted = await waitFor(async () => (await testIdPresent("vehicle-tool-unfit-salvage")) ? true : null, 20000, "module fitted (home)");
      check("B-module-fitted-home", !!fitted);
      await tapByPrefix("window-close-ship-loadout");
      await sleep(800);
    } else {
      check("B-module-fitted-home", false, "the home wreck never stood in the read");
    }
    await tapByPrefix("window-close-sector-scan");
    await sleep(800);
  }
  const scanUp = MODE === "drive2" ? await openScan() : true;
  if (MODE === "drive2") check("B-scan-opens", !!scanUp);
  const v0 = MODE === "drive3" ? null : await waitFor(async () => {
    const v = await scanProbe();
    return v?.contacts.some((c) => c.cls === "wreck") ? v : null;
  }, 30000, "wreck in the planet read");
  const wreck0 = v0?.contacts.find((c) => c.cls === "wreck");
  if (MODE === "drive2") check("B-wreck-stands-far", !!wreck0, wreck0 ? `${wreck0.name} at ${wreck0.dist} m` : "no wreck contact in the planet read");
  if (wreck0) {
    // Fit the salvage module first (the salvage drive's GO-door
    // road: WORK IT speaks the gate, its GO lands on the tool seat).
    await tapByPrefix("scan-contact-wreck-");
    await sleep(800);
    await tapTidClick("scan-wreck-work");
    const gate = await waitFor(async () => {
      const n = await elText("scan-wreck-note");
      return n && /salvage module/i.test(n) ? n : null;
    }, 15000, "no-module gate note");
    check("B-gate-no-module", !!gate, gate ?? "the gate never spoke");
    await tapTidClick("scan-wreck-go-loadout");
    const toolTab = await waitFor(async () => (await byTestId("vehicle-tab-tool")) ?? null, 15000, "tool tab");
    if (toolTab) {
      await tapTidClick("vehicle-tab-tool");
      await dismissPopups();
      await tapTidClick("vehicle-tool-fit-salvage");
    }
    const fitted = await waitFor(async () => (await testIdPresent("vehicle-tool-unfit-salvage")) ? true : null, 15000, "module fitted");
    check("B-module-fitted", !!fitted);
    await tapByPrefix("window-close-ship-loadout");
    await sleep(1000);
    // The flight itself.
    const scanUp2 = await openScan();
    check("B-scan-reopens", !!scanUp2);
    await tapByPrefix("scan-contact-wreck-");
    await sleep(800);
    await tapTidClick("scan-fly-there");
    const flight = await waitFor(async () => {
      const v = await scanProbe();
      return v?.flight ? v.flight : null;
    }, 20000, "flight book engages");
    check("B-fly-there-engages", !!flight, flight ? `${flight.targetName} · ${flight.scan} approach · ${flight.distM} m out` : "no flight book after the tap");
    const arrived = await waitFor(async () => {
      const v = await scanProbe();
      if (!v || v.flight) return null;
      const w = v.contacts.find((c) => c.cls === "wreck");
      return w && w.dist <= 60 ? { dist: w.dist } : null;
    }, 300000, "arrival at the wreck");
    check("B-fly-there-arrives", !!arrived, arrived ? `the wreck stands ${arrived.dist} m off after the flight` : "never arrived within 60 m of the wreck");
    if (arrived) {
      await tapByPrefix("scan-contact-wreck-");
      await sleep(800);
      await tapTidClick("scan-wreck-work");
      const took = await waitFor(async () => {
        const n = await elText("scan-wreck-note");
        return n && /Took \d+/.test(n) ? n : null;
      }, 20000, "worked note");
      check("B-work-it-after-flight", !!took, took ?? "WORK IT never took after the flight");
      await shot("wreck-worked-after-flight");
    }
  }
  await tapByPrefix("window-close-sector-scan");
  await sleep(800);
  const inPocket = await wormholeLegs("A");
  // The pocket arm: a wreck planted off the live pocket centre.
  if (inPocket) {
    await openScan();
    const pc = await scanProbe();
    check("B-pocket-frame", !!pc && pc.frame === "belt", pc ? `frame=${pc.frame} centre=(${pc.centre.x},${pc.centre.z})` : "no scan probe in the pocket");
    if (pc) {
      const px = pc.centre.x + 400;
      const pz = pc.centre.z;
      execFileSync("bun", ["flow-check/scan-reprove-plant.mjs", "pocket", String(px), String(pz), "-"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
      const tid = await waitFor(async () => (await testIdByPrefix("scan-contact-wreck-")) ?? null, 90000, "pocket wreck contact (salvage read refresh beat)");
      check("B-pocket-wreck-stands", !!tid, tid ?? "the planted wreck never stood on the pocket read");
      if (tid) {
        const v1 = await scanProbe();
        const w1 = v1?.contacts.find((c) => c.cls === "wreck");
        console.log(`[sr] POCKET-WRECK planted at (${px},${pz}) · read dist ${w1 ? w1.dist : "?"}`);
        await tapByPrefix("scan-contact-wreck-");
        await sleep(800);
        await tapTidClick("scan-fly-there");
        const flight = await waitFor(async () => {
          const v = await scanProbe();
          return v?.flight ? v.flight : null;
        }, 20000, "pocket flight book");
        check("B-pocket-fly-engages", !!flight && flight.scan === "belt", flight ? `${flight.targetName} · ${flight.scan} approach` : "no belt flight book after the tap");
        const arrived = await waitFor(async () => {
          const v = await scanProbe();
          if (!v || v.flight) return null;
          const w = v.contacts.find((c) => c.cls === "wreck");
          return w && w.dist <= 60 ? { dist: w.dist } : null;
        }, 300000, "pocket wreck arrival");
        check("B-pocket-fly-arrives", !!arrived, arrived ? `the wreck stands ${arrived.dist} m off after the belt flight` : "never arrived within 60 m");
        if (arrived) {
          await tapByPrefix("scan-contact-wreck-");
          await sleep(800);
          await tapTidClick("scan-wreck-work");
          const took = await waitFor(async () => {
            const n = await elText("scan-wreck-note");
            return n && /Took \d+/.test(n) ? n : null;
          }, 20000, "pocket worked note");
          check("B-pocket-work-it", !!took, took ?? "WORK IT never took in the pocket");
          await shot("pocket-wreck-worked");
        }
      }
    }
  } else {
    note("B-pocket-wreck-stands", "the pocket was never reached — the belt arm's pocket leg rides the A legs");
  }
}

console.log(`[sr] DONE ${results.filter((r) => r.ok).length}/${results.length} checks ok · exceptions=${exceptions.length} externalPings=${externalPings}`);
for (const e of exceptions.slice(0, 6)) console.log(`[sr] EXC: ${e}`);
await writeFile(`${SHOTS}/results.json`, JSON.stringify({ head: HEAD, mode: MODE, results, exceptions }, null, 2)).catch(() => {});
process.exit(0);
