// planet-stitch-drive.mjs — THE PLANET STITCH (Hans, Nov 20 2026:
// "Go ahead and start stitching the whole planet together.").
//
// The defining journey, on the returning veteran (retvet) plus the
// seeded neighbour (stitchpal, three sections EAST, same row):
//   · enter the home ground — the probe reads the HOME section,
//     his own colony holding it, the neighbour NOT yet streamed
//   · set a PLANET mark by typed coords at the neighbour's section
//     centre (+3 × 1609.34 m east) — the book holds it whole
//   · board the command ship AT her stand, autopilot: ONE seat,
//     ONE page, across sections +1, +2, into the neighbour's —
//     the pose/section track is the continuous-travel evidence
//     (path length, biggest single-sample jump, section sequence)
//   · arrive: the neighbour's ground STANDS (streamed colony,
//     stitch boxes up), his name holds the section
//   · step out on the neighbour's ground; leave the ship there;
//     reload the world — she is STILL there (planet persistence)
//   · board her again, fly home by the same door, land, exit by
//     the home door (the door leg rides as the regression proof)
//   · pass Q: 720×1640 at dials 0.3 — cross one boundary and back
// Real CDP touch for taps; keyboard holds for walking. 0 JS
// exceptions tolerated. Own loopback 127.0.0.150 · CDP 9780 ·
// dist port 4820. DO NOT POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9780";
process.env.FLOW_BIND_IP = "127.0.0.150";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = new URL("./shots-stitch/", import.meta.url).pathname;
const PORT = 4820;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-stitch";
const PW = "test1234";
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const SAVE_PATH = `${SITE_DIR}data/saves/retvet.json`;

const results = [];
let HOME_SEC = null, PAL_SEC = null;
const planetProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.planet ? c.__ground.planet() : null; })()`).catch(() => null);
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(7)} ${id.padEnd(7)} ${name}${note ? " — " + note : ""}`);
}
let page;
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
  console.log(`[stitch] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const shot = async (name) => { try { await screenshot(page, `${OUT}/${name}.png`); } catch {} };

const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = (cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight) ? document.elementFromPoint(cx, cy) : null;
  const desc = (n) => n ? (n.tagName + (n.getAttribute && n.getAttribute('data-testid') ? ':' + n.getAttribute('data-testid') : '') + ' "' + (n.textContent || '').trim().slice(0, 28) + '"') : null;
  return {
    present: true,
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    display: cs.display, visibility: cs.visibility,
    inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight,
    cx: Math.round(cx), cy: Math.round(cy),
    top: desc(top),
    topIsSelf: !!top && (top === el || el.contains(top)),
    disabled: !!el.disabled,
    text: (el.textContent || '').trim().slice(0, 80),
  };
})()`).catch(() => ({ present: false, error: true }));
const tapTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a.present || !a.inViewport) return a;
  await T(a.cx, a.cy);
  return a;
};
const tapNav = async (testid) => {
  const pt = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${testid}"]'); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!pt) return null;
  await sleep(400);
  await T(pt.x, pt.y);
  return pt;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const testIdText = async (id) => (await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null));
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const jumpNote = () => testIdText("veh-jump-note");

// ---------- keyboard (the doom-buggy drive's pattern) ----------
const VK = { KeyW: 87, KeyS: 83, KeyR: 82, KeyF: 70, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40 };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: code === "KeyW" ? "w" : code === "KeyS" ? "s" : code === "KeyR" ? "r" : code === "KeyF" ? "f" : code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: code === "KeyW" ? "w" : code === "KeyS" ? "s" : code === "KeyR" ? "r" : code === "KeyF" ? "f" : code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };

// The door dinger's evidence: the tone spy (dings-check's pattern)
// records every oscillator start; the doorbell's first note is
// 659.25 Hz triangle — a frequency no other signal in the game uses.
const doorTones = () => evaluate(page, `(window.__tones || []).filter(t => Math.abs(t.freq - 659.25) < 0.5).length`).catch(() => 0);

// ---------- overlays (the dead-glass dismissal pattern) ----------
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) {
      await tapTestId("door-prologue-skip");
      await sleep(800);
      continue;
    }
    // THE FIRST-VISIT LESSON CARD (the adjutant's walking tour):
    // it stands OVER the ground's controls (run A: it ate the
    // beachhead board tap whole). Its own door is "Done" — or, on
    // the Settings card (run A4's home re-entry), a ✕.
    if (/FIRST VISIT/i.test(t)) {
      const done = await findBtn("Done", true).catch(() => null);
      if (done) { await T(done.x, done.y); await sleep(1000); continue; }
      const x = await findBtn("✕", true).catch(() => null);
      if (x) { await T(x.x, x.y); await sleep(1000); continue; }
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
    const next = await findBtn(/Next/i).catch(() => null);
    if (next && /tutorial|first visit/i.test(t)) { await T(next.x, next.y); await sleep(1200); continue; }
    return;
  }
}

// ---------- login (the dead-glass proven sequence) ----------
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

async function enterHomeGround() {
  if ((await seatProbe())?.pose) return true;
  await dismissOverlays();
  const findDoor = async () => {
    const d = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, covered: !!top && top !== e && !e.contains(top) }; })()`).catch(() => null);
    if (d) return d;
    return await findBtn(/Step onto the home ground/i).catch(() => null);
  };
  let inG = null;
  for (let round = 0; round < 6 && !inG; round++) {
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

async function backToShell() {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  const ok = await waitFor(async () => {
    if ((await seatProbe())?.pose) return null; // still on a ground — wait for the shell
    return (await findBtn("World", true).catch(() => null)) ? true : null;
  }, 90000, "shell");
  await dismissOverlays(4);
  return !!ok;
}

// ---------- walking: the closed loop on the seat probe ----------
// Turns are learned, not assumed: the first turn attempt measures
// which arrow turns which way on THIS build, then the loop steers
// by the pose's own yaw every step.
let turnDir = null; // +1 when ArrowRight increases yaw
const wrapPi = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; return r; };
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const t0 = Date.now();
  let lastD = null, stallBursts = 0;
  // Wall-following (runs A2–A7): a stall means something has him.
  // Progress is measured TOWARD THE TARGET, never as raw movement
  // (run A7's lesson: sliding along the landed ship's hull moved
  // him a metre a burst and read as "progress" while the door
  // stayed exactly as far away — he ground at her side forever).
  // Turn square to the face and walk ALONG it — same direction,
  // longer each episode; flip only after two episodes fail.
  let sideDir = 1, sideMs = 1200, sideEpisodes = 0;
  while (Date.now() - t0 < timeoutMs) {
    const s = await seatProbe();
    if (!s?.pose) return false;
    const dx = tx - s.pose.x, dz = tz - s.pose.z;
    const d = Math.hypot(dx, dz);
    if (d <= radius) return true;
    if (lastD !== null) {
      stallBursts = lastD - d < 0.8 ? stallBursts + 1 : 0;
    }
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

// Close every floating window (the Machines window left open after
// a landing stands OVER the radar disc — run A4's AP.1 lesson).
async function closeAllWindows() {
  for (let i = 0; i < 4; i++) {
    const closed = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.getAttribute('aria-label') || '') === 'Close'); if (b) { b.click(); return true; } return false; })()`).catch(() => false);
    if (!closed) break;
    await sleep(500);
  }
}

// On foot, whatever seat he was left in: jump out of the buggy, or
// open the Machines window and step out of the ship.
async function getToFoot() {
  const m = (await seatProbe())?.mode;
  if (m === "foot" || !m) return true;
  if (m === "buggy") {
    await tapTestId("veh-jump-out").catch(() => {});
  } else {
    await tapTestId("veh-machines-open").catch(() => {});
    await sleep(800);
    await tapTestId("veh-stepout-ship").catch(() => {});
  }
  return !!(await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "foot"));
}

// ---------- waypoints: set by the radar disc's own gesture ----------
// Long-press clean disc glass at (rho, angleDeg — 0 = disc-up,
// clockwise) → the offer stands → Set. Returns the offer's text.
async function setWaypointViaDisc(rho, angleDeg) {
  const pt = await evaluate(page, `(() => {
    const e = document.querySelector('[data-testid="ground-radar-disc"]');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const base = (${angleDeg} * Math.PI / 180) - Math.PI / 2;
    for (const da of [0, 0.35, -0.35, 0.7, -0.7]) {
      const a = base + da;
      const x = cx + Math.cos(a) * ${rho} * r.width / 2;
      const y = cy + Math.sin(a) * ${rho} * r.height / 2;
      const t = document.elementFromPoint(x, y);
      if (t && (t === e || (e.contains(t) && !(t.getAttribute('data-testid') || '').endsWith('-hit')))) return { x, y };
    }
    return null;
  })()`).catch(() => null);
  if (!pt) return null;
  const waitOffer = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await testIdPresent("ground-nav-offer")) return true; await sleep(500); }
    return false;
  };
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pt.x, y: pt.y, id: 1 }] }).catch(() => {});
  await sleep(1150);
  let offer = await waitOffer(2500);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
  if (!offer) {
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.x, y: pt.y, button: "left", clickCount: 1 }).catch(() => {});
    await sleep(1150);
    offer = await waitOffer(2500);
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.x, y: pt.y, button: "left", clickCount: 1 }).catch(() => {});
  }
  if (!offer) return null;
  const offerText = await testIdText("ground-nav-offer");
  await tapTestId("ground-nav-offer-set");
  await sleep(2500);
  return offerText ?? "(offer)";
}

// The active waypoint of whichever book holds one, read off the save
// (the book syncs fire-and-forget — poll for it).
async function readActiveWaypoint(timeoutMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const saves = JSON.parse(await readFile(SAVE_PATH, "utf8"));
      const st = saves.games[saves.activeGameId];
      const books = st?.waypoints ?? {};
      for (const book of Object.values(books)) {
        const list = book?.list ?? [];
        const act = list.find((w) => w.id === book?.activeId) ?? list[list.length - 1];
        if (act) return { x: act.x, z: act.z, name: act.name };
      }
    } catch {}
    await sleep(1500);
  }
  return null;
}

// ---------- the machine pass: one ground, the whole law ----------
// Stands → no mount door in the window → board AT the buggy → drive
// → out → board AT the ship → fly → land → out.
async function machinePass(tag) {
  await step(`${tag}.1`, `[${tag}] both machines STAND on this ground`, async () => {
    const s = await seatProbe();
    if (!s?.pose) return fail("no ground pose");
    if (!s.buggy) return fail("buggy does not stand here");
    if (!s.ship) return fail("ship does not stand here");
    const db = Math.hypot(s.pose.x - s.buggy.x, s.pose.z - s.buggy.z);
    const ds = Math.hypot(s.pose.x - s.ship.x, s.pose.z - s.ship.z);
    return pass(`buggy ${db.toFixed(1)} m · ship ${ds.toFixed(1)} m from the entry pose · ship ${s.ship.mode}`);
  });
  await shot(`${tag}-ground`);
  await step(`${tag}.2`, `[${tag}] the Machines window has NO mount door — the standing read instead`, async () => {
    await dismissOverlays(2);
    // State-aware open (run A4, site): a single tap can land while
    // the ground is still settling — tap, look, tap again if the
    // read hasn't stood; the read itself is the judge.
    let stood = null;
    for (let i = 0; i < 3 && !stood; i++) {
      await tapTestId("veh-machines-open");
      stood = await waitFor(async () => (await testIdPresent("veh-standing-read")) ? true : null, 6000, "standing read");
    }
    if (!stood) return fail("veh-standing-read never appeared in the window through 3 open taps");
    if (await testIdPresent("veh-mount-buggy")) return fail("veh-mount-buggy STILL STANDS — the mount door lives");
    if (await testIdPresent("veh-take-ship")) return fail("veh-take-ship STILL STANDS — the mount door lives");
    const read = await testIdText("veh-standing-read");
    return pass(`standing read: "${(read ?? "").replace(/\s+/g, " ").slice(0, 110)}"`);
  });
  await shot(`${tag}-window`);
  // Close the window before walking (its ✕ is the window frame's).
  await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.getAttribute('aria-label') || '') === 'Close'); if (b) b.click(); return true; })()`).catch(() => {});
  await sleep(600);
  await step(`${tag}.3`, `[${tag}] walk to the buggy — her BOARD door stands at the machine`, async () => {
    const s = await seatProbe();
    if (!s?.buggy) return fail("no buggy to walk to");
    const okWalk = await walkTo(s.buggy.x, s.buggy.z, 3.2, 90000);
    if (!okWalk) { const s2 = await seatProbe(); return fail(`walk never closed: pose=(${s2?.pose?.x?.toFixed(1)},${s2?.pose?.z?.toFixed(1)}) buggy=(${s.buggy.x.toFixed(1)},${s.buggy.z.toFixed(1)})`); }
    await dismissOverlays(2);
    let board = await waitFor(async () => {
      const a = await auditEl("ground-vehicle-board");
      return a.present && a.inViewport ? a : null;
    }, 12000, "board prompt");
    if (!board) return fail("ground-vehicle-board never stood at the buggy");
    // The prompt names ONE machine — the nearer. The parks stand
    // ~9 m apart, so a walk stopping on the far side can be offered
    // the SHIP at the buggy's doorstep (run A3, beachhead). If the
    // door names the ship, step right up to the buggy herself.
    if (!/🛻|Buggy/i.test(board.text ?? "")) {
      const b = (await seatProbe())?.buggy;
      if (b) await walkTo(b.x, b.z, 1.4, 30000);
      board = await auditEl("ground-vehicle-board");
      if (!board?.present || !/🛻|Buggy/i.test(board.text ?? "")) return fail(`the door at the buggy names the wrong machine: "${board?.text}"`);
    }
    return pass(`board door: "${board.text}"`);
  });
  await shot(`${tag}-at-buggy`);
  await step(`${tag}.4`, `[${tag}] tap BOARD at the machine → seated in the buggy`, async () => {
    // Cover-aware (run A's lesson): a standing card can eat the
    // tap — clear what's standing, tap only an uncovered door.
    let tapped = false;
    for (let i = 0; i < 4 && !tapped; i++) {
      await dismissOverlays(3);
      const a = await auditEl("ground-vehicle-board");
      if (a.present && a.inViewport && a.topIsSelf && /🛻|Buggy/i.test(a.text ?? "")) { await T(a.cx, a.cy); tapped = true; break; }
      await sleep(1000);
    }
    if (!tapped) return fail("the buggy's board door stayed covered/absent (or kept naming the ship) through 4 dismissal rounds");
    const seated = await waitFor(async () => (await seatProbe())?.mode === "buggy" ? true : null, 12000, "buggy seat");
    if (!seated) return fail(`mode stayed "${(await seatProbe())?.mode}" — prompt note: ${await testIdText("veh-prompt-note")}`);
    return pass("seat mode buggy");
  });
  await step(`${tag}.5`, `[${tag}] DRIVE the buggy — steered to a point, the pose travels`, async () => {
    // Steered, not straight-line (runs A/A2's lesson): a straight
    // W hold from the park stalls at ~4 m — she reaches 10 m/s and
    // then grinds on something. So drive her like a player: steer
    // by her own heading toward a point ~40 m out in the field,
    // W + arrows in bursts, and print the track either way.
    const b0 = (await seatProbe())?.buggy;
    if (!b0) return fail("no buggy in the probe");
    const tx = b0.x, tz = b0.z - 42; // toward the field's open heart
    const track = [];
    const t0 = Date.now();
    let peak = 0;
    while (Date.now() - t0 < 45000) {
      const b = (await seatProbe())?.buggy;
      if (!b) return fail("buggy vanished from the probe mid-drive");
      peak = Math.max(peak, Math.abs(b.speed ?? 0));
      track.push(`${b.x.toFixed(0)},${b.z.toFixed(0)}`);
      const d = Math.hypot(tx - b.x, tz - b.z);
      if (Math.hypot(b.x - b0.x, b.z - b0.z) >= 15 && d <= 12) break;
      if (Math.hypot(b.x - b0.x, b.z - b0.z) >= 25) break;
      const err = wrapPi(Math.atan2(tx - b.x, tz - b.z) - b.heading);
      const steer = Math.abs(err) > 0.25 ? (err > 0 ? "ArrowRight" : "ArrowLeft") : null;
      await keyDown("KeyW");
      if (steer) await keyDown(steer);
      await sleep(650);
      if (steer) await keyUp(steer);
      await keyUp("KeyW");
      await sleep(100);
    }
    await sleep(1200); // coast to her stop
    const b1 = (await seatProbe())?.buggy;
    const moved = b1 ? Math.hypot(b1.x - b0.x, b1.z - b0.z) : 0;
    const trk = track.filter((_, i) => i % 3 === 0).join(" → ");
    return moved >= 15
      ? pass(`buggy drove ${moved.toFixed(1)} m under power (peak ${peak.toFixed(1)} m/s) · track ${trk}`)
      : fail(`buggy travelled only ${moved.toFixed(1)} m steered (peak ${peak.toFixed(1)} m/s) · track ${trk}`);
  });
  await step(`${tag}.6`, `[${tag}] jump out — back on foot, beside her`, async () => {
    await tapTestId("veh-jump-out");
    const out = await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 12000, "foot");
    return out ? pass("mode foot") : fail(`mode="${(await seatProbe())?.mode}"`);
  });
  await step(`${tag}.7`, `[${tag}] walk to the ship — board AT her side → she flies`, async () => {
    const s = await seatProbe();
    if (!s?.ship) return fail("no ship to walk to");
    let okWalk = await walkTo(s.ship.x, s.ship.z, 5.2, 120000);
    if (!okWalk) {
      // Staging fallback (run B2, 720 beachhead: he stalled in
      // the pocket where the driven buggy came to rest): come at
      // the ship from her west flank instead of through the gap
      // between the two machines.
      await walkTo(s.ship.x - 22, s.ship.z, 3, 90000);
      okWalk = await walkTo(s.ship.x, s.ship.z, 5.2, 90000);
    }
    if (!okWalk) { const s2 = await seatProbe(); return fail(`walk never closed on the ship: pose=(${s2?.pose?.x?.toFixed(1)},${s2?.pose?.z?.toFixed(1)}) ship=(${s.ship.x.toFixed(1)},${s.ship.z.toFixed(1)})`); }
    await dismissOverlays(2);
    const board = await waitFor(async () => {
      const a = await auditEl("ground-vehicle-board");
      return a.present && a.inViewport ? a : null;
    }, 12000, "ship board prompt");
    if (!board) return fail("ground-vehicle-board never stood at the ship");
    let tapped = false;
    for (let i = 0; i < 4 && !tapped; i++) {
      await dismissOverlays(3);
      const a = await auditEl("ground-vehicle-board");
      if (a.present && a.inViewport && a.topIsSelf) { await T(a.cx, a.cy); tapped = true; break; }
      await sleep(1000);
    }
    if (!tapped) return fail("the ship's board door stayed covered/absent through 4 dismissal rounds");
    const seated = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat");
    if (!seated) return fail(`mode stayed "${(await seatProbe())?.mode}" — prompt note: ${await testIdText("veh-prompt-note")}`);
    const sh = (await seatProbe())?.ship;
    return pass(`seated · ship mode ${sh?.mode} · board door read "${board.text}"`);
  });
  await shot(`${tag}-ship-seat`);
  await step(`${tag}.8`, `[${tag}] FLY her a hop, land, then step out on foot`, async () => {
    // The hop, flown by the JET STICK's own law (ship-flight.ts):
    // R runs the THROTTLE up (a setting, ~1.4/s), and climb is
    // airspeed × sin(pitch) — she lifts only past 12 m/s with the
    // nose UP past 0.14 rad. Pull = S (fwd −1 × invertY-off −1).
    // Runs A2/A3 held W — nose DOWN — and she skated at alt 0.
    const s0 = (await seatProbe())?.ship;
    if (!s0) return fail("no ship in the probe");
    const throttlePct = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-throttle"]'); return e ? Number(e.value) : null; })()`).catch(() => null);
    await keyDown("KeyR");
    for (let i = 0; i < 10; i++) { await sleep(350); const v = await throttlePct(); if (v !== null && v >= 60) break; }
    await keyUp("KeyR");
    await keyHold("KeyS", 2400); // pull — nose up, she leaves the ground
    let flew = null;
    for (let i = 0; i < 12 && !flew; i++) {
      const sh = (await seatProbe())?.ship;
      if (!sh) break;
      const travel = Math.hypot(sh.x - s0.x, sh.z - s0.z);
      if (sh.altitudeM > 2.5) flew = { alt: sh.altitudeM, travel };
      await sleep(600);
    }
    // Cut the throttle back for the landing (F runs it down).
    await keyDown("KeyF");
    for (let i = 0; i < 10; i++) { await sleep(300); const v = await throttlePct(); if (v !== null && v <= 25) break; }
    await keyUp("KeyF");
    if (!flew) { const sh = (await seatProbe())?.ship; return fail(`she never answered the hop: alt=${sh?.altitudeM?.toFixed(1)} travel=${sh ? Math.hypot(sh.x - s0.x, sh.z - s0.z).toFixed(1) : "?"} m mode=${sh?.mode}`); }
    // Land her by her own verb. The window is opened STATE-AWARE
    // (run A2 toggled it shut once): only tap the door when the
    // land verb isn't already standing. The window's note is read
    // right after the tap and again on timeout — a refusal must
    // SAY itself in the failure line.
    const vehNote = async () => (await evaluate(page, `(() => { const e = document.querySelector('[data-testid="veh-note"]'); return e ? e.textContent.trim().slice(0, 160) : ""; })()`).catch(() => "")) ?? "";
    let down = false, note = "";
    for (let attempt = 0; attempt < 2 && !down; attempt++) {
      if (!(await testIdPresent("veh-land"))) {
        await tapTestId("veh-machines-open");
        await waitFor(async () => (await testIdPresent("veh-land")) ? true : null, 12000, "land button");
      }
      await tapTestId("veh-land");
      await sleep(1200);
      note = await vehNote();
      down = !!(await waitFor(async () => { const m = (await seatProbe())?.ship?.mode; return m === "parked" ? true : null; }, 45000, "touchdown"));
      if (!down) note = (await vehNote()) || note;
      if (!down && attempt === 0) {
        // Reposition to a fresh spot and try once more: throttle
        // up, pull, glide, cut.
        await keyDown("KeyR"); await sleep(800); await keyUp("KeyR");
        await keyHold("KeyS", 1300);
        await keyDown("KeyF"); await sleep(900); await keyUp("KeyF");
        await sleep(600);
      }
    }
    if (!down) return fail(`ship never parked after the hop (mode=${(await seatProbe())?.ship?.mode}, alt=${(await seatProbe())?.ship?.altitudeM?.toFixed(1)}) — window note: "${note}" · hop: alt ${flew.alt.toFixed(1)} m, travel ${flew.travel.toFixed(1)} m`);
    if (!(await testIdPresent("veh-stepout-ship"))) {
      await tapTestId("veh-machines-open");
      await waitFor(async () => (await testIdPresent("veh-stepout-ship")) ? true : null, 12000, "step-out");
    }
    await tapTestId("veh-stepout-ship");
    const out = await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 15000, "foot");
    return out ? pass(`hop: alt ${flew.alt.toFixed(1)} m · travel ${flew.travel.toFixed(1)} m — landed, stepped out`) : fail(`mode="${(await seatProbe())?.mode}"`);
  });
}

// The disc gesture needs the FULL disc (minimal mode is a triangle
// with no glass to press): open Navigation, choose Full, close.
// Close the Navigation window AND PROVE it closed (run F6's
// lesson: the window, once really open, stood over the board
// prompt, the autopilot toggle and the step-out door — three
// "mystery" tap failures, one open window).
async function closeNavWindowVerified() {
  for (let i = 0; i < 4; i++) {
    if (!(await testIdPresent("ground-nav-window"))) return true;
    await tapTestId("ground-nav-open");
    await sleep(900);
  }
  await closeAllWindows();
  return !(await testIdPresent("ground-nav-window"));
}

// Tap the BOARD door at a machine, cover-aware: clear what's
// standing, tap only an uncovered door naming the right machine.
async function tapBoardDoor(kindRe, targetPos = null) {
  for (let i = 0; i < 4; i++) {
    await dismissOverlays(3);
    const a = await auditEl("ground-vehicle-board");
    console.log(`[stitch] board-door audit ${i}: present=${a.present} inViewport=${a.inViewport} topIsSelf=${a.topIsSelf} text=${JSON.stringify(a.text ?? null)} note=${JSON.stringify(await testIdText("veh-prompt-note"))} mode=${(await seatProbe())?.mode}`);
    if (a.present && a.inViewport && a.topIsSelf && kindRe.test(a.text ?? "")) { await T(a.cx, a.cy); return true; }
    // The prompt names the OTHER machine: the parks stand 8.9 m
    // apart and the radii overlap (buggy 4 + ship 6), and the
    // ship wins any overlap by construction (GroundView's near
    // pick checks the ship second and overwrites). Standing
    // within ~1.6 m of the wanted machine leaves the other's
    // radius entirely — walk right up to her.
    if (a.present && targetPos) await walkTo(targetPos.x, targetPos.z, 1.6, 30000);
    await sleep(1000);
  }
  return false;
}

// Open the Navigation window: the rail stands FOLDED behind its
// Controls button (the minus-to-button design), so ground-nav-open
// does not exist in the DOM until the rail is unfolded — runs
// F3–F5 tapped a button that wasn't there and read an empty
// window that never stood. Unfold first, then the Nav tab.
async function openNavWindow() {
  if (await testIdPresent("ground-nav-window")) return true;
  if (!(await testIdPresent("ground-nav-open"))) {
    await tapTestId("ground-controls-open");
    await waitFor(async () => (await testIdPresent("ground-nav-open")) ? true : null, 10000, "rail unfolded");
  }
  await tapTestId("ground-nav-open");
  return !!(await waitFor(async () => (await testIdPresent("ground-nav-window")) ? true : null, 10000, "nav window"));
}

async function ensureNavFull() {
  if (await testIdPresent("ground-radar-disc")) return true;
  // State-aware: the door toggles — only tap it when the window is
  // shut, and shut it only if it stands open at the end.
  if (!(await testIdPresent("ground-nav-window"))) {
    await openNavWindow();
  }
  await tapTestId("ground-nav-mode-full");
  await sleep(800);
  if (await testIdPresent("ground-nav-window")) await tapTestId("ground-nav-open");
  await sleep(600);
  return await testIdPresent("ground-radar-disc");
}

// The disc gesture, retried across bearings: one poisoned patch of
// glass (a mark pin from an earlier run sits on the disc) must not
// sink the leg.
async function setWaypointAny(combos) {
  for (const [rho, ang] of combos) {
    const offer = await setWaypointViaDisc(rho, ang).catch(() => null);
    if (offer) return offer;
    await sleep(600);
  }
  return null;
}

// Set the active waypoint by the Navigation window's own
// "mark where you stand" door, after walking to the stance. (The
// disc long-press also works — A5's AP.1, AP.4 every run — but
// its glass shares the corner with the joystick and standing
// cards; the window door is the deterministic player path.)
async function markHereViaNavWindow() {
  if (!(await testIdPresent("ground-nav-window"))) {
    await openNavWindow();
  }
  // Clear the book first (runs A2–A8 filled it): addWaypoint only
  // ACTIVATES a new mark when no active mark stands, so a stale
  // active from an earlier run would otherwise swallow this one.
  if (await testIdPresent("ground-nav-clear")) { await tapTestId("ground-nav-clear"); await sleep(800); }
  await tapTestId("ground-nav-mark-here");
  await sleep(1200);
  const course = await testIdText("ground-nav-course");
  const note = await testIdText("ground-nav-note");
  const rows = await evaluate(page, `document.querySelectorAll('[data-testid^="ground-nav-row-"]').length`).catch(() => -1);
  const cap = await testIdPresent("ground-nav-cap");
  console.log(`[stitch] mark-here evidence: course=${JSON.stringify(course)} note=${JSON.stringify(note)} rows=${rows} cap=${cap}`);
  await closeNavWindowVerified();
  await sleep(500);
  // The save sync is a heartbeat — give it a few chances to land.
  for (let i = 0; i < 5; i++) {
    const wp = await readActiveWaypoint();
    if (wp) return { ...wp, course };
    await sleep(2000);
  }
  return null;
}

// Set the active waypoint by the Navigation window's TYPED
// COORDS door, computed from the hero's live pose (the conversion
// is the game's own: sceneToTrueCoords at sectorCount 1 — east =
// (x/520 + ½)·1609.34, north = (z/320 + ½)·1609.34). Deterministic
// where the disc press and mark-here taps proved intermittent in
// this harness (F3: window timeouts, empty evidence).
async function markViaCoordsAtPoint(tx, tz) {
  const east = Math.round((tx / 520 + 0.5) * 1609.34);
  const north = Math.round((tz / 320 + 0.5) * 1609.34);
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await testIdPresent("ground-nav-window")) break;
    await openNavWindow();
  }
  if (!(await testIdPresent("ground-nav-window"))) {
    const a = await auditEl("ground-nav-open");
    console.log(`[stitch] mark-coords: the nav window never stood — nav-open audit: present=${a.present} inViewport=${a.inViewport} topIsSelf=${a.topIsSelf} coverer=${a.coverer ?? "?"}`);
    return null;
  }
  if (await testIdPresent("ground-nav-clear")) { await tapTestId("ground-nav-clear"); await sleep(700); }
  const typeInto = async (tid, val) => {
    await tapTestId(tid);
    await sleep(250);
    await page.send("Input.insertText", { text: String(val) }).catch(() => {});
    await sleep(250);
  };
  await typeInto("ground-nav-coord-east", east);
  await typeInto("ground-nav-coord-north", north);
  await tapTestId("ground-nav-mark-coords");
  await sleep(1200);
  const course = await testIdText("ground-nav-course");
  console.log(`[stitch] mark-coords (${east}, ${north}) -> course=${JSON.stringify(course)}`);
  await closeNavWindowVerified();
  await sleep(400);
  for (let i = 0; i < 5; i++) {
    const wp = await readActiveWaypoint();
    if (wp) return { ...wp, course };
    await sleep(2000);
  }
  return null;
}

// ---------- autopilot proofs (home ground) ----------
async function apBuggyProof() {
  await step("AP.1", "[home] set a waypoint — walk to a stance, mark it in Navigation", async () => {
    if ((await seatProbe())?.mode !== "foot") return fail(`not on foot to set the mark (mode=${(await seatProbe())?.mode})`);
    await dismissOverlays(2);
    await closeAllWindows();
    const s = await seatProbe();
    if (!s?.buggy) return fail("no buggy in the probe");
    // The mark: ~44 m west-southwest of the buggy's park, set by
    // TYPED COORDS from where he stands. The yardage is the game's
    // own law (run F7's refusal note): a mark inside the 25 m
    // arrival radius is consumed by the route judge before the
    // machine can drive to it — the buggy-AP proof needs a mark
    // the route itself respects, and every leg of his path (mark,
    // walk to the buggy, board) stays outside that radius.
    const M1 = { x: -35, z: 100 };
    const dBuggy = Math.hypot(M1.x - s.buggy.x, M1.z - s.buggy.z);
    let wp = await markViaCoordsAtPoint(M1.x, M1.z);
    let via = "Navigation typed coords";
    if (!wp) { wp = await markHereViaNavWindow(); via = "Navigation mark-here"; }
    if (!wp) return fail("no waypoint landed in the save book by any door (coords, mark-here)");
    const dMark = Math.hypot(wp.x - s.buggy.x, wp.z - s.buggy.z);
    if (dMark < 30) return fail(`the landed mark sits only ${dMark.toFixed(0)} m from the buggy — inside the consumption zone the proof must avoid`);
    return pass(`mark "${wp.name}" at (${wp.x.toFixed(0)}, ${wp.z.toFixed(0)}) via ${via} · ${dMark.toFixed(0)} m from the buggy (planned ${dBuggy.toFixed(0)} m) — outside the 25 m arrival radius`, wp);
  });
  const wp = results.at(-1)?.status === "PASS" ? await readActiveWaypoint() : null;
  await step("AP.2", "[home] board the buggy at the machine, engage AUTOPILOT — she drives herself to the mark", async () => {
    if (!wp) return fail("no waypoint to fly to");
    const s = await seatProbe();
    if ((await seatProbe())?.mode !== "buggy") {
      const okWalk = await walkTo(s.buggy.x, s.buggy.z, 3.8, 150000);
      if (!okWalk) { const s2 = await seatProbe(); return fail(`walk to the buggy failed — hero (${s2?.pose?.x?.toFixed(1)}, ${s2?.pose?.z?.toFixed(1)}) buggy (${s.buggy.x.toFixed(1)}, ${s.buggy.z.toFixed(1)}) ship (${s.ship?.x.toFixed(1)}, ${s.ship?.z.toFixed(1)})`); }
      await closeNavWindowVerified();
      const tapped = await tapBoardDoor(/🛻|Buggy/i, s.buggy);
      if (!tapped) return fail("the buggy's board door stayed covered/absent");
      const seated = await waitFor(async () => (await seatProbe())?.mode === "buggy" ? true : null, 12000, "buggy seat");
      if (!seated) return fail("boarding failed");
    }
    const d0 = Math.hypot(wp.x - (await seatProbe()).buggy.x, wp.z - (await seatProbe()).buggy.z);
    await tapTestId("veh-autopilot");
    await sleep(1200);
    const note0 = await jumpNote();
    if (!/making for/i.test(note0 ?? "")) return fail(`autopilot never engaged — note: "${note0}"`);
    // Poll the closing distance.
    let dPrev = d0, dMin = d0, moved = false;
    const t0 = Date.now();
    const budget = Math.min(240000, d0 * 1000 / 4 + 60000);
    let arrived = false;
    while (Date.now() - t0 < budget) {
      const b = (await seatProbe())?.buggy;
      if (!b) return fail("buggy vanished mid-autopilot");
      const d = Math.hypot(wp.x - b.x, wp.z - b.z);
      if (d < dPrev - 2) moved = true;
      dMin = Math.min(dMin, d);
      dPrev = d;
      const n = await jumpNote();
      if (/she's here/i.test(n ?? "")) { arrived = true; break; }
      if (d <= 9 && Math.abs(b.speed) < 0.4) { arrived = true; break; }
      await sleep(2000);
    }
    const bEnd = (await seatProbe())?.buggy;
    const dEnd = bEnd ? Math.hypot(wp.x - bEnd.x, wp.z - bEnd.z) : null;
    if (!moved) return fail(`she never closed on the mark (d0=${d0.toFixed(0)} m, dEnd=${dEnd?.toFixed(0)})`);
    return arrived && dEnd !== null && dEnd <= 12
      ? pass(`autopilot drove ${d0.toFixed(0)} m → stopped ${dEnd.toFixed(1)} m from the mark · note: "${await jumpNote()}"`)
      : fail(`no clean arrival: d0=${d0.toFixed(0)} dMin=${dMin.toFixed(1)} dEnd=${dEnd?.toFixed(1)} note="${await jumpNote()}"`);
  });
  await shot("AP-buggy-arrived");
  await step("AP.3", "[home] CANCEL: a stick input mid-drive hands her back instantly", async () => {
    // A fresh mark the other way: jump out where she stopped, walk
    // ~25 m off, mark it in Navigation, walk back, re-board,
    // engage — then grab the stick mid-drive.
    await tapTestId("veh-jump-out");
    await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 10000, "foot");
    await dismissOverlays(2);
    await closeAllWindows();
    const b0 = (await seatProbe())?.buggy;
    if (!b0) return fail("no buggy in the probe");
    // The cancel mark: (30, 60) — ~76 m from where she stopped at
    // M1, set by typed coords from beside her (no stance walk:
    // the coords door marks a point he is NOT standing on, which
    // is also what keeps the mark outside the arrival radius of
    // everyone involved).
    let wp2 = await markViaCoordsAtPoint(30, 60);
    if (!wp2) wp2 = await markHereViaNavWindow();
    if (!wp2) return fail("the cancel mark never landed in the save book by any door");
    const s = await seatProbe();
    if (s?.buggy && (await seatProbe())?.mode !== "buggy") {
      await walkTo(s.buggy.x, s.buggy.z, 3.2, 60000);
      await closeNavWindowVerified();
      const tapped = await tapBoardDoor(/🛻|Buggy/i, s.buggy);
      if (!tapped) return fail("the buggy's board door stayed covered/absent for the cancel test");
      const seated = await waitFor(async () => (await seatProbe())?.mode === "buggy" ? true : null, 12000, "buggy seat");
      if (!seated) return fail("re-boarding for the cancel test failed");
    }
    await tapTestId("veh-autopilot");
    await sleep(3500);
    const bMid = (await seatProbe())?.buggy;
    if (!bMid || Math.abs(bMid.speed) < 0.5) return fail(`she never got under way for the cancel test (speed=${bMid?.speed})`);
    await keyHold("KeyW", 450);
    const t0 = Date.now();
    let off = false;
    while (Date.now() - t0 < 4000) {
      const n = await jumpNote();
      if (/Autopilot off/i.test(n ?? "")) { off = true; break; }
      await sleep(250);
    }
    const face = await testIdText("veh-autopilot");
    return off && /Autopilot(?! ON)/i.test(face ?? "")
      ? pass(`stick input → "${await jumpNote()}" · toggle face back to "${(face ?? "").trim()}"`)
      : fail(`cancel did not answer: note="${await jumpNote()}" toggle="${face}"`);
  });
}

async function apShipProof() {
  let wpFar = null;
  await step("AP.4", "[home] set a FAR waypoint for the ship", async () => {
    await tapTestId("veh-jump-out").catch(() => {}); // out of the buggy if still seated
    await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 10000, "foot");
    await dismissOverlays(2);
    await closeAllWindows();
    await ensureNavFull();
    let offer = await setWaypointViaDisc(0.8, 300);
    if (!offer) offer = await setWaypointViaDisc(0.6, 300);
    if (!offer) return fail("the far disc press never raised the offer");
    const wp = await readActiveWaypoint();
    if (!wp) return fail("no far waypoint in the book");
    wpFar = wp;
    const s = await seatProbe();
    const d = Math.hypot(wp.x - s.pose.x, wp.z - s.pose.z);
    return pass(`far mark "${wp.name}" at (${wp.x.toFixed(0)}, ${wp.z.toFixed(0)}) · ${d.toFixed(0)} m from the entry pose`);
  });
  await step("AP.5", "[home] AUTOPILOT SHIP: one unbroken seat, takeoff → the mark → she lands herself", async () => {
    if (!wpFar) return fail("no far waypoint");
    const s = await seatProbe();
    const okWalk = await walkTo(s.ship.x, s.ship.z, 5.2, 120000);
    if (!okWalk) return fail("walk to the ship failed");
    await tapTestId("ground-vehicle-board");
    const seated = await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat");
    if (!seated) return fail("boarding the ship failed");
    await tapTestId("veh-autopilot");
    await sleep(1500);
    const note0 = await jumpNote();
    if (!/Autopilot/i.test(note0 ?? "")) return fail(`autopilot never engaged — note: "${note0}"`);
    // THE TRACK: sample the ship's pose — path length, the biggest
    // single-sample jump (a teleport/seam would show here), and the
    // field-edge crossing (the dressed field is 520×320 m).
    const track = [];
    const t0 = Date.now();
    const budget = 300000;
    let landed = false;
    while (Date.now() - t0 < budget) {
      const sh = (await seatProbe())?.ship;
      const mode = (await seatProbe())?.mode;
      if (!sh) return fail("ship vanished from the probe mid-flight");
      track.push({ x: sh.x, z: sh.z, alt: sh.altitudeM, mode: sh.mode, t: Date.now() - t0 });
      if (mode === "ship" && sh.mode === "parked" && track.length > 6) { landed = true; break; }
      await sleep(1500);
    }
    let path = 0, maxJump = 0, maxR = 0;
    for (let i = 1; i < track.length; i++) {
      const seg = Math.hypot(track[i].x - track[i - 1].x, track[i].z - track[i - 1].z);
      path += seg;
      maxJump = Math.max(maxJump, seg);
    }
    for (const p of track) maxR = Math.max(maxR, Math.hypot(p.x - track[0].x, p.z - track[0].z));
    const end = track[track.length - 1];
    const dEnd = Math.hypot(wpFar.x - end.x, wpFar.z - end.z);
    const crossedField = track.some((p) => Math.abs(p.x) > 260 || Math.abs(p.z) > 160);
    await writeFile(`${OUT}/ap-ship-track.json`, JSON.stringify({ wp: wpFar, samples: track.length, path, maxJump, maxR, dEnd, crossedField, track }, null, 1)).catch(() => {});
    if (!landed) return fail(`she never landed on the mark in ${budget / 1000}s (path=${path.toFixed(0)} m, dEnd=${dEnd.toFixed(0)} m, samples=${track.length})`);
    if (maxJump > JUMP_LIMIT_M) return fail(`the flight TELEPORTED: biggest sample jump ${maxJump.toFixed(0)} m (path ${path.toFixed(0)} m)`);
    if (dEnd > 32) return fail(`she landed ${dEnd.toFixed(0)} m from the mark (path ${path.toFixed(0)} m)`);
    return pass(`ONE seat: path ${path.toFixed(0)} m · max excursion ${maxR.toFixed(0)} m · biggest jump ${maxJump.toFixed(1)} m · landed ${dEnd.toFixed(1)} m from the mark · crossed the dressed-field edge: ${crossedField} · ${track.length} samples`);
  });
  await shot("AP-ship-landed");
  await step("AP.6", "[home] step out of the ship where she landed", async () => {
    await closeNavWindowVerified();
    // State-aware (the door toggles): only open when the verb
    // isn't already standing. The tap itself is audit-driven
    // (runs F6/F7: a bare testid tap kept missing the verb that
    // the landed frame shows standing in the seat stack).
    if (!(await testIdPresent("veh-stepout-ship"))) {
      await tapTestId("veh-machines-open");
      await waitFor(async () => (await testIdPresent("veh-stepout-ship")) ? true : null, 12000, "step-out");
    }
    let stepped = false;
    for (let i = 0; i < 3 && !stepped; i++) {
      const a = await auditEl("veh-stepout-ship");
      console.log(`[stitch] stepout audit ${i}: present=${a.present} inViewport=${a.inViewport} topIsSelf=${a.topIsSelf} text=${JSON.stringify(a.text ?? null)}`);
      if (a.present && a.inViewport && a.topIsSelf) { await T(a.cx, a.cy); stepped = true; break; }
      if (a.present && a.inViewport) { await tapTestId("veh-stepout-ship"); stepped = true; break; }
      await sleep(1000);
    }
    if (!stepped) {
      // Fallback: the seat stack's own Step out button by its face
      // (the landed frame shows it standing, bottom of the stack).
      const btn = await findBtn("Step out", true).catch(() => null);
      if (btn) { await T(btn.x, btn.y); stepped = true; }
    }
    if (!stepped) return fail("veh-stepout-ship never stood uncovered, and no seat-stack Step out button was found");
    const out = await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 15000, "foot");
    return out ? pass("on foot at the landing spot") : fail(`mode="${(await seatProbe())?.mode}"`);
  });
}

// ---------- THE EXIT DOOR (the Nov 20 rulings, all three parts) ----------
// The door stands at scene (0, 125) on every ground. The leg:
//   1. from across the ground, the Return ask lights the GUIDE
//      (gate line + edge arrow with the distance on it) — and a
//      screenshot faces the door so the light pillar is in frame;
//   2. following it home, crossing the NEW 7 m line rings the
//      DINGER exactly once (tone-spy evidence) and flares the door
//      (screenshot caught inside the flare's 1.6 s);
//   3. leaving re-arms it (a second crossing rings again), and the
//      step completes from ~5.5 m — OUTSIDE the old 3 m radius and
//      its 4.5 m tap margin: the bigger radius, proven by standing
//      where yesterday's door could not be stepped through.
const DOOR = { x: 0, z: 125 };
const segDist = (p) => { const dx = Math.max(0, Math.abs(p.x - DOOR.x) - 1.6); const dz = Math.abs(p.z - DOOR.z); return Math.hypot(dx, dz); };
async function faceToward(tx, tz) {
  for (let i = 0; i < 10; i++) {
    const s = await seatProbe();
    if (!s?.pose) return;
    const err = wrapPi(Math.atan2(tx - s.pose.x, tz - s.pose.z) - s.pose.yaw);
    if (Math.abs(err) < 0.25) return;
    if (turnDir === null) {
      const y0 = s.pose.yaw;
      await keyHold("ArrowRight", 300);
      const s2 = await seatProbe();
      if (s2?.pose) turnDir = wrapPi(s2.pose.yaw - y0) >= 0 ? 1 : -1;
      continue;
    }
    await keyHold((err > 0) === (turnDir > 0) ? "ArrowRight" : "ArrowLeft", Math.min(500, Math.max(150, Math.abs(err) * 420)));
    await sleep(100);
  }
}
// The steered creep: bursts aimed at the door every step, no
// sidesteps (walkTo's sidesteps near the door swing him back out
// of the ring — F1's double ring was the probe's path, not the
// dinger). One back-up-and-re-aim if he stalls. Stops when the
// segment distance reaches stopDist. onBurst runs each burst.
async function creepToDoor(stopDist, maxBursts = 80, onBurst = null) {
  await faceToward(DOOR.x, DOOR.z);
  let stall = 0, last = null;
  for (let i = 0; i < maxBursts; i++) {
    const p = (await seatProbe())?.pose;
    if (!p) return { ok: false, pose: null };
    if (segDist(p) <= stopDist) return { ok: true, pose: p };
    // Stall tolerance is fps-aware (run C1's lesson): at dials
    // 0.3 on a slow renderer a 240 ms burst can move him < 0.3 m
    // legitimately — counting those as stalls walked him
    // BACKWARD on constant back-offs. Eight thin bursts in a row
    // is a stall; three is just weather.
    if (last) stall = Math.hypot(p.x - last.x, p.z - last.z) < 0.25 ? stall + 1 : 0;
    last = p;
    if (stall >= 8) {
      stall = 0;
      await keyHold("KeyS", 500);
      await faceToward(DOOR.x, DOOR.z);
      continue;
    }
    const err = wrapPi(Math.atan2(DOOR.x - p.x, DOOR.z - p.z) - p.yaw);
    if (Math.abs(err) > 0.35 && turnDir !== null) {
      await keyHold((err > 0) === (turnDir > 0) ? "ArrowRight" : "ArrowLeft", Math.min(500, Math.max(150, Math.abs(err) * 450)));
    } else {
      await keyHold("KeyW", 240);
    }
    await sleep(80);
    if (onBurst) await onBurst();
  }
  const p = (await seatProbe())?.pose;
  return { ok: !!p && segDist(p) <= stopDist, pose: p };
}

async function tapReturn(kind) {
  if (kind === "site") return tapTestId("site-ground-return");
  const pt = await evaluate(page, `(() => { const b = document.querySelector('button[aria-label="Return to the Cradle"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (pt) await T(pt.x, pt.y);
  return pt;
}
async function doorLeg(tag, kind) {
  await step(`${tag}.D1`, `[${tag}] across the ground, the Return ask lights the door GUIDE`, async () => {
    if ((await seatProbe())?.mode !== "foot") await getToFoot();
    const s = await seatProbe();
    if (!s?.pose) return fail("no pose");
    if (segDist(s.pose) < 45) {
      // Stage ~25 m out — honest across-the-ground distance for
      // the guide read, on the near side of the south patrol lane
      // that kept eating the long walks (runs A7/A8: stalls at
      // z≈83 in both directions; the guide's reach itself is
      // already proven from 439 m on the beachhead run A2).
      const ok = await walkTo(0, 100, 3, 120000);
      if (!ok) return fail(`could not get across the ground (pose=${JSON.stringify((await seatProbe())?.pose)})`);
    }
    const d0 = segDist((await seatProbe()).pose);
    await tapReturn(kind);
    const gate = await waitFor(async () => (await testIdPresent("ground-door-gate")) ? true : null, 10000, "door gate");
    if (!gate) return fail("ground-door-gate never stood after the Return ask");
    const arrow = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-door-arrow"]'); if (!e) return null; return { opacity: e.style.opacity, text: e.textContent.trim() }; })()`).catch(() => null);
    await faceToward(DOOR.x, DOOR.z);
    await sleep(400);
    await shot(`${tag}-door-guide`);
    return pass(`guide lit from ${d0.toFixed(0)} m · gate: "${await testIdText("ground-door-gate")}" · arrow: ${JSON.stringify(arrow)}`);
  });
  await step(`${tag}.D2`, `[${tag}] follow the guide home — the DINGER rings once at the 7 m line, the door FLARES`, async () => {
    const base = await doorTones();
    // Approach to just outside the ring on the walker, then cross
    // on the steered CREEP (F1's lesson): the walker's sidesteps
    // around the parked machines beside the door swung him out of
    // the segment and back in — a second, honest ring that is the
    // probe's path, not the dinger's behavior. The creep crosses
    // once, and the flare is caught from inside its own loop.
    const near = await walkTo(0, 114, 2.5, 150000);
    const p0 = (await seatProbe())?.pose;
    if (!near || !p0 || segDist(p0) <= 7.5) return fail(`the approach never staged outside the ring (pose=${JSON.stringify(p0)}, segment=${p0 ? segDist(p0).toFixed(1) : "?"})`);
    let flareShot = false;
    let ringPose = null;
    const creep = await creepToDoor(4.6, 110, async () => {
      if (flareShot) return;
      const n = await doorTones();
      if (n > base) {
        flareShot = true;
        ringPose = (await seatProbe())?.pose ?? null;
        await shot(`${tag}-door-flare`);
      }
    });
    const tones = await doorTones();
    const s = await seatProbe();
    if (!creep.ok || !s?.pose) return fail(`the creep home failed (pose=${JSON.stringify(s?.pose)})`);
    if (tones !== base + 1) return fail(`dinger rang ${tones - base} times for one crossing (want exactly 1)`);
    if (!flareShot) return fail("the ring fired but the flare frame was missed");
    return pass(`one ring at segment distance ${ringPose ? segDist(ringPose).toFixed(1) : "?"} m (the 7 m line) · flare framed · crept to ${segDist(s.pose).toFixed(1)} m from the face`);
  });
  await step(`${tag}.D3`, `[${tag}] re-arm + the step from 5.5 m — outside the OLD radius, through the NEW one`, async () => {
    const base = await doorTones();
    await walkTo(0, 108, 2, 120000); // out to ~17 m — leaving re-arms
    const outPose = (await seatProbe())?.pose;
    const outDist = outPose ? segDist(outPose) : null;
    if (outDist === null || outDist <= 9) return fail(`the walk OUT never left the ring (segment distance ${outDist?.toFixed(1)} m at pose ${JSON.stringify(outPose)}) — a walk failure, not a dinger one`);
    const afterOut = await doorTones();
    if (afterOut !== base) return fail(`the dinger rang while LEAVING (${afterOut - base} extra) — it must only ring on entry`);
    // Re-enter on the steered creep (see creepToDoor): one clean
    // crossing, counted exactly once if the re-arm is honest.
    // The walker carries him to the ring's edge first (segDist
    // ~8) so the creep only ever crosses, never commutes.
    await walkTo(0, 117, 2, 180000);
    const creep = await creepToDoor(5.6, 160);
    if (!creep.ok) return fail(`the creep never reached the ring (pose ${JSON.stringify(creep.pose)}, segment distance ${creep.pose ? segDist(creep.pose).toFixed(1) : "?"} m)`);
    await sleep(600); // let the ring land
    const tones = await doorTones();
    if (tones !== base + 1) return fail(`re-entry rang ${tones - base} times (want exactly 1 — re-arm works)`);
    const s = await seatProbe();
    const d = s?.pose ? segDist(s.pose) : null;
    if (d === null || d < 4.6 || d > 7.2) return fail(`the stand is ${d?.toFixed(1)} m from the face — not the 5–7 m proof band`);
    const stepBtn = await auditEl("ground-door-step");
    if (!stepBtn.present || !stepBtn.inViewport) return fail(`ground-door-step does not stand at ${d.toFixed(1)} m (present=${stepBtn.present})`);
    await shot(`${tag}-door-step-stand`);
    await tapTestId("ground-door-step");
    // The exit judge: the pose gone OR the ground's own chrome
    // gone (run A5, beachhead: the step DID close the ground —
    // the satellite page stood in the failure's own screen text —
    // while a stale canvas still answered the probe).
    const out = await waitFor(async () => {
      if (!(await seatProbe())?.pose) return true;
      return (await testIdPresent("ground-nav-open")) ? null : true;
    }, 25000, "ground exit");
    if (!out) {
      const t = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 180);
      return fail(`the step tap never closed the ground — still standing at ${JSON.stringify((await seatProbe())?.pose)} · screen: "${t}"`);
    }
    return pass(`stepped through from ${d.toFixed(1)} m — beyond the old 3 m radius AND its 4.5 m margin; the ground closed behind him`);
  });
}

// ---------- ground entries ----------
async function enterBeachheadGround() {
  await dismissOverlays(3);
  for (let i = 0; i < 8; i++) {
    await tapNav("nav-beachhead");
    await sleep(2500);
    if ((await testIdPresent("beachhead-page")) || (await testIdPresent("beachhead-view"))) break;
    await dismissOverlays(2);
  }
  if (!(await testIdPresent("beachhead-page")) && !(await testIdPresent("beachhead-view"))) return false;
  await dismissOverlays(3);
  const stood = await waitFor(async () => (await testIdPresent("beachhead-take-ground")) ? true : null, 20000, "take-ground door");
  if (!stood) return false;
  await tapTestId("beachhead-take-ground");
  const inG = await waitFor(async () => (await seatProbe())?.pose ? true : null, 30000, "beachhead ground pose");
  if (inG) await sleep(2500);
  return !!inG;
}

async function enterSiteGround() {
  await dismissOverlays(3);
  await tapNav("nav-circuit");
  await sleep(3500);
  await dismissOverlays(2);
  const nodes = await evaluate(page, `document.querySelectorAll('g.circuit-node').length`).catch(() => 0);
  if (!nodes) return false;
  const labels = await evaluate(page, `[...document.querySelectorAll('g.circuit-node')].map(n => n.getAttribute('aria-label') || '')`);
  // Up to 3 door-carrying nodes: a node whose entry is REFUSED (its
  // sheet renders the refused card instead of the ground) is noted
  // and the next node tried — the refusal text is captured either
  // way, so a total failure says WHY.
  let attempts = 0;
  for (const label of labels) {
    if (attempts >= 3) break;
    const pt = await evaluate(page, `(() => {
      const g = [...document.querySelectorAll('g.circuit-node')].find(n => (n.getAttribute('aria-label') || '') === ${JSON.stringify(label)});
      if (!g) return null;
      const r = g.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!pt) continue;
    await T(pt.x, pt.y);
    const door = await waitFor(async () => (await testIdPresent("site-enter-door")) ? true : null, 6000, "site door");
    if (!door) {
      await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.textContent.trim() === '✕' || /close/i.test(x.getAttribute('aria-label') || ''))); if (b) b.click(); return true; })()`).catch(() => {});
      await sleep(800);
      continue;
    }
    attempts++;
    // The enter door lives BELOW THE FOLD of the site sheet (run
    // A3's frame proves it): bring it into the glass before tapping,
    // then tap its audited center.
    await evaluate(page, `(() => { const e = document.querySelector('[data-testid="site-enter-door"]'); if (e) e.scrollIntoView({ block: "center" }); return !!e; })()`).catch(() => {});
    await sleep(700);
    const doorAudit = await auditEl("site-enter-door");
    if (doorAudit.present && doorAudit.inViewport) await T(doorAudit.cx, doorAudit.cy);
    else await tapTestId("site-enter-door");
    const pg = await waitFor(async () => (await testIdPresent("site-ground-page")) ? true : null, 30000, "site page");
    if (pg) {
      const inG = await waitFor(async () => (await seatProbe())?.pose ? true : null, 30000, "site ground pose");
      if (inG) { await sleep(2500); return true; }
    }
    const refused = await testIdText("site-refused-card");
    const entering = await testIdPresent("site-entering");
    console.log(`[stitch] site entry via "${label}" failed: refused=${refused ? JSON.stringify(refused.replace(/\s+/g, " ").slice(0, 160)) : "no"} entering=${entering}`);
    await shot(`site-entry-fail-${attempts}`);
    // Back out to the Circuit for the next node.
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
    await sleep(4000);
    await dismissOverlays(3);
    await tapNav("nav-circuit");
    await sleep(3000);
    await dismissOverlays(2);
  }
  return false;
}

// ---------- boot ----------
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
  console.log("[stitch] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
console.log("[stitch] seeding the returning veteran…");
execFileSync("bun", ["flow-check/vehicles-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
console.log("[stitch] seeding the neighbour three sections east…");
const stitchSeedOut = execFileSync("bun", ["flow-check/planet-stitch-seed.mjs"], { cwd: SITE_DIR, stdio: "pipe", env: { ...process.env, WORLD_ID: "draconians-world" } }).toString();
const stitchSeed = JSON.parse(stitchSeedOut.trim());
HOME_SEC = stitchSeed.homeSection; PAL_SEC = stitchSeed.neighbourSection;
console.log(`[stitch] home section ${HOME_SEC.col},${HOME_SEC.row} · neighbour ${PAL_SEC.col},${PAL_SEC.row} · census: ${JSON.stringify(stitchSeed.readback)}`);
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[stitch] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.150" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[stitch] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
// The tone spy (dings-check's pattern): record every oscillator
// start from birth, so the door dinger is proven from the sound
// layer's own output.
await page.send("Page.enable").catch(() => {});
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    window.__tones = [];
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || AC.__vehSpy) return;
    AC.__vehSpy = true;
    const orig = AC.prototype.createOscillator;
    AC.prototype.createOscillator = function () {
      const osc = orig.call(this);
      const origStart = osc.start.bind(osc);
      osc.start = (when) => { try { window.__tones.push({ freq: osc.frequency.value, type: osc.type, at: Date.now() }); } catch {} return origStart(when); };
      return osc;
    };
  })();`,
});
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

// ---------- the stitch helpers ----------
// Set the active mark by the Navigation window's TYPED COORDS
// door — in the panel's planet dialect the numbers ARE planet
// metres east/north of the home section's centre, typed raw.
async function markPlanetCoords(x, z) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await testIdPresent("ground-nav-window")) break;
    await openNavWindow();
  }
  if (!(await testIdPresent("ground-nav-window"))) {
    const a = await auditEl("ground-nav-open");
    console.log(`[stitch] mark-coords: nav window never stood — nav-open audit: present=${a.present} inViewport=${a.inViewport} topIsSelf=${a.topIsSelf} coverer=${a.coverer ?? "?"}`);
    await shot("mark-nowindow");
    return null;
  }
  if (await testIdPresent("ground-nav-clear")) { await tapTestId("ground-nav-clear"); await sleep(700); }
  const typeInto = async (tid, val) => {
    await tapTestId(tid);
    await sleep(250);
    await page.send("Input.insertText", { text: String(val) }).catch(() => {});
    await sleep(250);
  };
  await typeInto("ground-nav-coord-east", Math.round(x));
  await typeInto("ground-nav-coord-north", Math.round(z));
  await tapTestId("ground-nav-mark-coords");
  await sleep(1200);
  const course = await testIdText("ground-nav-course");
  await closeNavWindowVerified();
  await sleep(400);
  const wp = await readActiveWaypoint();
  if (!wp) { console.log("[stitch] mark-coords: the book never showed the mark after Set"); await shot("mark-nobook"); }
  return wp ? { ...wp, course } : null;
}

async function boardShip() {
  const s = await seatProbe();
  if (!s?.ship) return false;
  const okWalk = await walkTo(s.ship.x, s.ship.z, 5.2, 120000);
  if (!okWalk) return false;
  await tapTestId("ground-vehicle-board");
  return !!(await waitFor(async () => (await seatProbe())?.mode === "ship" ? true : null, 15000, "ship seat"));
}

async function stepOutShip() {
  await closeNavWindowVerified().catch(() => {});
  if (!(await testIdPresent("veh-stepout-ship"))) {
    await tapTestId("veh-machines-open").catch(() => {});
    await waitFor(async () => (await testIdPresent("veh-stepout-ship")) ? true : null, 12000, "step-out").catch(() => null);
  }
  let stepped = false;
  for (let i = 0; i < 3 && !stepped; i++) {
    const a = await auditEl("veh-stepout-ship");
    if (a.present && a.inViewport && a.topIsSelf) { await T(a.cx, a.cy); stepped = true; break; }
    if (a.present && a.inViewport) { await tapTestId("veh-stepout-ship"); stepped = true; break; }
    await sleep(1000);
  }
  if (!stepped) {
    const btn = await findBtn("Step out", true).catch(() => null);
    if (btn) { await T(btn.x, btn.y); stepped = true; }
  }
  if (!stepped) return false;
  return !!(await waitFor(async () => (await seatProbe())?.mode === "foot" ? true : null, 15000, "foot"));
}

// One autopilot flight, tracked: pose + planet section every
// ~1.5 s until she parks herself. The track is the evidence —
// path length, the biggest single-sample jump (a seam/teleport
// would show here), and the section sequence crossed.
async function flyTracked(budgetMs = 420000) {
  await tapTestId("veh-autopilot");
  await sleep(1500);
  const note0 = await jumpNote();
  if (!/Autopilot/i.test(note0 ?? "")) return { ok: false, why: `autopilot never engaged — note: "${note0}"`, track: [], secs: [], path: 0, maxJump: 0 };
  const track = [];
  const t0 = Date.now();
  let landed = false;
  while (Date.now() - t0 < budgetMs) {
    const sp = await seatProbe();
    const pl = await planetProbe();
    if (!sp?.ship) return { ok: false, why: "ship vanished from the probe mid-flight", track, secs: [], path: 0, maxJump: 0 };
    track.push({ x: sp.ship.x, z: sp.ship.z, alt: sp.ship.altitudeM, mode: sp.ship.mode, sec: pl?.section ? `${pl.section.col},${pl.section.row}` : null, t: Date.now() - t0 });
    if (sp.mode === "ship" && sp.ship.mode === "parked" && track.length > 6) { landed = true; break; }
    await sleep(1500);
  }
  let path = 0, maxJump = 0;
  for (let i = 1; i < track.length; i++) {
    const seg = Math.hypot(track[i].x - track[i - 1].x, track[i].z - track[i - 1].z);
    path += seg;
    maxJump = Math.max(maxJump, seg);
  }
  const secs = [];
  for (const p of track) if (p.sec && secs[secs.length - 1] !== p.sec) secs.push(p.sec);
  return { ok: landed, track, path, maxJump, secs, end: track[track.length - 1] };
}

const LEGS = process.env.STITCH_LEGS || "P,Q";
const SEC_EAST_M = 1609.34;
const PAL_X = 3 * SEC_EAST_M; // the neighbour's centre, planet coords
// The teleport bound, re-paced to the SPEED LAW (Nov 20 2026: ship
// base 134.112 m/s). Samples land every ~1.5–1.7 s, so one honest
// sample step at the law's pace is up to ~134 × 2 s ≈ 270 m; the
// old 130 m bound was paced at the retired 42 m/s base and called
// a legal 136 m step (1.69 s × 80.8 m/s dilated) a teleport. A
// real seam/teleport jumps a section (1,609 m) or breaks the
// section sequence — both still fail loudly at 300 m.
const JUMP_LIMIT_M = 300;

// ---------- pass P — 390×844, the defining journey ----------
if (LEGS.includes("P")) {
  await emulate(page, { width: 390, height: 844, dpr: 2.625, mobile: true });
  await step("P.1", "[390] login as the returning veteran", async () => (await loginAs("retvet")) ? pass("in shell") : fail("login failed"));
  await step("P.2", "[390] enter the home ground", async () => (await enterHomeGround()) ? pass("on the ground") : fail("ground entry failed"));
  await step("P.3", "[390] HOME reads home: his section, his name on it, the neighbour not yet streamed", async () => {
    // The census read is fire-and-forget by design (a failed fetch
    // must leave the pre-stitch game standing) — poll for it.
    const pl = await waitFor(async () => await planetProbe(), 30000, "planet probe");
    if (!pl) return fail("planet() probe missing — the stitch never engaged");
    if (pl.anchor?.col !== HOME_SEC.col || pl.anchor?.row !== HOME_SEC.row) return fail(`anchor ${JSON.stringify(pl.anchor)} != home ${JSON.stringify(HOME_SEC)}`);
    if (pl.section?.col !== HOME_SEC.col || pl.section?.row !== HOME_SEC.row) return fail(`section ${JSON.stringify(pl.section)} != home`);
    if (pl.holder !== "Retvet Prime") return fail(`holder ${JSON.stringify(pl.holder)}`);
    if ((pl.streamed ?? []).includes("stitchpal")) return fail("the neighbour streams while he stands at home — the ring is too wide");
    return pass(`section ${pl.section.col},${pl.section.row} · holder Retvet Prime · streamed: ${(pl.streamed ?? []).join(",") || "none"} · stitch boxes ${pl.stitchBoxes}`);
  });
  let wpPal = null;
  await step("P.4", "[390] set the PLANET mark by typed coords at the neighbour's centre (+4828, 0)", async () => {
    await dismissOverlays(2);
    await closeAllWindows();
    await ensureNavFull();
    wpPal = await markPlanetCoords(PAL_X, 0);
    if (!wpPal) return fail("no waypoint landed in the book");
    if (Math.abs(wpPal.x - PAL_X) > 2 || Math.abs(wpPal.z) > 2) return fail(`the book holds (${wpPal.x}, ${wpPal.z}) — the planet mark was clamped or misread`);
    return pass(`mark "${wpPal.name}" at (${wpPal.x}, ${wpPal.z}) · course line: ${JSON.stringify(wpPal.course)}`);
  });
  await step("P.5", "[390] THE FLIGHT: one seat, one page, home → +1 → +2 → the neighbour's section", async () => {
    if (!wpPal) return fail("no planet mark");
    if (!(await boardShip())) return fail("boarding the ship at her stand failed");
    const url0 = await evaluate(page, "location.href");
    const f = await flyTracked(1500000);
    await writeFile(`${OUT}/p-flight-track.json`, JSON.stringify(f.track, null, 1)).catch(() => {});
    if (!f.ok) return fail(`she never landed (${f.why ?? "budget out"}) — path=${f.path?.toFixed(0)} m · sections=${(f.secs ?? []).join(" → ")}`);
    const url1 = await evaluate(page, "location.href");
    if (url1 !== url0) return fail(`the PAGE changed mid-flight (${url0} → ${url1})`);
    if (f.maxJump > JUMP_LIMIT_M) return fail(`the flight TELEPORTED: biggest sample jump ${f.maxJump.toFixed(0)} m (path ${f.path.toFixed(0)} m)`);
    const want = [`${HOME_SEC.col},${HOME_SEC.row}`, `${HOME_SEC.col + 1},${HOME_SEC.row}`, `${HOME_SEC.col + 2},${HOME_SEC.row}`, `${PAL_SEC.col},${PAL_SEC.row}`];
    if (JSON.stringify(f.secs) !== JSON.stringify(want)) return fail(`section sequence ${f.secs.join(" → ")} != ${want.join(" → ")}`);
    const dEnd = Math.hypot(wpPal.x - f.end.x, wpPal.z - f.end.z);
    if (dEnd > 32) return fail(`she landed ${dEnd.toFixed(0)} m from the mark (path ${f.path.toFixed(0)} m)`);
    return pass(`ONE seat, no page change: path ${f.path.toFixed(0)} m · biggest jump ${f.maxJump.toFixed(1)} m · sections ${f.secs.join(" → ")} · landed ${dEnd.toFixed(1)} m from the mark · ${f.track.length} samples`);
  });
  await shot("P-arrival");
  await step("P.6", "[390] ARRIVAL: the neighbour's ground stands — his name holds the section", async () => {
    const pl = await waitFor(async () => {
      const p = await planetProbe();
      return p && (p.streamed ?? []).includes("stitchpal") ? p : null;
    }, 30000, "neighbour streamed");
    if (!pl) return fail("the neighbour never streamed in after arrival");
    if (pl.section?.col !== PAL_SEC.col || pl.section?.row !== PAL_SEC.row) return fail(`section ${JSON.stringify(pl.section)} != neighbour ${JSON.stringify(PAL_SEC)}`);
    if (pl.holder !== "Stitchpal Prime") return fail(`holder ${JSON.stringify(pl.holder)}`);
    if (!(pl.streamed ?? []).includes("stitchpal")) return fail(`streamed: ${(pl.streamed ?? []).join(",")}`);
    if (!(pl.stitchBoxes >= 15)) return fail(`only ${pl.stitchBoxes} stitch boxes stand`);
    return pass(`section ${pl.section.col},${pl.section.row} · holder Stitchpal Prime · streamed ${pl.streamed.join(",")} · ${pl.stitchBoxes} stitch boxes standing`);
  });
  await step("P.7", "[390] step out on the neighbour's ground", async () => (await stepOutShip()) ? pass("on foot at the neighbour's") : fail("step-out failed"));
  await shot("P-onfoot");
  await step("P.8", "[390] on foot, the ground under him is still the neighbour's section", async () => {
    const pl = await planetProbe();
    return pl?.section?.col === PAL_SEC.col && pl?.holder === "Stitchpal Prime"
      ? pass(`section ${pl.section.col},${pl.section.row} · holder Stitchpal Prime`)
      : fail(JSON.stringify(pl));
  });
  await step("P.9", "[390] PERSISTENCE: leave her there, reload the world — she is still there", async () => {
    const before = (await seatProbe())?.ship;
    if (!before) return fail("no ship in the probe");
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
    await sleep(4000);
    await dismissOverlays(8);
    if (!(await enterHomeGround())) return fail("re-entry failed");
    const after = (await seatProbe())?.ship;
    const pl = await waitFor(async () => await planetProbe(), 30000, "planet probe after reload");
    if (!after) return fail("the ship is GONE after reload");
    if (!pl) return fail("the stitch read never re-engaged after reload");
    const drift = Math.hypot(after.x - before.x, after.z - before.z);
    if (drift > 5) return fail(`the ship MOVED while he was away: (${before.x.toFixed(0)},${before.z.toFixed(0)}) → (${after.x.toFixed(0)},${after.z.toFixed(0)})`);
    if (Math.abs(after.x - PAL_X) > 80) return fail(`she stands at x=${after.x.toFixed(0)}, not at the neighbour's (${PAL_X.toFixed(0)})`);
    if (pl?.section?.col !== PAL_SEC.col) return fail(`he re-enters standing in section ${JSON.stringify(pl?.section)}, not the neighbour's — presence did not hold`);
    return pass(`ship unmoved at (${after.x.toFixed(0)}, ${after.z.toFixed(0)}) · he re-enters standing in the neighbour's section`);
  });
  await step("P.10", "[390] fly home by the same door — mark (0,0), one seat back across the line", async () => {
    await dismissOverlays(2);
    await closeAllWindows();
    await ensureNavFull();
    const wpHome = await markPlanetCoords(0, 0);
    if (!wpHome) return fail("no home mark");
    if (!(await boardShip())) return fail("boarding failed");
    const f = await flyTracked(1500000);
    await writeFile(`${OUT}/p-flight-home.json`, JSON.stringify(f.track, null, 1)).catch(() => {});
    if (!f.ok) return fail(`she never landed coming home (${f.why ?? "budget out"})`);
    if (f.maxJump > JUMP_LIMIT_M) return fail(`teleport coming home: ${f.maxJump.toFixed(0)} m jump`);
    const pl = await planetProbe();
    if (pl?.section?.col !== HOME_SEC.col || pl?.section?.row !== HOME_SEC.row) return fail(`ended in section ${JSON.stringify(pl?.section)}`);
    const dEnd = Math.hypot(0 - f.end.x, 0 - f.end.z);
    return pass(`home again: path ${f.path.toFixed(0)} m · sections ${f.secs.join(" → ")} · landed ${dEnd.toFixed(1)} m from the home mark`);
  });
  await step("P.11", "[390] step out at home", async () => (await stepOutShip()) ? pass("on foot at home") : fail("step-out failed"));
  await doorLeg("P-door", "home");
}

// ---------- pass D — DIAGNOSTIC: rig frame rate + ship pace ----------
// The run-2 flight cruised at ~4.2 m/s real-time against a 42 m/s
// model — sim-time dilation under the software renderer is the
// suspect (the loop's dt clamp), but it gets MEASURED here, not
// assumed: rAF fps on the ground, then ship.speed (the model's own
// number) against wall-clock pace in one short eastbound hop.
if (LEGS.includes("D")) {
  await emulate(page, { width: 390, height: 844, dpr: 2.625, mobile: true });
  await step("D.1", "[diag] login + home ground", async () => {
    if (!(await loginAs("retvet"))) return fail("login failed");
    return (await enterHomeGround()) ? pass("on the ground") : fail("ground entry failed");
  });
  await step("D.2", "[diag] frame rate on the home ground (rAF, 6 s)", async () => {
    const fps = await evaluate(page, `new Promise((res) => { let n = 0; const t0 = performance.now(); const tick = () => { n++; if (performance.now() - t0 < 6000) requestAnimationFrame(tick); else res(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(tick); })`);
    return pass(`rAF fps = ${Number(fps).toFixed(1)}`);
  });
  await step("D.3", "[diag] hop east: model speed vs wall pace over 45 s of cruise", async () => {
    await dismissOverlays(2);
    await closeAllWindows();
    await ensureNavFull();
    const wp = await markPlanetCoords(SEC_EAST_M, 0);
    if (!wp) return fail("no mark");
    if (!(await boardShip())) return fail("boarding failed");
    await tapTestId("veh-autopilot");
    await sleep(1500);
    const rows = [];
    const t0 = Date.now();
    let last = null;
    while (Date.now() - t0 < 45000) {
      const sp = await seatProbe();
      if (!sp?.ship) return fail("ship vanished");
      rows.push({ t: Date.now() - t0, x: sp.ship.x, speed: sp.ship.speed, alt: sp.ship.altitudeM, mode: sp.ship.mode });
      last = sp.ship;
      await sleep(2000);
    }
    const first = rows[0], end = rows[rows.length - 1];
    const wallPace = (end.x - first.x) / ((end.t - first.t) / 1000);
    console.log(`[stitch] diag rows: ${JSON.stringify(rows.slice(-4))}`);
    return pass(`model speed reads ${end.speed?.toFixed(1)} m/s · wall pace ${wallPace.toFixed(1)} m/s · alt ${end.alt?.toFixed(0)} · mode ${end.mode} · x ${first.x.toFixed(0)} → ${end.x.toFixed(0)}`);
  });
}

// ---------- pass Q — 720×1640 at dials 0.3: one boundary, there and back ----------
if (LEGS.includes("Q")) {
  await step("Q.0", "[720 dials 0.3] set the small dials, re-enter", async () => {
    await emulate(page, { width: 720, height: 1640, dpr: 2, mobile: true });
    // Self-sufficient when run alone (in the full run he arrives
    // here already signed in from pass P).
    if (!(await seatProbe())?.pose) await loginAs("retvet").catch(() => {});
    await backToShell().catch(() => {});
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
    await sleep(3000);
    await evaluate(page, `(() => { try { localStorage.setItem('dse.device.v1', JSON.stringify({ hudScale: 0.3, hudText: 0.3 })); return true; } catch { return false; } })()`);
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
    await sleep(4000);
    await dismissOverlays(8);
    return (await enterHomeGround()) ? pass("on the ground at his dials") : fail("re-entry failed");
  });
  await step("Q.1", "[720 dials 0.3] cross ONE boundary east and come back, one seat each way", async () => {
    await dismissOverlays(2);
    await closeAllWindows();
    await ensureNavFull();
    const wp1 = await markPlanetCoords(SEC_EAST_M, 0);
    if (!wp1) return fail("no +1 mark");
    if (!(await boardShip())) return fail("boarding failed");
    const f1 = await flyTracked(900000);
    if (!f1.ok) return fail(`never landed at +1 (${f1.why ?? "budget out"})`);
    let pl = await planetProbe();
    if (pl?.section?.col !== HOME_SEC.col + 1) return fail(`section after the +1 flight: ${JSON.stringify(pl?.section)}`);
    if (!(await stepOutShip())) return fail("step-out at +1 failed");
    await dismissOverlays(2);
    await closeAllWindows();
    await ensureNavFull();
    const wp0 = await markPlanetCoords(0, 0);
    if (!wp0) return fail("no home mark");
    if (!(await boardShip())) return fail("re-boarding failed");
    const f2 = await flyTracked(900000);
    if (!f2.ok) return fail(`never landed coming back (${f2.why ?? "budget out"})`);
    pl = await planetProbe();
    return pl?.section?.col === HOME_SEC.col
      ? pass(`+1 and back at dials 0.3 · sections ${f1.secs.join(" → ")} then ${f2.secs.join(" → ")}`)
      : fail(`ended in ${JSON.stringify(pl?.section)}`);
  });
  await step("Q.2", "[720 dials 0.3] step out at home", async () => (await stepOutShip()) ? pass("on foot") : fail("step-out failed"));
}
console.log("\n[stitch] ===== SUMMARY =====");
for (const r of results) console.log(`${r.status.padEnd(7)} ${r.id.padEnd(7)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`[stitch] JS exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 5).join(" | ") : ""}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(results.some((r) => r.status === "FAIL") ? 1 : 0);
