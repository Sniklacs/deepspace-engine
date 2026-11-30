// TARGETED DRIVE — VEHICLE PERSISTENCE (Nov 6 2026): the machines
// stand where you left them. TEST-ONLY harness; never poured by this
// script. Branch vehicle-persistence over dca9c47. The road in
// (journeys 0/0.5/S/G) and the field-fitting legs (F1–F5) are
// vehicle-joinery-drive.mjs's, proven across its runs; the P legs
// are this build's own.
//
// THE JOURNEY, all through the real UI on a fresh account:
//   0.x sign up → found → settle so the home record exists.
//   S   seam-seed: chaingun + thunder packs, fitting goods, Defense
//       Systems 3, supplies, ONE ready scout ship.
//   F1–F5 fit the buggy in the field (the joinery's legs): driver
//       seated, rack loaded, thunder mount + tier-2 plate — the
//       standing buggy re-dresses.
//   P1  park her FAR: drive ~9 s out, stop, step out — and the
//       parked record lands in the colony save (vehicleMachines),
//       ground-matched, > 25 m from the door park the spawn wrote.
//   P2  RELOAD the page: re-enter the ground — she stands at the
//       parked spot (the panel's distance reads the far park, not
//       the 8.5 m door park), the prompt stands at her, and mounted
//       she wears the fit (Thunder on the rack).
//   P3  the ship: seat a pilot at her wheel, the record carries him;
//       reload again — her crew window still reads him seated.
//   P4  degradation: delete vehicleMachines from the save → reload
//       → the door park behaves as it always did; then a CORRUPT
//       block (junk types) → reload → the ground still stands, door
//       park, no new exceptions.
//
// The module's promises (sanitize, mid-flight rule, hull honesty)
// are pinned in src/game/vehicle-persistence.test.ts; this drive
// proves the live road: the record crosses the real server save
// (vehicleMachinesSyncFn) and a real page reload.
//
// Run: cd site && FLOW_CDP_PORT=9607 FLOW_PORT=4607 bun flow-check/vehicle-persistence-drive.mjs
// Ports are this crew's own (FLOW_PORT 4607 · CDP 9607); only this
// script's own PIDs are killed. Screenshots: flow-check/shots-persistence/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-persistence/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4607);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-vehicle-persistence";
const W = 390, H = 844;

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
const ACCOUNT = "PersistCrew" + String(Date.now()).slice(-6);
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

// ---------- joinery helpers ----------
const framePresent = () => evaluate(page, `!!document.querySelector('.win-frame[data-kind="vehicle-fit"]')`).catch(() => false);
const frameText = () => evaluate(page, `document.querySelector('.win-frame[data-kind="vehicle-fit"]')?.innerText || ""`).catch(() => "");
const readFits = async () => activeState(await readSave()).vehicleFits ?? null;
const panelText = () => testIdText("vehicle-panel");
const speedKmh = async () => {
  const t = await testIdText("veh-speed");
  return Number(/(\d+)\s*km\/h/.exec(t)?.[1] ?? 0);
};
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
const shipDistOf = async () => {
  const t = await testIdText("veh-take-ship");
  const m = /(\d+)\s*m/.exec(t);
  return m ? Number(m[1]) : null;
};
// Walk the hero on a panel readout until it reads at most `target`
// metres (the twin drives' servo: flip on rise, rotate kick every
// 6) — plus a plateau escape (run 2's lesson: a straight-line servo
// oscillates against a building wall forever when the distance
// merely plateaus; three flat pulses earn a long turn).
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
const driveMaxKmh = async (ms = 8000) => {
  await keyDown("KeyW");
  let max = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await sleep(650);
    max = Math.max(max, await speedKmh());
  }
  await keyUp("KeyW");
  return max;
};
const waitStopped = async () => {
  for (let i = 0; i < 16; i++) {
    if ((await speedKmh()) === 0) return true;
    await sleep(700);
  }
  return false;
};

// ---------- J0 — baseline pace, bare machine ----------
let baselineKmh = 0;
await step("J0", "baseline: mount the bare buggy and read her unplated pace", async () => {
  if (!(await waitTestId("vehicle-panel", 30000))) return fail("no vehicle panel on the home ground");
  let d = await buggyDistOf();
  // Target 6, not 9: the panel readout ROUNDS — a servo that stops
  // at "9 m" can stand 9.5 m out, past the mount gate, and the
  // honest answer to the tap is the "walk to it" note (run 3's J0:
  // tap landed, mode never stood, the guidance strip said exactly
  // that). Margin inside the gate is the probe's job.
  if (d !== null && d > 6) d = await servoOn(buggyDistOf, 6);
  if (d === null || d > 6) return fail(`never closed on the buggy (readout ${d} m)`);
  const btn = await tapTestId("veh-mount-buggy");
  if (!btn) return fail("mount tap missed");
  await sleep(600);
  if (!(await testIdPresent("veh-speed"))) return fail("buggy mode never stood");
  baselineKmh = await driveMaxKmh(5000);
  await shotHash("00-baseline-drive");
  if (!(await waitStopped())) return fail("she never settled back to a stop");
  const out = await tapTestId("veh-dismount");
  if (!out) return fail("no step-out after the baseline drive");
  await sleep(700);
  // Foot mode must actually stand (the mount button returns) — a
  // landed tap on a covered "Step out" would otherwise poison J1
  // silently (runs 2–3's open question, answered here either way).
  if (!(await waitTestId("veh-mount-buggy", 10000))) return fail("foot mode never returned after the step-out (no mount button)");
  if (baselineKmh <= 10) return fail(`baseline pace never rose (max ${baselineKmh} km/h) — the drive itself is unproven`);
  return pass(`bare buggy drove; max pace ${baselineKmh} km/h (unplated reference); stepped out to foot mode`);
});

// ---------- J1 — the prompt at the machine, the wheel ----------
await step("F1", "standing at the buggy offers her wheel; the tap opens it", async () => {
  // After the baseline drive the hero stands where he stepped out —
  // beside the buggy. If the prompt is not already standing, close
  // the last metres on the mount readout.
  // Late surfaces first (the twin drives' warning): a walkthrough
  // card that fired late, over the ground, eats the keys the servo
  // walks with. Walk it off if it stands, and SAY so in the note.
  let lateCard = "";
  if (await testIdPresent("walkthrough-card")) {
    for (let i = 0; i < 14 && (await testIdPresent("walkthrough-card")); i++) {
      const next = await hitScrolled("walk-next").catch(() => null);
      if (next && !next.covered) await tap(page, next.x, next.y);
      else await sleep(800);
      await sleep(500);
    }
    lateCard = " (a late walkthrough card stood over the ground and was walked off first)";
    const appt = await byTestId("adjutant-appointment").catch(() => null);
    if (appt) { await tapTestId("adjutant-appoint"); await sleep(800); }
  }
  let prompt = await byTestId("ground-vehicle-prompt");
  if (!prompt) {
    const trace = [];
    const traced = async () => { const d = await buggyDistOf(); trace.push(d); return d; };
    const endD = await servoOn(traced, 3, 44);
    prompt = await waitFor(() => byTestId("ground-vehicle-prompt"), 12000, "vehicle prompt");
    if (!prompt) {
      const diag = await evaluate(page, `(() => {
        const p = document.querySelector('[data-testid="ground-vehicle-prompt"]');
        const wrap = p ? p.parentElement : null;
        return {
          promptEl: !!p, promptDisplay: wrap ? getComputedStyle(wrap).display : "no-wrap",
          mountText: document.querySelector('[data-testid="veh-mount-buggy"]')?.textContent ?? "no-mount-btn",
          card: !!document.querySelector('[data-testid="walkthrough-card"]'),
        };
      })()`).catch(() => ({}));
      await screenshot(page, `${SHOTS}/j1-diag.png`).catch(() => {});
      return fail(`the vehicle prompt never stood at the buggy${lateCard}; servo ended at ${endD} m; trace: ${trace.filter((x) => x !== null).slice(0, 18).join("→")}; diag: ${JSON.stringify(diag)}`);
    }
  }
  if (!/Doom Buggy/.test(prompt.text)) return fail(`the prompt names the wrong machine: "${prompt.text.trim().slice(0, 60)}"`);
  await shotHash("01-prompt-at-buggy");
  // Coverage-checked tap, not raw coordinates: at this park the
  // prompt pill's center can sit under the Machines panel (run 3's
  // frame shows the overlap) — a raw tap then lands on the panel.
  // If covered, sidestep a pace (the camera reframes) and retry.
  let promptTapped = await tapTestId("ground-vehicle-prompt");
  for (let i = 0; i < 3 && !promptTapped; i++) {
    await keyHold(i % 2 ? "KeyA" : "KeyD", 650);
    await sleep(500);
    promptTapped = await tapTestId("ground-vehicle-prompt");
  }
  if (!promptTapped) return fail("the prompt stood but every tap was covered (Machines panel overlap)");
  const wheel = await waitFor(() => byTestId("vehicle-wheel-buggy"), 12000, "buggy wheel");
  if (!wheel) return fail("the radial wheel never stood for the buggy");
  await shotHash("02-wheel-buggy");
  return pass(`prompt "${prompt.text.trim().slice(0, 40)}" → the buggy's wheel stands at the machine${lateCard}`);
});

// ---------- J2 — LOADOUT spoke → the fitting window, field context ----------
await step("F2", "LOADOUT spoke opens the fitting window in field context", async () => {
  const spoke = await byTestId("vehicle-wheel-gun");
  if (!spoke) return fail("no LOADOUT spoke on the wheel");
  await tap(page, spoke.x, spoke.y);
  const stood = await waitFor(async () => ((await framePresent()) ? true : null), 15000, "fit window frame");
  if (!stood) return fail("the vehicle-fit window never stood");
  if (await testIdPresent("vehicle-wheel-buggy")) return fail("the wheel lingered after the spoke opened the window");
  const txt = await frameText();
  if (!/In the field/.test(txt)) return fail(`the window does not read field context: "${txt.replace(/\s+/g, " ").slice(0, 140)}"`);
  await shotHash("03-fit-window-field");
  return pass("window stands at the buggy, field note showing (gates armed)");
});

// ---------- J3 — seat the driver ----------
let driverId = null;
await step("F3", "crew: seat the engineer leader as the buggy's driver", async () => {
  const saves = await readSave();
  const st = activeState(saves);
  const eng = (st.leaders ?? []).find((l) => /engineer/i.test(l.specialty ?? "") || /senna/i.test(l.name ?? ""));
  if (!eng) return fail(`no engineer leader in the save roster: ${JSON.stringify((st.leaders ?? []).map((l) => [l.id, l.name, l.specialty]))}`);
  driverId = eng.id;
  const tab = await tapTestId("vehicle-tab-crew");
  if (!tab) return fail("no crew tab in the fit window");
  await sleep(500);
  const seat = await tapTestId(`vehicle-seat-${driverId}`);
  if (!seat) return fail(`no seat button for ${driverId} (${eng.name}) in the crew section`);
  await sleep(900);
  const fits = await readFits();
  if (fits?.buggy?.driverId !== driverId) return fail(`the save's buggy driver is ${fits?.buggy?.driverId}, want ${driverId}`);
  return pass(`${eng.name} (${driverId}) seated as driver — the save carries it`);
});

// ---------- J4 — the rack ----------
await step("F4", "rack: skmech, the thunder pack and two plate kits aboard", async () => {
  const tab = await tapTestId("vehicle-tab-rack");
  if (!tab) return fail("no rack tab in the fit window");
  await sleep(500);
  if (!(await tapTestId("vehicle-load-resource-skmech"))) return fail("no skmech load row");
  await sleep(600);
  if (!(await tapTestId("vehicle-load-pack-thunder-turret"))) return fail("no thunder pack load row");
  await sleep(600);
  if (!(await tapTestId("vehicle-load-resource-armorkit"))) return fail("no armorkit load row");
  await sleep(600);
  if (!(await tapTestId("vehicle-load-resource-armorkit"))) return fail("the second armorkit load tap missed");
  await sleep(900);
  const fits = await readFits();
  const rack = fits?.buggy?.rack ?? [];
  const have = (type, id) => rack.filter((e) => e.type === type && e.id === id).reduce((n, e) => n + (e.qty ?? 1), 0);
  if (have("resource", "skmech") < 1) return fail(`skmech not aboard: ${JSON.stringify(rack)}`);
  if (have("pack", "thunder-turret") < 1) return fail(`thunder pack not aboard: ${JSON.stringify(rack)}`);
  if (have("resource", "armorkit") < 2) return fail(`armorkit aboard ${have("resource", "armorkit")}, want 2: ${JSON.stringify(rack)}`);
  return pass("the rack carries skmech ×1, thunder pack ×1, armorkit ×2 (save-verified)");
});

// ---------- J5 — fit gun + plating in the field; the standing buggy re-dresses ----------
await step("F5", "fit the thunder mount and tier-2 plating in the field; the standing buggy wears them", async () => {
  const gtab = await tapTestId("vehicle-tab-gun");
  if (!gtab) return fail("no gun tab in the fit window");
  await sleep(500);
  if (!(await tapTestId("vehicle-gun-thunder-turret"))) return fail("no thunder fit row in the gun section");
  await sleep(900);
  const atab = await tapTestId("vehicle-tab-armor");
  if (!atab) return fail("no armor tab in the fit window");
  await sleep(500);
  if (!(await tapTestId("vehicle-tier-2"))) return fail("no tier-2 row in the armor section");
  await sleep(900);
  const result = await testIdText("vehicle-fit-result");
  const fits = await readFits();
  if (fits?.buggy?.gunKind !== "thunder-turret") return fail(`save gunKind is ${fits?.buggy?.gunKind}, want thunder-turret (result: "${result.replace(/\s+/g, " ").slice(0, 120)}")`);
  if ((fits?.buggy?.tier ?? 0) !== 2) return fail(`save plating tier is ${fits?.buggy?.tier}, want 2`);
  if (!(await closeFitWindow())) return fail("the fit window would not close back to the ground");
  if (!(await testIdPresent("ground-view"))) return fail("the ground is gone after closing the window");
  // THE LIVE READ: mount — the panel must show the rack carrying
  // the thunder pack (applyBuggyFit dressed the standing machine
  // when the record changed; she was never respawned).
  const btn = await tapTestId("veh-mount-buggy");
  if (!btn) return fail("mount tap missed after the fitting");
  await sleep(700);
  const panel = await panelText();
  if (!/on the rack/i.test(panel)) return fail(`the mounted panel does not show a loaded rack: "${panel.replace(/\s+/g, " ").slice(0, 180)}"`);
  if (!/Thunder/i.test(panel)) return fail(`the rack carries something else: "${panel.replace(/\s+/g, " ").slice(0, 180)}"`);
  await shotHash("04-mounted-fitted");
  const out = await tapTestId("veh-dismount");
  if (!out) return fail("no step-out after the fitted read");
  await sleep(600);
  return pass("field fits landed in the save (thunder mount, tier 2); the standing buggy re-dressed — her rack rides the thunder pack");
});

// ---------- P1 — park her far; the record lands in the save ----------
let farPark = null;
await step("P1", "drive the fitted buggy far out, park — the save's record follows her", async () => {
  if (!doorPark) return fail("step G left no door park baseline");
  // Mount and drive out — 9 s of throttle (the J9 lesson: a walled
  // straight push can stall, so a short park earns a second leg).
  const driveOut = async (ms) => {
    let d = await buggyDistOf();
    if (d !== null && d > 9) d = await servoOn(buggyDistOf, 9);
    if (d === null || d > 9) return { ok: false, why: `never closed on the buggy for the park drive (readout ${d} m)` };
    if (!(await tapTestId("veh-mount-buggy"))) return { ok: false, why: "mount tap missed for the park drive" };
    await sleep(600);
    if (!(await testIdPresent("veh-speed"))) return { ok: false, why: "buggy mode never stood" };
    // Straight out: she now parks on CLEARED ground (the old door
    // park sat inside the command center's collision rect — a hard
    // pin no input could escape; see the pin pins in
    // vehicle-persistence.test.ts). Heading π from the cleared park
    // is open field toward the shore.
    const max = await driveMaxKmh(ms);
    if (!(await waitStopped())) return { ok: false, why: "she never settled to a stop at the park" };
    if (!(await tapTestId("veh-dismount"))) return { ok: false, why: "no step-out at the park" };
    await sleep(800);
    return { ok: true, max };
  };
  let leg = await driveOut(9000);
  if (!leg.ok) return fail(leg.why);
  if (leg.max <= 10) return fail(`she never got travelling on the park drive (max ${leg.max} km/h)`);
  let far = await readMachines().catch(() => null);
  let farDist = far?.buggy ? Math.hypot(far.buggy.x - doorPark.x, far.buggy.z - doorPark.z) : 0;
  if (farDist <= 25) {
    const leg2 = await driveOut(7000);
    if (!leg2.ok) return fail(`the second park leg failed: ${leg2.why}`);
    far = await readMachines().catch(() => null);
    farDist = far?.buggy ? Math.hypot(far.buggy.x - doorPark.x, far.buggy.z - doorPark.z) : 0;
  }
  const max = leg.max;
  // THE RECORD: poll the save until the buggy's park sits > 25 m
  // from the door park the spawn wrote.
  const rec = await waitMachineRecord((m) => {
    if (!m.buggy) return false;
    return Math.hypot(m.buggy.x - doorPark.x, m.buggy.z - doorPark.z) > 25;
  }, 40000, "the far park record");
  if (!rec) {
    const m = await readMachines();
    return fail(`the far park never reached the save (door park ${JSON.stringify(doorPark)}; last record ${JSON.stringify(m?.buggy ?? null)})`);
  }
  farPark = { x: rec.buggy.x, z: rec.buggy.z };
  return pass(`drove out (max ${max} km/h) and parked ${Math.round(Math.hypot(farPark.x - doorPark.x, farPark.z - doorPark.z))} m from the door park — vehicleMachines.buggy in the save reads (${farPark.x.toFixed(1)}, ${farPark.z.toFixed(1)}) on ${rec.buggy.groundId}`);
});

// ---------- P2 — reload: she stands at the far park, wearing the fit ----------
await step("P2", "reload the page: the buggy stands at her park, the fit aboard", async () => {
  if (!farPark || !doorPark) return fail("P1 left no park to restore");
  await page.send("Page.reload", {});
  if (!(await settleAfterReload())) return fail("the shell never settled after the reload");
  if (!(await reopenGround())) return fail("the home ground would not re-open after the reload");
  // The hero re-stands at the spawn; the buggy's door park sat at
  // spawn + (6, 6), so the expected readout to the FAR park is
  // computable from the two records alone.
  const spawn = { x: doorPark.x - 6, z: doorPark.z - 6 };
  const expected = Math.hypot(farPark.x - spawn.x, farPark.z - spawn.z);
  const d0 = await buggyDistOf();
  if (d0 === null) return fail("no buggy readout after the reload");
  if (Math.abs(d0 - expected) > 7) return fail(`the restored buggy reads ${d0} m from the spawn — expected ~${Math.round(expected)} m for her park (a door re-park would read ~8 m)`);
  // Walk to her: the prompt stands at the machine (the graded frame).
  let prompt = await byTestId("ground-vehicle-prompt");
  if (!prompt) {
    await servoOn(buggyDistOf, 3, 44);
    prompt = await waitFor(() => byTestId("ground-vehicle-prompt"), 12000, "vehicle prompt at the restored buggy");
  }
  if (!prompt) return fail("the prompt never stood at the restored buggy");
  if (!/Doom Buggy/.test(prompt.text)) return fail(`the prompt names the wrong machine: "${prompt.text.trim().slice(0, 60)}"`);
  await shotHash("10-restored-buggy-at-park");
  const btn = await tapTestId("veh-mount-buggy");
  if (!btn) return fail("mount tap missed on the restored buggy");
  await sleep(700);
  const panel = await panelText();
  if (!/Thunder/i.test(panel) || !/on the rack/i.test(panel)) return fail(`the restored buggy does not wear the fit: "${panel.replace(/\s+/g, " ").slice(0, 180)}"`);
  const out = await tapTestId("veh-dismount");
  if (!out) return fail("no step-out from the restored buggy");
  await sleep(600);
  return pass(`after a full reload she stands ${d0} m out (her park, not the door's ~8 m); mounted, her rack rides the Thunder pack — position AND fit survived`);
});

// ---------- P3 — the ship: the seat holds across a reload ----------
let pilotId = null;
let seatedName = "";
await step("P3", "seat the ship's pilot at her wheel; reload — the seat holds", async () => {
  const open1 = await openShipCrewWindow();
  if (!open1.ok) return fail(open1.why);
  const seatBtn = await evaluate(page, `(() => {
    const f = document.querySelector('.win-frame[data-kind="vehicle-fit"]');
    const b = f ? [...f.querySelectorAll('[data-testid^="vehicle-seat-"]')].find((x) => x.offsetParent) : null;
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { id: b.getAttribute('data-testid'), x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!seatBtn) return fail("no seat button in the ship's crew section");
  pilotId = seatBtn.id.replace("vehicle-seat-", "");
  await tap(page, seatBtn.x, seatBtn.y);
  await sleep(900);
  const fits = await readFits();
  if (fits?.ship?.pilotId !== pilotId) return fail(`the save's ship pilot is ${fits?.ship?.pilotId}, want ${pilotId}`);
  seatedName = (await seatedText()) ?? "";
  if (!(await closeFitWindow())) return fail("the ship's fit window would not close");
  // The machine record carries the seat (the judge's own pilot).
  const rec = await waitMachineRecord((m) => m.ship?.pilotHeroId === pilotId, 30000, "the ship's record with her pilot");
  if (!rec) return fail(`the ship's record never carried pilot ${pilotId} (last: ${JSON.stringify((await readMachines())?.ship ?? null)})`);
  if (rec.ship.mode !== "parked") return fail(`the ship's record mode is ${rec.ship.mode}, want parked`);
  await page.send("Page.reload", {});
  if (!(await settleAfterReload())) return fail("the shell never settled after the second reload");
  if (!(await reopenGround())) return fail("the home ground would not re-open after the second reload");
  const open2 = await openShipCrewWindow();
  if (!open2.ok) return fail(`after the reload: ${open2.why}`);
  const seated2 = (await seatedText()) ?? "";
  await shotHash("11-ship-seat-after-reload");
  if (!(await closeFitWindow())) return fail("the ship's fit window would not close after the reload");
  if (!seated2 || /nobody|no pilot|none/i.test(seated2)) return fail(`the crew window reads nobody seated after the reload: "${seated2.slice(0, 120)}"`);
  if (seatedName && seated2 !== seatedName) return fail(`the seated line changed across the reload: "${seatedName.slice(0, 60)}" → "${seated2.slice(0, 60)}"`);
  return pass(`pilot ${pilotId} seated (record + fit agree); after the reload her crew window still reads: "${seated2.replace(/\s+/g, " ").slice(0, 80)}"`);
});

// ---------- P4 — old saves and corrupt blocks degrade clean ----------
await step("P4", "no record, then a corrupt record: the door park behaves as it always did", async () => {
  const excBefore = exceptions.length;
  await seedSave((st) => { delete st.vehicleMachines; });
  if (!(await settleAfterReload())) return fail("the shell never settled with the record deleted");
  if (!(await reopenGround())) return fail("the ground would not open on a pre-build save");
  let d = await buggyDistOf();
  if (d === null || d > 12) return fail(`pre-build save: the buggy should stand at the door park (~8 m), readout ${d} m`);
  await seedSave((st) => { st.vehicleMachines = { buggy: { groundId: 42, x: "junk", z: null }, ship: "garbage" }; });
  if (!(await settleAfterReload())) return fail("the shell never settled with a corrupt record");
  if (!(await reopenGround())) return fail("the ground would not open on a corrupt record");
  d = await buggyDistOf();
  if (d === null || d > 12) return fail(`corrupt record: the buggy should fall back to the door park, readout ${d} m`);
  const newExc = exceptions.length - excBefore;
  if (newExc > 0) return fail(`the degraded roads threw ${newExc} new exception(s): ${exceptions.slice(excBefore).join(" | ").slice(0, 160)}`);
  return pass("absent record AND corrupt record both degrade to the door park; the ground stands; zero new exceptions");
});

console.log("\n===== VEHICLE PERSISTENCE DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
