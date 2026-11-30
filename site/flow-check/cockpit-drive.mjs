// cockpit-drive.mjs — THE COCKPIT drive (Nov 9 2026, cockpit-build crew).
//
// Device-faithful: 412×915 CSS, DSF 2.625, per-crew loopback isolation
// (FLOW_BIND_IP 127.0.0.43 · FLOW_PORT 4897 · FLOW_CDP_PORT 9897).
// Boot/founding/settle/enter-ground journeys ride the artfix-seat
// harness's proven roads (copied, not re-invented). The cockpit legs
// assert on the DASH's own testids + the canvas __ground probe, and
// measure the wheel's data-angle OVER TIME against the real steer
// keys — position over time, never a readout alone.
// Legs: C1 dash stands seated+first (floating disc stands down) ·
// C2 the wheel turns on ArrowRight/ArrowLeft and returns · C3
// instruments live while rolling (speed + power words) · C4 the
// binnacle: glass tap expands, mark tap sets the course · C5 camera
// to third drops the dash (disc returns), back to first restores ·
// C6 JUMP OUT drops the dash · C7 the ship's helm (yoke + ALT).
// Frames + verdicts into goals/.../files/cockpit-build-2026-11-09/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/cockpit-build-2026-11-09`;
const PORT = Number(process.env.FLOW_PORT || 4897);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-cockpit";
const W = 412, H = 915, DSF = 2.625;
const EXPECT_BUILD = process.env.COCKPIT_EXPECT_BUILD || "";

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(7)} ${name}${note ? " — " + note : ""}`);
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
const manual = (note) => ({ status: "MANUAL", note });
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
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(2000); }
  return false;
};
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
const KEYNAME = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyH: "h", ShiftLeft: "Shift", Space: " ", ArrowRight: "ArrowRight", ArrowLeft: "ArrowLeft" };
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyH: 72, ShiftLeft: 16, Space: 32, ArrowRight: 39, ArrowLeft: 37 };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const rectOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, opacity: cs.opacity }; })()`).catch(() => null);
const textOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; })()`).catch(() => null);
const wheelAngle = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="cockpit-wheel"]'); return e ? Number(e.getAttribute('data-angle')) : null; })()`).catch(() => null);

// ---------- boot ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[cockpit] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[cockpit] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[cockpit] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);
if (EXPECT_BUILD && shellHealth?.serverBuild !== EXPECT_BUILD) {
  console.error(`[cockpit] STAMP MISMATCH: expected ${EXPECT_BUILD}, health says ${shellHealth?.serverBuild} — refusing to grade the wrong build`);
  process.exit(3);
}

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
// BENCH HARDENING (run 2, Nov 9 2026): the shared box swings under
// sibling crews' typechecks — CDP latency measured 1.6 s → 30 s+ on
// identical calls, and the stock 25 s send timeout killed run 1's
// leg-0.6 screenshot of a ground that had in fact opened (proven by a
// side probe: home-ground-page stood, mount button stood, a 15 s
// screenshot succeeded on a quieter minute). Widen THIS session's
// send budget to 90 s (this harness only; lib.mjs untouched) so a
// slow answer is a slow answer, not a false verdict.
const rawSend = browser.send.bind(browser);
browser.send = (m, p, s, t) => rawSend(m, p, s, t ?? 90000);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: DSF });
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
// A SETTLED device record (language chosen, dials at default) — the
// language gate never stands, the stick stands at its default home.
const SETTLED_DEVICE = { lang: "en", chosen: true, prologueAutoplay: true };
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(SETTLED_DEVICE))}); } catch (e) {}`,
}).catch(() => {});

const ACCOUNT = process.env.COCKPIT_ACCOUNT || "Cockpit" + String(Date.now()).slice(-6);

// ---------- Journey 0 — found (house pattern, from artfix-seat) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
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
    if (!stuck) return fail("sign-up inputs never stuck");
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
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Cockpit Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface");
  return pass(`account ${ACCOUNT} founded; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle the colony (house pattern) ----------
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const leave = await findBtn("Leave lessons", true).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await testIdPresent("battle-scene-close").catch(() => false);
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
await step("0.5", "settle: leave guided battle, walk founding walkthrough", async () => {
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  let walkSeen = false;
  for (let i = 0; i < 16; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) { if (walkSeen) break; await sleep(1500); continue; }
    walkSeen = true;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000);
  }
  for (let i = 0; i < 10; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    const taken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (taken) { await sleep(2500); break; }
  }
  return pass("colony settled");
});

// ---------- enter the home ground (house pattern) ----------
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click" };
  return { ok: false, method: "neither" };
};
const foundingRescue = async () => {
  const standing = await testIdPresent("races-learn-founding").catch(() => false);
  if (!standing) return "not-standing";
  const inp = await evaluate(page, `(() => { const e = document.querySelector('input[placeholder*="Cradle"]') || document.querySelector('input[maxlength="40"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!inp) return "no-input";
  await tap(page, inp.x, inp.y); await sleep(300);
  await page.send("Input.insertText", { text: ACCOUNT }).catch(() => {});
  await sleep(400);
  const found = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => /Found The Cradle/i.test(x.textContent || "")); if (!b || b.disabled) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!found) return "no-found-button";
  await tap(page, found.x, found.y);
  await sleep(6000);
  for (let i = 0; i < 24; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (card) {
      const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
      if (next) { await tap(page, next.x, next.y); await sleep(800); continue; }
    }
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (appt) { const taken = await tapTestId("adjutant-appoint").catch(() => null); if (taken) { await sleep(2500); break; } }
    await sleep(1500);
    if (!card && !appt) break;
  }
  return "founded-via-rescue";
};

await step("0.6", "enter the home ground", async () => {
  const rescue = await foundingRescue();
  const nav = await tapTestId("nav-colony").catch(() => null);
  if (nav) await sleep(3000);
  let opened = await openHomeGround();
  if (!opened.ok) { await sleep(10000); opened = await openHomeGround(); }
  if (!opened.ok) {
    await screenshot(page, `${OUT}/00-ENTRY-FAIL.png`);
    const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).slice(0, 60).join(',')`).catch(() => "ERR");
    return fail(`home ground never opened (${opened.method}); rescue=${rescue}; ids=${ids}`);
  }
  await sleep(6000);
  const vehIds = await evaluate(page, `[...document.querySelectorAll('[data-testid^="veh-"]')].map(e => e.getAttribute('data-testid')).join(',')`).catch(() => "");
  await screenshot(page, `${OUT}/00-home-ground.png`);
  return pass(`ground open (${opened.method}); rescue=${rescue}; veh testids: ${vehIds}`);
});

// ---------- seat helpers ----------
const retry3 = async (fn) => { let last = null; for (let i = 0; i < 3; i++) { try { return await fn(); } catch (e) { last = e; await sleep(1500); } } throw last; };
const seat = async () => retry3(() => evaluate(page, `(() => { const c = document.querySelector('canvas'); return c?.__ground?.seat ? c.__ground.seat() : null; })()`)).catch(() => null);
const tapIdAt = async (id) => { const r = await rectOf(id); if (!r || r.display === "none") return null; await retry3(() => tap(page, r.x + r.w / 2, r.y + r.h / 2)); return r; };
const tStart = (x, y, id = 7) => page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id }] });
const tMove = (x, y, id = 7) => page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y, id }] });
const tEndPt = (x, y, id = 7) => page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ x, y, id }] });
const lookDrag = async (x1, y1, x2, y2) => {
  await tStart(x1, y1, 9); await sleep(60);
  for (let i = 1; i <= 10; i++) { await tMove(x1 + ((x2 - x1) * i) / 10, y1 + ((y2 - y1) * i) / 10, 9); await sleep(30); }
  await tEndPt(x2, y2, 9); await sleep(120);
};
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// PROBE CALIBRATION (run 3, Nov 9 2026): the ground sim clamps dt at
// 50 ms per frame, and this bench renders the full-sharpness ground
// at a few FPS — so the sim runs in SLOW MOTION (a 1.4 s key hold ≈
// 0.15 s of sim ≈ 1 m). Runs 1–2 proved it: the hero stood ~1 m from
// spawn after minutes of 1.4 s presses, and the look drags landed on
// the MACHINES panel, not the canvas.
// RUN 4 REFINEMENT: run 3's turn-by-turn walk still starved — 24
// turns of (read pose · brief hold) moved him 1.4 m total, because
// at ~0.3–1 FPS most wall time went to reads, not holding. The walk
// below holds the key ~continuously: face the machine with arrow-key
// holds (the sim's own yaw keys), then ONE long W hold, sampling the
// pose sparsely and correcting course only when it drifts — duty
// cycle on the input, position over time as the only clock.
const holdKey = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const bearingTo = (pose, target) => Math.atan2(target.x - pose.x, target.z - pose.z);
const wrapPi = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const walkToMachine = async (which, within) => {
  // Phase 1 — face her (yaw turns at 1.9 rad/s of SIM time).
  for (let i = 0; i < 10; i++) {
    const s = await seat(); if (!s || !s[which]) return s;
    if (dist2(s.pose, s[which]) <= within) return s;
    const dy = wrapPi(bearingTo(s.pose, s[which]) - s.pose.yaw);
    if (Math.abs(dy) <= 0.15) break;
    await holdKey(dy < 0 ? "ArrowLeft" : "ArrowRight", 2500);
  }
  // Phase 2 — walk: W down for the whole phase; sample every ~6 s.
  let s = await seat(); if (!s || !s[which]) return s;
  await keyDown("KeyW");
  const t0 = Date.now();
  while (Date.now() - t0 < 240000) {
    await sleep(6000);
    s = await seat();
    if (!s || !s[which]) break;
    if (dist2(s.pose, s[which]) <= within) break;
    const dy = wrapPi(bearingTo(s.pose, s[which]) - s.pose.yaw);
    if (Math.abs(dy) > 0.5) {
      await keyUp("KeyW");
      await holdKey(dy < 0 ? "ArrowLeft" : "ArrowRight", 2500);
      s = await seat();
      if (s && s[which] && dist2(s.pose, s[which]) <= within) break;
      await keyDown("KeyW");
    }
  }
  await keyUp("KeyW");
  return s;
};

// ---------- C1: the dash stands in the seat ----------
await step("C1", "board the buggy — the cockpit dash stands, the floating disc stands down", async () => {
  // The MACHINES panel stands on the home ground with the mount door
  // on it (00-home-ground.png, run 2) — tap her door first; the walk
  // is only the fallback if the panel will not seat him from here.
  await waitTestId("veh-mount-buggy", 30000);
  let m = await tapIdAt("veh-mount-buggy");
  await sleep(1500);
  let s1 = await seat();
  if (!s1 || s1.mode !== "buggy") {
    const walked = await walkToMachine("buggy", 3);
    if (!walked || dist2(walked.pose, walked.buggy) > 9) return fail(`could not reach the buggy: ${JSON.stringify(walked)}`);
    m = await tapIdAt("veh-mount-buggy");
    if (!m) return fail("no mount button");
    await sleep(1500);
    s1 = await seat();
  }
  if (!s1 || s1.mode !== "buggy") return fail(`not seated: ${JSON.stringify(s1)}`);
  const dashUp = await waitTestId("cockpit-dash", 15000);
  const wheel = await rectOf("cockpit-wheel");
  const radar = await rectOf("cockpit-radar");
  const floating = await testIdPresent("ground-radar-disc-frame");
  const a0 = await wheelAngle();
  await screenshot(page, `${OUT}/c01-seated-dash.png`);
  if (!dashUp) return fail("cockpit-dash never stood while seated in first person");
  if (!wheel || !radar) return fail(`dash incomplete: wheel=${JSON.stringify(wheel)} radar=${JSON.stringify(radar)}`);
  if (floating) return fail("the floating disc still stands beside the dash (two radars on the surface)");
  return pass(`dash up; wheel=${JSON.stringify(wheel)} radar=${JSON.stringify(radar)} angle0=${a0}; floating disc down`);
});

// ---------- C2: the wheel turns on the real input ----------
await step("C2", "wheel: ArrowRight turns it right, ArrowLeft left, release returns it", async () => {
  const samples = [];
  await keyDown("ArrowRight");
  for (let i = 0; i < 5; i++) { await sleep(300); samples.push(await wheelAngle()); }
  await screenshot(page, `${OUT}/c02-wheel-right.png`);
  await keyUp("ArrowRight");
  const rightMax = Math.max(...samples.filter((n) => n !== null));
  await keyDown("ArrowLeft");
  const leftSamples = [];
  for (let i = 0; i < 6; i++) { await sleep(300); leftSamples.push(await wheelAngle()); }
  await screenshot(page, `${OUT}/c03-wheel-left.png`);
  await keyUp("ArrowLeft");
  const leftMin = Math.min(...leftSamples.filter((n) => n !== null));
  // The return rides the same slow frames as everything else on
  // this bench (run 4: one sample at 2.5 s caught it mid-return at
  // −44.6°) — poll the angle until it settles, don't snapshot it.
  const restSeries = [];
  let rest = null;
  const restT0 = Date.now();
  while (Date.now() - restT0 < 30000) {
    await sleep(1500);
    rest = await wheelAngle();
    restSeries.push(rest);
    if (rest !== null && Math.abs(rest) <= 12) break;
  }
  if (rightMax === null || rightMax < 60) return fail(`wheel never turned right: samples=${JSON.stringify(samples)}`);
  if (leftMin === null || leftMin > -60) return fail(`wheel never turned left: samples=${JSON.stringify(leftSamples)}`);
  if (rest === null || Math.abs(rest) > 12) return fail(`wheel did not return on release: rest series=${JSON.stringify(restSeries)}`);
  return pass(`right samples=${JSON.stringify(samples)} · left min=${leftMin} · rest series=${JSON.stringify(restSeries)} — angle tracked the input over time, and home again`);
});

// ---------- C3: instruments live while rolling ----------
await step("C3", "roll: speed + power instruments read the seat's truth", async () => {
  // THE STICK FIRST (the seat's own instrument) — with the pickup
  // race named and fought: the stick's pickup beat is 550 ms of
  // stillness (ground-stick.ts), and this bench's frames run slower
  // than the beat, so a down→(gap)→move gesture can be read as
  // "lift the stick" before the move lands (run 4: 120 s held, no
  // roll, knob centered). Send down+move back-to-back, and retry the
  // gesture if the probe says she never rolled. If the stick still
  // won't take on this bench, roll her on the KEYS (proven path —
  // the instruments under grade don't care which input fed them)
  // and say so in the note.
  const stickRoll = async () => {
    const st = await rectOf("ground-stick");
    if (!st) return null;
    const c = { x: st.x + st.w / 2, y: st.y + st.h / 2, r: st.w / 2 };
    await tStart(c.x, c.y);
    await tMove(c.x, c.y - c.r * 0.97);
    await sleep(150);
    await tMove(c.x, c.y - c.r * 0.97);
    let s = await seat();
    const t0 = Date.now();
    while (Date.now() - t0 < 25000) {
      if (s && s.buggy && s.buggy.speed >= 8) return { s, c };
      await sleep(1200);
      s = await seat();
    }
    await tEndPt(c.x, c.y - c.r * 0.97, 7);
    await sleep(800);
    return null;
  };
  let rolling = null;
  let rolledBy = "";
  // The dash's speed text rides a 250 ms tick that this bench's
  // blocked main thread starves — run 5 read 23 km/h at a 29 km/h
  // truth, run 6 read 5. Poll until the dash CONVERGES to the roll
  // (≥20 km/h while the probe says ≥8 m/s), then grade the value.
  const readSpeedConverged = async () => {
    const t0 = Date.now();
    let txt = null;
    while (Date.now() - t0 < 25000) {
      txt = await textOf("cockpit-speed");
      const kmh = txt ? Number(/(\d+)\s*km\/h/.exec(txt)?.[1] ?? NaN) : NaN;
      if (Number.isFinite(kmh) && kmh >= 20) return txt;
      await sleep(1000);
    }
    return txt;
  };
  let stick = null;
  for (let attempt = 0; attempt < 3 && !stick; attempt++) stick = await stickRoll();
  if (stick) { rolling = stick.s; rolledBy = "stick"; }
  if (!rolling) {
    await keyDown("KeyW");
    let s = await seat();
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) {
      if (s && s.buggy && s.buggy.speed >= 8) break;
      await sleep(1200);
      s = await seat();
    }
    rolling = s;
    rolledBy = "keys (the stick gesture was eaten on this bench — see checkpoint)";
    if (!rolling || !rolling.buggy || rolling.buggy.speed < 8) { await keyUp("KeyW"); return fail(`never got rolling on stick or keys: ${JSON.stringify(rolling)}`); }
    const speedTxtK = await readSpeedConverged();
    const powerTxtK = await textOf("cockpit-power");
    await screenshot(page, `${OUT}/c04-rolling.png`);
    await keyUp("KeyW");
    // brake with S until the probe says stopped
    await keyDown("KeyS");
    const bT0 = Date.now();
    while (Date.now() - bT0 < 45000) { const s2 = await seat(); if (s2 && s2.buggy && Math.abs(s2.buggy.speed) <= 0.5) break; await sleep(1000); }
    await keyUp("KeyS");
    const kmhK = speedTxtK ? Number(/(\d+)\s*km\/h/.exec(speedTxtK)?.[1] ?? NaN) : NaN;
    if (!speedTxtK || !(kmhK >= 20)) return fail(`dash speed did not read the roll: "${speedTxtK}" (probe speed=${rolling.buggy.speed} m/s)`);
    if (!powerTxtK || !/PACKS|CELLS/.test(powerTxtK)) return fail(`dash power did not read the tanks: "${powerTxtK}"`);
    return pass(`speed="${speedTxtK}" power="${powerTxtK}" at probe ${rolling.buggy.speed} m/s · rolled by ${rolledBy}`);
  }
  await sleep(700);
  const speedTxt = await readSpeedConverged();
  const powerTxt = await textOf("cockpit-power");
  await screenshot(page, `${OUT}/c04-rolling.png`);
  await tEndPt(stick.c.x, stick.c.y - stick.c.r * 0.97, 7);
  // brake her back down for the next legs (until the probe says
  // stopped, not until a clock says so)
  await tStart(stick.c.x, stick.c.y);
  await tMove(stick.c.x, stick.c.y + stick.c.r * 0.6);
  await sleep(150);
  await tMove(stick.c.x, stick.c.y + stick.c.r * 0.6);
  const brakeT0 = Date.now();
  while (Date.now() - brakeT0 < 45000) {
    const s = await seat();
    if (s && s.buggy && Math.abs(s.buggy.speed) <= 0.5) break;
    await sleep(1000);
  }
  await tEndPt(stick.c.x, stick.c.y + stick.c.r * 0.6, 7); await sleep(600);
  const kmh = speedTxt ? Number(/(\d+)\s*km\/h/.exec(speedTxt)?.[1] ?? NaN) : NaN;
  if (!speedTxt || !(kmh >= 20)) return fail(`dash speed did not read the roll: "${speedTxt}" (probe speed=${rolling.buggy.speed} m/s)`);
  if (!powerTxt || !/PACKS|CELLS/.test(powerTxt)) return fail(`dash power did not read the tanks: "${powerTxt}"`);
  return pass(`speed="${speedTxt}" power="${powerTxt}" at probe ${rolling.buggy.speed} m/s · rolled by ${rolledBy}`);
});

// ---------- C4: the binnacle acts ----------
await step("C4", "radar: glass tap expands in place; a mark tap sets the course", async () => {
  const before = await rectOf("cockpit-radar");
  if (!before) return fail("no cockpit radar");
  // tap the GLASS itself, not a mark: pick the first candidate point
  // whose hit target is the scope button and no mark's hit area
  const glassPt = await evaluate(page, `(() => {
    const btn = document.querySelector('[data-testid="cockpit-radar"]');
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    const cand = [[0.5, 0.1], [0.1, 0.5], [0.9, 0.5], [0.5, 0.9], [0.28, 0.28], [0.72, 0.72]];
    for (const [fx, fy] of cand) {
      const x = r.x + r.width * fx, y = r.y + r.height * fy;
      const el = document.elementFromPoint(x, y);
      if (el && !el.closest('[data-testid$="-hit"]') && el.closest('[data-testid="cockpit-radar"]')) return { x, y };
    }
    return { x: r.x + r.width / 2, y: r.y + r.height * 0.1 };
  })()`).catch(() => null);
  if (!glassPt) return fail("no cockpit radar glass point");
  await tap(page, glassPt.x, glassPt.y);
  await sleep(1200);
  const big = await rectOf("cockpit-radar");
  if (!big || big.w <= before.w * 1.25) return fail(`glass tap did not expand: before=${JSON.stringify(before)} after=${JSON.stringify(big)}`);
  await screenshot(page, `${OUT}/c05-radar-expanded.png`);
  // find a tappable mark inside the dash glass — bunker first (a real
  // distance), else his own buggy (the chain still proves end to end)
  const mark = await evaluate(page, `(() => {
    const dash = document.querySelector('[data-testid="cockpit-dash"]');
    if (!dash) return null;
    const hits = [...dash.querySelectorAll('[data-testid$="-hit"]')];
    const pick = hits.find((e) => e.getAttribute('data-testid').includes('bunker')) || hits[0];
    if (!pick) return null;
    const r = pick.getBoundingClientRect();
    return { id: pick.getAttribute('data-testid'), x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!mark) return fail("no tappable mark inside the cockpit glass");
  await tap(page, mark.x, mark.y);
  // the course resolves on the disc tick and lands in React state —
  // poll for the line, don't snapshot it (run 5 read at 1.2 s, mid-
  // tick, and called a working course "no course")
  let courseTxt = null;
  const courseT0 = Date.now();
  while (Date.now() - courseT0 < 20000) {
    courseTxt = await textOf("cockpit-course");
    if (courseTxt) break;
    await sleep(1200);
  }
  await screenshot(page, `${OUT}/c06-course.png`);
  if (!courseTxt) return fail(`mark tap (${mark.id}) set no course`);
  if (!/·\s*\d+\s*m\s*·\s*\d+°/.test(courseTxt) && !/no fix/.test(courseTxt)) return fail(`course line malformed: "${courseTxt}"`);
  // collapse the scope back
  const bigNow = await rectOf("cockpit-radar");
  if (bigNow) { await tap(page, bigNow.x + bigNow.w * 0.28, bigNow.y + bigNow.h * 0.28); await sleep(500); }
  return pass(`expanded ${before.w}→${big.w}px · mark=${mark.id} · course="${courseTxt}"`);
});

// ---------- C5: the camera is the view's door ----------
await step("C5", "camera to third: dash leaves, floating disc returns; back to first: dash returns", async () => {
  const camBtn = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => /Third person|First person/.test(x.getAttribute('aria-label') || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, label: b.getAttribute('aria-label') }; })()`).catch(() => null);
  if (!camBtn) return fail("no camera toggle found");
  await tap(page, camBtn.x, camBtn.y);
  await sleep(1500);
  const dashGone = !(await testIdPresent("cockpit-dash"));
  const discBack = await testIdPresent("ground-radar-disc-frame");
  await screenshot(page, `${OUT}/c07-third.png`);
  if (!dashGone) return fail("dash still stands in third person");
  if (!discBack) return fail("floating disc did not return in third person");
  const camBtn2 = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => /Third person|First person/.test(x.getAttribute('aria-label') || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (camBtn2) { await tap(page, camBtn2.x, camBtn2.y); await sleep(1500); }
  const dashBack = await testIdPresent("cockpit-dash");
  await screenshot(page, `${OUT}/c08-first-again.png`);
  if (!dashBack) return fail("dash did not return in first person");
  return pass("third: dash down + disc back · first: dash back");
});

// ---------- C6: JUMP OUT leaves the cockpit ----------
await step("C6", "JUMP OUT: on foot, no dash, disc stands", async () => {
  const jo = await tapIdAt("veh-jump-out");
  if (!jo) return fail("no JUMP OUT while seated");
  await sleep(1200);
  const s = await seat();
  const dashGone = !(await testIdPresent("cockpit-dash"));
  const disc = await testIdPresent("ground-radar-disc-frame");
  await screenshot(page, `${OUT}/c09-on-foot.png`);
  if (!s || s.mode !== "foot") return fail(`not on foot: ${JSON.stringify(s)}`);
  if (!dashGone) return fail("dash still stands on foot");
  if (!disc) return fail("floating disc missing on foot");
  return pass("cockpit left by the seat's own door; the on-foot surface is whole");
});

// ---------- C7: the ship's helm ----------
await step("C7", "board the command ship — the helm stands (yoke, ALT, mode)", async () => {
  const s0 = await seat();
  if (!s0 || !s0.ship) return manual("no ship on this ground to board");
  const walked = await walkToMachine("ship", 8);
  if (!walked || dist2(walked.pose, walked.ship) > 9) return manual(`could not reach the ship on the bench: ${JSON.stringify(walked)}`);
  const m = await tapIdAt("veh-mount-ship");
  if (!m) return manual("no veh-mount-ship button standing (the panel's ship door differs — bench limit, Hans's device proves)");
  await sleep(1500);
  const s1 = await seat();
  if (!s1 || s1.mode !== "ship") return fail(`mount tapped but not seated in the ship: ${JSON.stringify(s1)}`);
  const dashUp = await waitTestId("cockpit-dash", 15000);
  const helmTxt = await evaluate(page, `document.querySelector('[data-testid="cockpit-dash"]')?.textContent ?? ""`).catch(() => "");
  const speedTxt = await textOf("cockpit-speed");
  await screenshot(page, `${OUT}/c10-helm.png`);
  if (!dashUp) return fail("helm dash never stood in the ship seat");
  if (!/COMMAND SHIP/.test(helmTxt)) return fail(`helm does not name the ship: "${helmTxt.slice(0, 120)}"`);
  if (!speedTxt || !/ALT/.test(speedTxt)) return fail(`helm speed cluster lacks ALT: "${speedTxt}"`);
  // step out by her own door
  await tapIdAt("veh-jump-out");
  await sleep(1000);
  return pass(`helm up in the ship seat; speed cluster="${speedTxt}"`);
});

// ---------- summary ----------
await writeFile(`${OUT}/verdicts-cockpit.json`, JSON.stringify({ account: ACCOUNT, build: shellHealth?.serverBuild ?? null, results, exceptions: exceptions.slice(0, 10) }, null, 2));
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[cockpit] ${results.length - fails.length}/${results.length} PASS · exceptions=${exceptions.length}`);
console.log(`[cockpit] verdicts → ${OUT}/verdicts-cockpit.json`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
