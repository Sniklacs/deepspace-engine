// TARGETED DRIVE — ONE-TRUTH MOP-UP (Nov 6 2026): two field-logged
// vehicle fixes, proven live. TEST-ONLY harness; never poured by
// this script. Branch vehicle-one-truth over c38faac. The road in
// (journeys 0/0.5/S/G), the ship's doors and the seating flow (X1)
// are pilot-xp-drive.mjs's, proven across its runs; the T legs are
// this build's own.
//
// FIX 1 — ONE SEAT READ: the flight step flew on the seated pilot's
// fitted multipliers while the fight block shot on the HELM hero's
// level. Both now read shipSeatMultipliers (the seated pilot, else
// the helm fallback). The damage composition is pin-proven against
// the real judge (pilot-xp.test.ts); T2 proves the seam LIVE at the
// pace read: with the helm split away to an L1 hero and the seated
// pilot seeded to L10, her full-throttle pace must read the SEATED
// man's speed line (42 × 1.18 ≈ 178 km/h), never the helm's 151.
//
// FIX 2 — HONEST PARKS: shipBlockedAt/clearShipSpot (the buggy's
// clear test, the ship's footprint) now guard the spawn/restore
// park, the landing commitment, and the touchdown settle. The home
// ground's command box stands at (0, 130), hw 8, hd 5 — under the
// footprint read the blocked band is |x| < 14, |z − 130| < 11, and
// the ship's old door park (spawn + (−9, +6) = (−9, 128.6)) sat
// INSIDE it. T0 reads her first record: the spawn itself must stand
// clear. T3 flies her back over the rect, presses LAND inside the
// band, and reads the parked record: settled clear, moved out by
// the commitment's own clear.
//
// THE JOURNEY, all through the real UI on a fresh account:
//   0.x sign up → found → settle so the home record exists.
//   S   seam-seed: packs, fitting goods, Defense Systems 3,
//       supplies, ONE ready scout ship.
//   G   through the door: the home ground stands; both machines'
//       first records captured from the save.
//   T0  the ship's spawn park stands clear of the HQ band.
//   X1  seat a pilot at the ship's wheel (save-verified).
//   T3  takeoff → pulse-servo on the machine record until she
//       floats INSIDE the HQ band → LAND → the parked record reads
//       clear of the band (the graded frame: her standing beside
//       the command center, not inside it).
//   T1  seam-seed the split: seated pilot to L10 XP, the helm
//       escort assigned to a different, unflown hero (L1 read).
//   T2  full throttle: her pace reads the seated L10 line.
//
// Run: cd site && FLOW_CDP_PORT=9627 FLOW_PORT=4627 bun flow-check/one-truth-drive.mjs
// Ports are this crew's own (FLOW_PORT 4627 · CDP 9627); only this
// script's own PIDs are killed. Screenshots: flow-check/shots-one-truth/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-one-truth/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4627);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-one-truth";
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
const ACCOUNT = "OneTruthCrew" + String(Date.now()).slice(-6);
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
let shipSpawn = null;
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "One Truth Cradle");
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
  // ONE-TRUTH: the ship's first record too — T0 grades her spawn park.
  const recS = await waitMachineRecord((m) => !!m.ship, 30000, "the ship's first record");
  if (!recS) return fail("no ship record reached the save after the ground stood");
  shipSpawn = { x: recS.ship.x, z: recS.ship.z };
  return pass(`opened by ${opened.method}${banner}; door park recorded from the save (${doorPark.x.toFixed(1)}, ${doorPark.z.toFixed(1)}); ship spawn (${shipSpawn.x.toFixed(1)}, ${shipSpawn.z.toFixed(1)})`);
});

// ---------- T0 — the ship's spawn park stands on honest ground ----------
// The home ground's command box: (0, 130), hw 8, hd 5. Under the
// ship's footprint read (SHIP_CRUSH_RADIUS_M = 6) the blocked band
// is |x| < 14, |z − 130| < 11 — and her old door park, spawn +
// (−9, +6) = (−9, 128.6), sat inside it.
const inHqBand = (x, z) => Math.abs(x) < 14 && Math.abs(z - 130) < 11;
await step("T0", "the ship's spawn park stands clear of the command center's footprint band", async () => {
  if (!shipSpawn) return fail("no ship spawn was captured in G");
  if (inHqBand(shipSpawn.x, shipSpawn.z)) {
    return fail(`she spawned INSIDE the band at (${shipSpawn.x.toFixed(1)}, ${shipSpawn.z.toFixed(1)}) — the park is still a lie`);
  }
  return pass(`her first record stands at (${shipSpawn.x.toFixed(1)}, ${shipSpawn.z.toFixed(1)}) — outside |x| < 14, |z − 130| < 11 (the old door park (−9, 128.6) sat inside)`);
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

// ---------- X1 — seat the pilot; the window reads a clean line ----------
let pilotId = null;
await step("X1", "seat the ship's pilot at her wheel; his line reads Pilot XP 0", async () => {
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
  const seated = (await seatedText()) ?? "";
  await shotHash("01-pilot-line-before");
  if (!(await closeFitWindow())) return fail("the ship's fit window would not close");
  if (!/Pilot XP 0/.test(seated)) return fail(`the seated line does not read Pilot XP 0: "${seated.replace(/\s+/g, " ").slice(0, 140)}"`);
  if (!/L2 at 200 XP/.test(seated)) return fail(`the seated line carries no next-level read: "${seated.replace(/\s+/g, " ").slice(0, 140)}"`);
  // The machine record carries the seat (the judge's own pilot) —
  // and with it the air-minutes baseline X2 banks against.
  const rec = await waitMachineRecord((m) => m.ship?.pilotHeroId === pilotId, 30000, "the ship's record with her pilot");
  if (!rec) return fail(`the ship's record never carried pilot ${pilotId}`);
  if (activeState(await readSave()).pilotSkills) return fail("a pilot record exists before a single deed was flown");
  return pass(`pilot ${pilotId} seated (fit + record agree); his window line reads the clean L1 line: "${seated.replace(/\s+/g, " ").slice(0, 110)}"`);
});


// ---------- T3 — a landing aimed into the rect settles clear ----------
await step("T3", "LAND inside the HQ band: the parked record reads clear of it", async () => {
  let d = await shipDistOf();
  let btn = await tapTestId("veh-take-ship");
  await sleep(700);
  if (!(await testIdPresent("veh-altitude")) && d !== null && d > 12) {
    await servoOn(shipDistOf, 5, 30);
    btn = await tapTestId("veh-take-ship");
    await sleep(700);
  }
  if (!(await testIdPresent("veh-altitude"))) return fail(`ship mode never stood (take-ship readout ${d} m)`);
  await keyHold("KeyR", 2500); // climb clear of the ground's furniture
  // TARGET-POINT SERVO on the machine record — the position-over-
  // time truth, never a readout's word — until she floats INSIDE
  // the band. (Run 1's servo steered on the x axis alone while her
  // heading runs pure −z off the door yaw: eight honest pulses
  // carried her 150 m north with x never moving — a probe defect,
  // audited from the records; the ship flew straight and true.)
  // This servo learns her heading vector from a pulse's record
  // delta, learns which arrow rotates that vector toward the
  // target from one test turn, then flies dot-product steering:
  // nose toward the band's center → W; tail toward it → S; else
  // turn and re-read.
  const shipPos = async () => (await readMachines().catch(() => null))?.ship ?? null;
  let pos = await shipPos();
  if (!pos) return fail("no ship record to servo on");
  const pulse = async (key, ms = 400) => {
    const b = await shipPos();
    if (!b) return null;
    await keyHold(key, ms);
    const a = await waitMachineRecord(
      (m) => !!m.ship && Math.hypot(m.ship.x - b.x, m.ship.z - b.z) > 1.2,
      25000, "a servo pulse's record",
    );
    if (!a) return null;
    return { dx: a.ship.x - b.x, dz: a.ship.z - b.z, x: a.ship.x, z: a.ship.z };
  };
  if (!inHqBand(pos.x, pos.z)) {
    let d = await pulse("KeyW");
    if (!d) return fail("the ship's record never moved after a throttle pulse — the servo has nothing to read");
    pos = { x: d.x, z: d.z };
    let turnKey = null; // learned: the arrow that rotates her heading toward a target
    for (let i = 0; i < 16 && !inHqBand(pos.x, pos.z); i++) {
      const vx = 0 - pos.x, vz = 130 - pos.z;
      const vl = Math.hypot(vx, vz) || 1;
      const hl = Math.hypot(d.dx, d.dz) || 1;
      const dot = (d.dx * vx + d.dz * vz) / (hl * vl);
      if (dot > 0.7) {
        const nd = await pulse("KeyW", vl < 22 ? 250 : 400);
        if (!nd) return fail("the ship's record stalled mid-servo");
        d = nd;
      } else if (dot < -0.7) {
        const nd = await pulse("KeyS", vl < 22 ? 250 : 400);
        if (!nd) return fail("the ship's record stalled mid-servo");
        // The S delta points down her tail — negate it back into a
        // heading read, or the servo's compass flips every pass.
        d = { dx: -nd.dx, dz: -nd.dz, x: nd.x, z: nd.z };
      } else {
        // Turn, and learn the arrow's sign from the first test:
        // rotate, re-pulse, and keep whichever arrow improved the
        // alignment; if it worsened, the other arrow is the turn.
        const before = { dx: d.dx, dz: d.dz };
        const key = turnKey ?? "ArrowLeft";
        await keyHold(key, 1100);
        const nd = await pulse("KeyW", 300);
        if (!nd) return fail("the ship's record stalled mid-turn");
        if (!turnKey) {
          const crossBefore = before.dx * vz - before.dz * vx;
          const crossAfter = nd.dx * vz - nd.dz * vx;
          const dotAfter = (nd.dx * vx + nd.dz * vz) / ((Math.hypot(nd.dx, nd.dz) || 1) * vl);
          turnKey = (Math.abs(crossAfter) < Math.abs(crossBefore) || dotAfter > dot) ? key : (key === "ArrowLeft" ? "ArrowRight" : "ArrowLeft");
        }
        d = nd;
      }
      pos = { x: d.x, z: d.z };
    }
  }
  if (!inHqBand(pos.x, pos.z)) {
    await shotHash("03-t3-stall");
    return fail(`she never floated into the band (last record ${pos.x.toFixed(1)}, ${pos.z.toFixed(1)}) — frame 03 holds the stall for audit`);
  }
  const floatPos = { x: pos.x, z: pos.z };
  // Commit the descent from inside the band — the commitment's own
  // clear is what this leg grades.
  const land = await tapTestId("veh-land");
  if (!land) return fail("no LAND button in ship mode");
  let committed = false;
  for (let i = 0; i < 12 && !committed; i++) { await sleep(1000); committed = await testIdPresent("veh-abort"); }
  if (!committed) return fail("the descent never committed (no abort/countdown stood within 12 s)");
  let parked = false;
  for (let i = 0; i < 90 && !parked; i++) {
    await sleep(1000);
    parked = (await testIdPresent("veh-land")) && !(await testIdPresent("veh-abort"));
  }
  if (!parked) return fail("she never parked after the landing");
  const rec = await waitMachineRecord((m) => !!m.ship, 20000, "the parked record");
  if (!rec) return fail("no parked record reached the save");
  const pk = { x: rec.ship.x, z: rec.ship.z };
  if (inHqBand(pk.x, pk.z)) {
    return fail(`she PARKED INSIDE the band at (${pk.x.toFixed(1)}, ${pk.z.toFixed(1)}) — floated in at (${floatPos.x.toFixed(1)}, ${floatPos.z.toFixed(1)}) and the park is still a lie`);
  }
  const out = await tapTestId("veh-stepout-ship");
  if (!out) return fail("no step-out after parking");
  await sleep(600);
  await servoOn(shipDistOf, 6, 12);
  await shotHash("01-parked-clear");
  return pass(`floated in at (${floatPos.x.toFixed(1)}, ${floatPos.z.toFixed(1)}) — inside the band; the parked record reads (${pk.x.toFixed(1)}, ${pk.z.toFixed(1)}) — clear of it; frame 01 grades her standing beside the command center`);
});

// ---------- T1 — seed the split: seated L10, the helm unflown ----------
await step("T1", "seam-seed the split: seated pilot L10, the helm an unflown L1 hero", async () => {
  if (!pilotId) return fail("X1 never seated a pilot");
  const st0 = activeState(await readSave());
  const others = (st0.leaders ?? []).map((l) => l.id).filter((id) => id && id !== pilotId);
  const helmId = others[0] ?? null;
  await seedSave((st) => {
    st.pilotSkills = { [pilotId]: { xp: 100000 } };
    if (helmId) st.escortAssignments = { ...(st.escortAssignments ?? {}), helm: helmId };
  });
  const st = activeState(await readSave());
  if (st.pilotSkills?.[pilotId]?.xp !== 100000) return fail("the pilot XP seed did not land");
  const helmNow = st.escortAssignments?.helm ?? null;
  if (helmNow === pilotId) return fail("the helm still names the seated pilot — no split to read");
  if (helmNow && st.pilotSkills?.[helmNow]) return fail("the helm hero holds pilot XP — not an L1 read");
  if (!(await settleAfterReload())) return fail("the shell never settled after the split seed");
  if (!(await reopenGround())) return fail("the home ground would not re-open after the split seed");
  return pass(`seated ${pilotId} reads L10 (xp 100000, cap); the helm stands on ${helmNow ?? "nobody — the unassigned L1 baseline"}`);
});

// ---------- T2 — her pace reads the seated man's line ----------
await step("T2", "full throttle: her pace reads the seated L10 line, not the helm's", async () => {
  let d = await shipDistOf();
  let btn = await tapTestId("veh-take-ship");
  await sleep(700);
  if (!(await testIdPresent("veh-altitude")) && d !== null && d > 12) {
    await servoOn(shipDistOf, 5, 40);
    btn = await tapTestId("veh-take-ship");
    await sleep(700);
  }
  if (!(await testIdPresent("veh-altitude"))) return fail(`ship mode never stood for the pace run (take-ship readout ${d} m)`);
  await keyHold("KeyR", 3000); // climb clear of the ground's furniture
  const rec0 = await readMachines();
  // HER OWN INSTRUMENT: in ship mode the pace rides the altitude
  // line ("Altitude {m} m · {kmh} km/h"). Run 2 sampled veh-speed —
  // the BUGGY's speedometer, which does not render in ship mode —
  // and read 0 while her own panel showed 178 in the graded frame.
  const shipKmh = async () => {
    const t = await testIdText("veh-altitude");
    return Number(/(\d+)\s*km\/h/.exec(t)?.[1] ?? 0);
  };
  await keyDown("KeyW");
  let maxKmh = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 10000) {
    await sleep(650);
    maxKmh = Math.max(maxKmh, await shipKmh());
  }
  await keyUp("KeyW");
  const rec1 = await readMachines();
  const travel = rec0?.ship && rec1?.ship ? Math.hypot(rec1.ship.x - rec0.ship.x, rec1.ship.z - rec0.ship.z) : 0;
  await shotHash("02-aloft-l10");
  // The seated L10 line: 42 m/s × 1.18 ≈ 178 km/h. The helm's L1
  // fallback would cap her at 151 km/h — 160 splits the two truths.
  if (maxKmh < 160) {
    return fail(`her pace topped at ${maxKmh} km/h — the helm's L1 line (151), not the seated pilot's L10 (178); the record shows ${Math.round(travel)} m of travel`);
  }
  return pass(`top pace ${maxKmh} km/h — the seated L10 line (≈178), never the helm's 151; the record shows ${Math.round(travel)} m of travel under her own power`);
});

console.log("\n===== ONE-TRUTH DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
