// ============================================================================
// MODIFIER FINISHER DRIVE — the modifier bench, driven (Nov 21 2026).
//
// Cloned from ship-loadout-drive.mjs (its road in: sign up → found →
// settle) with the vehicle legs replaced by the MODIFIER legs, at
// 720x1640, DPR 2.6, Hans's dials at 0.3, against the locally built
// tree of THIS worktree (branch modifiers). The seed is said out
// loud: THREE loose modifier parts placed in the colony's hold —
// Deep Racks (mod-deep-racks), Overdrive Governor (mod-overdrive),
// Chaff Choir (mod-chaff-choir) — exactly the ledger shape
// grantModifierPart mints. Nothing else is seeded; every fit is
// driven through the real bench UI and verified on the save.
//
//   S   seam-seed the three parts into the hold
//   M1  Loadout → the bench stands; cargo lists all three parts
//   M2  baseline: the buggy's rack reads 0 / 8 items aboard (desk)
//   M3  fit Deep Racks at the bench → rack reads 0 / 12 on glass
//   M4  swap: unfit, fit Overdrive Governor → rack back to 0 / 8,
//       the bench row carries the new line
//   M5  fit Chaff Choir (SCRAMBLER) on the command hull — fitted on
//       glass + save. The lock-attempt leg itself is NOT REACHED:
//       no enemy system holds a lock on the player anywhere in v1
//       (checkpoint §0), so there is no glass path; the judge is
//       proven by the unit pins (acquire refuses, a standing lock
//       breaks 'scrambled', the control holds).
//   M6  unfit the buggy → the part returns to cargo
//   M7  reload → the Chaff Choir fit persisted (glass + save)
//
// Run: cd site && FLOW_BIND_IP=127.0.0.161 FLOW_CDP_PORT=9791 \
//   NO_PROXY=127.0.0.1,127.0.0.161,localhost bun flow-check/modifier-drive.mjs
// Own rig: bind 127.0.0.161, serve 4761, CDP 9791, own profile;
// only this script's own PIDs are killed. Shots: shots-modifier/.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-modifier/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4761);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-modifier";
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
const ACCOUNT = "ModifierCrew" + String(Date.now()).slice(-6);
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

// ---------- S — seam-seed: three loose modifier parts in the hold ----------
await step("S", "seam-seed: Deep Racks + Overdrive Governor + Chaff Choir, loose in the hold", async () => {
  await seedSave((st) => {
    st.modifiers = {
      parts: [
        { id: "modpart-1", lines: ["mod-deep-racks"], fittedTo: null },
        { id: "modpart-2", lines: ["mod-overdrive"], fittedTo: null },
        { id: "modpart-3", lines: ["mod-chaff-choir"], fittedTo: null },
      ],
      seq: 4,
    };
  });
  const st = activeState(await readSave());
  const parts = st.modifiers?.parts ?? [];
  if (parts.length !== 3 || parts.some((p) => p.fittedTo !== null)) return fail("the parts seed did not land loose in the hold");
  if (!(await waitReady(60000)) || !(await inGame())) return fail("the seed reload knocked the session out of the game");
  await leaveStandingBattle();
  await enterColonyTab();
  return pass("in-place seed (3 loose parts, the grantModifierPart ledger shape); session survived the reload; the re-stood battle left again");
});

// ---------- modifier bench helpers ----------
const openLoadout = async () => {
  if (await testIdPresent("modifier-bench")) return true;
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-loadout'); if (b) b.click(); })()`).catch(() => {});
  if (await waitTestId("modifier-bench", 20000)) return true;
  const btn = await findBtn("Loadout", true).catch(() => null);
  if (btn) { await tap(page, btn.x, btn.y).catch(() => {}); }
  return waitTestId("modifier-bench", 30000);
};
const saveParts = async () => activeState(await readSave()).modifiers?.parts ?? [];
const saveFitted = async (id) => (await saveParts()).find((p) => p.id === id)?.fittedTo ?? null;
/** The buggy desk's rack capacity, read on glass: open her rack tab
 *  inside the desk's buggy fit body and parse "{have} / {cap}". */
const buggyRackCap = async () => {
  const opened = await evaluate(page, `(() => {
    const body = document.querySelector('[data-testid="vehicle-fit-buggy"]');
    if (!body) return false;
    const tab = body.querySelector('[data-testid="vehicle-tab-rack"]');
    if (tab) { tab.scrollIntoView({ block: "center" }); tab.click(); }
    return !!tab;
  })()`).catch(() => false);
  if (!opened) return null;
  await sleep(900);
  const txt = await evaluate(page, `(() => {
    const body = document.querySelector('[data-testid="vehicle-fit-buggy"]');
    const el = body ? body.querySelector('[data-testid="rack-capacity"]') : null;
    if (el) el.scrollIntoView({ block: "center" });
    return el ? el.textContent : null;
  })()`).catch(() => null);
  if (!txt) return null;
  const m = /(\d+)\s*\/\s*(\d+)/.exec(txt);
  return m ? { have: Number(m[1]), cap: Number(m[2]), raw: txt.trim() } : null;
};
const shotM = async (name) => { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} };

// ---------- M1 — the bench stands, cargo lists the three parts ----------
await step("M1", "Loadout: the modifier bench stands; cargo lists all three seeded parts", async () => {
  if (!(await openLoadout())) return fail("the modifier bench never stood on the Loadout page");
  await sleep(800);
  for (const id of ["modpart-1", "modpart-2", "modpart-3"]) {
    if (!(await testIdPresent(`modifier-part-${id}`))) return fail(`cargo does not list ${id}`);
  }
  if (await testIdPresent("modifier-unfit-vehicle-buggy")) return fail("the buggy already carries a line before any fit");
  await shotM("01-bench-cargo");
  return pass("bench up; Deep Racks, Overdrive Governor, Chaff Choir all loose in cargo; every host row bare");
});

// ---------- M2 — baseline number: buggy rack 0 / 8 ----------
await step("M2", "baseline on glass: the buggy's rack reads cap 8 at the desk", async () => {
  const cap = await buggyRackCap();
  if (!cap) return fail("the buggy rack capacity never read at the desk");
  if (cap.cap !== 8) return fail(`baseline rack cap reads ${cap.cap}, want 8 ("${cap.raw}")`);
  await shotM("02-rack-baseline");
  return pass(`rack reads "${cap.raw}" before any fit`);
});

// ---------- M3 — fit Deep Racks: the number moves 8 → 12 ----------
await step("M3", "fit Deep Racks at the bench → the rack reads cap 12 on glass", async () => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="modifier-bench"]'); if (b) b.scrollIntoView({ block: "start" }); })()`).catch(() => {});
  await sleep(500);
  if (!(await tapTestId("modifier-fit-modpart-1-vehicle-buggy"))) return fail("the Deep Racks FIT button never tapped on the buggy row");
  const fitted = await waitFor(async () => ((await testIdPresent("modifier-unfit-vehicle-buggy")) ? true : null), 20000, "buggy unfit button stands");
  if (!fitted) return fail("the buggy row never showed the fitted state after the fit tap");
  if (await testIdPresent("modifier-part-modpart-1")) return fail("Deep Racks still sits in cargo after the fit");
  const f = await saveFitted("modpart-1");
  if (!f || f.kind !== "vehicle" || f.ref !== "buggy") return fail(`the save does not carry the fit (fittedTo=${JSON.stringify(f)})`);
  const cap = await buggyRackCap();
  if (!cap || cap.cap !== 12) return fail(`after the fit the rack reads ${cap ? cap.raw : "nothing"}, want cap 12`);
  await shotM("03-deep-racks-fitted");
  return pass(`fit posted through the real verb; save carries fittedTo vehicle/buggy; rack reads "${cap.raw}" — the number moved 8 → 12`);
});

// ---------- M4 — swap: Deep Racks off, Overdrive Governor on ----------
await step("M4", "swap: unfit Deep Racks, fit Overdrive Governor → rack back to 8, new line on the row", async () => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="modifier-host-vehicle-buggy"]'); if (b) b.scrollIntoView({ block: "center" }); })()`).catch(() => {});
  await sleep(500);
  if (!(await tapTestId("modifier-unfit-vehicle-buggy"))) return fail("the buggy UNFIT button never tapped");
  const back = await waitFor(async () => ((await testIdPresent("modifier-part-modpart-1")) ? true : null), 20000, "Deep Racks back in cargo");
  if (!back) return fail("Deep Racks never returned to cargo after the unfit");
  if (!(await tapTestId("modifier-fit-modpart-2-vehicle-buggy"))) return fail("the Overdrive Governor FIT button never tapped");
  const fitted = await waitFor(async () => ((await testIdPresent("modifier-unfit-vehicle-buggy")) ? true : null), 20000, "buggy fitted again");
  if (!fitted) return fail("the buggy row never showed the swapped fit");
  const row = await testIdText("modifier-host-vehicle-buggy");
  if (!/Overdrive Governor/.test(row)) return fail(`the buggy row does not carry the Overdrive line: "${row.slice(0, 120)}"`);
  const f = await saveFitted("modpart-2");
  if (!f || f.kind !== "vehicle" || f.ref !== "buggy") return fail(`the save does not carry the swap (fittedTo=${JSON.stringify(f)})`);
  const cap = await buggyRackCap();
  if (!cap || cap.cap !== 8) return fail(`after the swap the rack reads ${cap ? cap.raw : "nothing"}, want cap back to 8`);
  await shotM("04-swapped-overdrive");
  return pass(`swap posted; the row carries Overdrive Governor; rack reads "${cap.raw}" — Deep Racks' +4 is gone with it`);
});

// ---------- M5 — the scrambler: fitted on glass; the lock leg itself ----------
await step("M5", "fit Chaff Choir (SCRAMBLER) on the command hull", async () => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="modifier-host-ship-command"]'); if (b) b.scrollIntoView({ block: "center" }); })()`).catch(() => {});
  await sleep(500);
  if (!(await tapTestId("modifier-fit-modpart-3-ship-command"))) return fail("the Chaff Choir FIT button never tapped on the command hull row");
  const fitted = await waitFor(async () => ((await testIdPresent("modifier-unfit-ship-command")) ? true : null), 20000, "command hull fitted state");
  if (!fitted) return fail("the command hull row never showed the fitted state");
  const row = await testIdText("modifier-host-ship-command");
  if (!/Chaff Choir/.test(row) || !/SCRAMBLER/.test(row)) return fail(`the hull row does not carry the scrambler line: "${row.slice(0, 140)}"`);
  const f = await saveFitted("modpart-3");
  if (!f || f.kind !== "ship" || f.ref !== "command") return fail(`the save does not carry the scrambler fit (fittedTo=${JSON.stringify(f)})`);
  await shotM("05-chaff-choir-fitted");
  return pass("Chaff Choir fitted on the command hull through the real verb; the row reads its SCRAMBLER line; save agrees");
});
await step("M5b", "scrambler proof: a lock attempted on the scrambled carrier", async () => {
  return { status: "NOT REACHED", note: "no enemy system holds a lock on the player anywhere in v1 (checkpoint §0 — Chorus turrets auto-fire, they do not lock), so no glass path exists to attempt the lock; the judge itself is proven by the unit pins: acquireLockOn refuses a scrambled carrier, a standing lock breaks 'scrambled' the moment it steps, and the same lock holds on an unscrambled control (modifiers.test.ts, 27/27)" };
});

// ---------- M6 — unfit: the part returns to cargo ----------
await step("M6", "unfit the buggy → Overdrive Governor returns to cargo", async () => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="modifier-host-vehicle-buggy"]'); if (b) b.scrollIntoView({ block: "center" }); })()`).catch(() => {});
  await sleep(500);
  if (!(await tapTestId("modifier-unfit-vehicle-buggy"))) return fail("the buggy UNFIT button never tapped");
  const back = await waitFor(async () => ((await testIdPresent("modifier-part-modpart-2")) ? true : null), 20000, "Overdrive back in cargo");
  if (!back) return fail("Overdrive Governor never returned to cargo");
  const f = await saveFitted("modpart-2");
  if (f !== null) return fail(`the save still carries the buggy fit (fittedTo=${JSON.stringify(f)})`);
  await shotM("06-unfitted");
  return pass("unfit posted; the part is loose cargo again on glass and on the save");
});

// ---------- M7 — reload: the standing fit persisted ----------
await step("M7", "reload → the Chaff Choir fit persisted (glass + save)", async () => {
  await page.send("Page.reload", {});
  if (!(await waitReady(90000)) || !(await inGame())) return fail("the session never re-stood after the reload");
  await leaveStandingBattle();
  await enterColonyTab();
  if (!(await openLoadout())) return fail("the bench never re-stood after the reload");
  const fitted = await waitFor(async () => ((await testIdPresent("modifier-unfit-ship-command")) ? true : null), 20000, "scrambler fit after reload");
  if (!fitted) return fail("the command hull reads bare after the reload — the fit did not persist");
  const f = await saveFitted("modpart-3");
  if (!f || f.kind !== "ship" || f.ref !== "command") return fail(`the save lost the fit across the reload (fittedTo=${JSON.stringify(f)})`);
  await shotM("07-persisted");
  return pass("after a full reload the hull still carries Chaff Choir on glass, and the save agrees — fitted state persisted");
});

console.log("\n===== MODIFIER DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(11)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
const reached = results.filter((r) => r.status !== "NOT REACHED").length;
console.log(`RESULT: ${reached - fails}/${reached} reached legs pass · ${fails} fail · ${results.length - reached} not reached`);
process.exit(fails ? 1 : 0);
