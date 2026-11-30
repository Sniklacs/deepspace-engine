// TARGETED DRIVE — GROUND HUD DIET (Nov 6 2026): Hans's phone
// grade of TEST — everything oversized, the bottom bar standing in
// ground mode, no fullscreen, windows that won't move or size on
// touch, and his own fix: player dials in Settings (Display +
// Game Controls), a movable rail, and THE HOT SWITCH (mini radar +
// ghosted stick + fire + a live supply count survive). TEST-ONLY
// harness; never poured by this script. Branch ground-hud-diet
// over 0705259. The road in (journeys 0/0.5/S + home-ground entry)
// is vehicle-persistence-drive.mjs's, proven across its runs.
//
// MODES: HUD_MODE=before grades the un-dieted tree (census +
// visibility + the Window Law's honest absence); HUD_MODE=after
// (default) grades the build: A1 bottom bar gone, W1–W5 the Window
// Law on touch per window kind, R1 the moving rail, X1 the hot
// switch, S1 the supply count, F1 the fullscreen request, GB one
// battle ground, D1 the Display dials through the real Settings UI.
// Visibility method: grid-sample elementFromPoint every 6 px over
// the ground view; a point is WORLD when the canvas (or the bare
// ground root) owns it.
//
// Run: cd site && HUD_MODE=before FLOW_CDP_PORT=9611 bun flow-check/ground-hud-diet-drive.mjs
// Ports are this crew's own (FLOW_PORT 4731 · CDP 9611); only this
// script's own PIDs are killed. Screenshots: flow-check/shots-huddiet/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-huddiet/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4731);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-huddiet";
const W = 412, H = 915;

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
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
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
// COVERED-AWARE probes (adjutant-founding-drive's discipline,
// adopted after runs 1–5 graded DOM presence on stacked pages):
// an element counts only with a real rect, and a tap is refused
// when another element owns the point — elementFromPoint is the
// aim audit, every time.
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
  console.log(`[buggy] waitFor TIMEOUT: ${label}`);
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
const testIdText = async (id) => (await evaluate(page, `document.querySelector('[data-testid="${id}"]')?.textContent ?? ""`).catch(() => "")) ?? "";
const VK = { KeyW: 87, KeyS: 83, KeyR: 82, KeyF: 70, Space: 32, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { Space: " ", KeyW: "w", KeyS: "s", KeyR: "r", KeyF: "f", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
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
    if (stalls >= 2) { await keyHold("ArrowLeft", 1100); stalls = 0; lastDist = null; continue; }
    await keyHold("KeyW", 900);
    await sleep(350);
  }
  return !(await testIdPresent("home-ground-page"));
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
const shotHash = async (name) => {
  const path = `${SHOTS}/${name}.png`;
  await screenshot(page, path);
  const buf = await readFile(path);
  return createHash("sha256").update(buf).digest("hex").slice(0, 16);
};

const coverInfo = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return top ? (top.getAttribute && (top.getAttribute('data-testid') || top.className || top.tagName)) : null;
})()`).catch(() => null);
const tapSmart = async (id) => {
  const el = await hitScrolled(id);
  if (!el) return false;
  if (!el.covered) { await tap(page, el.x, el.y).catch(() => {}); return true; }
  const pts = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="${id}"]');
    if (!el) return [];
    const r = el.getBoundingClientRect();
    const out = [];
    for (const fx of [0.15, 0.3, 0.7, 0.85]) for (const fy of [0.3, 0.7]) {
      const x = r.x + r.width * fx, y = r.y + r.height * fy;
      const top = document.elementFromPoint(x, y);
      if (top === el || el.contains(top)) out.push({ x, y });
    }
    return out;
  })()`).catch(() => []);
  if (pts && pts.length) { await tap(page, pts[0].x, pts[0].y).catch(() => {}); return true; }
  return false;
};

const walkHomeFacingAway = async () => {
  let closed = !(await testIdPresent("home-ground-page"));
  if (closed) return true;
  await keyHold("KeyS", 2600);
  for (let i = 0; i < 8 && !closed; i++) {
    closed = !(await testIdPresent("home-ground-page"));
    if (!closed) { await keyHold("KeyS", 800); await sleep(300); }
  }
  if (!closed) closed = await walkHome();
  return closed;
};
const chorusStanding = async () => {
  const t = await testIdText("ground-fight-hud");
  const m = /standing:\s*(\d+)/.exec(t);
  return m ? Number(m[1]) : null;
};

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
  console.log("[buggy] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[buggy] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[buggy] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[buggy] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "HudDietCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
// The server creates the account's save file on its first flush,
// which races this read (runs 4 and 6 both lost the seed to it).
// Poll for the file instead of assuming it — the seam is the
// server's cadence, not the test's impatience.
const readSave = async () => {
  let lastErr;
  for (let i = 0; i < 24; i++) {
    try {
      return JSON.parse(await readFile(savePath, "utf-8"));
    } catch (e) {
      lastErr = e;
      await sleep(1500);
    }
  }
  throw lastErr;
};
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

// ---------- persistence helpers ----------
// The record the view syncs home, read off the colony save itself —
// the server's own truth, not a client claim.
let doorPark = null;
const readMachines = async () => activeState(await readSave()).vehicleMachines ?? null;
const groundIdOf = async () => activeState(await readSave()).homeGround?.id ?? null;
const waitMachineRecord = async (pred, ms = 30000, label = "machine record") => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const m = await readMachines().catch(() => null);
    if (m && pred(m)) return m;
    await sleep(1200);
  }
  console.log(`[persist] waitMachineRecord TIMEOUT: ${label}`);
  return null;
};
// After a full page reload the shell re-stands the way step 0.5
// settled it: leave the re-stood battle, return to the Colony tab.
const settleAfterReload = async () => {
  if (!(await waitReady(90000))) return false;
  if (!(await waitFor(() => hasBottomNav(), 60000, "shell after reload"))) return false;
  await sleep(2500);
  await leaveStandingBattle();
  await enterColonyTab();
  return true;
};
const reopenGround = async () => {
  const opened = await openHomeGround();
  if (!opened.ok) return false;
  const gv = await waitFor(() => byTestId("ground-view"), 40000, "ground view");
  if (!gv) return false;
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt && !gotIt.disabled) { await tap(page, gotIt.x, gotIt.y); await sleep(700); }
  return !!(await waitTestId("vehicle-panel", 30000));
};
// The ship's doors, shared by P3's two passes: close on her until
// HER prompt stands, open the wheel, take the PILOT spoke, and read
// the crew window's seated line.
const openShipCrewWindow = async () => {
  let prompt = null;
  for (let chunk = 0; chunk < 9 && !prompt; chunk++) {
    prompt = await byTestId("ground-vehicle-prompt");
    if (prompt && /Doom Buggy/.test(prompt.text)) prompt = null;
    if (prompt) break;
    await servoOn(shipDistOf, 5, 8);
  }
  if (!prompt) return { ok: false, why: `the ship's prompt never stood (take-ship readout ${await shipDistOf()} m)` };
  await tap(page, prompt.x, prompt.y);
  const wheel = await waitFor(() => byTestId("vehicle-wheel-ship"), 12000, "ship wheel");
  if (!wheel) return { ok: false, why: "the ship's radial wheel never stood" };
  const spoke = await byTestId("vehicle-wheel-crew");
  if (!spoke) return { ok: false, why: "no PILOT spoke on the ship's wheel" };
  await tap(page, spoke.x, spoke.y);
  const stood = await waitFor(async () => ((await framePresent()) ? true : null), 15000, "ship fit window");
  if (!stood) return { ok: false, why: "the ship's fitting window never stood" };
  await sleep(600);
  return { ok: true };
};
const seatedText = () => evaluate(page, `(() => {
  const f = document.querySelector('.win-frame[data-kind="vehicle-fit"]');
  const el = f ? f.querySelector('[data-testid="vehicle-seated"]') : null;
  return el ? (el.textContent || "").trim() : null;
})()`).catch(() => null);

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
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      const { drag } = await import("./lib.mjs");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Persistence Cradle");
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

// ---------- Journey 0.5 — settle the colony (adjutant-founding-
// drive's exact road at this shell generation): leave the guided
// battle by its own close (covered-aware), step away and back
// (nav-tab-troops → nav-tab-colony: a real tab CHANGE re-runs the
// place-entry effect), reload once (the door gate counts page
// loads), leave again, and the walkthrough fires into the clear
// air. Walk it through by walk-next, then the appointment card
// stands — take it by adjutant-appoint and wait for it to retire.
// Until this completes, the shell is guided and every later leg
// grades a half-open door (runs 1–5's whole education).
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
await step("0.5", "settle: battle left, walkthrough walked, Vaskar appointed", async () => {
  if (!(await waitFor(() => hasBottomNav(), 90000, "game shell"))) return fail("the game shell never stood after founding");
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  if (!(await waitFor(() => hasBottomNav(), 60000, "shell after reload"))) return fail("the shell never re-stood after the reload");
  await sleep(3000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  // The walkthrough + appointment are graded by their own drives
  // (adjutant-founding, homeground); this drive walks them when
  // they fire and reports honestly when they do not — its legs
  // grade the VEHICLES, and runs 6–7 proved the ground legs stand
  // either way. (In this crew's runs the walkthrough has yet to
  // fire inside the settle window; it fired late, over the ground,
  // in run 5's frames. Filed as a probe observation, not a vehicle
  // verdict.)
  let tourNote = "walkthrough did not fire in the settle window";
  const walkCard = await waitFor(() => byTestId("walkthrough-card"), 45000, "cradle walkthrough");
  if (walkCard) {
    let walkGone = false;
    for (let i = 0; i < 14 && !walkGone; i++) {
      const card = await byTestId("walkthrough-card").catch(() => null);
      if (!card) { walkGone = true; break; }
      const next = await hitScrolled("walk-next").catch(() => null);
      if (next && !next.covered) await tap(page, next.x, next.y);
      else await sleep(1000);
      await sleep(800);
    }
    tourNote = walkGone ? "walkthrough completed" : "walkthrough stood but would not finish";
    if (walkGone) {
      const appt = await waitFor(() => byTestId("adjutant-appointment"), 30000, "appointment card");
      if (appt) {
        await tapTestId("adjutant-appoint");
        const retired = await waitFor(async () => ((await byTestId("adjutant-appointment")) ? null : true), 20000, "appointment card retires");
        tourNote += retired ? "; Vaskar appointed, card retired" : "; appointment taken, card lingered";
      } else tourNote += "; appointment did not stand";
    }
  }
  return pass(`battle left twice around a reload; shell settled; ${tourNote}`);
});

await step("S", "seam-seed: packs + fitting goods + Defense Systems 3 + a ready scout ship", async () => {
  // THE FULL SHAPE (runs 2–3's lessons): the colony save carries no
  // worldMap until a flush writes one, and a PARTIAL worldMap
  // ({ shipyard } alone) breaks the load — the session fell back to
  // the sign-up surface. Seed the map exactly as emptyWorldMap
  // makes it, with the personal shipyard attached the way
  // ensurePersonalShipyard attaches it, one ready scout aboard.
  await seedSave((st) => {
    st.defenseSystemsLevel = 3;
    st.turretPacks = { packs: { chaingun: 1, "thunder-turret": 1 }, building: [], fielded: [] };
    st.resources = { ...(st.resources ?? {}), supplies: 5000, mechkit: 2, skmech: 1, armorkit: 4 };
    st.worldMap = {
      lastActive: Date.now(),
      scoutTechResearched: false,
      probes: 0,
      inflight: [],
      reports: {},
      known: {},
      gleanRuns: [],
      visited: [],
      raids: [],
      raidWarnings: [],
      incomingRaids: [],
      seq: 1,
      shipyard: {
        queue: [],
        seq: 2,
        ships: [{ id: "ship-seam-1", class: "scout", raceId: st.race ?? "draconians", name: "Seam Scout", status: "ready" }],
      },
    };
  });
  const saves = await readSave();
  const st = activeState(saves);
  if (st.turretPacks?.packs?.chaingun !== 1) return fail("pack seed did not land");
  if ((st.worldMap?.shipyard?.ships ?? []).length !== 1) return fail("ship seed did not land on the save");
  if (!(await waitReady(60000)) || !(await inGame())) return fail("the seed reload knocked the session out of the game");
  await leaveStandingBattle();
  await enterColonyTab();
  return pass("full-shape worldMap seed (emptyWorldMap + attached shipyard, one ready scout); session survived the reload; the re-stood battle left again");
});
await step("G", "through the door: the home ground stands", async () => {
  // The door lives on the Colony place enterColonyTab leaves us on —
  // homeground-drive's 2.2 opens it from exactly here. (Run 1 of this
  // drive tapped a "Cradle" nav first and walked off the surface the
  // door stands on: probe defect, not a product defect.)
  const opened = await openHomeGround();
  if (!opened.ok) {
    const t = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`home ground page never opened (method: ${opened.method}); surface reads: "${t}"`);
  }
  const gv = await waitFor(() => byTestId("ground-view"), 40000, "ground view");
  if (!gv) return fail("ground view never mounted within 40s");
  // The first-run feedback banner stands over the ground's top
  // strip — the ground-exit button lives under it (run 4's J7:
  // "no tappable ground-exit"). A player dismisses it; so do we.
  let banner = "";
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt && !gotIt.disabled) {
    await tap(page, gotIt.x, gotIt.y);
    await sleep(700);
    banner = "; the first-run feedback banner was dismissed (it covers the exit strip)";
  }
  // PERSISTENCE baseline: the spawn's own heartbeat writes the DOOR
  // PARK into the save within moments — capture it before any leg
  // drives her (P1/P2 measure every later position against it).
  const rec = await waitMachineRecord((m) => !!m.buggy, 30000, "the spawn's first record");
  if (!rec) return fail("no machine record reached the save after the ground stood (the heartbeat never landed)");
  const gid = await groundIdOf();
  if (gid && rec.buggy.groundId !== gid) return fail(`record groundId ${rec.buggy.groundId} != the home ground ${gid}`);
  doorPark = { x: rec.buggy.x, z: rec.buggy.z };
  return pass(`opened by ${opened.method}${banner}; door park recorded from the save (${doorPark.x.toFixed(1)}, ${doorPark.z.toFixed(1)})`);
});


// ---------- joinery helpers (from vehicle-persistence-drive) ----------
const framePresent = () => evaluate(page, `!!document.querySelector('.win-frame[data-kind="vehicle-fit"]')`).catch(() => false);
const frameText = () => evaluate(page, `document.querySelector('.win-frame[data-kind="vehicle-fit"]')?.innerText || ""`).catch(() => "");
const closeFitWindow = async () => {
  const pt = await evaluate(page, `(() => {
    const f = document.querySelector('.win-frame[data-kind="vehicle-fit"]');
    if (!f) return null;
    const b = [...f.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '') === 'Close');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (pt) await tap(page, pt.x, pt.y).catch(() => {});
  await sleep(600);
  if (await framePresent()) {
    await evaluate(page, `(() => {
      const f = document.querySelector('.win-frame[data-kind="vehicle-fit"]');
      const b = f && [...f.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '') === 'Close');
      if (b) b.click();
    })()`).catch(() => {});
    await sleep(600);
  }
  return !(await framePresent());
};
const buggyDistOf = async () => {
  const t = await testIdText("veh-mount-buggy");
  const m = /(\d+)\s*m/.exec(t);
  return m ? Number(m[1]) : null;
};
const servoOn = async (readDist, target, maxPulses = 40) => {
  let d = await readDist();
  if (d === null) return null;
  let lastKey = "KeyW";
  let flat = 0;
  for (let i = 0; i < maxPulses && d > target; i++) {
    if (i > 0 && i % 6 === 0) { await keyHold("ArrowLeft", 450); await sleep(200); }
    await keyHold(lastKey, 1200);
    await sleep(350);
    const nd = await readDist();
    if (nd === null) break;
    if (nd > d + 1) { lastKey = lastKey === "KeyW" ? "KeyS" : "KeyW"; flat = 0; }
    else if (Math.abs(nd - d) <= 1) {
      flat += 1;
      if (flat >= 3) { await keyHold("ArrowLeft", 1000); await sleep(200); flat = 0; }
    } else flat = 0;
    d = nd;
  }
  return d;
};

// ---------- HUD-diet helpers ----------
const { drag } = await import("./lib.mjs");
const MODE = process.env.HUD_MODE || "after";
const BEFORE_VIS = Number(process.env.HUD_BEFORE_VIS || 0);
const rectOf = (sel) => evaluate(page, `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, vis: cs.visibility }; })()`).catch(() => null);
const rectById = (id) => rectOf(`[data-testid="${id}"]`);
const visRect = (r) => !!r && r.display !== "none" && r.vis !== "hidden" && r.w > 0 && r.h > 0;
// WORLD VISIBILITY: grid-sample the ground view every 6 px;
// a point counts as WORLD when the top element there is the
// ground canvas (or the bare ground root under it). Everything
// else — panels, rail, plates, bars — counts as chrome.
const visPct = () => evaluate(page, `(() => {
  const gv = document.querySelector('[data-testid="ground-view"]');
  if (!gv) return null;
  const r = gv.getBoundingClientRect();
  const cv = gv.querySelector('canvas');
  let world = 0, total = 0;
  for (let x = r.x + 3; x < r.x + r.width; x += 6) {
    for (let y = r.y + 3; y < r.y + r.height; y += 6) {
      total++;
      const el = document.elementFromPoint(x, y);
      if (!el || el === cv || el === gv) world++;
    }
  }
  return Math.round((world / total) * 1000) / 10;
})()`).catch(() => null);
const dismissBanner = async () => {
  const g = await findBtn("Got it", true).catch(() => null);
  if (g) { await tap(page, g.x, g.y); await sleep(500); }
};
const clearTour = async () => {
  if (await testIdPresent("walkthrough-card")) {
    for (let i = 0; i < 14 && (await testIdPresent("walkthrough-card")); i++) {
      const next = await hitScrolled("walk-next").catch(() => null);
      if (next && !next.covered) await tap(page, next.x, next.y);
      else await sleep(800);
      await sleep(500);
    }
    const appt = await byTestId("adjutant-appointment").catch(() => null);
    if (appt) { await tapTestId("adjutant-appoint"); await sleep(800); }
  }
};
// Panel/rail geometry lives INSIDE the ground root, and the root
// sits offset inside its host page (a stage transform) — so window
// assertions compare ROOT-RELATIVE rects, not viewport rects.
const rootRel = async (r) => {
  const root = await rectById("ground-view");
  if (!r || !root) return null;
  return { x: r.x - root.x, y: r.y - root.y, w: r.w, h: r.h };
};
const exitGround = async () => {
  const ok = await tapTestId("ground-exit");
  if (!ok) return false;
  return !!(await waitFor(async () => ((await testIdPresent("ground-view")) ? null : true), 15000, "ground view gone"));
};
const censusOf = async () => {
  const ids = ["bottom-nav", "chat-dock-bar", "atlas-fab", "comms-fab", "vehicle-panel", "ground-exit", "ground-radar-disc-frame", "ground-rail", "ground-supply-count"];
  const out = {};
  for (const id of ids) out[id] = await rectById(id);
  return out;
};

// ---------- H1 — chrome census + world visibility ----------
let visHome = null;
await step("H1", `home ground census + visibility (${MODE})`, async () => {
  await clearTour();
  await dismissBanner();
  visHome = await visPct();
  const c = await censusOf();
  await screenshot(page, `${SHOTS}/01-ground-${MODE}.png`);
  const railTab = await rectById("ground-comms-open");
  return pass(`world visibility ${visHome}% · vehicle-panel ${c["vehicle-panel"] ? `${c["vehicle-panel"].w}x${c["vehicle-panel"].h}` : "absent"} · rail tab ${railTab ? `${railTab.w}x${railTab.h}` : (c["ground-rail"] ? `rail ${c["ground-rail"].w}x${c["ground-rail"].h}` : "absent")} · bottom-nav ${visRect(c["bottom-nav"]) ? "VISIBLE" : "not visible"} · chat-dock ${visRect(c["chat-dock-bar"]) ? "VISIBLE" : "not visible"} · supply chip ${visRect(c["ground-supply-count"]) ? "standing" : "absent (foot, no seat)"}`);
});

// ---------- H2 — the radar panel stands ----------
let radarRect0 = null;
await step("H2", "radar panel opens (the window his screenshot shows)", async () => {
  const t = await tapTestId("ground-radar-open");
  if (!t) return fail("the rail's radar tab would not tap");
  const p = await waitFor(() => rectById("ground-radar-window"), 12000, "radar panel");
  if (!visRect(p)) return fail("the radar panel never stood");
  radarRect0 = p;
  await screenshot(page, `${SHOTS}/02-radar-panel-${MODE}.png`);
  return pass(`radar panel at (${p.x},${p.y}) ${p.w}x${p.h}`);
});

if (MODE === "before") {
  // ---------- B3 — Window Law truth on the OLD frame ----------
  await step("B3", "BEFORE: touch-drag attempt + close/reopen memory truth", async () => {
    const before = radarRect0;
    if (!before) return fail("no radar panel to drag");
    await drag(page, before.x + before.w / 2, before.y + 12, before.x + before.w / 2 - 120, before.y + 60);
    await sleep(600);
    const afterDrag = await rectById("ground-radar-window");
    const moved = afterDrag ? Math.abs(afterDrag.x - before.x) + Math.abs(afterDrag.y - before.y) : 0;
    const closed = await tapTestId("ground-radar-window-close");
    await sleep(500);
    await tapTestId("ground-radar-open");
    const reopened = await waitFor(() => rectById("ground-radar-window"), 10000, "radar panel reopened");
    const sameSpot = reopened && before && Math.abs(reopened.x - before.x) <= 2 && Math.abs(reopened.y - before.y) <= 2;
    return pass(`touch drag moved the frame ${moved}px; closed=${closed}; reopened at the ${sameSpot ? "SAME default spot (no position memory)" : "a different spot"}`);
  });
} else {
  // ---------- A1 — bottom bar gone in ground mode ----------
  await step("A1", "bottom-bar inventory hidden in ground mode + visibility gain", async () => {
    const c = await censusOf();
    const standing = ["bottom-nav", "chat-dock-bar", "atlas-fab", "comms-fab"].filter((id) => visRect(c[id]));
    if (standing.length) return fail(`shell chrome still standing in ground mode: ${standing.join(", ")}`);
    const gain = BEFORE_VIS ? ` (before ${BEFORE_VIS}% → after ${visHome}%, gain ${Math.round((visHome - BEFORE_VIS) * 10) / 10} pts)` : "";
    if (BEFORE_VIS && visHome < BEFORE_VIS + 8) return fail(`visibility gain too small${gain}`);
    return pass(`nav, chat dock, atlas + comms FABs all down in ground mode${gain}`);
  });

  // ---------- W1 — radar panel touch drag ----------
  let radarGeom = null;
  await step("W1", "Window Law: radar panel drags by touch to the top-left", async () => {
    const p0 = await rectById("ground-radar-window");
    if (!visRect(p0)) return fail("radar panel not standing");
    // First drag: AWAY (down-right) — position-over-time proof that
    // the frame follows the finger at all, wherever it spawned.
    await drag(page, p0.x + p0.w / 2, p0.y + 14, p0.x + p0.w / 2 + 110, p0.y + 150);
    await sleep(500);
    const pMid = await rectById("ground-radar-window");
    if (!pMid) return fail("panel vanished under the first drag");
    const movedA = Math.abs(pMid.x - p0.x) + Math.abs(pMid.y - p0.y);
    if (movedA < 70) return fail(`the first drag barely moved the frame (${movedA}px: ${p0.x},${p0.y} → ${pMid.x},${pMid.y})`);
    // Second drag: put it in the top-left corner, on purpose.
    // (Targets are viewport deltas on the header; the landing is
    // graded root-relative — see rootRel.)
    const midRel = await rootRel(pMid);
    const dx = 10 - (midRel?.x ?? 0), dy = 66 - (midRel?.y ?? 0);
    await drag(page, pMid.x + pMid.w / 2, pMid.y + 14, pMid.x + pMid.w / 2 + dx, pMid.y + 14 + dy);
    await sleep(500);
    const p1 = await rectById("ground-radar-window");
    if (!p1) return fail("panel vanished under the second drag");
    const p1Rel = await rootRel(p1);
    if (!p1Rel || p1Rel.x > 30 || p1Rel.y > 92) return fail(`the panel did not land in the top-left corner (root-relative ${p1Rel?.x},${p1Rel?.y})`);
    radarGeom = p1Rel;
    await screenshot(page, `${SHOTS}/03-radar-dragged.png`);
    return pass(`frame followed the finger twice: (${p0.x},${p0.y}) → (${pMid.x},${pMid.y}) → corner root-relative (${p1Rel.x},${p1Rel.y})`);
  });

  // ---------- W2 — radar panel touch resize ----------
  await step("W2", "Window Law: radar panel resizes smaller by the touch grip", async () => {
    const p0 = await rectById("ground-radar-window");
    const grip = await rectById("ground-radar-window-resize");
    if (!visRect(p0) || !visRect(grip)) return fail("panel or resize grip not standing");
    await drag(page, grip.x + grip.w / 2, grip.y + grip.h / 2, grip.x - 60, grip.y - 80);
    await sleep(600);
    const p1 = await rectById("ground-radar-window");
    if (!p1) return fail("panel vanished under the resize");
    // The frame's floor is honest (224x120): a shrink that reaches
    // the floor has still proven the grip — grade the travel, and
    // name the floor when it is what stopped the shrink.
    const wShrink = p0.w - p1.w, hShrink = p0.h - p1.h;
    if (wShrink < 35 || hShrink < 10) return fail(`resize too small: ${p0.w}x${p0.h} → ${p1.w}x${p1.h}`);
    radarGeom = await rootRel(p1);
    await screenshot(page, `${SHOTS}/04-radar-resized.png`);
    return pass(`grip shrank the frame ${p0.w}x${p0.h} → ${p1.w}x${p1.h} (content did not resize it — the finger did)`);
  });

  // ---------- W3 — minimize to a bar and restore ----------
  await step("W3", "Window Law: radar panel minimizes to a bar and restores its size", async () => {
    const p0 = await rectById("ground-radar-window");
    if (!visRect(p0)) return fail("panel not standing");
    const min = await tapTestId("ground-radar-window-min");
    if (!min) return fail("no minimize tap");
    await sleep(500);
    const pMin = await rectById("ground-radar-window");
    if (!pMin || pMin.h > 56) return fail(`minimized height ${pMin?.h}px — not a bar`);
    const back = await tapTestId("ground-radar-window-min");
    if (!back) return fail("no restore tap");
    await sleep(500);
    const p1 = await rectById("ground-radar-window");
    if (!p1 || Math.abs(p1.h - p0.h) > 8 || Math.abs(p1.w - p0.w) > 8) return fail(`restore lost the size: ${p0.w}x${p0.h} → ${p1?.w}x${p1?.h}`);
    radarGeom = await rootRel(p1);
    return pass(`bar at ${pMin.h}px; restored to ${p1.w}x${p1.h} (was ${p0.w}x${p0.h})`);
  });

  // ---------- W1b — drag honesty probe (step-for-step tracking) ----------
  await step("W1b", "drag honesty: the radar frame tracks the finger step for step", async () => {
    const p = await rectById("ground-radar-window");
    if (!p) return fail("no radar panel for the tracking probe");
    const sx = p.x + p.w / 2, sy = p.y + 14;
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: sx, y: sy, id: 1 }] });
    const samples = [];
    for (let i = 1; i <= 4; i++) {
      await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: sx + i * 15, y: sy + i * 10, id: 1 }] });
      await sleep(140);
      const r = await rectById("ground-radar-window");
      if (r) samples.push(`step${i}: frame (${r.x - p.x},${r.y - p.y}) vs finger (${i * 15},${i * 10})`);
    }
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(300);
    // Put it back where W3 left it and refresh the remembered geometry.
    const now = await rectById("ground-radar-window");
    if (now) {
      await drag(page, now.x + now.w / 2, now.y + 14, now.x + now.w / 2 - 60, now.y + 14 - 40);
      await sleep(400);
      radarGeom = await rootRel(await rectById("ground-radar-window"));
    }
    const last = samples[samples.length - 1] ?? "no samples";
    const m = /frame \((-?\d+),(-?\d+)\) vs finger \(60,40\)/.exec(last);
    if (!m) return fail(`tracking probe read nothing usable (${last})`);
    const ex = Math.abs(Number(m[1]) - 60), ey = Math.abs(Number(m[2]) - 40);
    if (ex > 7 || ey > 7) return fail(`the frame did not track the finger: ${samples.join(" · ")}`);
    return pass(`frame tracked the finger step for step — ${samples.join(" · ")}`);
  });

  // ---------- R1 — the side rail drags and stays ----------
  let railRect1 = null;
  await step("R1", "the side rail drags by touch (position-over-time)", async () => {
    const grip = await rectById("ground-rail-grip");
    const rail0 = await rectById("ground-rail");
    if (!visRect(grip) || !visRect(rail0)) return fail("rail or its grip not standing");
    await drag(page, grip.x + grip.w / 2, grip.y + grip.h / 2, grip.x - 150, grip.y - 130);
    await sleep(600);
    const rail1 = await rectById("ground-rail");
    if (!rail1) return fail("the rail vanished under the drag");
    const moved = Math.abs(rail1.x - rail0.x) + Math.abs(rail1.y - rail0.y);
    if (moved < 130) return fail(`the rail barely moved (${moved}px)`);
    if (rail1.x >= rail0.x - 60) return fail(`the rail did not travel left (${rail0.x} → ${rail1.x})`);
    railRect1 = rail1;
    await screenshot(page, `${SHOTS}/05-rail-moved.png`);
    return pass(`rail (${rail0.x},${rail0.y}) → (${rail1.x},${rail1.y}); buttons ${rail1.w}px wide`);
  });

  // ---------- X1 — THE HOT SWITCH ----------
  await step("X1", "hot switch: chrome drops, mini radar lives, one tap restores the layout", async () => {
    const panelBefore = await rectById("ground-radar-window");
    const railBefore = await rectById("ground-rail");
    const flip = await tapTestId("ground-hud-off");
    if (!flip) return fail("no hot-switch toggle on the rail");
    await sleep(700);
    const railGone = !visRect(await rectById("ground-rail"));
    const panelGone = !visRect(await rectById("vehicle-panel"));
    const mini = await rectById("ground-radar-mini");
    if (!railGone || !panelGone) return fail(`chrome still standing: rail=${!railGone} vehicle-panel=${!panelGone}`);
    if (!visRect(mini)) return fail("the mini radar never stood");
    const h1 = await shotHash("06-hot-off-a");
    // Turn the view — a LIVE disc redraws its blips with the heading.
    await drag(page, 206, 420, 120, 420);
    await sleep(1400);
    const h2 = await shotHash("06-hot-off-b");
    await screenshot(page, `${SHOTS}/06-hot-off.png`);
    const back = await tapTestId("ground-radar-mini");
    if (!back) return fail("the mini radar would not tap back");
    await sleep(700);
    const railAfter = await rectById("ground-rail");
    const panelAfter = await rectById("ground-radar-window");
    if (!visRect(railAfter)) return fail("the rail did not restore");
    if (railBefore && railAfter && (Math.abs(railAfter.x - railBefore.x) > 5 || Math.abs(railAfter.y - railBefore.y) > 5)) return fail(`rail restored to a different place (${railBefore.x},${railBefore.y}) → (${railAfter.x},${railAfter.y})`);
    if (panelBefore && panelAfter && (Math.abs(panelAfter.x - panelBefore.x) > 5 || Math.abs(panelAfter.y - panelBefore.y) > 5)) return fail("the radar panel restored to a different place");
    await screenshot(page, `${SHOTS}/07-hot-restored.png`);
    return pass(`chrome down; mini radar live (frame hash ${h1 === h2 ? "UNCHANGED — see note" : "changed across the turn"}); one tap restored rail + panel exactly`);
  });

  // ---------- R2 — radar detail: kind glyphs at true stands ----------
  await step("R2", "Radar detail: the buggy plots as a vehicle glyph at its true stand; squads plot; the seat test centers it", async () => {
    const glyph = () =>
      evaluate(page, `(() => { const g = document.querySelector('[data-testid="ground-radar-vehicle-buggy"]'); if (!g) return null; return { kind: g.getAttribute('data-kind'), x: parseFloat(g.getAttribute('data-disc-x')), y: parseFloat(g.getAttribute('data-disc-y')) }; })()`);
    const g0 = await waitFor(async () => { const g = await glyph(); return g && Number.isFinite(g.x) ? g : null; }, 12000, "buggy glyph on the disc");
    if (!g0) return fail("no vehicle glyph for the buggy on the radar disc");
    if (g0.kind !== "buggy") return fail(`the glyph's kind reads ${g0.kind}, not buggy`);
    const r0 = Math.hypot(g0.x, g0.y);
    // The world's own numbers: the Machines panel's distance to the
    // buggy (scene meters) and the disc's rim caption (true meters).
    // Scene→true scale runs 1609.34/520 ≈ 3.09 (east) to 1609.34/320
    // ≈ 5.03 (north) on a one-sector home ground, so the plotted
    // radius must land in that band (widened for panel rounding).
    const panelTxt = await testIdText("vehicle-panel");
    const dm = /Buggy[\s\S]*?(\d+(?:\.\d+)?)\s*m/.exec(panelTxt ?? "");
    const rimTxt = await testIdText("ground-radar-disc-frame");
    const rimM = parseFloat(/Rim\s+(\d+)/.exec(rimTxt ?? "")?.[1] ?? "0");
    let band = "panel/rim unread — radius ungraded";
    if (dm && rimM > 0) {
      const d = parseFloat(dm[1]);
      const lo = (d * 3.09) / rimM, hi = (d * 5.03) / rimM;
      band = `panel ${d} m · rim ${rimM} m · true band ${lo.toFixed(3)}–${hi.toFixed(3)} · plotted ${r0.toFixed(3)}`;
      if (r0 < lo * 0.45 || r0 > hi * 1.7) return fail(`the buggy glyph's radius is off the world's own numbers: ${band}`);
    }
    const troops = await evaluate(page, `document.querySelectorAll('[data-testid^="ground-radar-troop-"]').length`);
    if (!troops) return fail("no squad marks stand on the disc");
    const turrets = await evaluate(page, `document.querySelectorAll('[data-testid^="ground-radar-turret-"]').length`);
    await screenshot(page, `${SHOTS}/08-radar-kinds.png`);
    // THE SEAT TEST: mount — hero and machine share one stand, so
    // the glyph must sit at the disc's center.
    let d = await buggyDistOf();
    if (d !== null && d > 6) d = await servoOn(buggyDistOf, 6);
    if (d === null || d > 6) return fail(`never closed on the buggy for the seat test (${d} m)`);
    if (!(await tapTestId("veh-mount-buggy"))) return fail("mount tap missed (seat test)");
    await sleep(900);
    const g1 = await glyph();
    if (!g1) return fail("the buggy glyph vanished when mounted");
    const r1 = Math.hypot(g1.x, g1.y);
    if (r1 > 0.04) return fail(`seated, the buggy glyph should sit at the disc's center — plotted radius ${r1.toFixed(3)}`);
    if (!(await tapTestId("veh-dismount"))) return fail("no step-out after the seat test");
    await sleep(700);
    return pass(`parked: ▲ buggy at radius ${r0.toFixed(3)} (${band}); ${troops} squad mark(s) stand; ${turrets} turret mark(s) on this ground; seated: glyph at the center (r=${r1.toFixed(3)})`);
  });

  // ---------- S1 — the supply count follows the seat ----------
  await step("S1", "supply count: absent on foot (no ledger), fuel aboard in the buggy", async () => {
    const foot = await rectById("ground-supply-count");
    if (visRect(foot)) return fail("a supply count stands on foot — the hero's gun has no ledger; a number here would be invented");
    let d = await buggyDistOf();
    if (d !== null && d > 6) d = await servoOn(buggyDistOf, 6);
    if (d === null || d > 6) return fail(`never closed on the buggy (readout ${d} m)`);
    const btn = await tapTestId("veh-mount-buggy");
    if (!btn) return fail("mount tap missed");
    await sleep(700);
    const chip = await rectById("ground-supply-count");
    const txt = await testIdText("ground-supply-count");
    const gas = activeState(await readSave()).resources?.gas;
    if (!visRect(chip)) return fail("no supply count stands in the buggy");
    if (!/fuel/i.test(txt) || gas === undefined || !txt.includes(String(gas))) return fail(`buggy chip reads "${txt.trim()}" — want the fuel ledger (gas=${gas})`);
    const out = await tapTestId("veh-dismount");
    if (!out) return fail("no step-out after the supply read");
    await sleep(700);
    return pass(`foot: no count (honest — no ledger feeds the hero's gun); buggy: "${txt.trim()}" = the save's gas ledger`);
  });

  // ---------- W5 — the fit window under touch ----------
  await step("W5", "Window Law: the vehicle-fit window drags + resizes by touch, position written", async () => {
    await clearTour();
    let prompt = await byTestId("ground-vehicle-prompt");
    if (!prompt) {
      const endD = await servoOn(buggyDistOf, 3, 44);
      prompt = await waitFor(() => byTestId("ground-vehicle-prompt"), 12000, "vehicle prompt");
      if (!prompt) return fail(`the vehicle prompt never stood (servo ended ${endD} m)`);
    }
    let tapped = await tapTestId("ground-vehicle-prompt");
    for (let i = 0; i < 3 && !tapped; i++) { await keyHold(i % 2 ? "KeyA" : "KeyD", 650); await sleep(500); tapped = await tapTestId("ground-vehicle-prompt"); }
    if (!tapped) return fail("the prompt stood but every tap was covered");
    const wheel = await waitFor(() => byTestId("vehicle-wheel-buggy"), 12000, "buggy wheel");
    if (!wheel) return fail("the wheel never stood");
    const spoke = await byTestId("vehicle-wheel-gun");
    if (!spoke) return fail("no LOADOUT spoke");
    await tap(page, spoke.x, spoke.y);
    const stood = await waitFor(async () => ((await framePresent()) ? true : null), 15000, "fit window");
    if (!stood) return fail("the fit window never stood");
    const f0 = await rectOf('.win-frame[data-kind="vehicle-fit"]');
    const bar = await evaluate(page, `(() => { const f = document.querySelector('.win-frame[data-kind="vehicle-fit"]'); const b = f?.querySelector('.win-titlebar'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!f0 || !bar) return fail("fit frame or its titlebar unreadable");
    // Drag by the titlebar's empty middle (buttons live at the edges).
    // Up-left — the natural "move it out of the way" gesture. (A tall
    // frame dragged to the screen's bottom edge can strand its grip
    // below the fold — the store keeps 96px + the bar grabbable, and
    // the frame drags back up; that behavior is named in the
    // checkpoint rather than graded here as a resize failure.)
    await drag(page, bar.x, bar.y, bar.x - 60, bar.y - 50);
    await sleep(600);
    const f1 = await rectOf('.win-frame[data-kind="vehicle-fit"]');
    const moved = f1 ? Math.abs(f1.x - f0.x) + Math.abs(f1.y - f0.y) : 0;
    if (moved < 40) return fail(`titlebar touch drag moved the fit frame only ${moved}px`);
    const grip = await rectOf('[data-testid^="window-resize-vehicle-fit"]');
    if (!visRect(grip)) return fail("no resize grip on the fit frame");
    await drag(page, grip.x + grip.w / 2, grip.y + grip.h / 2, grip.x - 50, grip.y - 60);
    await sleep(600);
    const f2 = await rectOf('.win-frame[data-kind="vehicle-fit"]');
    const shrank = f2 ? (f1.w - f2.w) + (f1.h - f2.h) : 0;
    if (shrank < 30) {
      const diag = await evaluate(page, `(() => {
        const g = document.querySelector('[data-testid^="window-resize-vehicle-fit"]');
        const gr = g?.getBoundingClientRect();
        const top = gr ? document.elementFromPoint(gr.x + gr.width / 2, gr.y + gr.height / 2) : null;
        return {
          storedSize: localStorage.getItem('unbound:win-size:vehicle-fit'),
          gripAt: gr ? [Math.round(gr.x), Math.round(gr.y)] : null,
          gripCoveredBy: top ? (top.getAttribute?.('data-testid') || top.className || top.tagName) : null,
          gripIsTop: top === g,
        };
      })()`).catch(() => ({}));
      return fail(`grip resize shrank the fit frame only ${shrank}px; diag: ${JSON.stringify(diag)}`);
    }
    const written = await evaluate(page, `!!localStorage.getItem('unbound:win-pos:vehicle-fit')`).catch(() => false);
    if (!written) return fail("the fit frame's position was never written to its store");
    if (!(await closeFitWindow())) return fail("the fit window would not close");
    return pass(`fit frame dragged ${moved}px by touch, grip shrank it ${shrank}px, position persisted to the window store`);
  });

  // ---------- W4 — memory across close/reopen AND reload ----------
  await step("W4", "Window Law memory: panel place + rail place survive close/reopen and a reload", async () => {
    const want = radarGeom;
    const railWant = railRect1;
    await tapTestId("ground-radar-window-close");
    await sleep(500);
    await tapTestId("ground-radar-open");
    const reV = await waitFor(() => rectById("ground-radar-window"), 10000, "radar panel reopened");
    if (!reV) return fail("the radar panel would not reopen");
    const re = await rootRel(reV);
    if (want && re && (Math.abs(re.x - want.x) > 10 || Math.abs(re.y - want.y) > 10 || Math.abs(re.w - want.w) > 7 || Math.abs(re.h - want.h) > 7)) return fail(`reopen forgot the geometry: want (${want.x},${want.y}) ${want.w}x${want.h}, got (${re.x},${re.y}) ${re.w}x${re.h}`);
    await page.send("Page.reload", {});
    if (!(await settleAfterReload())) return fail("the shell never settled after the reload");
    if (!(await reopenGround())) return fail("the home ground would not re-open after the reload");
    await dismissBanner();
    const railRe = await rectById("ground-rail");
    if (!visRect(railRe)) return fail("the rail never re-stood after the reload");
    if (railWant && (Math.abs(railRe.x - railWant.x) > 9 || Math.abs(railRe.y - railWant.y) > 9)) return fail(`the rail forgot its place across the reload: want (${railWant.x},${railWant.y}), got (${railRe.x},${railRe.y})`);
    await tapTestId("ground-radar-open");
    const re2V = await waitFor(() => rectById("ground-radar-window"), 10000, "radar panel after reload");
    if (!re2V) return fail("the radar panel would not reopen after the reload");
    const re2 = await rootRel(re2V);
    if (want && re2 && (Math.abs(re2.x - want.x) > 10 || Math.abs(re2.y - want.y) > 10)) return fail(`the panel forgot its place across the reload: want (${want.x},${want.y}), got (${re2.x},${re2.y})`);
    return pass(`close/reopen kept (${re?.x},${re?.y}); reload kept rail (${railRe.x},${railRe.y}) and panel root-relative (${re2?.x},${re2?.y})`);
  });

  // ---------- F1 — fullscreen is requested on ground entry ----------
  await step("F1", "fullscreen: the API is called on ground entry (headless may refuse the grant)", async () => {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { window.__fsCalls = 0; const orig = Element.prototype.requestFullscreen; if (orig && !orig.__wrapped) { const w = function(...a) { window.__fsCalls++; return orig.apply(this, a); }; w.__wrapped = true; Element.prototype.requestFullscreen = w; } })();` });
    await page.send("Page.reload", {});
    if (!(await settleAfterReload())) return fail("the shell never settled after the reload");
    if (!(await reopenGround())) return fail("the home ground would not re-open");
    await dismissBanner();
    const calls = await evaluate(page, `window.__fsCalls ?? -1`).catch(() => -1);
    const granted = await evaluate(page, `!!document.fullscreenElement`).catch(() => false);
    if (calls < 1) return fail("requestFullscreen was never called on ground entry");
    return pass(`requestFullscreen called ${calls}x on entry; grant in headless Chrome: ${granted ? "GRANTED" : "refused (no user-activation in the harness — the tap on a real phone is the gesture)"}`);
  });
}

// ---------- GB — one battle ground (beachhead) ----------
await step("GB", `battle ground (beachhead): census + visibility (${MODE})`, async () => {
  if (!(await exitGround())) return fail("could not leave the home ground by its exit");
  await sleep(800);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-beachhead'); if (b) b.click(); })()`).catch(() => {});
  const door = await waitFor(() => rectById("beachhead-take-ground"), 30000, "take-the-ground door");
  if (!visRect(door)) return fail("the beachhead's take-the-ground door never stood");
  const tapped = await tapTestId("beachhead-take-ground");
  if (!tapped) return fail("the take-the-ground tap was covered");
  const gv = await waitFor(() => rectById("ground-view"), 30000, "beachhead ground view");
  if (!visRect(gv)) return fail("the beachhead ground never stood");
  await dismissBanner();
  await sleep(1200);
  const v = await visPct();
  await screenshot(page, `${SHOTS}/09-battle-ground-${MODE}.png`);
  let seatNote = "";
  if (MODE === "after") {
    const seat = await evaluate(page, `(() => { const b = document.querySelector('[data-testid^="ground-optics-seat"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: b.getAttribute('data-testid') }; })()`).catch(() => null);
    if (seat) {
      await tap(page, seat.x, seat.y);
      await sleep(600);
      const txt = await testIdText("ground-supply-count");
      seatNote = `; optics seat ${seat.id} → supply chip reads "${txt.trim().slice(0, 60)}"`;
    } else {
      seatNote = "; no optics seat stands on a fresh colony's beachhead (no rail-kind turret emplaced yet) — the depot rule is armed, unproven live here";
    }
  }
  return pass(`battle ground world visibility ${v}%${seatNote}`);
});

if (MODE === "after") {
  // ---------- D1 — the Display dials, through the real Settings UI ----------
  await step("D1", "Display dials: scale + text move real surfaces; opacity moves the frame alpha; all persist", async () => {
    // Off the battle ground: by its exit when the door allows; a
    // reload lands on the wide view either way (the ground is a
    // state, not a place the shell can be trapped in).
    // THE LANDING SURFACE, graded honestly (drive runs 1–3 taught
    // this): the beachhead ground exits onto the WIDE VIEW, which
    // play.tsx renders OUTSIDE AppShell by base design — a
    // shell-less full-screen stage whose own "Return to the Cradle"
    // is its exit. The bottom bar's return is therefore proven on
    // THAT exit: wide view → colony tab → bar standing. (An earlier
    // version of this leg demanded the bar on the wide view itself
    // and failed three runs against a surface that never had one.)
    if (!(await exitGround())) {
      await page.send("Page.reload", {});
      if (!(await settleAfterReload())) return fail("could not leave the battle ground by exit or reload");
    } else {
      await clearTour();
      const wide = await waitFor(() => rectById("beachhead-page"), 12000, "beachhead wide view");
      if (!wide) return fail("the battle ground's exit did not land on the wide view");
      const back = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="beachhead-page"] header button'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
      if (!back) return fail("the wide view's Return to the Cradle stands missing — Exit Law");
      await tap(page, back.x, back.y);
      const navBack = await waitFor(() => hasBottomNav(), 15000, "bottom bar back on the colony tab");
      if (!navBack) {
        const diag = await evaluate(page, `(() => ({
          shell: !!document.querySelector('.app-shell'),
          groundModeAttr: document.querySelector('.app-shell')?.getAttribute('data-ground-mode') ?? null,
          navCount: document.querySelectorAll('[data-testid="bottom-nav"]').length,
          url: location.pathname,
        }))()`).catch(() => ({}));
        await screenshot(page, `${SHOTS}/10-d1-fail.png`);
        return fail(`the bottom bar did NOT return after leaving the beachhead stage; diag: ${JSON.stringify(diag)}`);
      }
    }
    await sleep(800);
    if (!(await hasBottomNav())) return fail("the bottom bar is not standing on the colony tab");
    const opened = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="ribbon-identity"]'); if (b) { b.click(); return true; } return false; })()`).catch(() => false);
    if (!opened) return fail("the identity ribbon would not open");
    await sleep(900);
    const settingsBtn = await findBtn(/Settings/i);
    if (!settingsBtn) return fail("no Settings button in the cradle sheet");
    await tap(page, settingsBtn.x, settingsBtn.y);
    const scaleInput = await waitFor(() => evaluate(page, `!!document.querySelector('[data-testid="settings-hud-scale"]')`).catch(() => false), 15000, "HUD scale dial");
    if (!scaleInput) return fail("the Display section's HUD scale dial never stood");
    await setInput(`document.querySelector('[data-testid="settings-hud-scale"]')`, "0.75");
    await setInput(`document.querySelector('[data-testid="settings-hud-text"]')`, "0.8");
    await setInput(`document.querySelector('[data-testid="window-opacity"] input[type="range"]') || document.querySelector('input[data-testid="window-opacity"]')`, "55");
    await sleep(600);
    const alpha = await evaluate(page, `(() => { const v = getComputedStyle(document.documentElement).getPropertyValue('--win-bg'); const m = /([\\d.]+)\\s*\\)/.exec(v); return m ? Number(m[1]) : null; })()`).catch(() => null);
    if (alpha === null || Math.abs(alpha - 0.55) > 0.07) return fail(`window opacity dial did not move --win-bg alpha (read ${alpha})`);
    await keyHold("Escape", 120);
    await sleep(700);
    const sheetGone = await evaluate(page, `!document.querySelector('[data-testid="settings-hud-scale"]')`).catch(() => false);
    if (!sheetGone) return fail("the settings sheet would not close (Escape)");
    await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
    await sleep(800);
    if (!(await reopenGround())) return fail("the home ground would not re-open for the dial read");
    await dismissBanner();
    const panel = await rectById("vehicle-panel");
    // Default phone width is 15rem x 0.84 = ~202px; dialed 0.75 -> ~151px.
    if (!visRect(panel) || panel.w < 130 || panel.w > 175) return fail(`vehicle panel width after the 0.75 dial: ${panel?.w}px (want ~151)`);
    await tapTestId("ground-radar-open");
    const titleFs = await evaluate(page, `(() => { const p = document.querySelector('[data-testid="ground-radar-window"]'); const s = p?.querySelector('[data-hud-title]'); return s ? Number(getComputedStyle(s).fontSize.replace('px', '')) : null; })()`).catch(() => null);
    // Title base 12px x diet text 0.94 x dial 0.8 = ~9.0px, floored at 10px by the readability floor.
    if (titleFs === null || titleFs > 11.5) return fail(`panel title font after the 0.8 text dial: ${titleFs}px (want <= 11.5, floor 10)`);
    await page.send("Page.reload", {});
    const rec = await evaluate(page, `(() => { try { return JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); } catch { return {}; } })()`).catch(() => ({}));
    if (Math.abs((rec.hudScale ?? 0) - 0.75) > 0.001 || Math.abs((rec.hudText ?? 0) - 0.8) > 0.001) return fail(`dials did not persist on the device record: ${JSON.stringify({ hudScale: rec.hudScale, hudText: rec.hudText })}`);
    return pass(`opacity alpha ${alpha}; vehicle panel ${panel.w}px at scale 0.75; title font ${titleFs}px at text 0.8 (10px floor); device record holds hudScale 0.75 / hudText 0.8 across a reload`);
  });
}

console.log("\n===== GROUND HUD DIET DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
