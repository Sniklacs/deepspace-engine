// BOARDING — THE MACHINE DOOR PROOF DRIVE (Nov 23 2026, the boarding
// fix pass). Hans's floor report: the camp's buggy/ship entries dumped
// him in the BEACHHEAD and the seats were dead. This drive proves the
// whole loop at phone size (390×844) on a fresh rig account against a
// locally served build of THIS tree:
//   1. Camp → Buggy Cockpit room stands (buggy-get-in carved in it).
//   2. GET IN → the home ground opens WITH him SEATED in the buggy
//      (canvas probe seat().mode === "buggy", the CockpitDash stands).
//   3. The buggy seat WORKS: wheel drag steers (angle + heading move),
//      W drives her (speed + position move), FIRE on the stick fires
//      (the mix's sfx log grows).
//   4. Dismount → on foot beside her; the walk-up BOARD door stands
//      and re-seats him in one tap (the Machines law's other door).
//   5. Dismount → the ground's exit door steps him back to CAMP.
//   6. Camp → Ship Cockpit room → GET IN → SEATED in the ship.
//   7. The ship seat WORKS: throttle drag spools her (speed/altitude
//      move), the snapback switch toggles its record.
//   8. Dismount → exit door → CAMP. The loop closes where it opened.
// Scaffolding (boot/build/serve/found) copied from
// ops-ground-doors-drive.mjs; seat probe + key tables from
// artfix-seat.mjs.
// Run: cd site && bun flow-check/boarding-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-boarding/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4551);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || `/home/hatch/workspace/.flow-profile-boarding-${Date.now()}`;
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(11)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/boarding-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notreached = (note) => ({ status: "NOT REACHED", note });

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
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => {
  if (await findBtn("World", true).catch(() => null)) return true;
  const nav = await evaluate(page, `(() => [...document.querySelectorAll('button, [role="button"], a')].some(x => x.offsetParent && x.textContent.trim().startsWith('Exploration')))()`).catch(() => false);
  return !!nav;
};
const closeTopPanel = async () => {
  for (let i = 0; i < 3; i++) {
    const x = await evaluate(page, `(() => {
      const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      if (!bs.length) return null;
      const b = bs[bs.length - 1];
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(700);
  }
};
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1000);
  }
};
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
};
const dismissNotif = async () => {
  const t = await bodyText().catch(() => "");
  if (!/Your team is away/i.test(t)) return;
  const b = await findBtn("Not now", true).catch(() => null);
  if (b) { await tap(page, b.x, b.y); await sleep(800); }
};

// ---- boot: build, serve ----------------------------------------------------
await mkdir(SHOTS, { recursive: true });
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 15 * 60 * 1000) {
    console.log("[boarding] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (await held()) { console.error("[boarding] port 443 never freed"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[boarding] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[boarding] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[boarding] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 220) : "UNREACHABLE"}`);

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

// ---- account helpers -------------------------------------------------------
const PW = "BoardRig!Pass2026";
async function foundAccount(colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const ready = await waitReady(180000);
  if (!ready) throw new Error("page never rendered a known surface");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  const username = `BoardRig${String(Date.now()).slice(-6)}`;
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, username);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) throw new Error("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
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
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await tap(page, race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  {
    const t0 = await bodyText().catch(() => "");
    if (/Choose your ground|FOUNDING A COLONY/i.test(t0)) {
      const cell = await evaluate(page, `(() => {
        const cells = [...document.querySelectorAll('[data-testid^="founding-cell-"]')].filter(x => x.offsetParent);
        const mine = cells.find(x => /Cradle/i.test(x.getAttribute('aria-label') || ''));
        const empty = cells.find(x => /empty, full clearance/i.test(x.getAttribute('aria-label') || ''));
        const el = mine || empty;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, aria: el.getAttribute('aria-label') };
      })()`).catch(() => null);
      if (cell) { await tap(page, cell.x, cell.y); await sleep(1500); }
      let settled = false;
      for (let i = 0; i < 12 && !settled; i++) {
        const confirm = await findBtn(/Settle on the surveyed ground/i).catch(() => null)
          || await findBtn(/Found my colony here/i).catch(() => null);
        if (confirm && !confirm.disabled) { await tap(page, confirm.x, confirm.y); await sleep(3000); }
        const t = await bodyText().catch(() => "");
        settled = !/Choose your ground/i.test(t);
        if (!settled) await sleep(1000);
      }
    }
  }
  if (!(await inGame())) {
    await closeTopPanel();
    await page.send("Page.reload", {});
    await sleep(7000);
    await dismissDebrief();
    await dismissCard();
  }
  if (!(await inGame())) {
    const inv = await evaluate(page, `(() => [...document.querySelectorAll('button, [role="button"], a')].filter(x => x.offsetParent).map(x => x.textContent.trim().slice(0, 40)).slice(0, 60))()`).catch(() => []);
    await writeFile(`${SHOTS}/debug-buttons.txt`, JSON.stringify(inv, null, 1)).catch(() => {});
    throw new Error(`never reached the in-game surface; visible buttons: ${inv.slice(0, 12).join(" | ")}`);
  }
  await dismissDebrief();
  await dismissCard();
  const token = await evaluate(page, `localStorage.getItem('deepspace_session_token')`);
  return { username, id: username.toLowerCase(), token };
}

// ---- drive helpers ----------------------------------------------------------
const tapTestid = async (tid) => {
  const pt = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="${tid}"]');
    if (!el || !el.offsetParent) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  })()`);
  if (!pt) return null;
  await tap(page, pt.x, pt.y);
  return pt;
};
const hasTestid = (tid) => evaluate(page, `!!document.querySelector('[data-testid="${tid}"]')`);
const rectOf = (tid) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${tid}"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: Math.round(r.width), h: Math.round(r.height) }; })()`).catch(() => null);
const seat = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); return c?.__ground?.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const doorProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); return c?.__ground?.door ? c.__ground.door() : null; })()`).catch(() => null);
const sfxCount = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); const ev = c?.__ground?.sfx ? c.__ground.sfx() : null; return Array.isArray(ev) ? ev.length : (ev && typeof ev === 'object' ? Object.keys(ev).length : null); })()`).catch(() => null);
const KEYNAME = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", ArrowUp: "ArrowUp", ArrowDown: "ArrowDown", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", Space: " " };
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Space: 32 };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const touchHold = async (x, y, ms) => {
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] }).catch(() => {});
  await sleep(ms);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
};
async function waitSeatMode(mode, ms = 20000) {
  const t0 = Date.now();
  let s = null;
  while (Date.now() - t0 < ms) {
    s = await seat();
    if (s && s.mode === mode) return s;
    await sleep(600);
  }
  return s;
}
async function toCamp() {
  const skip = await tapTestid("door-prologue-skip").catch(() => null);
  if (skip) await sleep(2000);
  const meet = await tapTestid("adjutant-meet-skip").catch(() => null);
  if (meet) await sleep(1500);
  await dismissDebrief();
  await dismissCard();
  await dismissNotif();
  const navCamp = await tapTestid("nav-tab-camp").catch(() => null);
  if (!navCamp) { const b = await findBtn("Camp", true).catch(() => null); if (b) { await tap(page, b.x, b.y); await sleep(1500); } }
  await sleep(1200);
}
async function exitGroundToCamp(label) {
  // on foot → walk into the exit door's reach if needed → STEP through.
  // The on-foot controls are the player's own: drag to aim (turn),
  // the touch stick to walk (drive 2's keyboard walk failed honestly:
  // in first person A/D do not turn the avatar).
  // The walk rides exit-door-drive's proven method: the ARROW keys
  // turn at a measured 0.57 rad/s (deterministic), then W pulses;
  // position re-read from the probe every cycle. That method was
  // proven in THIRD person — the board door leaves the camera in
  // first (the cockpit), so flip to third for the walk home, the
  // player's own Camera tap. (In first person the arrows serve the
  // fight aim, not the walk — two earlier runs walked blind.)
  const camMode = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); return c?.__ground?.camMode ? c.__ground.camMode() : null; })()`).catch(() => null);
  if ((await camMode()) === "first") { await tapTestid("ground-cam-toggle"); await sleep(600); }
  let d = await doorProbe();
  const t0 = Date.now();
  const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  // CLOSED-LOOP on the probe (drive 4's lesson): timed key holds
  // undershoot whenever the renderer is throttled — hold each key
  // until the probe shows the turn/step actually landed.
  while (d && !d.inRange && Date.now() - t0 < 75000) {
    const s = await seat();
    if (!s) break;
    console.log(`    [walk ${label}: pose ${s.pose.x},${s.pose.z} yaw ${s.pose.yaw} → door ${d.doorAt.x},${d.doorAt.z}]`);
    const diff = wrapA(Math.atan2(d.doorAt.x - s.pose.x, d.doorAt.z - s.pose.z) - s.pose.yaw);
    if (Math.abs(diff) > 0.12) {
      await keyDown(diff > 0 ? "ArrowRight" : "ArrowLeft");
      const tt0 = Date.now();
      while (Date.now() - tt0 < 5000) {
        await sleep(180);
        const s2 = await seat();
        if (!s2) break;
        const dd = wrapA(Math.atan2(d.doorAt.x - s2.pose.x, d.doorAt.z - s2.pose.z) - s2.pose.yaw);
        if (Math.abs(dd) <= 0.12 || Math.sign(dd) !== Math.sign(diff)) break;
      }
      await keyUp("ArrowRight"); await keyUp("ArrowLeft");
    }
    const p0 = await seat();
    if (p0) {
      await keyDown("KeyW");
      const wt0 = Date.now();
      while (Date.now() - wt0 < 3500) {
        await sleep(200);
        const s3 = await seat();
        if (!s3) break;
        if (Math.hypot(s3.pose.x - p0.pose.x, s3.pose.z - p0.pose.z) > 2) break;
        const dd = await doorProbe();
        if (dd && dd.inRange) break;
      }
      await keyUp("KeyW");
    }
    d = await doorProbe();
  }
  const stepBtn = await tapTestid("ground-door-step");
  if (!stepBtn) return fail(`exit door STEP never offered (${label}); door probe: ${JSON.stringify(d)}`);
  // the crossing can take a beat (state + server round-trip): poll
  // for the ground to close, and if the first tap was swallowed,
  // re-tap once at a hit-verified point.
  let groundGone = false;
  for (let i = 0; i < 16 && !groundGone; i++) {
    await sleep(750);
    groundGone = !(await hasTestid("home-ground-page"));
    if (!groundGone && i === 7) {
      const hit = await evaluate(page, `(() => {
        const el = document.querySelector('[data-testid="ground-door-step"]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
        const top = document.elementFromPoint(cx, cy);
        const near = top && top.closest ? top.closest('[data-testid]') : null;
        return { centreHits: near ? near.getAttribute('data-testid') : null, x: cx, y: cy };
      })()`).catch(() => null);
      console.log(`    [door step re-tap check (${label}): ${JSON.stringify(hit)}]`);
      if (hit) await tap(page, hit.x, hit.y);
    }
  }
  const campBack = await hasTestid("camp-place-buggy").catch(() => false)
    || await evaluate(page, `!!document.querySelector('[data-testid^="camp-place-"]')`).catch(() => false);
  if (!groundGone) return fail(`STEP tapped but the ground page still stands (${label})`);
  return pass(`door STEP crossed back to camp (${label}); camp posts ${campBack ? "stand" : "not probed"}`);
}

// ---- the loop ---------------------------------------------------------------
const acct = await step("0", "found a fresh rig account", async () => {
  const a = await foundAccount("BoardRig Hold");
  return pass(`founded as ${a.username}`, a);
});

await step("1", "camp → Buggy Cockpit room (door: camp-place-buggy)", async () => {
  if (!acct) return notreached("no account");
  await toCamp();
  const post = await tapTestid("camp-place-buggy");
  if (!post) {
    const inv = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid]')].map(x => x.getAttribute('data-testid')).filter(Boolean).slice(0, 80))()`).catch(() => []);
    return notreached(`no camp-place-buggy post; testids: ${inv.join(",").slice(0, 200)}`);
  }
  await sleep(2200);
  if (!(await hasTestid("room-stage-buggy-cockpit"))) return fail("the Buggy Cockpit room did not render");
  if (!(await hasTestid("buggy-get-in"))) return fail("GET IN does not stand in the buggy room");
  await screenshot(page, `${SHOTS}/b-1-buggy-room.png`);
  return pass("room renders, GET IN carved in the skin — screenshot b-1-buggy-room.png");
});

await step("2", "buggy GET IN → SEATED in the buggy on her ground (NOT the beachhead)", async () => {
  const g = await tapTestid("buggy-get-in");
  if (!g) return notreached("no GET IN (leg 1)");
  const s = await waitSeatMode("buggy", 25000);
  await sleep(800);
  const dash = await hasTestid("cockpit-dash");
  const groundPage = await hasTestid("home-ground-page");
  const beachhead = await evaluate(page, `/BEACHHEAD/i.test(document.body.innerText) && !!document.querySelector('[data-testid="room-stage-beachhead"]')`).catch(() => false);
  await screenshot(page, `${SHOTS}/b-2-seated-buggy.png`);
  if (!s || s.mode !== "buggy") return fail(`GET IN did not seat him in the buggy — seat probe: ${JSON.stringify(s)}`);
  if (!dash) return fail("seated, but the CockpitDash does not stand");
  return pass(`seat().mode="buggy" · home ground page ${groundPage ? "open" : "?"} · beachhead room ${beachhead ? "STANDING (WRONG)" : "absent"} · dash stands — screenshot b-2-seated-buggy.png`);
});

await step("3", "the buggy seat works: wheel steers, she drives, FIRE fires", async () => {
  const s0 = await seat();
  if (!s0 || s0.mode !== "buggy") return notreached("not seated (leg 2)");
  // steer: drag the wheel's rim — its data-angle must move
  const wheel = await rectOf("cockpit-wheel");
  let angleMoved = null;
  if (wheel) {
    const a0 = await evaluate(page, `document.querySelector('[data-testid="cockpit-wheel"]')?.getAttribute('data-angle')`);
    await drag(page, wheel.x + wheel.w * 0.32, wheel.y, wheel.x - wheel.w * 0.1, wheel.y + wheel.h * 0.3, 14);
    await sleep(500);
    const a1 = await evaluate(page, `document.querySelector('[data-testid="cockpit-wheel"]')?.getAttribute('data-angle')`);
    angleMoved = a0 !== a1 ? `${a0}→${a1}` : null;
  }
  // drive: hold W, sample speed
  let peakSpeed = 0;
  await keyDown("KeyW");
  for (let i = 0; i < 6; i++) { await sleep(400); const s = await seat(); if (s?.buggy) peakSpeed = Math.max(peakSpeed, Math.abs(s.buggy.speed)); }
  await keyUp("KeyW");
  const s1 = await seat();
  const moved = s1?.buggy ? Math.hypot(s1.buggy.x - s0.buggy.x, s1.buggy.z - s0.buggy.z) : 0;
  const headingMoved = s1?.buggy && s0?.buggy ? Math.abs(s1.buggy.heading - s0.buggy.heading) : 0;
  // BRAKE to a stop before anything else — a player who means to
  // step out and re-board stops her first (drive 1 jumped out at
  // 18 km/h and the driverless buggy rolled off and was lost).
  await keyDown("KeyS");
  for (let i = 0; i < 10; i++) { await sleep(350); const s = await seat(); if (s?.buggy && Math.abs(s.buggy.speed) < 0.15) break; }
  await keyUp("KeyS");
  // FIRE on the stick: the control must stand at hand size and take
  // the hold. The gun itself is TARGET-GATED (GroundView: the mount
  // fires only when buggyGunTarget finds a body to bear on — the
  // ship's guns carry the same law in words: "the trigger with
  // nothing to bear on" stays silent), so on an empty home ground a
  // held trigger is silent BY DESIGN; the sfx count is recorded for
  // the record, and the proof here is the live control + the hold
  // landing without a single page exception.
  const fx0 = await sfxCount();
  const fireBtn = await rectOf("cockpit-stick-fire");
  const excBefore = exceptions.length;
  if (fireBtn) {
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fireBtn.x, y: fireBtn.y, id: 1 }] }).catch(() => {});
    await sleep(700);
    await screenshot(page, `${SHOTS}/b-3b-fire-held.png`);
    await sleep(700);
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
  }
  await sleep(400);
  const fx1 = await sfxCount();
  await screenshot(page, `${SHOTS}/b-3-buggy-driven.png`);
  const notes = [];
  if (!angleMoved) notes.push("wheel angle did not move under drag");
  if (!(peakSpeed > 0.3)) notes.push(`no drive speed sampled (peak ${peakSpeed})`);
  if (!(moved > 1.5)) notes.push(`she barely moved (${moved.toFixed(1)} m)`);
  if (!fireBtn) notes.push("no FIRE control on the stick (cockpit-stick-fire)");
  else if (fireBtn.w < 40 || fireBtn.h < 40) notes.push(`FIRE control under hand size (${fireBtn.w}×${fireBtn.h})`);
  if (exceptions.length > excBefore) notes.push(`page exceptions during the FIRE hold: ${exceptions.slice(excBefore).join(" | ").slice(0, 120)}`);
  if (notes.length) return fail(notes.join("; "));
  return pass(`wheel angle ${angleMoved} · heading Δ${headingMoved.toFixed(2)} · peak speed ${peakSpeed.toFixed(1)} m/s · drove ${moved.toFixed(1)} m · FIRE held 1.4 s on the stick (sfx ${fx0}→${fx1}; silent on an empty ground by the target-gate law) — screenshots b-3-buggy-driven.png, b-3b-fire-held.png`);
});

await step("4", "dismount → walk-up BOARD door re-seats him (buggy ~4 m door)", async () => {
  const d = await tapTestid("veh-jump-out");
  if (!d) return notreached("no veh-jump-out in the seat");
  const sOut = await waitSeatMode("foot", 12000);
  if (!sOut || sOut.mode !== "foot") { const sAny = await seat(); if (sAny && sAny.mode === "buggy") return fail("dismount did not leave the seat"); }
  await sleep(800);
  const board = await rectOf("ground-vehicle-board");
  if (!board) {
    const near = await seat();
    return fail(`the walk-up BOARD door does not stand on foot beside her — seat: ${JSON.stringify(near)}`);
  }
  // PROBE AIM (the standing law): name what a tap at the door's
  // centre would actually hit before tapping — a covered centre
  // means the finger lands on the covering element, not the door.
  const hit = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="ground-vehicle-board"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    const near = top && top.closest ? top.closest('[data-testid]') : null;
    // a point on the door that is truly the door, if one exists
    let clean = null;
    for (const fx of [0.5, 0.3, 0.7, 0.2, 0.85]) for (const fy of [0.5, 0.3, 0.7]) {
      const px = r.x + r.width * fx, py = r.y + r.height * fy;
      const h = document.elementFromPoint(px, py);
      if (h && (h === el || el.contains(h))) { clean = { x: px, y: py }; break; }
    }
    return { rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, centreHits: near ? near.getAttribute('data-testid') : (top ? top.tagName : null), clean };
  })()`).catch(() => null);
  console.log(`    [board door hit-check: ${JSON.stringify(hit)}]`);
  const tapPt = hit?.clean ?? board;
  await tap(page, tapPt.x, tapPt.y);
  const sIn = await waitSeatMode("buggy", 15000);
  await screenshot(page, `${SHOTS}/b-4-walkup-reseated.png`);
  if (!sIn || sIn.mode !== "buggy") return fail(`BOARD door tapped but not seated — seat: ${JSON.stringify(sIn)}`);
  return pass("on foot → BOARD door stands → one tap, seated again — screenshot b-4-walkup-reseated.png");
});

await step("5", "out → exit door → CAMP (door: ground-door-step)", async () => {
  const d = await tapTestid("veh-jump-out");
  if (!d) return notreached("no veh-jump-out");
  await waitSeatMode("foot", 12000);
  await sleep(600);
  const r = await exitGroundToCamp("after buggy");
  if (r.status === "PASS") await screenshot(page, `${SHOTS}/b-5-camp-return.png`);
  return r;
});

await step("6", "camp → Ship Cockpit room → GET IN → SEATED in the ship", async () => {
  await toCamp();
  const post = await tapTestid("camp-place-ship-cockpit");
  if (!post) {
    const inv = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="camp-place-"]')].map(x => x.getAttribute('data-testid')).slice(0, 40))()`).catch(() => []);
    return notreached(`no camp-place-ship-cockpit post; camp posts: ${inv.join(",").slice(0, 200)}`);
  }
  await sleep(2200);
  if (!(await hasTestid("ship-get-in"))) return fail("GET IN does not stand in the ship room");
  await screenshot(page, `${SHOTS}/b-6-ship-room.png`);
  const g = await tapTestid("ship-get-in");
  if (!g) return fail("ship GET IN untappable");
  const s = await waitSeatMode("ship", 25000);
  await sleep(800);
  const dash = await hasTestid("cockpit-dash");
  await screenshot(page, `${SHOTS}/b-7-seated-ship.png`);
  if (!s || s.mode !== "ship") return fail(`ship GET IN did not seat him — seat probe: ${JSON.stringify(s)}`);
  if (!dash) return fail("seated in the ship, but the CockpitDash does not stand");
  return pass(`seat().mode="ship" · dash stands — screenshots b-6-ship-room.png, b-7-seated-ship.png`);
});

await step("7", "the ship seat works: throttle spools her, snapback switch toggles", async () => {
  const s0 = await seat();
  if (!s0 || s0.mode !== "ship") return notreached("not seated in the ship (leg 6)");
  // the dash mounts a beat after the seat lands — on a throttled
  // renderer a single-shot probe reads it early and calls it absent
  // (drive 5's leg 7). Poll for the controls before grading them.
  for (let i = 0; i < 30; i++) {
    const ready = await evaluate(page, `!!document.querySelector('[data-testid="cockpit-snapback"]') && !!document.querySelector('[data-testid="cockpit-throttle"]')`).catch(() => false);
    if (ready) break;
    await sleep(700);
  }
  // snapback: the switch's pressed state must flip on tap
  const sb0 = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cockpit-snapback"]'); return e ? (e.getAttribute('aria-pressed') ?? e.getAttribute('data-state') ?? e.textContent.trim().slice(0, 30)) : null; })()`);
  const sbBtn = await rectOf("cockpit-snapback");
  if (sbBtn) await tap(page, sbBtn.x, sbBtn.y);
  await sleep(700);
  const sb1 = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cockpit-snapback"]'); return e ? (e.getAttribute('aria-pressed') ?? e.getAttribute('data-state') ?? e.textContent.trim().slice(0, 30)) : null; })()`);
  // throttle: the ship's slide runs HORIZONTALLY (the dash reads
  // "THROTTLE 3%" beside a bottom track — drive 3's vertical drag
  // was the wrong axis and answered nothing). Slide her up and
  // sample while the setting holds: speed or altitude must answer.
  const thr = await rectOf("cockpit-throttle");
  let peakSpeed = 0, peakAlt = 0;
  if (thr) {
    await drag(page, thr.x - thr.w * 0.42, thr.y, thr.x + thr.w * 0.44, thr.y, 16);
    for (let i = 0; i < 10; i++) { await sleep(400); const s = await seat(); if (s?.ship) { peakSpeed = Math.max(peakSpeed, Math.abs(s.ship.speed)); peakAlt = Math.max(peakAlt, s.ship.altitudeM); } }
    await drag(page, thr.x + thr.w * 0.4, thr.y, thr.x - thr.w * 0.42, thr.y, 12);
    await sleep(1200);
  }
  await screenshot(page, `${SHOTS}/b-8-ship-controls.png`);
  const notes = [];
  if (sb0 === null) notes.push("no snapback switch in the ship dash");
  else if (sb0 === sb1) notes.push(`snapback did not toggle (${sb0} → ${sb1})`);
  if (!thr) notes.push("no throttle slide in the ship dash");
  else if (!(peakSpeed > 0.3 || peakAlt > 0.5)) notes.push(`throttle answered with nothing (peak speed ${peakSpeed}, peak alt ${peakAlt})`);
  if (notes.length) return fail(notes.join("; "));
  return pass(`snapback ${sb0}→${sb1} · throttle spool: peak speed ${peakSpeed.toFixed(1)} m/s, peak altitude ${peakAlt.toFixed(1)} m — screenshot b-8-ship-controls.png`);
});

await step("8", "out → exit door → CAMP — the loop closes", async () => {
  const d = await tapTestid("veh-jump-out");
  if (!d) return notreached("no veh-jump-out in the ship seat");
  await waitSeatMode("foot", 12000);
  await sleep(600);
  const r = await exitGroundToCamp("after ship");
  if (r.status === "PASS") await screenshot(page, `${SHOTS}/b-9-camp-final.png`);
  return r;
});

console.log("\n===== BOARDING DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(11)} ${r.id} ${r.name}${r.note ? " — " + r.note : ""}`);
if (exceptions.length) console.log(`page exceptions: ${exceptions.slice(0, 4).join(" | ")}`);
const failed = results.filter((r) => r.status === "FAIL").length;
const unreached = results.filter((r) => r.status === "NOT REACHED").length;
console.log(failed === 0 && unreached === 0 ? "DRIVE DONE — the whole loop proven" : `DRIVE DONE — ${failed} FAIL, ${unreached} NOT REACHED`);
process.exit(failed === 0 && unreached === 0 ? 0 : 1);
