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
const UNAME = MODE === "drive1" ? "scanvet" : "scanvet2";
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
  }, 15000, `${label} board prompt`);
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
  const upBtn = await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 15000, "veh-takeoff");
  if (upBtn) await T(upBtn.x, upBtn.y);
  const flying = await waitFor(async () => (await seatProbe())?.ship?.mode === "flying" ? true : null, 20000, "flying");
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
    if (s0?.ship) await walkTo(s0.ship.x, s0.ship.z, 5.5, 60000);
    shipSeat = await boardViaE(/🚀/, "ship", "ship");
    check("board-ship", shipSeat || (await seatProbe())?.mode === "ship");
  }
}

// ---------- DIAGNOSTIC: where does the belt approach actually go? ----------
if (shipSeat) {
  const climb = await takeOffAndClimb();
  check("diag-climb", climb.ok, `alt ${Math.round(climb.alt)} m`);
  await tapByPrefix("window-close-vehicle-panel");
  await sleep(800);
  const scanUp = await openScan();
  check("diag-scan", !!scanUp);
  const beltTid = (await testIdByPrefix("scan-contact-belt-belt-draconians-world-0")) ?? (await testIdByPrefix("scan-contact-belt-"));
  console.log(`[diag] beltTid=${beltTid}`);
  if (beltTid) {
    await tapTidClick(beltTid);
    await sleep(800);
    const doorTxt = await elText("scan-fly-there");
    console.log(`[diag] fly-there door text: ${doorTxt}`);
    await tapTidClick("scan-fly-there");
    await sleep(1500);
    const v0 = await scanProbe();
    console.log(`[diag] right after tap: flight=${JSON.stringify(v0?.flight)} note="${await vehNoteText()}"`);
    const t0 = Date.now();
    let lastLog = 0;
    while (Date.now() - t0 < 300000) {
      const v = await scanProbe();
      const s = await seatProbe();
      if (Date.now() - lastLog > 10000) {
        lastLog = Date.now();
        console.log(`[diag] t=${Math.round((Date.now() - t0) / 1000)}s frame=${v?.frame} centre=(${v?.centre.x},${v?.centre.z}) flight=${JSON.stringify(v?.flight)} shipMode=${s?.ship?.mode} alt=${s?.ship?.altitudeM} shipXY=(${s?.ship?.x},${s?.ship?.z}) belt=${JSON.stringify(s?.belt ?? null)} note="${(await vehNoteText()).slice(0, 110)}"`);
      }
      if (v?.frame === "belt") { console.log("[diag] FRAME BECAME BELT"); break; }
      await sleep(1500);
    }
    const vEnd = await scanProbe();
    console.log(`[diag] END frame=${vEnd?.frame} centre=(${vEnd?.centre.x},${vEnd?.centre.z}) classes=${JSON.stringify(vEnd ? [...new Set(vEnd.contacts.map((c) => c.cls))] : null)}`);
    await shot("diag-end");
  }
}
console.log(`[sr] DONE ${results.filter((r) => r.ok).length}/${results.length} · exceptions=${exceptions.length}`);
process.exit(0);
