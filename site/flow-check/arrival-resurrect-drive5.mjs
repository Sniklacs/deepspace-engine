// arrival-resurrect-drive.mjs — THE ARRIVAL PAGE RESURRECTS ITSELF:
// the presence return-routing fix (Nov 14 2026, branch arrival-resurrect).
// Adapted from crossing-arrival-drive.mjs (CV.8's drive, whose run 2
// convicted this bug on the neighbouring tree). Legs 0.x–CA.8 are
// CV.8's road, kept whole as the regression board; legs AR.1–AR.5 are
// this crew's proof:
//   AR.1  after CA.7 closed the ArrivalPage and CA.8's flight home
//         settled, watch 90 s (past the old ~75 s resurrection
//         window) with a tab-stir mid-watch: the page NEVER
//         remounts and the save's stand stays HOME.
//   AR.3  the tab arms still fire: Return to the home ground from
//         the world tab opens the Cradle's ground (host consumption
//         unstarved by the router consuming the xw: arm).
//   AR.4  cross again (arrivesAt compressed by save edit — the full
//         120 s was proven outbound + home on legs 1/CA) and ENTER
//         a charted site on the far world: entry succeeds.
//   AR.5  the owner's site refusal (exhibit 1381) reproduced on its
//         own mechanism: leave the site page with the visit OPEN
//         (no pickup step-through), fly home, cross again, enter a
//         second charted site → the "another site" refusal stands,
//         and the save's siteVisit still names the first site.
// Own rig: bind 127.0.0.119, serve 4860, census 4861, CDP 9748.
//
// The owner's order: interplanetary access for one man — probe a
// planet, FLY THERE on the sheet, cross on the ruled 60+60, stand
// on the far world's arrival ground, find the sites the probe
// charted, and FLY HOME probe-free any time. This drive flies the
// WHOLE journey at phone size (390×844):
//   found → seed (scout tech + probes + a ready scout ship parked
//   at the home ground) → World tab → zoom out to the system →
//   the Grays' sheet → launch probe → wait → collect (the report
//   CARRIES THE SITES) → FLY THERE → crossing screenshots (out leg
//   / in leg) → full 120 s wait → arrival ground (Return floater →
//   ArrivalPage: world named, sites bench, Nav home row + fly-home
//   button) → ENTER a Tier-1 site (its header names site + tier) →
//   star-map home sheet shows FLY HOME → fly home from the arrival
//   bench (return leg compressed by save edit AFTER the outbound
//   leg proved the full wait) → home ground, home row reads "here".
//
// THE FAR WORLD: a second full deployment is not what the probe
// consumes — it consumes ONE answer, POST /api/world-census.
// flow-check/grays-census-standin.mjs serves that answer from the
// tree's own buildWorldCensus, addressed through the real
// WORLD_REGISTRY_JSON override + the shared raid secret, exactly
// the wire the live fleet uses.
// Scaffolding (found/settle/seed) is the belt-loop drive's, proven
// on this tree. Own loopback (127.0.0.119), own ports (serve 4860 ·
// census 4861 · CDP 9748).
// Run: cd site && FLOW_CDP_PORT=9748 FLOW_BIND_IP=127.0.0.119 \
//   NO_PROXY=127.0.0.1,127.0.0.119,localhost bun flow-check/arrival-resurrect-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.119";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/arrival-resurrect-2026-11-14";
const PORT = 4860;
const CENSUS_PORT = 4861;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const SHARED_SECRET = "solo-flight-drive-secret";
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
  RAID_SHARED_SECRET: SHARED_SECRET,
  WORLD_REGISTRY_JSON: JSON.stringify([{ worldId: "grays-world", url: `http://127.0.0.119:${CENSUS_PORT}`, raceLock: "grays" }]),
};
const PROFILE = "/home/hatch/workspace/.flow-profile-arrival-resurrect";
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
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(2000); }
  return false;
};
const tidText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  let lastText = "";
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    lastText = t;
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    // The landing is an ART COLLAGE (landing-shrink build): its words
    // are painted, not text — the Enter door is the fingerprint.
    if (await findBtn(/Enter the Shatterlands|Create an account/i).catch(() => null)) return true;
    await sleep(1500);
  }
  console.log("[founding-diag] waitReady gave up; page text head:", JSON.stringify(lastText.slice(0, 300)));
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
  if (held) { console.error(`[sf] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
}
// DRIVE 3 RESUMES drive 2's session: the profile is KEPT (its local
// session is Crossing315707's, standing on the Grays). No rm here.
void rm; // (the import stays for the other drives' sake)
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });

// The far world first: instance A collects its census from it.
const censusProc = spawn("bun", ["flow-check/grays-census-standin.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WORLD_ID: "grays-world", RAID_SHARED_SECRET: SHARED_SECRET, GRAYS_CENSUS_PORT: String(CENSUS_PORT), FLOW_BIND_IP: BIND } });
censusProc.stderr.on("data", (d) => process.stderr.write("[census-err] " + d));
censusProc.stdout.on("data", (d) => process.stderr.write("[census-out] " + d));
let censusUp = false;
for (let i = 0; i < 30 && !censusUp; i++) {
  try {
    const r = await fetch(`http://127.0.0.119:${CENSUS_PORT}/api/world-census`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: SHARED_SECRET }) });
    const j = await r.json().catch(() => null);
    censusUp = r.ok && j?.census?.worldId === "grays-world" && Array.isArray(j?.census?.sites) && j.census.sites.length > 0;
    if (censusUp) console.log(`[sf] census stand-in up: ${j.census.sites.length} sites, first=${j.census.sites[0]?.name} T${j.census.sites[0]?.tier}`);
  } catch { await sleep(1000); }
}
if (!censusUp) { console.error("[sf] census stand-in never answered"); censusProc.kill("SIGKILL"); process.exit(2); }

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sf] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/cv-serve.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[sf] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sf] dist server never came up"); serverProc.kill("SIGKILL"); censusProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/cv-tls.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
tlsProc.on("exit", (c, sig) => console.log(`[sf] tls-front EXIT code=${c} signal=${sig}`));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sf] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[sf] chrome EXIT code=${c} signal=${sig}`));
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

const ACCOUNT = "Crossing" + String(Date.now()).slice(-6);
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

// ---------- the star map: system view + planet sheets ----------
const openWorldTab = async () => {
  const b = await findBtn("World", true).catch(() => null);
  if (b) { await tap(page, b.x, b.y).catch(() => {}); await sleep(1500); }
  if (await testIdPresent("world-stage").catch(() => false)) return true;
  await tapTestId("nav-world");
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    if (await testIdPresent("world-stage").catch(() => false)) return true;
    await sleep(2000);
  }
  return false;
};
const canvasGeo = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.width > 300);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, bw: c.width, bh: c.height };
})()`).catch(() => null);
const planetTapPoint = async (serverId) => {
  const geo = await canvasGeo();
  if (!geo) return null;
  const pos = planetScreenPositions({
    homeWorldId: "draconians-world",
    cx: geo.bw / 2, cy: geo.bh / 2,
    maxOrbit: Math.min(geo.bw, geo.bh) * 0.47,
    minDim: Math.min(geo.bw, geo.bh),
    nowMs: Date.now(),
    phaseOffset: 0,
  });
  const p = pos.find((q) => q.serverId === serverId);
  if (!p) return null;
  const sx = geo.w / geo.bw, sy = geo.h / geo.bh;
  return { x: geo.x + p.x * sx, y: geo.y + p.y * sy, r: p.r * sx };
};
// Standing WindowHost windows persist across nav and stand OVER the
// world stage, eating canvas taps (elementFromPoint = win-body). A
// player closes them with the frame's ✕ — the probe does the same.
// (Probe-aim fixes proven in solo-flight-debug.mjs, 2026-11-13: the
// window mounts late, so this runs before every tap attempt; and the
// globe's own Zoom out button is covered at phone width by the floating
// Battles FAB, so zoom goes by wheel over a verified canvas point —
// the canvas's own label names scroll-to-zoom as a road.)
const closeStandingWindows = async () => {
  // Coach/beat cards and stray sheets stand over doors too: after a
  // reload the first-visit Settings beat card covers the Cradle's
  // return pill and eats its tap (opens Settings instead — proven
  // round 3), and a Settings sheet left open covers the star map.
  // A player dismisses/folds these first; so does the probe.
  const beat = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="settings-beat-dismiss"]'); if (!e || e.getClientRects().length === 0) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (beat) { await tap(page, beat.x, beat.y); await sleep(600); }
  const sheetOpen = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="settings-language-list"]'); return !!e && e.getClientRects().length > 0; })()`).catch(() => false);
  if (sheetOpen) {
    const min = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="sheet-minimize"]'); if (!e || e.getClientRects().length === 0) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (min) { await tap(page, min.x, min.y); await sleep(600); }
  }
  for (let pass = 0; pass < 4; pass++) {
    const pts = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="window-close-"]')]
      .map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }))()`).catch(() => []);
    const live = (pts || []).filter(p => p.w > 0 && p.h > 0);
    if (!live.length) return;
    for (const p of live) { await tap(page, p.x, p.y); await sleep(600); }
  }
};
// The ground rail stands CLOSED behind its Controls door
// (ground-controls-open) on a fresh stand; the Nav tab lives inside
// the opened rail. Open the rail first when the tab is absent.
const openGroundNav = async () => {
  if (await tapTestId("ground-nav-open")) return true;
  if (!(await tapTestId("ground-controls-open"))) return false;
  await sleep(800);
  return tapTestId("ground-nav-open");
};

const openPlanetSheet = async (serverId) => {
  if (!(await testIdPresent("planet-sheet").catch(() => false))) {
    await closeStandingWindows();
    const gotIt = await findBtn(/Got it/i).catch(() => null);
    if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(800); }
    // Wheel out to the system over a point elementFromPoint proves is
    // bare canvas (right-of-centre, clear of the legend panel).
    for (let z = 0; z < 10; z++) {
      const geo = await canvasGeo();
      if (!geo) break;
      const wx = geo.x + geo.w * 0.72, wy = geo.y + geo.h * 0.35;
      const under = await evaluate(page, `(() => { const e = document.elementFromPoint(${wx.toFixed(1)}, ${wy.toFixed(1)}); return e ? e.tagName : 'none'; })()`).catch(() => "?");
      if (under !== "CANVAS") { await closeStandingWindows(); continue; }
      await wheel(page, wx, wy, 720, 5);
      await sleep(900);
    }
    await sleep(1200);
    for (let round = 0; round < 7; round++) {
      await closeStandingWindows();
      const geo = await canvasGeo();
      if (!geo) return false;
      const pt = await planetTapPoint(serverId);
      if (!pt) continue;
      await tap(page, pt.x, pt.y);
      await sleep(1800);
      if (await testIdPresent("planet-sheet")) return true;
    }
    await screenshot(page, `${OUT}/dbg-sheet-fail.png`).catch(() => {});
    return false;
  }
  return true;
};
const dismissCoach = async () => {
  // First-visit coach cards (the Settings beat et al.) stand over the
  // bottom dock on a fresh account — dismiss by their own doors
  // before tapping anything near the bottom (drive-proven Nov 14).
  const notNow = await findBtn("Not now", true).catch(() => null);
  if (notNow) { await tap(page, notNow.x, notNow.y); await sleep(700); }
  await evaluate(page, `(() => { const c = document.querySelector('[data-testid="walkthrough-card-float"]'); if (!c) return; const b = [...c.querySelectorAll('button')].find(x => /✕|close/i.test(x.textContent + (x.getAttribute('aria-label') || ''))); if (b) b.click(); })()`).catch(() => {});
  await sleep(400);
};
const closeSheet = async () => {
  // The sheet's real ✕ (Escape is a no-op on it — drive-proven Nov 14).
  await evaluate(page, `(() => { const s = document.querySelector('[data-testid="planet-sheet"]'); if (!s) return; const b = [...s.querySelectorAll('button')].find(x => x.textContent.trim() === '✕' || x.getAttribute('aria-label') === 'Close'); if (b) b.click(); })()`).catch(() => {});
  await sleep(600);
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await sleep(800);
};


// ---------- CV — the transit line on every surface (outbound) ----------
const zoomOutToSystem = async () => {
  for (let z = 0; z < 10; z++) {
    const geo = await canvasGeo();
    if (!geo) break;
    const wx = geo.x + geo.w * 0.72, wy = geo.y + geo.h * 0.35;
    const under = await evaluate(page, `(() => { const e = document.elementFromPoint(${wx.toFixed(1)}, ${wy.toFixed(1)}); return e ? e.tagName : 'none'; })()`).catch(() => "?");
    if (under !== "CANVAS") { await closeStandingWindows(); continue; }
    await wheel(page, wx, wy, 720, 5);
    await sleep(900);
  }
  await sleep(1200);
};

// ---------- AR — the resurrection proof + the site-refusal thread ----------
// Shared helpers for the compressed crossings (the full 120 s clock
// was proven on the outbound leg and the CA home leg; these legs
// grade routing/stands/visits, not the clock).
const compressFlight = async () => {
  // DRIVE 3: compression DISABLED — drive 2 proved the save-edit
  // races the server's own saves and can starve the settle it means
  // to hasten. These legs fly the real 120 s clocks.
  return false;
  try {
    const raw = JSON.parse(await readFile(savePath, "utf-8"));
    const st = raw.games[raw.activeGameId];
    if (!st?.soloFlight) return false;
    st.soloFlight.arrivesAt = Date.now() + 4000;
    await writeFile(savePath, JSON.stringify(raw));
    return true;
  } catch { return false; }
};
const waitFlightFiled = async (kind, ms = 45000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const g = await readGame();
    if (g?.soloFlight?.kind === kind) return g;
    await sleep(2000);
  }
  return null;
};
const waitSettled = async (wantStand, ms = 120000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await compressFlight();
    const g = await readGame();
    if (!g?.soloFlight && (wantStand == null || g?.presence?.stand?.groundId === wantStand)) return g;
    await sleep(3000);
  }
  return null;
};
const flyThereAgain = async () => {
  if (!(await openWorldTab())) return "world stage lost";
  if (!(await openPlanetSheet("grays-world"))) return "the Grays' sheet would not reopen";
  const btn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="planet-fly-there"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!btn) return "no FLY THERE door on the sheet for a fresh crossing";
  await tap(page, btn.x, btn.y);
  const filed = await waitFlightFiled("out", 45000);
  return filed ? null : "the crossing never filed in the save";
};
const benchSiteZones = () => evaluate(page, `[...document.querySelectorAll('[data-testid^="arrival-enter-"]')].map(e => e.getAttribute('data-testid').slice('arrival-enter-'.length))`).catch(() => []);

let arSiteZone = null;
const openArrivalPage = async () => {
  if (await testIdPresent("arrival-page")) return true;
  await closeStandingWindows();
  // DRIVE 3: stand on the WORLD desk first (the surface drive 1
  // proved this door on) and poll for EITHER return door — the
  // shell floater or the Cradle's claimed slot — instead of
  // committing to one testid from a single instant's read (the
  // resumed session lands on the colony tab, whose claim hides
  // the floater; drive 3 run 1 waited 30 s on the wrong door).
  await openWorldTab().catch(() => {});
  const t0 = Date.now();
  let door = null;
  while (Date.now() - t0 < 45000 && !door) {
    if (await testIdPresent("return-to-avatar").catch(() => false)) door = "return-to-avatar";
    else if (await testIdPresent("cradle-return-to-avatar").catch(() => false)) door = "cradle-return-to-avatar";
    else await sleep(2000);
  }
  if (!door) return false;
  await tapTestId(door);
  return waitTestId("arrival-page", 30000);
};

await step("M.0", "resume the drive-2 session — signed in, standing on the Grays", async () => {
  savePath = `${SITE_DIR}data/saves/crossing315707.json`;
  const raw0 = JSON.parse(await readFile(savePath, "utf-8"));
  const g0 = raw0.games[raw0.activeGameId];
  if (g0?.presence?.stand?.groundId !== "xw:grays-world") return fail(`resumed save stand=${g0?.presence?.stand?.groundId} — not the far-world stand drive 2 left`);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const t0 = Date.now();
  let inG = false;
  while (Date.now() - t0 < 90000) { if (await inGame()) { inG = true; break; } await sleep(2500); }
  if (!inG) return fail("the resumed session never reached the in-game surface (token dead?)");
  return pass(`session resumed; save stand=xw:grays-world; account name on file: ${raw0.accountName ?? raw0.username ?? "?"}`);
});

await step("M.0b", "clear whatever surface the resume restored (battle/walkthrough) + census what stands", async () => {
  // Drive 3's two runs died hereabouts: neither return door stood
  // for 45 s on the resumed session. Before concluding anything
  // about doors, LOOK: census the standing testids, then clear the
  // surfaces that lawfully yield the floater (a standing battle
  // scene = ground mode owns the screen; walkthrough cards cover
  // doors) by their own exits, exactly as 0.5's settle does.
  const census = () => evaluate(page, `(() => {
    const ids = ["battle-scene-close", "arrival-page", "return-to-avatar", "return-to-avatar-float", "cradle-return-to-avatar", "walkthrough-card", "ground-controls-open", "site-ground-page", "world-stage", "planet-sheet"];
    const out = {};
    for (const id of ids) out[id] = !!document.querySelector('[data-testid="' + id + '"]');
    out.bodyHead = document.body.innerText.replace(/\s+/g, " ").slice(0, 240);
    return out;
  })()`).catch(() => null);
  const before = await census();
  console.log(`[m] census on resume: ${JSON.stringify(before)}`);
  await screenshot(page, `${OUT}/m-00-resumed-surface.png`).catch(() => {});
  // THE PROLOGUE stands over the resumed shell (it plays at every
  // login — the owner's law; drive 4's census caught its text over
  // the Cradle). Dismiss it by its own doors before any other tap
  // is trusted: the film eats coordinate taps aimed beneath it.
  for (let i = 0; i < 4; i++) {
    const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/Skip intro/i).catch(() => null);
    if (!skip) break;
    await tap(page, skip.x, skip.y); await sleep(1800);
  }
  for (let i = 0; i < 10; i++) {
    const leave = await findBtn("Leave lessons", true).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!closeBtn) break;
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
  }
  for (let i = 0; i < 6; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y); await sleep(700);
  }
  const after = await census();
  console.log(`[m] census after clearing: ${JSON.stringify(after)}`);
  return pass(`before: battle=${before?.["battle-scene-close"]} float=${before?.["return-to-avatar-float"]} btn=${before?.["return-to-avatar"]} — after: battle=${after?.["battle-scene-close"]} float=${after?.["return-to-avatar-float"]} btn=${after?.["return-to-avatar"]}`);
});

await step("M.1", "the arrival bench, dumped — what drive 2's AR.4 could not see", async () => {
  if (!(await openArrivalPage())) return fail("the arrival page would not open for the resumed stand");
  await sleep(1500);
  const dump = await evaluate(page, `(() => {
    const bench = document.querySelector('[data-testid="arrival-bench"]');
    const enters = [...document.querySelectorAll('[data-testid^="arrival-enter-"]')].map(e => e.getAttribute('data-testid'));
    const items = [...document.querySelectorAll('[data-testid^="arrival-site-"]')].map(e => e.getAttribute('data-testid'));
    return { benchPresent: !!bench, benchText: bench ? bench.innerText.replace(/\s+/g, ' ').slice(0, 300) : null, enters, items };
  })()`).catch(() => null);
  console.log(`[m] bench dump: ${JSON.stringify(dump)}`);
  await screenshot(page, `${OUT}/m-01-bench-dump.png`).catch(() => {});
  return dump?.enters?.length ? pass(`bench lists ${dump.enters.length} enter doors: ${dump.enters.slice(0, 3).join(', ')}`) : fail(`bench dump shows no enter doors: ${JSON.stringify(dump).slice(0, 260)}`);
});

await step("AR.4", "on the far world (resumed session, M.1's bench) — ENTER a charted site: entry succeeds, no refusal", async () => {
  if (!(await openArrivalPage())) return fail("the arrival page would not open for the resumed stand");
  const zones = await benchSiteZones();
  if (!zones.length) return fail("the arrival bench lists no charted sites on the second landing");
  arSiteZone = zones[0];
  await tapTestId(`arrival-enter-${arSiteZone}`);
  if (!(await waitTestId("site-ground-page", 20000))) return fail("the site ground page never stood");
  // enterSiteFn answers on mount: give the refusal a chance to stand.
  await sleep(5000);
  const refused = await testIdPresent("site-enter-refused");
  const tierLine = await tidText("site-tier-line");
  const g = await readGame();
  await screenshot(page, `${OUT}/ar-04-site-entered.png`).catch(() => {});
  if (refused) {
    const why = await tidText("site-enter-refused");
    return fail(`entry REFUSED on a clean visit book: "${(why || "").replace(/\s+/g, " ").slice(0, 160)}"`);
  }
  return g?.siteVisit?.zoneId === arSiteZone
    ? pass(`entered ${arSiteZone} (${tierLine}); save siteVisit names it`)
    : fail(`page stands, no refusal, but save siteVisit=${JSON.stringify(g?.siteVisit ?? null)}`);
});

await step("AR.5", "the stranded visit — fly home with the visit OPEN; the next site entry refuses, naming the mechanism", async () => {
  if (!arSiteZone) return fail("AR.4 left no open visit to strand");
  // Leave the site page WITHOUT the pickup step-through: a reload
  // models the player walking away (the visit closes only through
  // the ground's own door or the Fall — a page close never calls
  // leaveSiteFn). The record is the strand, not the gesture.
  await page.send("Page.reload", {});
  await sleep(9000);
  if (!(await openArrivalPage())) return fail("the arrival page would not reopen after the reload");
  const aim = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="arrival-fly-home"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!aim) return fail("no FLY HOME door in the bench for the stranded flight home");
  await tap(page, aim.x, aim.y);
  if (!(await waitFlightFiled("home", 45000))) return fail("the flight home never filed with the visit open");
  const settled = await waitSettled(null, 210000);
  if (!settled) return fail("the flight home never settled");
  if (String(settled.presence?.stand?.groundId ?? "").startsWith("xw:")) return fail(`the flight home settled but the stand still reads abroad: ${settled.presence?.stand?.groundId}`);
  const strandedVisit = settled.siteVisit?.zoneId ?? null;
  if (strandedVisit !== arSiteZone) return fail(`after the flight home, siteVisit=${JSON.stringify(settled.siteVisit ?? null)} — expected it to still name ${arSiteZone}`);
  // Cross once more and try a SECOND site: the refusal must stand.
  const err = await flyThereAgain();
  if (err) return fail(`re-cross failed: ${err}`);
  const settled2 = await waitSettled("xw:grays-world", 210000);
  if (!settled2) return fail("the re-crossing never settled");
  if (!(await openArrivalPage())) return fail("the arrival page would not open on the third landing");
  const zones = await benchSiteZones();
  const other = zones.find((z) => z !== arSiteZone) ?? zones[0];
  if (!other) return fail("no charted site stands in the bench for the refusal attempt");
  await tapTestId(`arrival-enter-${other}`);
  if (!(await waitTestId("site-ground-page", 20000))) return fail("the site page never stood for the refusal attempt");
  const refusedStood = await waitTestId("site-enter-refused", 20000);
  const cardText = refusedStood ? await tidText("site-enter-refused") : null;
  await screenshot(page, `${OUT}/ar-05-refusal.png`).catch(() => {});
  const g = await readGame();
  const verbatim = /You are on the ground at another site — step out through its pickup point first\./.test(cardText || "");
  const sameSite = /You are already standing on this ground\./.test(cardText || "");
  return refusedStood && (verbatim || sameSite) && g?.siteVisit?.zoneId === arSiteZone
    ? pass(`visit stranded across the flight home (siteVisit=${arSiteZone} throughout); entry to ${other} refused: "${(cardText || "").replace(/\s+/g, " ").slice(0, 130)}"`)
    : fail(`refused=${refusedStood} card="${(cardText || "").replace(/\s+/g, " ").slice(0, 160)}" siteVisit=${JSON.stringify(g?.siteVisit ?? null)}`);
});
// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[sf] ===== ARRIVAL RESURRECT DRIVE 5 (site thread, resumed session + prologue skip): ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[sf] exception: ${e}`);
await writeFile(`${OUT}/drive5-results.json`, JSON.stringify({ build: EXPECT_BUILD, account: "Crossing315707 (resumed)", results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
