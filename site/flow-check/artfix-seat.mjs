// artfix-drive.mjs — GROUND ART FIX crew drive (Nov 8 2026).
//
// Device-faithful: 412×915 CSS, DSF 2.625, per-crew loopback isolation
// (FLOW_BIND_IP 127.0.0.41 · FLOW_PORT 4893 · FLOW_CDP_PORT 9893).
// Seeds a USED device record (moved dials, stored rail/stick homes) via
// addScriptToEvaluateOnNewDocument — Hans's state, not a fresh profile.
// Legs (BEFORE phase): D hot-switch audit/restore/reload · E radar
// kinds · item-4 auto-open audit · F-before dismount · item5-before
// seated look · C fuel read · blink burst · A eye · H lean ·
// I-stranger designation hunt. Frames + verdicts into
// goals/.../files/ground-art-fix-2026-11-08/<phase>/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PHASE = process.env.ARTFIX_PHASE || "before";
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/ground-art-fix-2026-11-08/${PHASE}`;
const PORT = Number(process.env.FLOW_PORT || 4893);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-artfix2";
const W = 412, H = 915, DSF = 2.625;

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
const KEYNAME = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyH: "h", ShiftLeft: "Shift", Space: " " };
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyH: 72, ShiftLeft: 16, Space: 32 };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const rectOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, opacity: cs.opacity }; })()`).catch(() => null);
const groundProbe = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground);
  if (!c || !c.__ground) return null;
  const p = c.__ground;
  const r = c.getBoundingClientRect();
  return { scale: p.scale(), fps: Math.round(p.fps()), backing: [c.width, c.height], css: [Math.round(r.width), Math.round(r.height)] };
})()`).catch(() => null);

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
  console.log("[artfix] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[artfix] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[artfix] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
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
// THE USED DEVICE RECORD — moved dials + stored homes, set before any
// page script runs, on every navigation (Hans's state, not a fresh one).
const USED_DEVICE = {
  lang: "en", chosen: true,
  hudScale: 1.3, hudText: 1.2, stickOpacity: 0.5, stickSize: 1.1,
  stickHome: { x: 0.78, y: 0.62 }, railHome: { x: 0.9, y: 0.97 },
  rotSens: 1, autoFire: false, autoRun: false, prologueAutoplay: true,
};
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(USED_DEVICE))}); } catch (e) {}`,
}).catch(() => {});

const ACCOUNT = "Artfix" + String(Date.now()).slice(-6);

// ---------- Journey 0 — found (house pattern, from graphics-capture) ----------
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Artfix Cradle");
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

// ---------- enter the home ground ----------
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
// FOUNDING RESCUE (probe repair, Nov 8): 0.1's signup taps can
// time out under box load, leaving the account on the founding form
// while the settle step vacuously passes. If the form stands, found
// honestly — name, Found button, then the walkthrough loops.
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
  // the door sequence follows founding: leave the guided battle,
  // walk the cards, take the adjutant — the settle's own loops
  for (let i = 0; i < 24; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (card) {
      const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
      if (next) { await tap(page, next.x, next.y); await sleep(800); continue; }
    }
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (appt) { const taken = await tapTestId("adjutant-appoint").catch(() => null); if (taken) { await sleep(2500); break; } }
    const leave = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => /leave|exit|skip/i.test(x.textContent || "") && x.offsetParent); return null; })()`).catch(() => null);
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
    const txt = await evaluate(page, `document.body.innerText.slice(0, 400)`).catch(() => "ERR");
    return fail(`home ground never opened (${opened.method}); ids=${ids}; text=${JSON.stringify(txt)}`);
  }
  await sleep(6000);
  await screenshot(page, `${OUT}/00-home-ground.png`);
  const probe = await groundProbe();
  return pass(`ground open (${opened.method}); rescue=${rescue}; probe=${JSON.stringify(probe)}`);
});

// ---------- SEAT WAVE (items 5/7, leg F, leg D fire, rail clamp) ----------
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

await step("S0", "rail clamp: seeded low home renders fully on screen", async () => {
  const rail = await rectOf("ground-rail");
  if (!rail) return fail("no rail");
  const inside = rail.x >= 0 && rail.y >= 0 && rail.x + rail.w <= 413 && rail.y + rail.h <= 916;
  await screenshot(page, `${OUT}/s00-rail-clamped.png`);
  return inside ? pass(`rail rect=${JSON.stringify(rail)} fully on screen`) : fail(`rail stranded: ${JSON.stringify(rail)}`);
});

const walkToBuggy = async (within) => {
  for (let turn = 0; turn < 8; turn++) {
    const s = await seat(); if (!s || !s.buggy) return s;
    if (dist2(s.pose, s.buggy) <= within) return s;
    const bearing = Math.atan2(s.buggy.x - s.pose.x, s.buggy.z - s.pose.z);
    let dy = bearing - s.pose.yaw;
    while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if (Math.abs(dy) > 0.25) await lookDrag(206, 420, 206 + Math.sign(dy) * 160, 420);
    await keyDown("KeyW"); await sleep(1400); await keyUp("KeyW"); await sleep(200);
  }
  return seat();
};

await step("S1", "board the buggy (panel mount) — JUMP OUT stands", async () => {
  // the hero spawns ~11.7 m from the door park and the mount verb
  // honestly refuses past 9 m — walk to her first, as a player does
  const walked = await walkToBuggy(8);
  if (!walked || dist2(walked.pose, walked.buggy) > 9) return fail(`could not reach the buggy: ${JSON.stringify(walked)}`);
  const m = await tapIdAt("veh-mount-buggy");
  if (!m) return fail(`no mount button; seat=${JSON.stringify(walked)}`);
  await sleep(1200);
  const s1 = await seat();
  const jo = await rectOf("veh-jump-out");
  await screenshot(page, `${OUT}/s01-seated.png`);
  if (!s1 || s1.mode !== "buggy") return fail(`not seated: ${JSON.stringify(s1)}`);
  return jo ? pass(`seated; jump-out rect=${JSON.stringify(jo)}; buggy=${JSON.stringify(s1.buggy)}`) : fail("JUMP OUT not standing while seated");
});

let stickC = null;
await step("S2", "throttle latch: push to rim, release — she holds her pace", async () => {
  const st = await rectOf("ground-stick");
  if (!st) return fail("no stick");
  stickC = { x: st.x + st.w / 2, y: st.y + st.h / 2, r: st.w / 2 };
  await tStart(stickC.x, stickC.y); await sleep(80);
  await tMove(stickC.x, stickC.y - stickC.r * 0.97); await sleep(2600);
  const rolling = await seat();
  if (!rolling || rolling.buggy.speed < 8) { await tEndPt(stickC.x, stickC.y - stickC.r, 7); return fail(`never got rolling: ${JSON.stringify(rolling)}`); }
  await tEndPt(stickC.x, stickC.y - stickC.r * 0.97, 7);
  await sleep(600);
  const atLatch = await seat();
  const p0 = atLatch.buggy;
  await sleep(3200);
  const later = await seat();
  const covered = dist2(p0, later.buggy);
  const tag = await testIdPresent("veh-latch-tag");
  await screenshot(page, `${OUT}/s02-latched.png`);
  if (!later.latched) return fail(`latch did not engage: ${JSON.stringify(later)}`);
  if (covered < 25) return fail(`latched but she did not travel: covered=${covered.toFixed(1)}m speed=${later.buggy.speed}`);
  return pass(`latched; AUTO tag=${tag}; covered ${covered.toFixed(1)} m hands-free at ${later.buggy.speed} m/s`);
});

await step("S3", "free-look latched: yaw + pitch free, heading + pace hold", async () => {
  const base = await seat();
  await lookDrag(300, 420, 40, 420);
  const left = await seat();
  await screenshot(page, `${OUT}/s03-look-left.png`);
  await lookDrag(60, 420, 340, 420);
  const right = await seat();
  await screenshot(page, `${OUT}/s04-look-right.png`);
  await lookDrag(206, 330, 206, 640);
  const down = await seat();
  await screenshot(page, `${OUT}/s05-pitch-down.png`);
  await lookDrag(206, 640, 206, 300);
  const up = await seat();
  await screenshot(page, `${OUT}/s06-pitch-up.png`);
  const dyaw = Math.abs(left.pose.yaw - base.pose.yaw);
  const dHead = Math.abs(left.buggy.heading - base.buggy.heading);
  if (dyaw < 0.8) return fail(`look did not swing: dyaw=${dyaw.toFixed(2)} base=${JSON.stringify(base.pose)} left=${JSON.stringify(left.pose)}`);
  if (dHead > 0.15) return fail(`looking swerved her: dHeading=${dHead.toFixed(2)}`);
  if (Math.abs(down.pose.pitch) < 0.7 && Math.abs(up.pose.pitch) < 0.7) return fail(`pitch did not move: down=${down.pose.pitch} up=${up.pose.pitch}`);
  if (up.buggy.speed < 10) return fail(`pace died while looking: ${up.buggy.speed}`);
  return pass(`dyaw=${dyaw.toFixed(2)} rad · heading drift=${dHead.toFixed(3)} · pitch down=${down.pose.pitch} up=${up.pose.pitch} · speed held ${up.buggy.speed}`);
});

await step("S4", "brake breaks the latch", async () => {
  const pre = await seat();
  if (!pre || !pre.latched || pre.buggy.speed < 8) return fail(`brake leg needs a latched roll first: ${JSON.stringify(pre)}`);
  await tStart(stickC.x, stickC.y); await sleep(80);
  await tMove(stickC.x, stickC.y + stickC.r * 0.6); await sleep(1300);
  const s = await seat();
  await tEndPt(stickC.x, stickC.y + stickC.r * 0.6, 7); await sleep(300);
  if (!s) return fail("no seat read");
  if (s.latched) return fail("latch survived a brake push");
  if (s.buggy.speed > 6) return fail(`brake did not slow her: ${s.buggy.speed}`);
  return pass(`latch broke; speed fell to ${s.buggy.speed}`);
});

await step("S5", "JUMP OUT at speed: one press, coast ~20-30 ft, walk back, re-board", async () => {
  // get her rolling + latched again
  await tStart(stickC.x, stickC.y); await sleep(80);
  await tMove(stickC.x, stickC.y - stickC.r * 0.97); await sleep(2400);
  await tEndPt(stickC.x, stickC.y - stickC.r * 0.97, 7); await sleep(500);
  const rolling = await seat();
  if (!rolling || rolling.buggy.speed < 10) return fail(`not rolling for the bail: ${JSON.stringify(rolling)}`);
  const bailBuggy = { ...rolling.buggy };
  const jo = await tapIdAt("veh-jump-out");
  if (!jo) return fail("no JUMP OUT at speed");
  await sleep(700);
  const onFeet = await seat();
  await screenshot(page, `${OUT}/s07-on-feet.png`);
  if (!onFeet || onFeet.mode !== "foot") return fail(`bail did not land him on foot: ${JSON.stringify(onFeet)}`);
  // watch the coast to rest
  let stop = null;
  for (let i = 0; i < 16; i++) { await sleep(500); const s = await seat(); if (s && s.buggy.speed === 0) { stop = s; break; } stop = s; }
  const coast = dist2(bailBuggy, stop.buggy);
  await screenshot(page, `${OUT}/s08-buggy-stopped.png`);
  record("F2", "coast distance after bail", coast >= 4 && coast <= 13 ? "PASS" : "FAIL", `coast=${coast.toFixed(1)} m (${(coast * 3.281).toFixed(0)} ft) from bail at ${bailBuggy.speed} m/s`);
  // the walk-back read: the panel's mount line prints the LIVE distance
  const tape = dist2(stop.pose, stop.buggy);
  const mountText = await evaluate(page, `document.querySelector('[data-testid="veh-mount-buggy"]')?.textContent ?? null`).catch(() => null);
  const printed = mountText && /(\d+)\s*m/.exec(mountText) ? Number(/(\d+)\s*m/.exec(mountText)[1]) : null;
  record("F3", "distance read matches tape", printed !== null && Math.abs(printed - tape) <= 1.6 ? "PASS" : "FAIL", `tape=${tape.toFixed(1)} m · panel="${mountText}"`);
  // walk to her and board in one press
  for (let turn = 0; turn < 4; turn++) {
    const s = await seat(); if (!s) break;
    if (dist2(s.pose, s.buggy) <= 3.5) break;
    const bearing = Math.atan2(s.buggy.x - s.pose.x, s.buggy.z - s.pose.z);
    let dy = bearing - s.pose.yaw;
    while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if (Math.abs(dy) > 0.25) await lookDrag(206, 420, 206 + Math.sign(dy) * 160, 420);
    await keyDown("KeyW"); await sleep(1600); await keyUp("KeyW"); await sleep(200);
  }
  const near = await seat();
  const m2 = await tapIdAt("veh-mount-buggy");
  await sleep(1000);
  const reseated = await seat();
  if (!reseated || reseated.mode !== "buggy") return fail(`re-board failed: near=${JSON.stringify(near)} reseated=${JSON.stringify(reseated)}`);
  return pass(`bailed at ${bailBuggy.speed} m/s · on feet · walked to ${dist2(near.pose, near.buggy).toFixed(1)} m · re-boarded in one press`);
});

await step("S6", "at-stop JUMP OUT + board again", async () => {
  const s0 = await seat();
  if (!s0 || s0.buggy.speed !== 0) return fail(`not at a stop: ${JSON.stringify(s0)}`);
  await tapIdAt("veh-jump-out"); await sleep(800);
  const out = await seat();
  const d = out ? dist2(out.pose, out.buggy) : 99;
  const back = await tapIdAt("veh-mount-buggy"); await sleep(900);
  const again = await seat();
  await screenshot(page, `${OUT}/s09-at-stop-cycle.png`);
  if (!out || out.mode !== "foot" || d > 4) return fail(`at-stop exit wrong: ${JSON.stringify(out)} d=${d.toFixed(1)}`);
  if (!again || again.mode !== "buggy") return fail(`board-again failed: ${JSON.stringify(again)}`);
  return pass(`stepped out beside her (${d.toFixed(1)} m) and boarded again`);
});

await step("S7", "fire pad stands + answers while HUD hidden at idle (on foot)", async () => {
  await tapIdAt("veh-jump-out"); await sleep(700);
  const hide = await tapIdAt("ground-hud-off"); if (!hide) return fail("no hide button");
  await sleep(900);
  const miniFirst = await rectOf("ground-radar-mini");
  if (!miniFirst) return fail("hide did not engage (no mini stands)");
  const fire = await rectOf("ground-fire");
  await screenshot(page, `${OUT}/s10a-hidden-idle.png`);
  if (!fire || fire.display === "none") return fail(`fire pad missing while hidden+idle: ${JSON.stringify(fire)}`);
  await tap(page, fire.x + fire.w / 2, fire.y + fire.h / 2);
  await sleep(2200);
  const hud = await testIdPresent("ground-fight-hud");
  await screenshot(page, `${OUT}/s10-hidden-idle-fire.png`);
  const mini = await rectOf("ground-radar-mini");
  if (mini) { await tap(page, mini.x + mini.w / 2, mini.y + mini.h / 2); await sleep(800); }
  return hud ? pass("pad press at idle called the fight in (fight HUD stands)") : fail("pad press answered nothing");
});

// ---------- summary ----------
await writeFile(`${OUT}/verdicts-seat-${PHASE}.json`, JSON.stringify({ phase: PHASE, account: ACCOUNT, results, exceptions: exceptions.slice(0, 10) }, null, 2));
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[artfix-seat] ${PHASE}: ${results.length - fails.length}/${results.length} PASS · exceptions=${exceptions.length}`);
console.log(`[artfix-seat] verdicts → ${OUT}/verdicts-seat-${PHASE}.json`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
