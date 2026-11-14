// TARGETED DRIVE — TURRET DEPLOY + NAVIGATION, OWNER-LIVE BREAKAGE
// (Nov 14 2026 ~00:31–00:40 EST, TEST, Commandermax Prime, home ground):
// a deployed Longeye showed NO body and NO radar mark; a Gravitron the
// same; a Thunder was NOT recognized by Optics (its card: "NOT HERE");
// a set waypoint showed NOTHING in the Nav panel, NO radar mark, and a
// bearing/distance indicator that never changed as he turned/walked.
// The Build panel's book, meanwhile, lists the emplacements standing.
//
// THIS DRIVE walks the whole chain on a fresh account's home ground,
// per turret kind (longeye-post, graviton-turret, thunder-turret):
//   the tap → the save record (the book) → the panel's standing list →
//   the live scene (probe boxes) → the radar disc mark → the body in
//   frame (navigate to the plot, face it, screenshot) → Optics seats
//   (Thunder) — IN THE SAME SESSION, then again after re-entry (the
//   control that isolates the once-per-entry scene snapshot).
// And the waypoint chain by the real gesture: disc long-press → offer
// → Set → save book → Nav panel rows → disc mark + range → the
// minimal-mode horizon triangle (text + position) across a turn and a
// walk — CHANGE is the proof.
//
// Run: cd site && FLOW_CDP_PORT=9745 FLOW_BIND_IP=127.0.0.117 \
//   bun flow-check/turret-nav-drive.mjs
// Ports are this crew's own (FLOW_PORT 4617 · CDP 9745).
// Evidence: the goal's hidden_files/turret-deploy-evidence/shots/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/goals/deepspace-engine-game-code/hidden_files/turret-deploy-evidence/shots";
const PORT = Number(process.env.FLOW_PORT || 4617);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turretdeploy";
const W = 800, H = 1280;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
  while (Date.now() - t0 < ms) {
    if (await testIdPresent(id)) return true;
    await sleep(2000);
  }
  return false;
};
const VK = { KeyW: 87, KeyS: 83, ArrowLeft: 37, ArrowRight: 39 };
const keyHold = async (key, code, ms) => {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
  await sleep(ms);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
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

// ---------- ground probe + navigation (the page's own __ground) ----------
const probeEval = (body) => evaluate(page, `(() => { const g = document.querySelector('[data-testid="ground-view"] canvas')?.__ground; if (!g) return null; ${body} })()`).catch(() => null);
const probePose = () => probeEval(`return g.pose ? g.pose() : null;`);
const probeBoxes = () => probeEval(`return (g.scene?.boxes ?? []).map(b => ({ id: b.id, kind: b.kind, kit: b.kitKind ?? null, cx: Math.round(b.cx*10)/10, cz: Math.round(b.cz*10)/10, hw: b.hw, hd: b.hd, h: b.height, tex: b.tex ?? null, prog: b.buildProgress ?? null }));`);
const discMarks = (prefix) => evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="${prefix}"]')].map(e => e.getAttribute('data-testid')))()`).catch(() => []);
// Calibration: how yaw moves on ArrowLeft, and which way W walks
// relative to yaw. Measured once at spawn; every steer after uses it.
const CAL = { leftDelta: 1, fwdOffset: 0 };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
async function calibrate() {
  const p0 = await probePose();
  if (!p0) return false;
  await keyHold("ArrowLeft", "ArrowLeft", 400);
  await sleep(250);
  const p1 = await probePose();
  if (!p1) return false;
  CAL.leftDelta = Math.sign(wrapA(p1.yaw - p0.yaw)) || 1;
  await keyHold("w", "KeyW", 600);
  await sleep(250);
  const p2 = await probePose();
  if (!p2) return false;
  const dx = p2.x - p1.x, dz = p2.z - p1.z;
  if (Math.hypot(dx, dz) > 0.2) CAL.fwdOffset = wrapA(Math.atan2(dx, dz) - p1.yaw);
  return true;
}
async function turnToward(tx, tz, tol = 0.13, maxPulses = 18) {
  for (let i = 0; i < maxPulses; i++) {
    const p = await probePose();
    if (!p) return false;
    const err = wrapA(Math.atan2(tx - p.x, tz - p.z) - CAL.fwdOffset - p.yaw);
    if (Math.abs(err) < tol) return true;
    const arrow = (err > 0) === (CAL.leftDelta > 0) ? "ArrowLeft" : "ArrowRight";
    await keyHold(arrow === "ArrowLeft" ? "ArrowLeft" : "ArrowRight", arrow, Math.min(420, 110 + Math.abs(err) * 170));
    await sleep(140);
  }
  return false;
}
async function goTo(tx, tz, stopDist = 7, maxSteps = 170) {
  for (let i = 0; i < maxSteps; i++) {
    const p = await probePose();
    if (!p) return false;
    const d = Math.hypot(tx - p.x, tz - p.z);
    if (d <= stopDist) return true;
    const err = wrapA(Math.atan2(tx - p.x, tz - p.z) - CAL.fwdOffset - p.yaw);
    if (Math.abs(err) > 0.3) {
      const arrow = (err > 0) === (CAL.leftDelta > 0) ? "ArrowLeft" : "ArrowRight";
      await keyHold(arrow, arrow, 240);
      await sleep(120);
    } else {
      await keyHold("w", "KeyW", 900);
      await sleep(120);
    }
  }
  const p = await probePose();
  return !!p && Math.hypot(tx - p.x, tz - p.z) <= stopDist + 2;
}
// X1: any element whose whole text is a bare distance ("3022 m") —
// name it (testid, class, rect, transform) so the frozen exhibit
// element has a live suspect or an honest "not reproduced".
const scanDistLabels = () => evaluate(page, `(() => [...document.querySelectorAll('body *')]
  .filter(e => e.children.length === 0 && /^\\s*\\d[\\d,.]*\\s*m\\s*$/.test(e.textContent || ""))
  .map(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    return { testid: e.getAttribute('data-testid'), cls: (e.className?.baseVal ?? e.className ?? "").toString().slice(0, 50), text: e.textContent.trim(), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), transform: cs.transform, writingMode: cs.writingMode }; }))()`).catch(() => []);

// ---------- settle helpers (the homeground drive's proven road) ----------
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
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: r.x + r.width/2, y: r.y + r.height/2, id: e.getAttribute('data-testid'), vis: cs.visibility, disp: cs.display, w: Math.round(r.width), h: Math.round(r.height) }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 45000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 90000)) return { ok: true, method: "dom-click (tap did not take)" };
  // Diagnostics before declaring failure (runs 4/5 died here blind):
  // what is actually on screen, and was the door real?
  const head = await evaluate(page, `document.body.innerText.slice(0, 220).replace(/\n/g, " | ")`).catch(() => "?");
  await shotHash("s1-entry-fail").catch(() => {});
  console.log(`[entry] door=${JSON.stringify(door)} page-head: ${head}`);
  return { ok: false, method: `neither (door ${door.id} ${door.w}x${door.h} vis=${door.vis}/${door.disp}; head: ${head.slice(0, 140)})` };
};
const walkHome = async (maxCycles = 44) => {
  let lastDist = null;
  let stalls = 0;
  for (let i = 0; i < maxCycles; i++) {
    if (!(await testIdPresent("home-ground-page"))) return true;
    const gateText = await evaluate(page, `document.querySelector('[data-testid="ground-door-gate"]')?.textContent ?? ""`).catch(() => "");
    const m = /([0-9]+(?:\.[0-9]+)?)\s*m/.exec(gateText ?? "");
    const dist = m ? Number(m[1]) : null;
    if (dist !== null && lastDist !== null) {
      if (dist >= lastDist - 0.5) stalls += 1; else stalls = 0;
    }
    if (dist !== null) lastDist = dist;
    if (stalls >= 2) { await keyHold("ArrowLeft", "ArrowLeft", 1100); stalls = 0; lastDist = null; continue; }
    await keyHold("w", "KeyW", 900);
    await sleep(350);
  }
  return !(await testIdPresent("home-ground-page"));
};
const shotHash = async (name) => {
  const path = `${SHOTS}/${name}.png`;
  await screenshot(page, path);
  const buf = await readFile(path);
  return createHash("sha256").update(buf).digest("hex").slice(0, 16);
};
// The first-world feedback banner stands over the top of the ground
// HUD (rail included) until its Got it is tapped — run 3's T1 died
// tapping the banner instead of the Build chair (probe defect,
// named in the run-3 audit). Dismiss it whenever it stands.
const dismissBanners = async () => {
  for (let i = 0; i < 3; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) return;
    await tap(page, got.x, got.y).catch(() => {});
    await sleep(700);
  }
};
// The AdjutantMeet stands full-screen over the ground until it is
// finished or skipped — while it stands, every tap on the ground
// HUD lands on it (run 6's disc presses died on it, and the ground
// probe found it at every elementFromPoint). Dismiss it by its own
// skip door whenever it stands.
const dismissMeet = async () => {
  if (!(await testIdPresent("adjutant-meet"))) return;
  await tapTestId("adjutant-meet-skip").catch(() => {});
  for (let i = 0; i < 8; i++) {
    if (!(await testIdPresent("adjutant-meet"))) return;
    await sleep(900);
  }
  // The meet's own finish path (its primary button) if skip lingered.
  await evaluate(page, `(() => { const root = document.querySelector('[data-testid="adjutant-meet"]'); const b = root ? [...root.querySelectorAll('button')].find((x) => x.getAttribute('data-testid') !== 'adjutant-meet-skip') : null; if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
};
// The rail gateway, as a reusable door-opener: every rail chair
// (Build, Nav, Optics) is absent from the DOM until it is tapped.
const ensureRail = async () => {
  if ((await testIdPresent("ground-build-open")) || !(await testIdPresent("ground-controls-open"))) return;
  await tapTestId("ground-controls-open").catch(() => {});
  for (let i = 0; i < 8; i++) {
    if (await testIdPresent("ground-build-open")) return;
    await sleep(900);
  }
};
const openBuildPanel = async () => {
  if (await testIdPresent("ground-build-window")) return true;
  await dismissBanners();
  await dismissMeet();
  await dismissMeet();
  // THE RAIL GATEWAY (owner, Nov 8 2026): the rail stands collapsed
  // behind ONE gateway button (ground-controls-open, "Controls");
  // ground-build-open is not in the DOM until the gateway is tapped.
  // Runs 3–6 tapped a button that was never rendered (probe defect,
  // convicted by the ground probe's DOM census).
  await ensureRail();
  const openBtn = await tapTestId("ground-build-open");
  if (!openBtn) return false;
  for (let i = 0; i < 12; i++) {
    if (await testIdPresent("ground-build-window")) return true;
    if (i === 5) await tapTestId("ground-build-open").catch(() => {});
    await sleep(1500);
  }
  if (await testIdPresent("ground-build-window")) return true;
  // DOM-click fallback on the same real button (the door opener's
  // precedent) + a diagnostic: what actually sits at the button's
  // center, for the record.
  const diag = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-build-open"]'); if (!e) return "button gone"; const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); return { rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, top: top ? (top.getAttribute('data-testid') || top.tagName + '.' + String(top.className).slice(0, 40)) : "none" }; })()`).catch(() => "eval failed");
  console.log(`[build] tap never stood the panel; button diag: ${JSON.stringify(diag)}`);
  await evaluate(page, `document.querySelector('[data-testid="ground-build-open"]')?.click()`).catch(() => {});
  for (let i = 0; i < 8; i++) {
    if (await testIdPresent("ground-build-window")) return true;
    await sleep(1200);
  }
  return await testIdPresent("ground-build-window");
};
const buildPanelText = () => evaluate(page, `(() => { const p = document.querySelector('[data-testid="ground-build-window"]'); return p ? p.innerText.replace(/\\s+/g, " ").slice(0, 900) : null; })()`).catch(() => null);

// ---------- boot (house pattern; this crew's ports only) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[turret-nav] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[turret-nav] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[turret-nav] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[turret-nav] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- save seam ----------
const ACCOUNT = "TurretCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};

// ---------- Journey 0 — the standard test player's road in ----------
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
  const { drag } = await import("./lib.mjs");
  for (let attempt = 0; attempt < 4; attempt++) {
    let pts = await planetPts();
    console.log(`[0.1] attempt ${attempt}: planets=${pts ? pts.length : "none"} surface="${(await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 110)}"`);
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts();
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await tap(page, pick.x, pick.y);
      // Poll for the claim/founding surface instead of fixed sleeps —
      // under multi-crew load the panel can take >10 s to stand.
      for (let w = 0; w < 10; w++) {
        await sleep(2000);
        const tt = await bodyText().catch(() => "");
        if (/FOUNDING A COLONY|Choose Your Legend|Choose your ground/i.test(tt)) break;
        const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i).catch(() => null);
        if (claim && w >= 1) { await tap(page, claim.x, claim.y); }
        if (await inGame()) break;
      }
    }
    t = await bodyText();
    // THE PLACEMENT STEP (this tree's founding flow): after the
    // planet claim, the founder picks his section on a DOM grid.
    // The surveyed-ground settle is the honest fast door through it
    // (onDone(null) — the free choice stands for later, per its own
    // copy). Take it whenever the step stands.
    if (/Choose your ground/i.test(t)) {
      const settle = await findBtn(/Settle on the surveyed ground/i).catch(() => null);
      console.log(`[0.1] placement step stands; settle button: ${settle ? settle.text : "NOT FOUND"}`);
      if (settle) { await tap(page, settle.x, settle.y); await sleep(4500); }
      t = await bodyText();
    }
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Homeground Cradle");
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

// ---------- Journey 0.5 — settle the colony (the homeground road) ----------
await step("0.5", "settle: leave the guided battle twice, walkthrough, appointment", async () => {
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
  const walkGone = !(await testIdPresent("walkthrough-card").catch(() => false));
  let apptTaken = false;
  for (let i = 0; i < 10 && !apptTaken; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    apptTaken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (apptTaken) await sleep(2500);
  }
  return pass(`battle left twice around a reload; walkthrough ${walkSeen ? (walkGone ? "completed" : "stood but would not finish") : "did not fire"}; appointment ${apptTaken ? "taken (save flushed)" : "did not stand"}`);
});

// ---------- Journey 1 — seed the kit, step out the door ----------
await step("1.1", "seam-seed: Defense Systems 5 + longeye/graviton/thunder packs + supplies", async () => {
  await seedSave((st) => {
    st.defenseSystemsLevel = 5;
    st.turretPacks = { packs: { "longeye-post": 1, "graviton-turret": 1, "thunder-turret": 1, "chaingun": 1 }, building: [], fielded: [] };
    st.resources = { ...(st.resources ?? {}), supplies: 5000 };
  });
  const saves = await readSave();
  const st = activeState(saves);
  const packs = st.turretPacks?.packs ?? {};
  if (packs["longeye-post"] !== 1 || packs["graviton-turret"] !== 1 || packs["thunder-turret"] !== 1 || packs["chaingun"] !== 1)
    return fail(`pack seed did not land: ${JSON.stringify(packs)}`);
  await leaveStandingBattle();
  await enterColonyTab();
  return pass("seeded on the seam (DS5 unlocks every kind through L5); re-stood battle left again");
});
await step("1.2", "through the door: ground renders; spawn census for the slab", async () => {
  let opened = await openHomeGround();
  if (!opened.ok) {
    // One recovery (runs 4/5 died at this door under box load): a
    // reload re-stands the shell, then the settle road again.
    console.log(`[entry] first attempt failed (${opened.method}) — recovering via reload`);
    await page.send("Page.reload", {}).catch(() => {});
    await sleep(9000);
    await leaveStandingBattle().catch(() => {});
    await enterColonyTab().catch(() => {});
    opened = await openHomeGround();
  }
  if (!opened.ok) return fail(`home ground page never opened (method: ${opened.method})`);
  await sleep(6000);
  await dismissBanners();
  await dismissMeet();
  const head = await evaluate(page, `(() => {
    const page = document.querySelector('[data-testid="home-ground-page"]');
    const header = page?.querySelector('header');
    return { headerText: (header?.innerText || "").replace(/\\s+/g, " ").slice(0, 160), ground: !!document.querySelector('[data-testid="ground-view"]') };
  })()`);
  if (!head.ground) return fail("ground view never mounted");
  const keys = await probeEval(`return Object.keys(g);`);
  const boxes = await probeBoxes();
  const pose = await probePose();
  await writeFile(`${SHOTS}/../census-spawn.json`, JSON.stringify({ keys, pose, boxes }, null, 2));
  await shotHash("s1-spawn");
  const big = (boxes ?? []).filter((b) => (b.h ?? 0) >= 3 || (b.hw ?? 0) >= 4);
  return pass(`header "${head.headerText}" · probe keys ${JSON.stringify(keys)} · ${boxes?.length ?? "?"} boxes; big boxes: ${JSON.stringify(big).slice(0, 300)} · pose ${JSON.stringify(pose)}`);
});
await step("1.3", "calibrate turn/walk conventions off the probe", async () => {
  const ok = await calibrate();
  const pose = await probePose();
  if (!ok || !pose) return fail("probe pose never answered — cannot steer the body shots");
  return pass(`leftDelta sign ${CAL.leftDelta}, forward offset ${CAL.fwdOffset.toFixed(2)} rad; pose now ${JSON.stringify(pose)}`);
});
await step("1.4", "X1 at spawn: bare-distance DOM labels (the frozen '3022 m' hunt)", async () => {
  const labels = await scanDistLabels();
  await writeFile(`${SHOTS}/../x1-spawn.json`, JSON.stringify(labels, null, 2));
  return pass(`${labels.length} bare-distance label(s) in DOM at spawn: ${JSON.stringify(labels).slice(0, 400)}`);
});

// ---------- Journey 2 — deploy each kind, read every consumer ----------
const READS = {};
const plotPos = async (spotId) => {
  const boxes = await probeBoxes();
  if (!boxes) return null;
  const gp = boxes.find((b) => b.id.startsWith("gp-"));
  const bk = boxes.find((b) => b.id === spotId || b.id.includes(spotId)) || boxes.find((b) => b.id.includes("bh-home-0"));
  const t = gp || bk;
  return t ? { x: t.cx, z: t.cz, via: t.id } : null;
};
async function deployAndRead(kind) {
  const out = { kind };
  if (!(await openBuildPanel())) { out.error = "build panel never stood"; return out; }
  const kindBtn = await tapTestId(`ground-build-kind-${kind}`);
  if (!kindBtn) { out.error = `no kind button ground-build-kind-${kind}`; return out; }
  await sleep(600);
  await tapTestId("ground-build-spot-bk-bh-home-0").catch(() => {});
  await sleep(600);
  out.panelBefore = await buildPanelText();
  out.tokenBefore = /\{[a-z]+\}/.test(out.panelBefore ?? "") ? (out.panelBefore.match(/\{[a-z]+\}/g) ?? []) : [];
  await shotHash(`ghost-${kind}`);
  const dep = await tapTestId("ground-build-deploy");
  out.deployBtn = dep ? (dep.disabled ? "disabled" : "tapped") : "missing";
  out.deployedAt = Date.now();
  await sleep(4500);
  const saves = await readSave();
  const st = activeState(saves);
  const f = (st.turretPacks?.fielded ?? []).find((x) => x.kind === kind);
  out.book = f ? { id: f.id, spotId: f.spotId, chair: f.chair, status: f.status, readyAt: f.readyAt } : null;
  out.packLeft = st.turretPacks?.packs?.[kind] ?? 0;
  out.panelAfter = await buildPanelText();
  out.tokenAfter = /\{[a-z]+\}/.test(out.panelAfter ?? "") ? (out.panelAfter.match(/\{[a-z]+\}/g) ?? []) : [];
  out.standingList = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="ground-build-takeoff-"]')].map((b) => b.getAttribute('data-testid')))()`).catch(() => []);
  const boxes = await probeBoxes();
  out.gpBox = (boxes ?? []).find((b) => b.id.startsWith("gp-")) ?? null;
  out.discTurretMarks = await discMarks("ground-radar-turret-");
  out.receiptLine = (out.panelAfter ?? "").split(/(?<=\.)\s+/).find((s) => /receipt|fielded|building|standing up/i.test(s)) ?? null;
  await writeFile(`${SHOTS}/../reads-${kind}.json`, JSON.stringify(out, null, 2));
  return out;
}
const worldReadNote = (r) => `book: ${r.book ? `${r.book.kind}@${r.book.spotId} status=${r.book.status}` : "NONE"} · pack left ${r.packLeft} · standing list ${JSON.stringify(r.standingList)} · scene gp-box: ${r.gpBox ? `${r.gpBox.id}@(${r.gpBox.cx},${r.gpBox.cz}) tex=${r.gpBox.tex} prog=${r.gpBox.prog}` : "NONE"} · disc marks: ${JSON.stringify(r.discTurretMarks)} · tokens: ${JSON.stringify(r.tokenAfter)} · receipt: ${r.receiptLine ?? "(none printed)"}`;
async function bodyShot(kind) {
  // Close the build panel first: with it open, CDP key events land
  // in the panel and the walk starves (run 6 moved ~28 m of ~237 m).
  if (await testIdPresent("ground-build-window")) {
    await tapTestId("ground-build-open").catch(() => {});
    await sleep(800);
  }
  await evaluate(page, `(() => { const c = document.querySelector('[data-testid="ground-view"] canvas'); if (c) { const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } return null; })()`)
    .then(async (pt) => { if (pt && typeof pt === "object") await tap(page, pt.x, pt.y).catch(() => {}); })
    .catch(() => {});
  await sleep(400);
  // Target THIS kind's own gp box (plotPos's first-gp shortcut
  // photographed the Longeye for every kind in run 7).
  const boxesNow = await probeBoxes();
  const own = (boxesNow ?? []).find((b) => b.id.includes(kind));
  const pos = own ? { x: own.cx, z: own.cz, via: own.id } : await plotPos("bk-bh-home-0");
  if (!pos) return { ok: false, note: "no plot position from the probe" };
  let arrived = false;
  for (let i = 0; i < 3 && !arrived; i++) arrived = await goTo(pos.x, pos.z, 6);
  const faced = await turnToward(pos.x, pos.z, 0.13);
  await sleep(500);
  const h = await shotHash(`body-${kind}`);
  const pose = await probePose();
  return { ok: arrived && faced, note: `stood ${pose ? Math.hypot(pos.x - pose.x, pos.z - pose.z).toFixed(1) : "?"}m from ${pos.via} facing it (arrived=${arrived} faced=${faced}); shot ${h}` };
}

await step("T1", "LONGEYE deploy: the tap, the book, the panel — and the world reads", async () => {
  const r = await deployAndRead("longeye-post");
  READS.longeye = r;
  if (r.error) return fail(r.error);
  if (!r.book) return fail(`deploy wrote NO fielded record — the book itself is broken. ${worldReadNote(r)}`);
  if (r.packLeft !== 0) return fail(`pack not spent (left ${r.packLeft}). ${worldReadNote(r)}`);
  if (!r.gpBox || !r.discTurretMarks.length)
    return fail(`BOOK STANDS, WORLD BLIND (the owner's break): ${worldReadNote(r)}`);
  return pass(`book + world agree in-session: ${worldReadNote(r)}`);
});
await step("T1b", "LONGEYE body in frame (walk to the plot, face it)", async () => {
  const s = await bodyShot("longeye-post");
  const r = READS.longeye;
  if (!r?.gpBox) return fail(`no gp- box in the live scene to photograph — body cannot stand. ${s.note}`);
  return s.ok ? pass(s.note) : fail(`navigation fell short: ${s.note}`);
});
await step("T2", "LONGEYE after the 30 s build clock: status flips, world still reads", async () => {
  const r = READS.longeye;
  if (!r?.book) return fail("no longeye book record from T1");
  const waitMs = Math.max(0, 42000 - (Date.now() - r.deployedAt));
  if (waitMs) await sleep(waitMs);
  const panel = await buildPanelText();
  const boxes = await probeBoxes();
  const gp = (boxes ?? []).find((b) => b.id.startsWith("gp-")) ?? null;
  const marks = await discMarks("ground-radar-turret-");
  const saves = await readSave();
  const f = (activeState(saves).turretPacks?.fielded ?? []).find((x) => x.kind === "longeye-post");
  const note = `save status=${f?.status} · panel: ${(panel ?? "").slice(0, 220)} · gp-box prog=${gp?.prog ?? "NONE"} · marks ${JSON.stringify(marks)}`;
  if (!gp || !marks.length) return fail(`after the build clock the world is still blind: ${note}`);
  return pass(note);
});
await step("T3", "GRAVITON deploy: same-session world reads + body", async () => {
  // Walk back toward the door first — a fresh deploy reads cleanest
  // from a neutral stand, and the panel is already open.
  const r = await deployAndRead("graviton-turret");
  READS.graviton = r;
  if (r.error) return fail(r.error);
  if (!r.book) return fail(`deploy wrote NO fielded record. ${worldReadNote(r)}`);
  const s = await bodyShot("graviton-turret");
  if (!r.gpBox || !r.discTurretMarks.length)
    return fail(`BOOK STANDS, WORLD BLIND: ${worldReadNote(r)} · body shot: ${s.note}`);
  return pass(`${worldReadNote(r)} · body: ${s.note}`);
});
await step("T4", "THUNDER deploy + OPTICS recognition + the four-in-one shot", async () => {
  const r = await deployAndRead("thunder-turret");
  READS.thunder = r;
  if (r.error) return fail(r.error);
  if (!r.book) return fail(`deploy wrote NO fielded record. ${worldReadNote(r)}`);
  // Optics: open the rail and read its seats + missing cards.
  const optBtn = await tapTestId("ground-optics-open");
  if (!optBtn) return fail("no Optics open control");
  let railUp = false;
  for (let i = 0; i < 10 && !railUp; i++) { railUp = await testIdPresent("ground-optics-rail"); if (!railUp) await sleep(1200); }
  if (!railUp) return fail("Optics rail never stood");
  const seats = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="ground-optics-seat-"]')].map((e) => e.getAttribute('data-testid')))()`).catch(() => []);
  const missingThunder = await testIdPresent("ground-optics-missing-thunder-turret");
  const s = await bodyShot("thunder-turret");
  // The money shot: build panel (standing list) + optics rail + disc
  // + body in one frame — re-stand the build panel over the view.
  await openBuildPanel().catch(() => {});
  await sleep(700);
  const h = await shotHash("money-four-in-one");
  const note = `${worldReadNote(r)} · optics seats ${JSON.stringify(seats)} · thunder missing-card: ${missingThunder} · body: ${s.note} · money shot ${h}`;
  if (!r.gpBox || !r.discTurretMarks.length) return fail(`BOOK STANDS, WORLD BLIND: ${note}`);
  if (missingThunder || !seats.some((x) => x.includes("gp-"))) return fail(`world reads stand but OPTICS is blind: ${note}`);
  return pass(note);
});
await step("T5", "RE-ENTRY CONTROL: reload, re-enter — the world reads after a fresh scene build", async () => {
  await page.send("Page.reload", {});
  await sleep(8000);
  await leaveStandingBattle();
  await enterColonyTab();
  const opened = await openHomeGround();
  if (!opened.ok) return fail(`home ground did not re-open (method: ${opened.method})`);
  await sleep(6000);
  await dismissBanners();
  await dismissMeet();
  const boxes = await probeBoxes();
  const gpBoxes = (boxes ?? []).filter((b) => b.id.startsWith("gp-"));
  const marks = await discMarks("ground-radar-turret-");
  const optBtn = await tapTestId("ground-optics-open");
  let seats = [];
  if (optBtn) {
    for (let i = 0; i < 10 && !seats.length; i++) {
      seats = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="ground-optics-seat-"]')].map((e) => e.getAttribute('data-testid')))()`).catch(() => []);
      if (!seats.length) await sleep(1200);
    }
  }
  const note = `gp-boxes after re-entry: ${JSON.stringify(gpBoxes.map((b) => b.id))} · disc marks ${JSON.stringify(marks)} · optics seats ${JSON.stringify(seats)}`;
  if (!gpBoxes.length) return fail(`a fresh scene build shows no fielded boxes either: ${note}`);
  return pass(note);
});

// ---------- Journey 3 — the waypoint chain, by the real gesture ----------
const triRead = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-nav-triangle"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { text: e.textContent.trim(), left: e.style.left, x: Math.round(r.x) }; })()`).catch(() => null);
const distOf = (t) => { const m = /(\d[\d,.]*)\s*m/.exec(t ?? ""); return m ? Number(m[1].replace(/,/g, "")) : null; };
await step("N1", "waypoint by the real gesture: disc long-press → offer → Set → every read", async () => {
  const disc = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-radar-disc"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; })()`);
  if (!disc) return fail("no radar disc glass on the HUD to long-press");
  // A NEAR mark: a small offset from the hub (rho ≈ 0.17 of the rim —
  // run 3 pressed at rho ≈ 0.69, ~770 m out on a 1633 m rim, and the
  // offer never stood; whether that was the press or the product is
  // what this instrumented retry decides). Touch first (the game's
  // own input), then mouse; elementFromPoint names what was pressed.
  // Run 6 pressed at rho 0.17 and hit a BUNKER MARK's hit area
  // (ground-radar-bunker-...-hit) — marks sit on the glass and eat
  // the gesture, by design (they are clickable). A player presses
  // glass between marks; the probe does the same: scan a grid for
  // a point whose top element is the disc glass itself.
  let px = disc.x + 10, py = disc.y - 6;
  // POLAR scan: candidate points at glass-rho ~0.35-0.6 (inside the
  // circle — a corner point at rho 1.13 is rightly refused by
  // discTapToScene, run 7's miss), skipping any point covered by a
  // mark's hit area.
  const clean = await evaluate(page, `(() => {
    const e = document.querySelector('[data-testid="ground-radar-disc"]');
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    for (const rho of [0.45, 0.6, 0.35]) {
      for (let a = 0; a < 8; a++) {
        const x = cx + Math.cos(a * Math.PI / 4) * rho * r.width / 2;
        const y = cy + Math.sin(a * Math.PI / 4) * rho * r.height / 2;
        const t = document.elementFromPoint(x, y);
        if (t && (t === e || (e.contains(t) && !(t.getAttribute('data-testid') || '').endsWith('-hit')))) return { x, y, rho };
      }
    }
    return null;
  })()`).catch(() => null);
  if (clean && typeof clean === "object") { px = clean.x; py = clean.y; }
  const topEl = await evaluate(page, `(() => { const t = document.elementFromPoint(${px}, ${py}); return t ? (t.getAttribute('data-testid') || t.tagName) : "none"; })()`).catch(() => "?");
  let offer = false;
  const waitOffer = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await testIdPresent("ground-nav-offer")) return true; await sleep(600); }
    return false;
  };
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: px, y: py, id: 1 }] }).catch(() => {});
  await sleep(1100); // the 520 ms long-press law, with margin
  offer = await waitOffer(2500);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
  let setVia = offer ? "disc-gesture(touch)" : null;
  if (!offer) {
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: px, y: py, button: "left", clickCount: 1 }).catch(() => {});
    await sleep(1100);
    offer = await waitOffer(2500);
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: px, y: py, button: "left", clickCount: 1 }).catch(() => {});
    if (offer) setVia = "disc-gesture(mouse)";
  }
  console.log(`[N1] press at (${px},${py}) on ${topEl}: offer via ${setVia ?? "NEITHER"}`);
  if (offer) {
    const setBtn = await tapTestId("ground-nav-offer-set");
    if (!setBtn) return fail("offer stood but its Set button could not be tapped");
    await sleep(3500);
  } else {
    // The panel's own door: mark-here at the hero's pose. If THIS
    // sets, the store+reads can still be convicted or cleared
    // independently of the glass gesture.
    await ensureRail();
    const navBtn0 = await tapTestId("ground-nav-open");
    if (navBtn0) {
      for (let i = 0; i < 8 && !(await testIdPresent("ground-nav-window")); i++) await sleep(1200);
      const mh = await tapTestId("ground-nav-mark-here").catch(() => null);
      if (mh) { setVia = "nav-mark-here"; await sleep(3500); }
    }
    if (!setVia) return fail(`the long-press never raised the offer (pressed ${topEl} at rho≈0.17, touch AND mouse) and mark-here failed too — THE SET is broken at both doors`);
  }
  const saves = await readSave();
  const st = activeState(saves);
  const book = st.waypoints?.["bh-home"] ?? st.waypoints ?? null;
  const bookN = Array.isArray(book) ? book.length : (book && typeof book === "object" ? Object.keys(book).length : 0);
  // Nav panel read. The mark-here fallback may already have the
  // window standing — ground-nav-open TOGGLES, so tap only when
  // the window is down (run 7 double-toggled it shut and then
  // reported it 'never stood').
  if (!(await testIdPresent("ground-nav-window"))) {
    const navBtn = await tapTestId("ground-nav-open");
    if (!navBtn) return fail("no Nav rail button");
  }
  let navUp = false;
  for (let i = 0; i < 10 && !navUp; i++) { navUp = await testIdPresent("ground-nav-window"); if (!navUp) await sleep(1200); }
  if (!navUp) return fail("Nav window never stood");
  const rows = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="ground-nav-row-"]')].map((e) => e.getAttribute('data-testid')))()`).catch(() => []);
  const navText = await evaluate(page, `(() => { const p = document.querySelector('[data-testid="ground-nav-window"]'); return p ? p.innerText.replace(/\\s+/g, " ").slice(0, 300) : null; })()`).catch(() => null);
  // Disc mark read.
  const wpMarks = await discMarks("ground-radar-waypoint-");
  const wpRange = await evaluate(page, `(() => { const e = [...document.querySelectorAll('[data-testid^="ground-radar-waypoint-"]')].find((x) => x.getAttribute('data-testid').endsWith('-range')); return e ? e.textContent.trim() : null; })()`).catch(() => null);
  // Triangle read (minimal mode).
  await tapTestId("ground-nav-mode-minimal").catch(() => {});
  await sleep(1500);
  const tri0 = await triRead();
  await keyHold("ArrowRight", "ArrowRight", 850);
  await sleep(600);
  const tri1 = await triRead();
  await keyHold("w", "KeyW", 2300);
  await sleep(600);
  const tri2 = await triRead();
  const labels = await scanDistLabels();
  await writeFile(`${SHOTS}/../x1-after-waypoint.json`, JSON.stringify({ labels, tri0, tri1, tri2 }, null, 2));
  await shotHash("n1-nav-set");
  const note = `set via ${setVia} · book: ${bookN} entr(ies) ${JSON.stringify(book).slice(0, 140)} · nav rows ${JSON.stringify(rows)} · nav text "${(navText ?? "").slice(0, 120)}" · disc wp marks ${JSON.stringify(wpMarks)} range=${wpRange} · triangle set→turn→walk: ${JSON.stringify(tri0)} → ${JSON.stringify(tri1)} → ${JSON.stringify(tri2)}`;
  if (!String(setVia).startsWith("disc-gesture")) return fail(`THE SET is broken at the disc gesture (the mark-here door set it instead; store+reads evidence follows): ${note}`);
  if (!bookN) return fail(`the Set wrote NOTHING to the save book: ${note}`);
  if (!rows.length) return fail(`book stands but the NAV PANEL is blind (owner front 2.1): ${note}`);
  if (!wpMarks.length) return fail(`book stands but the DISC MARK is blind (owner front 2.2): ${note}`);
  if (!tri0) return fail(`book stands but the TRIANGLE never stood in minimal mode: ${note}`);
  const turned = tri1 && (tri1.x !== tri0.x || tri1.left !== tri0.left || tri1.text !== tri0.text);
  const walked = tri2 && distOf(tri2.text) !== distOf(tri0.text);
  if (!turned || !walked) return fail(`triangle FROZEN (owner front 2.3): turned=${turned} walked=${walked}: ${note}`);
  return pass(note);
});
await step("N2", "full-mode disc waypoint range changes across a walk", async () => {
  await tapTestId("ground-nav-mode-full").catch(() => {});
  await sleep(1200);
  const rangeOf = () => evaluate(page, `(() => { const e = [...document.querySelectorAll('[data-testid^="ground-radar-waypoint-"]')].find((x) => x.getAttribute('data-testid').endsWith('-range')); return e ? e.textContent.trim() : null; })()`).catch(() => null);
  const r0 = await rangeOf();
  // Face the waypoint roughly via the triangle's lesson: just walk W
  // after turning toward the disc mark — any honest walk changes the
  // range unless we walk exactly perpendicular; turn a little first.
  await keyHold("ArrowLeft", "ArrowLeft", 500);
  await keyHold("w", "KeyW", 2400);
  await sleep(500);
  const r1 = await rangeOf();
  await shotHash("n2-full-mode-walk");
  if (r0 === null) return fail("no waypoint range label on the full disc to begin with");
  if (r0 === r1) return fail(`full-disc waypoint range frozen across a walk: "${r0}" → "${r1}"`);
  return pass(`range "${r0}" → "${r1}" across the walk`);
});

await step("T6", "dry-feed honesty on inspection: the built Thunder's Optics seat stamps its feed state (home plot depot is 0)", async () => {
  // Home plots carry depot 0 by design (home-ground.ts: home guns
  // feed from home stores; stocking a plot depot is a deliberate
  // verb, never done here). The Thunder fielded in T4 stands on
  // bk-bh-home-0 unstocked: its rail seat must SAY it has no feed —
  // the inspection half of Amendment #5's honesty law (the fire
  // half speaks on designate/auto-dry — code evidence in the
  // checkpoint). Optics was left open by T5; re-open if it closed.
  let anySeat = await evaluate(page, `!!document.querySelector('[data-testid^="ground-optics-seat-"]')`).catch(() => false);
  if (!anySeat) { await ensureRail(); await tapTestId("ground-optics-open").catch(() => {}); }
  for (let i = 0; i < 10 && !anySeat; i++) {
    await sleep(1500);
    anySeat = await evaluate(page, `!!document.querySelector('[data-testid^="ground-optics-seat-"]')`).catch(() => false);
  }
  const seatTexts = await evaluate(page, `(() => { const out = {}; for (const el of document.querySelectorAll('[data-testid^="ground-optics-seat-"]')) out[el.getAttribute('data-testid')] = (el.innerText || '').replace(/\n/g, ' | '); return out; })()`).catch(() => ({}));
  const entry = Object.entries(seatTexts ?? {}).find(([id]) => id.startsWith("ground-optics-seat-gp-"));
  if (!entry) return fail(`no gp- seat card stood: ${JSON.stringify(seatTexts)}`);
  const noFeed = /NO FEED/i.test(entry[1]);
  return noFeed
    ? pass(`the built Thunder's seat card reads NO FEED over a 0 depot — inspection honesty proven: "${entry[1]}"`)
    : fail(`seat card text was "${entry[1]}" — expected NO FEED over an unstocked home depot`);
});
await step("F1", "FOREIGN GROUND (Amendment #5): on a beachhead the colony holds nothing on, the panel offers free placement — no refusal — and a chaingun stands in-session", async () => {
  // Road: home ground → reload back to the shell (T5's proven road;
  // walking home across a fought field starved in run 6) → Cradle →
  // beachhead tab (first war front; the drive colony holds no
  // bunker there) → Take the ground → Build.
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(9000);
  await leaveStandingBattle().catch(() => {});
  // The reload may restore the ground page itself (presence
  // return) — then the shell tabs do not exist and the only road
  // out is the door walk. Walk home if we are standing on ground.
  if (await testIdPresent("home-ground-page")) {
    await dismissMeet().catch(() => {});
    await walkHome().catch(() => {});
    await sleep(2000);
  }
  const tabOk = await waitTestId("nav-tab-beachhead", 45000);
  if (!tabOk) return fail("beachhead tab never stood after leaving home ground");
  await tapTestId("nav-tab-beachhead");
  const doorOk = await waitTestId("beachhead-take-ground", 30000);
  if (!doorOk) return fail("the beachhead page never offered Take the ground");
  await tapTestId("beachhead-take-ground");
  const groundOk = await waitTestId("ground-build-open", 60000);
  if (!groundOk) return fail("never stood on the foreign ground (no build chair)");
  await sleep(4000);
  await dismissBanners();
  await dismissMeet();
  if (!(await openBuildPanel())) return fail("build panel never stood abroad");
  const panelText = await buildPanelText();
  const refusalGone = !/hold no bunker|only on ground you hold/i.test(panelText ?? "");
  const freeOffered = await testIdPresent("ground-build-freepos");
  await shotHash("f1-foreign-panel");
  const kindBtn = await tapTestId("ground-build-kind-chaingun");
  if (!kindBtn) return fail(`chaingun row absent abroad; freeOffered=${freeOffered} refusalGone=${refusalGone}; panel: ${(panelText ?? "").slice(0, 200)}`);
  // Free placement seeds its ground point when the panel opens; the
  // deploy button enables once it lands.
  let enabled = false;
  for (let i = 0; i < 10 && !enabled; i++) {
    enabled = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="ground-build-deploy"]'); return !!b && !b.disabled; })()`).catch(() => false);
    if (!enabled) await sleep(1200);
  }
  if (!enabled) return fail(`free deploy never enabled abroad; freeOffered=${freeOffered} refusalGone=${refusalGone}`);
  const dep = await tapTestId("ground-build-deploy");
  if (!dep || dep.disabled) return fail("free deploy button missing/disabled at tap time");
  await sleep(4500);
  const saves = await readSave();
  const st = activeState(saves);
  const rec = (st.turretPacks?.fielded ?? []).find((x) => x.kind === "chaingun");
  const boxes = await probeBoxes();
  const boxHere = rec ? (boxes ?? []).find((b) => b.id === `gp-${rec.id}`) : null;
  const panelText2 = await buildPanelText();
  await shotHash("f1-foreign-deployed");
  const note = `abroad: refusal text gone=${refusalGone}, free placement offered=${freeOffered}, record=${rec ? `spot ${rec.spotId} groundPos ${JSON.stringify(rec.groundPos ?? null)}` : "NONE"}, in-session gp- box=${boxHere ? `${boxHere.id} @(${boxHere.cx},${boxHere.cz})` : "NONE"}; panel after: ${(panelText2 ?? "").slice(0, 140).replace(/\n/g, " | ")}`;
  if (!rec || !rec.groundPos || !boxHere) return fail(`FOREIGN DEPLOY INCOMPLETE: ${note}`);
  if (!refusalGone) return fail(`deployed abroad but the refusal text still prints: ${note}`);
  return pass(note);
});

console.log("\n===== TURRET + NAV DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
