// ============================================================================
// SHIP LOADOUT DRIVE — the ship's own loadout, driven (Nov 21 2026).
//
// Cloned from vehicle-joinery-drive.mjs (its road in: sign up → found
// → settle → seam-seed → home ground) with the vehicle legs replaced
// by the ship-loadout legs. 720x1640, DPR 2.6, Hans's dials at 0.3,
// against the locally built tree of THIS worktree; the seed is the
// joinery seed said out loud: Defense Systems 3, one chaingun pack +
// one thunder pack in stores, fitting goods, ONE ready scout ship in
// the personal shipyard. Nothing else is seeded — the fit itself is
// driven through the real UI and verified on the save.
//
//   L1  ground at the ship → veh-ship-loadout-open → her window
//       stands; baseline read (mass 40 · own gun · 300 mph · 500
//       hull · modifier seam honestly empty)
//   L2  fit hull tier 1 → read moves (mass 46 · hull 750 · 282 mph)
//   L3  rack the chaingun pack → fit the chaingun → gun line +
//       mass 54 (save-verified)
//   L4  reload → ground door again → the same fit reads back
//   L5  swap to her own gun, unfit tier 1 → baseline read returns
//   L6  board her → veh-ship-loadout-open-helm → the read stands
//       at the helm (second surface)
//
// Run: cd site && FLOW_BIND_IP=127.0.0.163 FLOW_CDP_PORT=9793 \
//   NO_PROXY=127.0.0.1,127.0.0.163,localhost bun flow-check/ship-loadout-drive.mjs
// Own rig: bind 127.0.0.163, serve 4793, CDP 9793, own profile;
// only this script's own PIDs are killed. Shots: shots-ship-loadout/.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-ship-loadout/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4793);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-ship-loadout";
const W = 720, H = 1640;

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
await emulate(page, { width: W, height: H, dpr: 2.6 });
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
const ACCOUNT = "ShipLoadCrew" + String(Date.now()).slice(-6);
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


// THE USED DEVICE RECORD — Hans's dials WAY DOWN (0.3), set before
// any page script runs, on every navigation (the artfix pattern).
const USED_DEVICE = {
  lang: "en", chosen: true,
  hudScale: 0.3, hudText: 0.3, stickOpacity: 0.5, stickSize: 1.1,
  stickHome: { x: 0.78, y: 0.62 }, railHome: { x: 0.9, y: 0.97 },
  rotSens: 1, autoFire: false, autoRun: false, prologueAutoplay: true,
};
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(USED_DEVICE))}); } catch (e) {}`,
}).catch(() => {});

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  const navUp = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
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
    let formGone = false;
    for (let attempt = 0; attempt < 4 && !formGone; attempt++) {
      const b = await findBtn(/Create Account/i).catch(() => null);
      if (b) await tap(page, b.x, b.y);
      const t0 = Date.now();
      while (Date.now() - t0 < 25000 && !formGone) {
        const tt = await bodyText().catch(() => "");
        if (!/Create an account/i.test(tt || "")) formGone = true;
        else await sleep(1000);
      }
    }
    if (!formGone) return fail("the Create Account submit never left the form");
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  // THE CURRENT ROAD (alliance-tier1-drive's generation): the
  // in-play star map → a STABLE planet pick → "Claim Colony Here" →
  // founding (race + name) → "Found The Cradle" → FOUNDING
  // PLACEMENT ("Choose your ground") → "Found my colony here" →
  // the shell's bottom nav stands.
  const planetPoints = () => evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
  })()`);
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const starMapUp = await waitFor(async () => (await planetPoints().catch(() => null))?.length ? true : null, 60000, "in-play star map");
  if (!starMapUp) return fail("the in-play star map never stood after sign-up");
  const stablePick = async () => {
    let prev = null;
    for (let i = 0; i < 20; i++) {
      const pts = await planetPoints().catch(() => null);
      const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
      if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 6) return cur;
      if (cur) prev = cur;
      await sleep(600);
    }
    return prev;
  };
  let picked = false;
  for (let attempt = 0; attempt < 5 && !picked; attempt++) {
    const pick = await stablePick();
    if (!pick) { await sleep(1200); continue; }
    await tap(page, pick.x, pick.y);
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (!present) continue;
    const sheetBtn = await findBtn(/Claim Colony Here/i).catch(() => null);
    if (sheetBtn) { await tap(page, sheetBtn.x, sheetBtn.y); picked = true; }
  }
  if (!picked) return fail("the planet pick never reached the Claim Colony Here sheet");
  const foundingUp = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    return /Choose Your Legend|FOUNDING A COLONY/i.test(tt) ? tt : null;
  }, 60000, "founding screen");
  if (!foundingUp) return fail("the founding screen never stood after the claim");
  for (let i = 0; i < 6; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(900);
  }
  const race = await findBtn(/draconian/i).catch(() => null);
  if (race) { await tap(page, race.x, race.y); await sleep(800); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Loadout Cradle");
  await sleep(500);
  let shellUp = false;
  for (let attempt = 0; attempt < 6 && !shellUp; attempt++) {
    const foundBtn = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i).catch(() => null);
    if (foundBtn) await tap(page, foundBtn.x, foundBtn.y);
    const placeBtn = await findBtn(/Found my colony here/i).catch(() => null);
    if (placeBtn) await tap(page, placeBtn.x, placeBtn.y);
    if (!foundBtn && !placeBtn) break;
    const t0 = Date.now();
    while (Date.now() - t0 < 30000 && !shellUp) {
      shellUp = await navUp();
      if (!shellUp) await sleep(1000);
    }
    if (!shellUp) console.log(`[ship-loadout] founding submit attempt ${attempt + 1}: shell still not standing`);
  }
  if (!shellUp) {
    const tt = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`the shell never stood after founding; surface reads: "${tt}"`);
  }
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
    // MUTATE IN PLACE (this tree's lesson, run 3): the founded
    // save's worldMap carries the placement record and the newer
    // fields (reportArchive, shipArrivals, visitingShips) —
    // replacing the map wholesale un-places the colony and the
    // reload lands back on "Choose your ground". Only the
    // shipyard is attached, the way ensurePersonalShipyard does.
    if (!st.worldMap) {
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
      };
    }
    st.worldMap.shipyard = {
      queue: [],
      seq: 2,
      ships: [{ id: "ship-seam-1", class: "scout", raceId: st.race ?? "draconians", name: "Seam Scout", status: "ready" }],
    };
  });
  const saves = await readSave();
  const st = activeState(saves);
  if (st.turretPacks?.packs?.chaingun !== 1) return fail("pack seed did not land");
  if ((st.worldMap?.shipyard?.ships ?? []).length !== 1) return fail("ship seed did not land on the save");
  if (!(await waitReady(60000)) || !(await inGame())) return fail("the seed reload knocked the session out of the game");
  await leaveStandingBattle();
  await enterColonyTab();
  return pass("in-place seed (packs + goods + Defense Systems 3 + shipyard attached to the founded worldMap, one ready scout); session survived the reload; the re-stood battle left again");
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
  return pass(`opened by ${opened.method}${banner}`);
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
  // THIS TREE's readout (the machines wave retired veh-take-ship):
  // the foot panel's standing read lists each machine's distance;
  // the ship's line is the one with the rocket.
  const t = await testIdText("veh-standing-read");
  const i = t.indexOf("🚀");
  if (i < 0) return null;
  const seg = t.slice(i).split("🛻")[0];
  if (/at your side/i.test(seg)) return 0;
  const m = /(\d+)\s*m/.exec(seg);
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

// ---------- ship-loadout helpers ----------
const slFramePresent = () => evaluate(page, `!!document.querySelector('.win-frame[data-kind="ship-loadout"]')`).catch(() => false);
const slRow = async (id) => (await evaluate(page, `(() => {
  const f = document.querySelector('.win-frame[data-kind="ship-loadout"]');
  const el = f && f.querySelector('[data-testid="${id}"]');
  return el ? el.textContent : "";
})()`).catch(() => "")) ?? "";
const slNum = async (id) => {
  const t = await slRow(id);
  const m = /(\d+(?:\.\d+)?)\s*$/.exec(t.replace(/\s+/g, " ").trim()) || /(\d+(?:\.\d+)?)/.exec(t);
  return m ? Number(m[1]) : null;
};
const closeSlWindow = async () => {
  const pt = await evaluate(page, `(() => {
    const f = document.querySelector('.win-frame[data-kind="ship-loadout"]');
    if (!f) return null;
    const b = [...f.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '') === 'Close');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (pt) await tap(page, pt.x, pt.y).catch(() => {});
  await sleep(600);
  return !(await slFramePresent());
};
const panelFramePresent = () => evaluate(page, `!!document.querySelector('.win-frame[data-kind="vehicle-panel"]')`).catch(() => false);
const openPanelWindow = async () => {
  if (await panelFramePresent()) return true;
  const btn = await tapTestId("veh-machines-open");
  if (!btn) return false;
  return !!(await waitFor(async () => ((await panelFramePresent()) ? true : null), 15000, "vehicle panel window"));
};
const openLoadoutFromGround = async () => {
  if (!(await openPanelWindow())) return "panel";
  let d = await shipDistOf();
  if (d !== null && d > 5) d = await servoOn(shipDistOf, 5);
  if (d === null || d > 6) return `range:${d}`;
  const btn = await tapTestId("veh-ship-loadout-open");
  if (!btn) return "door";
  const stood = await waitFor(async () => ((await slFramePresent()) ? true : null), 15000, "ship-loadout frame");
  return stood ? "ok" : "frame";
};
const shotSl = (name) => screenshot(page, `${SHOTS}${name}.png`).catch(() => {});
const pollFits = (pred, label, ms = 30000) => waitFor(async () => {
  const f = await readFits().catch(() => null);
  return f && pred(f) ? f : null;
}, ms, label);
const pollRow = (id, re, label, ms = 30000) => waitFor(async () => {
  const t = await slRow(id).catch(() => "");
  return re.test(t) ? t : null;
}, ms, label);
const rackHas = (f, type, id, n = 1) => (f?.ship?.rack ?? []).filter((e) => e.type === type && e.id === id).reduce((a, e) => a + (e.qty ?? 1), 0) >= n;

// ---------- L1 — the ground door at the ship; the baseline read ----------
await step("L1", "ground at the ship: her own loadout opens; the baseline read stands", async () => {
  const how = await openLoadoutFromGround();
  if (how !== "ok") return fail(`the ground door did not open her loadout (${how})`);
  await sleep(700);
  const mass = await slNum("ship-loadout-mass");
  const gun = await slRow("ship-loadout-gun");
  const speed = await slRow("ship-loadout-speed");
  const hull = await slRow("ship-loadout-hull");
  const mod = await testIdText("ship-loadout-modlines");
  if (mass !== 40) return fail(`baseline mass reads ${mass}, want 40 (bare scout hull, nothing fitted)`);
  if (!/own hull gun/i.test(gun)) return fail(`baseline gun row does not read her own gun: "${gun}"`);
  if (!/300/.test(speed)) return fail(`baseline top speed does not read 300 mph: "${speed}"`);
  if (!/500/.test(hull)) return fail(`baseline hull row does not read 500: "${hull}"`);
  if (!/No modifier lines fitted/i.test(mod)) return fail(`the modifier seam does not read honestly empty: "${mod.replace(/\s+/g, " ").slice(0, 120)}"`);
  const tool = await slRow("ship-loadout-tool");
  if (!/None fitted/i.test(tool)) return fail(`the tool seat (mining module's ruled home) does not read honestly empty: "${tool}"`);
  await shotSl("01-loadout-baseline");
  return pass(`window stands from the ground door; read: mass 40 · own gun · 300 mph · hull ${hull.replace(/\s+/g, " ").trim()} · modifier seam honestly empty · tool seat honestly empty`);
});

// ---------- L2 — fit plating tier 1: the read moves ----------
await step("L2", "field refit road: seat a pilot, rack skmech + armorkit, fit hull tier 1 — the read moves", async () => {
  // CREW — a pilot's hands are the field gate's first ask.
  if (!(await tapTestId("vehicle-tab-crew"))) return fail("no crew tab in her fitting");
  await sleep(500);
  if (!(await tapTestId("crew-seat-pilot"))) return fail("no pilot seat button in the crew section");
  await sleep(500);
  const cand = await evaluate(page, `(() => {
    const f = document.querySelector('.win-frame[data-kind="ship-loadout"]');
    const b = f && [...f.querySelectorAll('[data-testid^="crew-candidate-pilot-"]')].find((x) => x.offsetParent);
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { id: b.getAttribute('data-testid'), x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!cand) return fail("no pilot candidate stood in the crew section");
  await tap(page, cand.x, cand.y);
  await sleep(400);
  if (!(await tapTestId("crew-save"))) return fail("no crew save button");
  await sleep(1000);
  let fits = await readFits();
  if (!fits?.ship?.pilotId) return fail(`the save's ship pilot is ${fits?.ship?.pilotId} — the seat did not land`);
  // RACK — the field runs on packs: skmech (skill + the plating job
  // pack) and the armorkit the tier is built from.
  if (!(await tapTestId("vehicle-tab-rack"))) return fail("no rack tab in her fitting");
  await sleep(500);
  if (!(await tapTestId("rack-tile-resource-skmech"))) return fail("no skmech tile on the rack");
  if (!(await pollFits((f) => rackHas(f, "resource", "skmech"), "skmech aboard"))) return fail("the skmech load never landed on the save");
  if (!(await tapTestId("rack-tile-resource-armorkit"))) return fail("no armorkit tile on the rack");
  fits = await pollFits((f) => rackHas(f, "resource", "armorkit"), "armorkit aboard");
  if (!fits) return fail(`the armorkit load never landed on the save (rack: ${JSON.stringify((await readFits().catch(() => null))?.ship?.rack)})`);
  // ARMOR — tier 1, paid from the rack.
  if (!(await tapTestId("vehicle-tab-armor"))) return fail("no armor tab in her fitting");
  await sleep(500);
  if (!(await tapTestId("vehicle-tier-1"))) return fail("no tier-1 row in the armor section");
  fits = await pollFits((f) => (f?.ship?.tier ?? 0) === 1, "tier 1 on the save");
  if (!fits) return fail(`the tier fit never landed on the save (fit result: "${(await testIdText("vehicle-fit-result")).replace(/\s+/g, " ").slice(0, 140)}")`);
  if (!(await pollRow("ship-loadout-mass", /46/, "mass reads 46"))) return fail(`mass after plating reads ${await slNum("ship-loadout-mass")}, want 46`);
  const mass = await slNum("ship-loadout-mass");
  const speed = await slRow("ship-loadout-speed");
  const hull = await slRow("ship-loadout-hull");
  if (!/282/.test(speed)) return fail(`speed after plating does not read 282 mph: "${speed}"`);
  if (!/750/.test(hull)) return fail(`hull after plating does not read 750: "${hull}"`);
  await shotSl("02-fitted-tier1");
  return pass("pilot seated + packs racked (save-verified), tier 1 fitted off the rack; read moved: mass 40→46, hull 500→750, speed 300→282 mph");
});

await step("L3", "rack the chaingun pack, fit the chaingun: gun line + mass move", async () => {
  if (!(await tapTestId("vehicle-tab-rack"))) return fail("no rack tab in her fitting");
  await sleep(500);
  if (!(await tapTestId("rack-tile-pack-chaingun"))) return fail("no chaingun pack tile on the rack");
  if (!(await pollFits((f) => rackHas(f, "pack", "chaingun"), "chaingun pack aboard"))) return fail("the chaingun pack load never landed on the save");
  if (!(await tapTestId("vehicle-tab-gun"))) return fail("no gun tab in her fitting");
  await sleep(500);
  if (!(await tapTestId("vehicle-gun-chaingun"))) return fail("no chaingun fit row in the gun section");
  const fits = await pollFits((f) => f?.ship?.gunKind === "chaingun", "chaingun on the save");
  if (!fits) return fail(`the gun fit never landed on the save (fit result: "${(await testIdText("vehicle-fit-result")).replace(/\s+/g, " ").slice(0, 140)}")`);
  const gun = await pollRow("ship-loadout-gun", /chaingun/i, "gun row names the chaingun");
  if (!gun || !/fitted/i.test(gun)) return fail(`the gun row does not read the fitted chaingun: "${await slRow("ship-loadout-gun")}"`);
  if (!(await pollRow("ship-loadout-mass", /54/, "mass reads 54"))) return fail(`mass after the gun fit reads ${await slNum("ship-loadout-mass")}, want 54`);
  const mass = await slNum("ship-loadout-mass");
  await shotSl("03-fitted-chaingun");
  return pass("chaingun fitted off its rack pack (save-verified); read moved: gun line names it, mass 46→54");
});

// ---------- L4 — reload: the fit persists, server-true ----------
await step("L4", "reload and re-open from the ground: the fit persisted", async () => {
  await page.send("Page.reload", {});
  await sleep(6000);
  if (!(await waitReady(60000)) || !(await inGame())) return fail("the reload knocked the session out of the game");
  // The guided battle RE-STANDS after a reload (0.5's lesson):
  // leave, tab away and back, leave AGAIN — then the door road.
  await leaveStandingBattle();
  await enterColonyTab();
  await leaveStandingBattle();
  await enterColonyTab();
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
  let opened = await openHomeGround();
  if (!opened.ok) { await enterColonyTab(); opened = await openHomeGround(); }
  if (!opened.ok) return fail("home ground never re-opened after the reload");
  if (!(await waitFor(() => byTestId("ground-view"), 40000, "ground view after reload"))) return fail("ground view never re-mounted");
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt && !gotIt.disabled) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  const how = await openLoadoutFromGround();
  if (how !== "ok") return fail(`her loadout did not re-open from the ground after reload (${how})`);
  await sleep(700);
  const fits = await readFits();
  if (fits?.ship?.gunKind !== "chaingun" || (fits?.ship?.tier ?? 0) !== 1) return fail(`the save lost the fit across reload: ${JSON.stringify(fits?.ship)}`);
  const gun = await pollRow("ship-loadout-gun", /chaingun/i, "gun row after reload", 45000);
  const mass = await slNum("ship-loadout-mass");
  if (mass !== 54 || !gun) return fail(`the read after reload does not carry the fit (mass ${mass}, gun "${await slRow("ship-loadout-gun")}")`);
  await shotSl("04-after-reload");
  return pass("reload → ground door → the same fit reads back (tier 1 + chaingun, mass 54), save-verified");
});

// ---------- L5 — swap back to her own gun, unfit the plating ----------
await step("L5", "swap to her own gun and unfit tier 1: the read returns to baseline", async () => {
  if (!(await tapTestId("vehicle-tab-gun"))) return fail("no gun tab for the swap");
  await sleep(500);
  if (!(await tapTestId("vehicle-gun-integral"))) return fail("no own-gun row for the swap");
  let fits = await pollFits((f) => f?.ship && !f.ship.gunKind, "own gun on the save");
  if (!fits) return fail(`the swap never landed on the save (gunKind ${(await readFits().catch(() => null))?.ship?.gunKind})`);
  let gun = await pollRow("ship-loadout-gun", /own hull gun/i, "gun row back to her own gun");
  let mass = await slNum("ship-loadout-mass");
  if (!gun || mass !== 46) return fail(`after the swap: gun "${await slRow("ship-loadout-gun")}", mass ${mass} — want own gun, 46`);
  if (!(await tapTestId("vehicle-tab-armor"))) return fail("no armor tab for the unfit");
  await sleep(500);
  if (!(await tapTestId("vehicle-tier-0"))) return fail("no tier-0 row for the unfit");
  fits = await pollFits((f) => f?.ship && (f.ship.tier ?? 0) === 0, "tier 0 on the save");
  if (!fits) return fail(`the unfit never landed on the save (tier ${(await readFits().catch(() => null))?.ship?.tier})`);
  if (!(await pollRow("ship-loadout-mass", /40/, "mass reads 40 after the unfit"))) return fail(`after the unfit: mass reads ${await slNum("ship-loadout-mass")}, want 40`);
  mass = await slNum("ship-loadout-mass");
  const speed = await slRow("ship-loadout-speed");
  if (mass !== 40 || !/300/.test(speed)) return fail(`after the unfit: mass ${mass}, speed "${speed}" — want 40, 300 mph`);
  await shotSl("05-back-to-baseline");
  if (!(await closeSlWindow())) return fail("her loadout window would not close");
  return pass("swap (chaingun → her own gun) and unfit (tier 1 → 0) both landed save-verified; read back at baseline 40 / 300 mph; window closed");
});

// ---------- L6 — the helm door: her loadout from the pilot's seat ----------
await step("L6", "board her at the hull and open her loadout from the helm: the read stands aloft", async () => {
  if (await slFramePresent()) await closeSlWindow();
  if (!(await openPanelWindow())) return fail("the machines panel would not open for the walk to the ship");
  let d = await shipDistOf();
  if (d !== null && d > 5) d = await servoOn(shipDistOf, 5);
  if (d === null || d > 6) return fail(`never closed on the ship for boarding (standing read ${d} m)`);
  // The panel's work is done — close it: the board door stands at
  // bottom-center, exactly where a floating window parks.
  await evaluate(page, `(() => {
    const f = document.querySelector('.win-frame[data-kind="vehicle-panel"]');
    const b = f && [...f.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '') === 'Close');
    if (b) b.click();
  })()`).catch(() => {});
  await sleep(700);
  // THE BOARD DOOR stands at the machine herself (free-travel law):
  // walk up, tap, you're in the seat. Hers names the ship.
  const board = await waitFor(async () => { const b = await byTestId("ground-vehicle-board").catch(() => null); return b && !b.covered ? b : null; }, 20000, "board door at the ship, uncovered");
  if (!board) return fail("the board door never stood at the ship");
  if (/Drive the/i.test(board.text)) return fail(`the board door names the buggy, not the ship: "${board.text.trim().slice(0, 60)}"`);
  await tap(page, board.x, board.y);
  await sleep(1500);
  // The helm's standing proof is her Step out button in the seat
  // stack (veh-speed lives in the Machines window's compact helm,
  // not the scene stack — the diag screenshot proved boarding had
  // WORKED: engines lit, throttle standing, Step out standing).
  const helmStood = await waitFor(() => testIdPresent("veh-altitude"), 20000, "the pilot's seat stands").catch(() => null);
  if (!helmStood) {
    const note = await testIdText("veh-prompt-note").catch(() => "");
    const wrap = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="ground-vehicle-board"]'); const w = b ? b.closest('[data-hud-chrome]') : null; return w ? getComputedStyle(w).display : "no-wrap"; })()`).catch(() => "?");
    await shotSl("06-diag-board");
    return fail(`ship mode (helm) never stood after boarding (prompt wrap display ${wrap}; note: "${note.replace(/\s+/g, " ").slice(0, 140)}")`);
  }
  // Her helm door stands in the Machines panel's ship section
  // (the seat stack: throttle-full, the fit door, her loadout
  // door, step out) — open the panel at the helm and tap it there.
  if (!(await openPanelWindow())) return fail("the machines panel would not open at the helm");
  if (!(await tapTestId("veh-ship-loadout-open-helm"))) return fail("no helm loadout door in the panel's ship section");
  const stood = await waitFor(async () => ((await slFramePresent()) ? true : null), 15000, "ship-loadout frame at the helm");
  if (!stood) return fail("her loadout never stood from the helm door");
  await sleep(700);
  const mass = await slNum("ship-loadout-mass");
  if (mass !== 40) return fail(`the helm read does not carry the standing fit (mass ${mass}, want the baseline 40)`);
  await shotSl("06-loadout-at-helm");
  if (!(await closeSlWindow())) return fail("her loadout would not close at the helm");
  return pass("board door at the hull → helm → her loadout stands over the pilot's seat with the same read (mass 40); closed clean");
});

console.log("\n===== SHIP LOADOUT DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
