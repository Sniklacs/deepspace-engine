// radar-size-drive.mjs — THE RADAR'S OWN SIZE drive (Nov 15 2026).
//
// Hans's order, from his live walk: "Make the radar sizable by
// itself" — and the amendment: "I can't see anything on that small
// thing let alone target something." The proof journey, on a FRESH
// account at phone size:
//   found → settle → step onto the home ground:
//     · the radar stands at its design size (152px), handle on it
//     · drag the corner BIGGER (live), drag it SMALLER — the stored
//       number follows the finger both ways
//     · reload: the size he left is the size standing (persistence)
//     · Settings → Display "Radar size": slider to 2.00, type-in to
//       1.25 — the ground radar matches the row's number
//     · MAX size (x2.5): tap ONE pictured mark among several — the
//       designation answers for THAT mark (data-radar-designation)
//     · HUD dial at 0.5, then at the 0.2 floor: the radar does NOT
//       move (decoupling), the handle stays a full-size hand
//     · smallest stand (x0.47): a mark's tap target still measures
//       a fingertip (the 44px hit-area floor, cap-priced)
// Scaffolding is the staging-post drive's, proven on this tree.
// Own loopback (127.0.0.133), own ports (serve 4836 - census 4837 -
// CDP 9763).
// Run: cd site && FLOW_CDP_PORT=9763 FLOW_BIND_IP=127.0.0.133 \
//   NO_PROXY=127.0.0.1,127.0.0.133,localhost bun flow-check/radar-size-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.133";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel, drag } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const MODE = "proof";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/radar-size-2026-11-15";
const PORT = 4836;
const CENSUS_PORT = 4837;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const SHARED_SECRET = "buggy-load-drive-secret";
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
  RAID_SHARED_SECRET: SHARED_SECRET,
  WORLD_REGISTRY_JSON: JSON.stringify([{ worldId: "grays-world", url: `http://${BIND}:${CENSUS_PORT}`, raceLock: "grays" }]),
};
const PROFILE = "/home/hatch/workspace/.flow-profile-radar-size";
const W = 390, H = 844, DSF = 2.625;
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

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
const tidVisible = async (id) => !!(await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return false; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden'; })()`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(2000); }
  return false;
};
const tidText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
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

// ---------- boot ----------
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[rs] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
}
await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });

const censusProc = spawn("bun", ["flow-check/grays-census-standin.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WORLD_ID: "grays-world", RAID_SHARED_SECRET: SHARED_SECRET, GRAYS_CENSUS_PORT: String(CENSUS_PORT), FLOW_BIND_IP: BIND } });
censusProc.stderr.on("data", (d) => process.stderr.write("[census-err] " + d));
censusProc.stdout.on("data", (d) => process.stderr.write("[census-out] " + d));
let censusUp = false;
for (let i = 0; i < 30 && !censusUp; i++) {
  try {
    const r = await fetch(`http://${BIND}:${CENSUS_PORT}/api/world-census`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: SHARED_SECRET }) });
    const j = await r.json().catch(() => null);
    censusUp = r.ok && j?.census?.worldId === "grays-world" && Array.isArray(j?.census?.sites) && j.census.sites.length > 0;
    if (censusUp) console.log(`[rs] census stand-in up: ${j.census.sites.length} sites`);
  } catch { await sleep(1000); }
}
if (!censusUp) { console.error("[rs] census stand-in never answered"); censusProc.kill("SIGKILL"); process.exit(2); }

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[rs] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[rs] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[rs] dist server never came up"); serverProc.kill("SIGKILL"); censusProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
tlsProc.on("exit", (c, sig) => console.log(`[rs] tls-front EXIT code=${c} signal=${sig}`));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[rs] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[rs] chrome EXIT code=${c} signal=${sig}`));
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} try { censusProc.kill("SIGKILL"); } catch {} });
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

const ACCOUNT = "Radarsize" + String(Date.now()).slice(-6);
let savePath = null;
async function readSave() {
  if (!savePath) return null;
  try { return JSON.parse(await readFile(savePath, "utf-8")); } catch { return null; }
}
async function readGame() {
  const raw = await readSave();
  if (!raw) return null;
  return raw.games?.[raw.activeGameId] ?? null;
}

// ---------- 0 — stamp assert ----------
await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === EXPECT_BUILD
    ? pass(`serverBuild=${shellHealth.serverBuild}`)
    : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${EXPECT_BUILD}`);
});

const placeColony = async () => {
  const t = await bodyText().catch(() => "");
  if (!/Choose your ground/i.test(t)) return false;
  const chip = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^sec:\\d+x\\d+$/.test((x.textContent || '').trim()));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (chip) { await tap(page, chip.x, chip.y); await sleep(900); }
  const settle = await findBtn(/Found my colony here/i).catch(() => null) || await findBtn(/Settle on the surveyed ground/i).catch(() => null);
  if (!settle) return false;
  await tap(page, settle.x, settle.y);
  await sleep(6000);
  return true;
};

// ---------- Journey 0 — found (solo-flight pattern) ----------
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Panel Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    await placeColony().catch(() => false);
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface");
  return pass(`account ${ACCOUNT} founded; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});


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

// ---------- shared: close whatever stands (staging-post pattern) ----------
const closeStandingWindows = async () => {
  const beat = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="settings-beat-dismiss"]'); if (!e || e.getClientRects().length === 0) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (beat) { await tap(page, beat.x, beat.y); await sleep(600); }
  const sheetOpen = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="settings-language-list"]'); return !!e && e.getClientRects().length > 0; })()`).catch(() => false);
  if (sheetOpen) {
    const min = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="sheet-minimize"]'); if (!e || e.getClientRects().length === 0) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (min) { await tap(page, min.x, min.y); await sleep(600); }
  }
  for (let passN = 0; passN < 4; passN++) {
    const pts = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="window-close-"]')]
      .map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }))()`).catch(() => []);
    const live = (pts || []).filter(p => p.w > 0 && p.h > 0);
    if (!live.length) return;
    for (const p of live) { await tap(page, p.x, p.y); await sleep(600); }
  }
};

// ---------- radar helpers ----------
const frameInfo = () => evaluate(page, `(() => {
  const f = document.querySelector('[data-testid="ground-radar-disc-frame"]');
  if (!f) return null;
  const r = f.getBoundingClientRect();
  const h = document.querySelector('[data-testid="ground-radar-resize"]');
  const hr = h ? h.getBoundingClientRect() : null;
  const g = document.querySelector('[data-testid="ground-radar-disc"]');
  const gr = g ? g.getBoundingClientRect() : null;
  return { w: r.width, hgt: r.height, x: r.x, y: r.y, scale: f.getAttribute('data-radar-scale'),
    handle: hr ? { x: hr.x + hr.width / 2, y: hr.y + hr.height / 2, w: hr.width, h: hr.height } : null,
    glassC: gr ? { x: gr.x + gr.width / 2, y: gr.y + gr.height / 2 } : null };
})()`).catch(() => null);
const waitFrame = async (ms = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const f = await frameInfo(); if (f) return f; await sleep(1500); }
  return null;
};
// The proactive adjutant's card stands bottom-left — exactly over
// the Cradle door stack — and eats its taps (probe-convicted Nov 15;
// the same seam the site-door crew field-logged). Dismiss him first:
// "I'm good" snoozes him per surface.
const dismissAdjutant = async () => {
  if (await testIdPresent("adjutant-watch-good")) { await tapTestId("adjutant-watch-good").catch(() => {}); await sleep(800); }
  else if (await testIdPresent("adjutant-watch-close")) { await tapTestId("adjutant-watch-close").catch(() => {}); await sleep(800); }
};
const enterHomeGround = async () => {
  await closeStandingWindows().catch(() => {});
  await dismissAdjutant().catch(() => {});
  if (await testIdPresent("home-ground-page")) { const f = await waitFrame(15000); if (f) return f; }
  const DOORS = ["cradle-home-ground-door", "cradle-return-to-avatar", "return-to-avatar"];
  let doorId = null;
  for (const d of DOORS) if (await testIdPresent(d).catch(() => false)) { doorId = d; break; }
  if (!doorId) for (const d of DOORS) if (await waitTestId(d, 15000).catch(() => false)) { doorId = d; break; }
  if (!doorId) {
    const dump = await evaluate(page, `(() => {
      const ids = [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 45);
      return { ids, url: location.pathname, head: (document.body?.innerText || '').slice(0, 120) };
    })()`).catch(() => null);
    console.log("[rs] enterHomeGround NO DOOR — state:", JSON.stringify(dump));
    await screenshot(page, `${OUT}/fail-enter.png`).catch(() => {});
    return null;
  }
  // The door tap can be eaten by a standing beat; retry the tap.
  let stood = false;
  for (let attempt = 0; attempt < 4 && !stood; attempt++) {
    await dismissAdjutant().catch(() => {});
    await tapTestId(doorId).catch(() => {});
    stood = await waitTestId("home-ground-page", 20000).catch(() => false);
    const st = await evaluate(page, `(() => ({ ground: !!document.querySelector('[data-testid="home-ground-page"]'), door: !!document.querySelector('[data-testid="cradle-home-ground-door"]'), frame: !!document.querySelector('[data-testid="ground-radar-disc-frame"]'), adj: !!document.querySelector('[data-testid="adjutant-watch"]') }))()`).catch(() => "eval-dead");
    console.log(`[rs] enterHomeGround attempt ${attempt + 1}: stood=${stood} state=${JSON.stringify(st)}`);
  }
  if (!stood) {
    const dump = await evaluate(page, `(() => {
      const ids = [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 45);
      return { ids, url: location.pathname, head: (document.body?.innerText || '').slice(0, 120) };
    })()`).catch(() => null);
    console.log("[rs] enterHomeGround FAILED — state:", JSON.stringify(dump));
    await screenshot(page, `${OUT}/fail-enter.png`).catch(() => {});
    return null;
  }
  await sleep(5000);
  const fFinal = await waitFrame(30000);
  if (!fFinal) {
    const dump = await evaluate(page, `(() => {
      const ids = [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 45);
      return { ids, url: location.pathname, head: (document.body?.innerText || '').slice(0, 120) };
    })()`).catch(() => null);
    console.log("[rs] enterHomeGround PAGE UP, NO FRAME — state:", JSON.stringify(dump));
    await screenshot(page, `${OUT}/fail-enter.png`).catch(() => {});
  }
  return fFinal;
};
// The ground rail's tab stack (Settings included) stands only while
// the rail is OPEN — the closed rail shows one gateway button,
// ground-controls-open (proven by probe, Nov 15). Open the gateway
// first, then the Settings tab; retry under renderer load.
const openGroundSettings = async () => {
  if (await testIdPresent("settings-radar-scale")) return true;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!(await testIdPresent("ground-settings-open"))) {
      await tapTestId("ground-controls-open").catch(() => {});
      await sleep(1200);
    }
    await tapTestId("ground-settings-open").catch(() => {});
    if (await waitTestId("settings-radar-scale", 9000).catch(() => false)) return true;
    await sleep(1000);
  }
  return testIdPresent("settings-radar-scale");
};
const closeSettings = async () => {
  const pt = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.getAttribute('aria-label') === 'Close');
    const el = bs[bs.length - 1];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (pt) { await tap(page, pt.x, pt.y); await sleep(1200); }
  for (let i = 0; i < 10 && (await testIdPresent("settings-radar-scale")); i++) await sleep(500);
};
const storedDevice = () => evaluate(page, `(() => { try { return JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); } catch { return {}; } })()`).catch(() => ({}));
const setStoredDeviceRaw = async (patch) => evaluate(page, `(() => { const k = 'dse.device.v1'; const cur = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify(Object.assign(cur, ${JSON.stringify(patch)}))); return true; })()`).catch(() => false);
// A direct localStorage patch can race the app's own write-back or a
// mid-navigation page; verify by reading the record back, retry until
// it stands. Returns true only when the patch is provably stored.
const setStoredDevice = async (patch) => {
  for (let attempt = 0; attempt < 4; attempt++) {
    await setStoredDeviceRaw(patch);
    await sleep(400);
    const dev = await storedDevice();
    if (Object.entries(patch).every(([k, v]) => dev[k] === v)) return true;
    await sleep(800);
  }
  return false;
};
const dragHandle = async (from, to, midShot) => {
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from.x, y: from.y, id: 1 }] });
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y, id: 1 }] });
    await sleep(45);
    if (midShot && i === 8) await screenshot(page, midShot).catch(() => {});
  }
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(1300);
};
const reloadInGame = async () => {
  await page.send("Page.reload", {});
  await sleep(9000);
  return inGame();
};
const setRangeValue = (testid, value) => evaluate(page, `(() => {
  const inp = document.querySelector('[data-testid="${testid}"]');
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(String(value))});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`).catch(() => false);

// ---------- 1.1 — the radar stands at design size, handle on it ----------
await step("1.1", "home ground: radar at design size (152px), resize handle standing", async () => {
  const f = await enterHomeGround();
  if (!f) { await screenshot(page, `${OUT}/fail-1_1.png`).catch(() => {}); return fail("no radar frame stood on the home ground"); }
  if (!f.handle) return fail("no resize handle on the radar");
  await screenshot(page, `${OUT}/01-default.png`);
  return Math.abs(f.w - 152) <= 6 && f.scale === "1.00" && f.handle.w >= 36
    ? pass(`frame ${Math.round(f.w)}px at scale ${f.scale}; handle ${Math.round(f.handle.w)}x${Math.round(f.handle.h)}px`)
    : fail(`frame w=${Math.round(f.w)} scale=${f.scale} handle=${f.handle ? Math.round(f.handle.w) : "none"}`);
});

// ---------- 1.2 — drag the corner BIGGER ----------
await step("1.2", "drag the handle: radar grows live, the stored number follows", async () => {
  const f0 = await frameInfo();
  if (!f0?.handle) return fail("handle gone before the drag");
  await dragHandle(f0.handle, { x: f0.handle.x + 140, y: f0.handle.y + 40 }, `${OUT}/02-mid-drag.png`);
  const f1 = await frameInfo();
  await screenshot(page, `${OUT}/02-big.png`);
  const stored = (await storedDevice())?.radarScale;
  const want = 1 + 140 / 152;
  return f1 && f1.w > f0.w + 100 && Math.abs(parseFloat(f1.scale) - want) < 0.16 && Math.abs((stored ?? 0) - want) < 0.16
    ? pass(`frame ${Math.round(f0.w)}->${Math.round(f1.w)}px, scale ${f1.scale}, stored radarScale=${stored}`)
    : fail(`f0=${Math.round(f0.w)} f1=${f1 ? Math.round(f1.w) : "?"} scale=${f1?.scale} stored=${stored} want~${want.toFixed(2)}`);
});

// ---------- 1.3 — drag it SMALLER ----------
await step("1.3", "drag the handle back: radar shrinks, the stored number follows", async () => {
  const f1 = await frameInfo();
  if (!f1?.handle) return fail("handle gone before the shrink drag");
  await dragHandle(f1.handle, { x: f1.handle.x - 190, y: f1.handle.y - 30 });
  const f2 = await frameInfo();
  await screenshot(page, `${OUT}/03-small.png`);
  const stored = (await storedDevice())?.radarScale;
  return f2 && f2.w < f1.w - 120 && Math.abs((stored ?? 0) - parseFloat(f2.scale)) < 0.03
    ? pass(`frame ${Math.round(f1.w)}->${Math.round(f2.w)}px, scale ${f2.scale}, stored=${stored}`)
    : fail(`f1=${Math.round(f1.w)} f2=${f2 ? Math.round(f2.w) : "?"} scale=${f2?.scale} stored=${stored}`);
});

// ---------- 1.4 — persistence across reload ----------
await step("1.4", "reload: the size he left is the size standing", async () => {
  const before = await frameInfo();
  const target = parseFloat(before?.scale ?? "0");
  if (!(await reloadInGame())) return fail("not back in game after reload");
  const f = await enterHomeGround();
  if (!f) return fail("no radar frame after reload");
  const stored = (await storedDevice())?.radarScale;
  return Math.abs(parseFloat(f.scale) - target) <= 0.03 && Math.abs((stored ?? 0) - target) < 0.03
    ? pass(`scale ${f.scale} after reload (was ${target.toFixed(2)}), stored=${stored}`)
    : fail(`scale=${f.scale} stored=${stored} target=${target}`);
});

// ---------- 1.5 — the Settings row drives the same number ----------
await step("1.5", "Settings -> Display: slider 2.00 then type-in 1.25 — the ground radar matches", async () => {
  if (!(await openGroundSettings())) { await screenshot(page, `${OUT}/fail-1_5.png`).catch(() => {}); return fail("the Radar size row never stood in Settings"); }
  if (!(await setRangeValue("settings-radar-scale", 2))) return fail("slider write failed");
  await sleep(900);
  await evaluate(page, `(() => { const inp = document.querySelector('[data-testid="settings-radar-scale-input"]'); if (inp) { inp.focus(); inp.select && inp.select(); } return !!inp; })()`).catch(() => {});
  await setInput(`document.querySelector('[data-testid="settings-radar-scale-input"]')`, "1.25");
  await sleep(900);
  const storedMid = (await storedDevice())?.radarScale;
  await screenshot(page, `${OUT}/05-settings-row.png`);
  await closeSettings().catch(() => {});
  await sleep(800);
  const f = await frameInfo();
  return f && Math.abs(parseFloat(f.scale) - 1.25) <= 0.03 && Math.abs((storedMid ?? 0) - 1.25) < 0.03
    ? pass(`row set 1.25; ground radar stands at scale ${f.scale} (${Math.round(f.w)}px), stored=${storedMid}`)
    : fail(`frame scale=${f?.scale} w=${f ? Math.round(f.w) : "?"} storedMid=${storedMid}`);
});

// ---------- 1.6 — MAX size: tap ONE mark among several ----------
await step("1.6", "max size: tap one pictured mark — the designation answers for THAT mark", async () => {
  if (!(await openGroundSettings())) return fail("Settings row never stood for the max set");
  if (!(await setRangeValue("settings-radar-scale", 2.5))) return fail("slider write to max failed");
  await sleep(900);
  await closeSettings().catch(() => {});
  await sleep(800);
  const f = await frameInfo();
  if (!f || f.w < 350) return fail(`max frame too small: w=${f ? Math.round(f.w) : "?"}`);
  const marks = await evaluate(page, `(() => {
    const hits = [...document.querySelectorAll('[data-testid^="ground-radar-"][data-testid$="-hit"]')];
    return hits.map(h => {
      const r = h.getBoundingClientRect();
      const g = h.closest('g[data-testid]');
      return { g: g ? g.getAttribute('data-testid') : null, kind: g ? g.getAttribute('data-kind') : null, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width };
    }).filter(m => m.w > 0);
  })()`).catch(() => []);
  const pictured = (marks || []).filter(m => m.g && m.kind);
  if (!pictured.length || pictured.length < 2) { await screenshot(page, `${OUT}/fail-1_6.png`).catch(() => {}); return fail(`fewer than two pictured marks stand on the disc (${pictured.length})`); }
  const c = f.glassC;
  const cands = pictured.filter(m => !c || Math.hypot(m.x - c.x, m.y - c.y) > 20);
  const pool = cands.length ? cands : pictured;
  // Isolation is measured against EVERY hit area on the disc —
  // bunker and contact halos occupy tap space too.
  let best = null, bestScore = -1;
  for (const m of pool) {
    let d = Infinity;
    for (const o of marks) if (o !== m) d = Math.min(d, Math.hypot(m.x - o.x, m.y - o.y));
    if (d > bestScore) { bestScore = d; best = m; }
  }
  const seg = best.g.replace("ground-radar-", "");
  const id = seg.slice(seg.indexOf("-") + 1);
  const want = `${best.kind}:${id}`;
  await tap(page, best.x, best.y);
  let got = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 12000 && got !== want) {
    got = await evaluate(page, `(() => { const e = document.querySelector('[data-radar-designation]'); return e ? e.getAttribute('data-radar-designation') : null; })()`).catch(() => null);
    if (got !== want) await sleep(700);
  }
  await screenshot(page, `${OUT}/06-max-mark.png`);
  return got === want
    ? pass(`frame ${Math.round(f.w)}px; ${pictured.length} pictured marks stand; tapped ${best.g} (nearest other hit area ${Math.round(bestScore)}px away) — designation: ${got}`)
    : fail(`tapped ${best.g} want=${want} got=${got} pictured=${pictured.length} allHits=${marks.length}`);
});

// ---------- 1.7 — the dial no longer prices the radar ----------
await step("1.7", "HUD dial 0.5, then the 0.2 floor: the radar does not move; the handle stays a full hand", async () => {
  const fMax = await frameInfo();
  if (!fMax) return fail("no frame before the dial legs");
  if (!(await setStoredDevice({ hudScale: 0.5 }))) return fail("the dial 0.5 patch never landed in the stored record");
  if (!(await reloadInGame())) return fail("not back in game at dial 0.5");
  const f5 = await enterHomeGround();
  if (!f5) { await screenshot(page, `${OUT}/fail-1_7a.png`).catch(() => {}); return fail("no frame at dial 0.5"); }
  await screenshot(page, `${OUT}/07-dial-05.png`);
  if (!(await setStoredDevice({ hudScale: 0.2 }))) return fail("the dial 0.2 patch never landed in the stored record");
  if (!(await reloadInGame())) return fail("not back in game at dial 0.2");
  const f2 = await enterHomeGround();
  if (!f2) { await screenshot(page, `${OUT}/fail-1_7b.png`).catch(() => {}); return fail("no frame at dial 0.2"); }
  await screenshot(page, `${OUT}/08-dial-02.png`);
  const ok = Math.abs(f5.w - fMax.w) <= 8 && Math.abs(f2.w - fMax.w) <= 8 && f5.handle && f5.handle.w >= 36 && f2.handle && f2.handle.w >= 36;
  return ok
    ? pass(`frame ${Math.round(fMax.w)}px at max; dial 0.5 -> ${Math.round(f5.w)}px, dial 0.2 -> ${Math.round(f2.w)}px; handle ${Math.round(f2.handle.w)}px at the floor`)
    : fail(`wMax=${Math.round(fMax.w)} w05=${Math.round(f5.w)} w02=${Math.round(f2.w)} handle02=${f2.handle ? Math.round(f2.handle.w) : "none"}`);
});

// ---------- 1.8 — the hit-area floor at the smallest stand ----------
await step("1.8", "smallest stand (x0.47): a mark's tap target still measures a fingertip", async () => {
  if (!(await setStoredDevice({ radarScale: 0.47, hudScale: 1 }))) return fail("the min-size patch never landed in the stored record");
  if (!(await reloadInGame())) return fail("not back in game for the min leg");
  await sleep(6000); // the third reload boots slowest under load — let it settle
  const f = await enterHomeGround();
  if (!f) return fail("no frame at min size");
  const hit = await evaluate(page, `(() => {
    const h = document.querySelector('[data-testid^="ground-radar-"][data-testid$="-hit"]');
    if (!h) return null;
    const r = h.getBoundingClientRect();
    return { w: r.width, id: h.getAttribute('data-testid') };
  })()`).catch(() => null);
  await screenshot(page, `${OUT}/09-min.png`);
  if (!hit) return fail(`frame stands at ${Math.round(f.w)}px but no mark hit area to measure`);
  return Math.abs(f.w - 71) <= 7 && hit.w >= 36
    ? pass(`frame ${Math.round(f.w)}px; ${hit.id} tap target ${Math.round(hit.w)}px wide`)
    : fail(`frame w=${Math.round(f.w)} hit=${JSON.stringify(hit)}`);
});

// ---------- 9.9 — no JS exceptions across the whole drive ----------
await step("9.9", "zero JS exceptions across the drive", async () => {
  return exceptions.length === 0
    ? pass("clean console")
    : fail(`${exceptions.length} exceptions: ${exceptions.slice(0, 3).join(" | ")}`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[rs] ===== RADAR SIZE DRIVE (${MODE}): ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[rs] exception: ${e}`);
await writeFile(`${OUT}/drive-results-${MODE}.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, mode: MODE, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
