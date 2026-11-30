// ===========================================================================
// PORTAL HUB CHECK (Nov 12 2026, finisher crew — the original crew's step 8).
//
// Drives the REAL roads at 390x844 against a locally served PORTAL build of
// THIS branch (`bash build-vercel.sh portal` ran first; health asserts
// serverBuild == HEAD, worldId == "portal", surface == "portal"):
//
//   P1  health identifies the portal distinctly (surface "portal").
//   P2  the landing collage stands for a stranger.
//   P3  gate → intro → StarMap road (the beta-unblock drive's pattern).
//   P4  the picker carries all six worlds.
//   P5  the TEST world's detail wears the TEST badge; a live world's doesn't.
//   P6  /play on the hub serves the GATE, never a founding — six anchors,
//       each href the world's own origin, TEST badge on the TEST door only.
//   P7  beta panel: production's health probe answers UP, so the form is
//       OFFERED (no "being reconnected" degrade).
//   P8  a malformed email is refused by the panel's own shape check —
//       honest refusal, nothing posted anywhere.
//   P9  a well-formed submit against TODAY's production: production does
//       not yet carry the branch's CORS allowlist (pre-merge OPTIONS
//       answer, recorded by curl in the checkpoint: 405, no
//       access-control-allow-origin), so the browser blocks the POST at
//       preflight and the panel must land in its honest ERROR state —
//       never "done", never hung. The success path becomes provable only
//       after the merged pour carries the allowlist to production; the
//       endpoint half itself is unit-pinned (beta-signup.test.ts).
//   P10 the door law end-to-end: picking the TEST world on the hub and
//       claiming carries the browser AWAY to that world's own origin.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.91 FLOW_CDP_PORT=9691 FLOW_PORT=4791 bun flow-check/portal-check.mjs
// Exit code 0 = every leg passed.
// ===========================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-portal/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4791);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "portal.theunboundgame.com";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = {
  WORLD_ID: "portal",
  WORLD_NAME: "The Portal",
  RACE_LOCK: "null",
  WORLD_TAGLINE: "The Unbound: Shatterlands — six live worlds, one war. Pick a world and claim your colony on its own ground.",
  DEBUG_WORLD: "false",
};
const PROFILE = "/home/hatch/workspace/.flow-profile-portal";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

const EXPECTED_DOORS = {
  "watchers-beta": "https://theunboundgame.com",
  "draconians-world": "https://the-unbound-draconians.vercel.app",
  "grays-world": "https://grays.theunboundgame.com",
  "nephilim-world": "https://nephilim.theunboundgame.com",
  "anunnaki-world": "https://annunaki.theunboundgame.com",
  "ashtar-world": "https://ashtar.theunboundgame.com",
};

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[portal] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  try { await screenshot(page, `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, Math.round(x), Math.round(y)); } catch {} };

// ---------- DOM helpers (house patterns) ----------
const byText = (re) => `[...document.querySelectorAll('button')].find(b => ${re}.test(b.textContent || ''))`;
const present = (testid) => evaluate(page, `!!document.querySelector('[data-testid="${testid}"]')`).catch(() => false);
async function waitFor(predicate, tries = 24, ms = 500) {
  for (let i = 0; i < tries; i++) {
    if (await evaluate(page, predicate).catch(() => false)) return true;
    await sleep(ms);
  }
  return false;
}
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const tapTestId = async (testid, tries = 4) => {
  for (let i = 0; i < tries; i++) {
    const r = await rectOf(testid);
    if (r && r.w > 1 && r.h > 1) {
      const onIt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!hit && (hit === el || el.contains(hit) || hit.closest('[data-testid="${testid}"]')); })()`).catch(() => false);
      if (onIt) { await T(r.cx, r.cy); return true; }
    }
    await sleep(700);
  }
  return false;
};
async function planetCenters() {
  // The scale comes off the canvas itself, EXACTLY as StarMap's own
  // hitTest reads it (canvas.width / rect.width): the pixel budget makes
  // the backing store size-dependent, so any fixed DPR guess (the old
  // min(1.5, devicePixelRatio) formula in beta-unblock-check.mjs) aims
  // every tap wide of its planet on a budgeted build.
  return evaluate(page, `(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas || !canvas.__planets) return null;
    const rect = canvas.getBoundingClientRect();
    const dpr = rect.width ? canvas.width / rect.width : 1;
    const out = {};
    for (const [id, p] of canvas.__planets) out[id] = { x: p.x / dpr, y: p.y / dpr, r: p.r / dpr };
    return out;
  })()`).catch(() => null);
}
const navTo = async (url) => {
  await evaluate(page, `location.href = ${JSON.stringify(url)}`).catch(() => null);
  await sleep(1400);
};
async function pickWorld(id) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const centers = await planetCenters();
    const p = centers && centers[id];
    if (!p) { await sleep(600); continue; }
    await T(p.x, p.y);
    if (await waitFor(`!!(${byText("/claim colony here/i")})`, 8, 250)) return true;
    const checking = await evaluate(page, `/still checking/i.test(document.body.innerText)`).catch(() => false);
    await sleep(checking ? 2500 : 800);
  }
  return false;
}
async function driveToStarMap() {
  for (let i = 0; i < 45; i++) {
    const there = await evaluate(page, `!!document.querySelector('canvas') && !!document.querySelector('[data-testid="beta-signup-show"]')`).catch(() => false);
    if (there) return true;
    await evaluate(page, `(() => {
      const by = (re) => [...document.querySelectorAll('button')].find(b => re.test(b.textContent || ''));
      const cont = by(/^\\s*Continue\\s*$/);
      if (cont) { cont.click(); return 'continue'; }
      const gate = by(/tap to enter/i);
      if (gate) { gate.click(); return 'gate'; }
      const skip = by(/skip/i);
      if (skip) { skip.click(); return 'skip'; }
      return 'none';
    })()`).catch(() => null);
    await sleep(900);
  }
  return false;
}
const setEmail = (value) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="beta-signup-email"]');
  if (!el) return false;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return el.value === ${JSON.stringify(value)};
})()`).catch(() => false);

// ---------- boot: serve the portal dist + TLS front ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 40 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/api/health`); up = r.status === 200; } catch { await sleep(500); }
}
if (!up) { console.error("[portal] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.91" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(800);

// ---------- P1: health ----------
const health = await fetch(`${LOCAL_BASE}/api/health`).then((r) => r.json()).catch(() => null);
leg("P1 health: the portal build identifies itself distinctly",
  !!health && health.status === "up" && health.worldId === "portal" && health.surface === "portal" && health.serverBuild === HEAD,
  JSON.stringify({ status: health?.status, worldId: health?.worldId, surface: health?.surface, serverBuild: health?.serverBuild, HEAD }));
if (!health || health.serverBuild !== HEAD) {
  console.error("[portal] refusing to trust later legs against a stale build");
  try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {}
  process.exit(2);
}

// ---------- browser ----------
// The bench's loopback egress forwarder is launch-flaky (field-logged
// Nov 12 2026): some Chrome launches refuse EVERY cross-origin fetch
// instantly for the whole session while curl reads the fleet UP. Legs
// that depend on live cross-origin reads (the picker's world monitor,
// the signup probe, the claim-away) are meaningless in such a session —
// so the drive proves its session's egress before trusting them, and
// relaunches on a dead session (up to 3 relaunches; see P0).
let chrome = null;
async function bootBrowser(tag) {
  chrome = await launchChrome(`${PROFILE}-${tag}`, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(chrome.wsUrl);
  page = await attachPage(browser, `${BASE}/`);
  page.onException = (e) => exceptions.push(String(e));
  await emulate(page, { width: W, height: H, dpr: 2, mobile: true });
  await sleep(1800);
}
async function egressOk() {
  await evaluate(page, `(() => {
    window.__egress = null;
    fetch('https://theunboundgame.com/api/health')
      .then(async (r) => { const j = await r.json().catch(() => null); window.__egress = { ok: r.ok, status: j && j.status }; })
      .catch((e) => { window.__egress = { error: String(e) }; });
    return 'fired';
  })()`).catch(() => null);
  for (let i = 0; i < 24; i++) {
    const v = await evaluate(page, `window.__egress`).catch(() => null);
    if (v) return !!(v.ok && v.status === "up");
    await sleep(500);
  }
  return false;
}
await bootBrowser("a");

// ---------- P2: landing collage ----------
const collage = await waitFor(`!!document.querySelector('[data-testid="landing-collage"]')`, 16);
leg("P2 landing: the collage gate stands for a stranger", collage);
await shot("landing-collage");

// ---------- P3: road to the picker ----------
const atMap = await driveToStarMap();
leg("P3 road: gate → intro → StarMap picker stands", atMap);
await shot("starmap-picker");
if (!atMap) {
  console.error("[portal] never reached the StarMap — stopping");
  try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {}
  process.exit(1);
}

// ---------- P0: bench egress assurance ----------
// The forwarder's flakiness is per-launch and uncorrelated with the
// product (probe3, Nov 12 2026: one launch refused everything for 4+
// minutes across two drive sessions, the next answered in 14 s and held
// for 4 minutes) — so the assurance loop relaunches up to 3 times and
// reports the launch count honestly.
let egress = await egressOk();
let launches = 1;
while (!egress && launches < 4) {
  try { chrome.proc.kill("SIGKILL"); } catch {}
  await sleep(800);
  launches += 1;
  await bootBrowser(`r${launches}`);
  const backAtMap0 = await driveToStarMap();
  egress = backAtMap0 && (await egressOk());
}
leg("P0 bench egress: this browser session can read the live fleet (relaunch on a dead forwarder)", egress,
  `egress live on launch ${launches}`);

// ---------- P4: six worlds in the picker ----------
const centers = await planetCenters();
const ids = centers ? Object.keys(centers).filter((k) => k !== "jump-gate") : [];
leg("P4 picker: all six worlds stand as doors",
  Object.keys(EXPECTED_DOORS).every((id) => ids.includes(id)),
  `planets: ${ids.join(", ")}`);

// ---------- P5: TEST badge discipline ----------
const pickedTest = await pickWorld("draconians-world");
const badgeOnTest = pickedTest && (await present("server-test-badge"));
leg("P5 picker: the TEST world's detail wears the TEST badge", !!badgeOnTest);
await shot("test-world-detail");
await evaluate(page, `(() => { const b = ${byText("/back to solar system/i")}; if (b) b.click(); return !!b; })()`).catch(() => null);
await sleep(900);
const pickedWatchers = await pickWorld("watchers-beta");
const badgeOnLive = pickedWatchers && (await present("server-test-badge"));
leg("P5 picker: a live world's detail carries NO test badge", pickedWatchers && !badgeOnLive);
await shot("live-world-detail");
await evaluate(page, `(() => { const b = ${byText("/back to solar system/i")}; if (b) b.click(); return !!b; })()`).catch(() => null);
await sleep(900);

// ---------- P6: /play serves the gate ----------
await navTo(`${BASE}/play`);
const gateUp = await waitFor(`!!document.querySelector('[data-testid="portal-play-gate"]')`, 16);
const doors = await evaluate(page, `(() => {
  const out = {};
  for (const a of document.querySelectorAll('a[data-testid^="portal-door-"]')) {
    out[a.getAttribute('data-testid').slice('portal-door-'.length)] = a.href;
  }
  return out;
})()`).catch(() => ({}));
// a.href serializes a bare origin with a trailing slash — compare origins.
const doorsOk = Object.entries(EXPECTED_DOORS).every(([id, url]) => doors && doors[id] && doors[id].replace(/\/$/, "") === url);
const gateBadge = await evaluate(page, `(() => {
  const li = document.querySelector('[data-testid="portal-door-draconians-world"]');
  const testBadged = !!li && !!li.parentElement.querySelector('[data-testid="server-test-badge"]');
  const others = [...document.querySelectorAll('[data-testid="server-test-badge"]')].length;
  return { testBadged, badgeCount: others };
})()`).catch(() => ({ testBadged: false, badgeCount: -1 }));
const foundingAbsent = await evaluate(page, `!/found the cradle|claim your colony/i.test(document.body.innerText) || /no colonies are founded here/i.test(document.body.innerText)`).catch(() => false);
leg("P6 /play: the hub serves the gate, never a founding", gateUp && foundingAbsent);
leg("P6 /play: six door anchors, each href its world's own origin", doorsOk, JSON.stringify(doors));
leg("P6 /play: TEST badge stands on the TEST door only", gateBadge.testBadged && gateBadge.badgeCount === 1, JSON.stringify(gateBadge));
await shot("play-gate");

// ---------- P7: beta panel — probe passes, form offered ----------
await navTo(`${BASE}/`);
const backAtMap = await driveToStarMap();
leg("P7 road: back on the hub picker for the signup legs", backAtMap);
await sleep(6500); // the probe's own window is 6s; production answers UP
let barTapped = await tapTestId("beta-signup-show");
let formOffered = await waitFor(`!!document.querySelector('[data-testid="beta-signup-email"]') && !!document.querySelector('[data-testid="beta-signup-submit"]')`, 10);
// The reconnecting state renders INSIDE the expanded panel — judge it there.
let reconnecting = await present("beta-signup-reconnecting");
let remounts = 0;
if (!formOffered || reconnecting) {
  // The panel probes ONCE per mount and latches a failure (field-logged):
  // one remount (fresh landing → fresh probe) is the player's own remedy,
  // and the drive takes it once before judging the leg.
  remounts += 1;
  await navTo(`${BASE}/`);
  const remapped = await driveToStarMap();
  if (remapped) {
    await sleep(6500);
    barTapped = await tapTestId("beta-signup-show");
    formOffered = await waitFor(`!!document.querySelector('[data-testid="beta-signup-email"]') && !!document.querySelector('[data-testid="beta-signup-submit"]')`, 10);
    reconnecting = await present("beta-signup-reconnecting");
  }
}
leg("P7 signup: production probe answers UP — the form is offered, no degrade state", backAtMap && !reconnecting && !!barTapped && formOffered,
  `reconnecting=${reconnecting} formOffered=${formOffered} remounts=${remounts}`);
await shot("signup-form-offered");

// ---------- P8: malformed email refused honestly ----------
if (formOffered) {
  await setEmail("not-an-email");
  await tapTestId("beta-signup-submit");
  const errShown = await waitFor(`!!document.querySelector('[data-testid="beta-signup-error"]')`, 10);
  const doneShown = await present("beta-signup-done");
  leg("P8 signup: a malformed email is refused in plain words, nothing posted", errShown && !doneShown);
  await shot("signup-malformed-refused");
} else {
  leg("P8 signup: a malformed email is refused in plain words, nothing posted", false, "form never offered — P7 failed");
}

// ---------- P9: well-formed submit vs today's production ----------
if (formOffered) {
  await setEmail("portal-drive-check@example.com");
  await tapTestId("beta-signup-submit");
  // Today's production refuses the preflight (no CORS allowlist yet), so
  // the panel must settle in its ERROR state — allow it time to try.
  const settled = await waitFor(`!!document.querySelector('[data-testid="beta-signup-error"]') || !!document.querySelector('[data-testid="beta-signup-done"]')`, 30, 400);
  const errShown = await present("beta-signup-error");
  const doneShown = await present("beta-signup-done");
  leg("P9 signup: submit against pre-merge production lands in the honest error state (preflight-blocked), never a fake 'done'",
    settled && errShown && !doneShown, `error=${errShown} done=${doneShown}`);
  await shot("signup-preflight-blocked");
} else {
  leg("P9 signup: submit against pre-merge production lands in the honest error state", false, "form never offered — P7 failed");
}

// ---------- P10: the door law, end to end ----------
await navTo(`${BASE}/`);
const atMap3 = await driveToStarMap();
let away = false;
let landedUrl = "";
if (atMap3) {
  const picked = await pickWorld("draconians-world");
  if (picked) {
    await evaluate(page, `(() => { const b = ${byText("/claim colony here/i")}; if (b) b.scrollIntoView({ block: 'center' }); return !!b; })()`).catch(() => null);
    await sleep(600);
    // The claim only fires for a world the monitor reads as UP; the poll
    // re-reads every ~10s, so wait out a slow or flapping read (a fleet
    // pour mid-drive read this world Offline once — see checkpoint §3).
    await waitFor(`document.body.innerText.includes('Online')`, 90, 700).catch(() => false);
    const claimRect = await evaluate(page, `(() => { const b = ${byText("/claim colony here/i")}; if (!b) return null; const r = b.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
    if (claimRect) await T(claimRect.cx, claimRect.cy);
    away = await waitFor(`location.href.startsWith('https://the-unbound-draconians.vercel.app')`, 30);
    landedUrl = await evaluate(page, `location.href`).catch(() => "");
  }
}
leg("P10 door law: claiming the TEST world on the hub carries the browser to that world's own origin", away, landedUrl);
await sleep(1200);
await shot("away-on-test-world");

leg("no JS exceptions across the whole walk", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));

try { tlsProc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
console.log(`[portal] ${failures === 0 ? "ALL LEGS PASS" : failures + " LEG(S) FAILED"} (${results.length} legs)`);
process.exit(failures === 0 ? 0 : 1);
