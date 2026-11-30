// landing-shrink-drive.mjs — THE SHRINK-TO-FIT drive (Nov 13 2026).
//
// The owner's ruling (Nov 13, corrected the same day): the landing is
// KEPT — and the WHOLE composition (art, title, Enter door) must fit
// any screen, no scrolling to reach Enter. His failing case: an HP
// laptop in Firefox, the picture too big, the door off-screen — the
// collage root is fixed + overflow-hidden, so overflow was clipped,
// not scrolled. The fix scales the content column uniformly, measured
// against the viewport (LandingCollage.fitToScreen).
//
// This drive loads the gate at the four ruled sizes — 1366×640 (his
// laptop's usable height), 1920×1080, 390×844 (phone), 768×1024
// (tablet) — for variant #1, plus the laptop + phone sizes for
// variants #2 and #3 (the rotation set shares one structure), and at
// every stop asserts, from live bounding boxes:
//   · the Enter door's box is FULLY inside the viewport
//   · the composition's top edge (title) and bottom art edge (strip)
//     are both on screen
//   · the document cannot scroll (scrollHeight ≤ viewport height)
// One screenshot per stop — those are the owner's grade sheets.
//
// Run: cd site && env -u http_proxy -u https_proxy -u HTTP_PROXY \
//   -u HTTPS_PROXY -u ALL_PROXY -u all_proxy \
//   FLOW_CDP_PORT=9740 FLOW_BIND_IP=127.0.0.112 \
//   no_proxy=127.0.0.1,127.0.0.112,localhost \
//   bun flow-check/landing-shrink-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { get } from "node:https";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.112";
// The boot fetches below are loopback; the egress proxy must never see
// them, and the lowercase name is the one the fetch honors.
process.env.no_proxy = `127.0.0.1,${process.env.FLOW_BIND_IP},localhost`;
process.env.NO_PROXY = process.env.no_proxy;
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-landing-shrink/", import.meta.url).pathname;
const PORT = 4820;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
};
const PROFILE = "/home/hatch/workspace/.flow-profile-landing-shrink";
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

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
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

// ---------- boot ----------
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[ls] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
}
await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(SHOTS, { recursive: true });

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[ls] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[ls] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
// Identity: the front must serve THIS tree (serverBuild == HEAD).
async function fetchFront(path) {
  return await new Promise((resolve, reject) => {
    const req = get({ host: BIND, port: 443, path, servername: WORLD_HOST, headers: { Host: WORLD_HOST }, rejectUnauthorized: false, timeout: 8000 }, (r) => {
      let b = ""; r.on("data", (d) => (b += d)); r.on("end", () => resolve(b));
    });
    req.on("error", reject); req.on("timeout", () => req.destroy(new Error("front timeout")));
  });
}
{
  const health = JSON.parse(await fetchFront("/api/health"));
  console.log(`[ls] front /api/health serverBuild=${health.serverBuild} (expected ${EXPECT_BUILD})`);
  if (health.serverBuild !== EXPECT_BUILD) {
    console.error("[ls] TLS front identity mismatch — refusing to drive a foreign tree");
    process.exit(2);
  }
}

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- gate helpers ----------
// First run on a fresh profile: the language gate stands OVER the
// collage — the collage is already mounted behind the dialog, so its
// mere presence proves nothing about what the visitor SEES. Walk
// through the gate whenever it stands and only call the collage
// stood when the gate is GONE (a screenshot of the covering dialog
// would grade the wrong surface — the classic probe-aim trap).
async function ensureCollage(ms = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const state = await evaluate(page, `(() => ({
      collage: !!document.querySelector('[data-testid="landing-collage"]'),
      lang: (() => { const el = document.querySelector('[data-testid="lang-continue"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })(),
    }))()`).catch(() => ({ collage: false, lang: null }));
    if (state.lang) { await tap(page, state.lang.x, state.lang.y).catch(() => {}); await sleep(1500); continue; }
    if (state.collage) return true;
    await sleep(1000);
  }
  return false;
}
// The fit measures the title image's laid-out height, which lands with
// the image itself — wait for every collage image, then let the rise
// animations (0.9s) and the fit's rAF settle.
async function waitSettled(ms = 45000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const done = await evaluate(page, `(() => {
      const imgs = [...document.querySelectorAll('[data-testid="landing-collage"] img')];
      return imgs.length >= 10 && imgs.every((i) => i.complete && i.naturalWidth > 0);
    })()`).catch(() => false);
    if (done) { await sleep(1400); return true; }
    await sleep(800);
  }
  return false;
}
const measure = () => evaluate(page, `(() => {
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  const root = document.querySelector('[data-testid="landing-collage"]');
  const enter = document.querySelector('[data-testid="landing-enter"]');
  const title = document.querySelector('img[alt="The Unbound"]');
  const tiles = document.querySelectorAll('[data-testid="landing-wide-tile"]');
  const strip = tiles.length ? tiles[tiles.length - 1] : null;
  return {
    vw: window.innerWidth, vh: window.innerHeight,
    variant: root ? root.getAttribute('data-variant') : null,
    enter: R(enter), title: R(title), strip: R(strip),
    langCovering: !!document.querySelector('[data-testid="lang-continue"]'),
    scrollH: Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0),
  };
})()`);

async function checkFit(id, variantN, w, h, dpr, mobile) {
  await step(id, `variant ${variantN} @ ${w}×${h} — whole composition on screen`, async () => {
    await emulate(page, { width: w, height: h, dpr, mobile });
    await page.send("Page.navigate", { url: `${BASE}/?collage=${variantN}` });
    if (!(await ensureCollage())) return fail("collage never stood");
    if (!(await waitSettled())) return fail("collage images never finished loading");
    const m = await measure();
    await screenshot(page, `${SHOTS}fit-v${variantN}-${w}x${h}.png`);
    const bad = [];
    if (m.langCovering) bad.push("the language gate still covers the collage in the screenshot");
    if (!m.enter) bad.push("no Enter door");
    else {
      if (m.enter.left < -0.5 || m.enter.top < -0.5 || m.enter.right > m.vw + 0.5 || m.enter.bottom > m.vh + 0.5)
        bad.push(`Enter box [${m.enter.left.toFixed(0)},${m.enter.top.toFixed(0)} → ${m.enter.right.toFixed(0)},${m.enter.bottom.toFixed(0)}] escapes ${m.vw}×${m.vh}`);
      if (m.enter.height < 40) bad.push(`Enter visual height ${m.enter.height.toFixed(1)}px < 40`);
    }
    if (!m.title || m.title.top < -0.5) bad.push(`title top edge off-screen (top=${m.title ? m.title.top.toFixed(1) : "?"})`);
    if (!m.strip || m.strip.bottom > m.vh + 0.5 || m.strip.top < -0.5) bad.push(`strip art edge off-screen (top=${m.strip ? m.strip.top.toFixed(1) : "?"}, bottom=${m.strip ? m.strip.bottom.toFixed(1) : "?"})`);
    if (m.scrollH > m.vh + 1) bad.push(`page scrolls (scrollHeight ${m.scrollH} > ${m.vh})`);
    const scale = m.enter ? (m.enter.height / 56).toFixed(3) : "?";
    return bad.length
      ? fail(bad.join(" · "))
      : pass(`variant=${m.variant} · Enter [${m.enter.left.toFixed(0)},${m.enter.top.toFixed(0)} → ${m.enter.right.toFixed(0)},${m.enter.bottom.toFixed(0)}] ${m.enter.width.toFixed(0)}×${m.enter.height.toFixed(1)}px · scale≈${scale} · shot fit-v${variantN}-${w}x${h}.png`);
  });
}

// ---------- the ruled sizes ----------
await checkFit("L1", 1, 1366, 640, 1, false);   // his laptop — the failing case
await checkFit("L2", 1, 1920, 1080, 1, false);  // desktop
await checkFit("L3", 1, 390, 844, 2, true);     // phone
await checkFit("L4", 1, 768, 1024, 2, true);    // tablet
await checkFit("L5", 2, 1366, 640, 1, false);   // fleet-ascendant at the failing size
await checkFit("L6", 2, 390, 844, 2, true);
await checkFit("L7", 3, 1366, 640, 1, false);   // first-boots at the failing size
await checkFit("L8", 3, 390, 844, 2, true);

await step("Z", "zero JS exceptions across the whole drive", async () =>
  exceptions.length === 0 ? pass() : fail(exceptions.slice(0, 3).join(" | ")));

const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[ls] ${results.length - fails.length}/${results.length} PASS · exceptions: ${exceptions.length}`);
process.exit(fails.length ? 1 : 0);
