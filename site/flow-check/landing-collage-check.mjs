// LANDING COLLAGE CHECK — owner ruling Oct 24/25 2026: "redo the whole
// freaking front page… we need to show a collage… make it nice and bright,
// make it art." Full title lockup: THE UNBOUND : SHATTERLANDS.
//
// Modes:
//   before-live   screenshot the CURRENT landing on the live test site
//   before-local  build this tree pristine, serve it, screenshot the gate
//   after         build this tree, serve it, assert the collage + drive
//                 the enter flow (collage → tap → skip intro → StarMap →
//                 claim this world → /play) with 0 exceptions
//
// Screenshots land in shots-landing/. Run:
//   cd site && FLOW_CDP_PORT=9581 bun flow-check/landing-collage-check.mjs <mode>
import { spawn, execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { connect } from "node:net";
import { get } from "node:https";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const MODE = process.argv[2] || "after";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-landing/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4551);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const LIVE_BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-landing";

await mkdir(SHOTS, { recursive: true });

const results = [];
const exceptions = [];
const screencastFrames = [];
let screencastLive = false;
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const bodyText = () => evaluate(page, `document.body ? document.body.innerText : ""`);

// ---------- boot: build + serve + TLS front (local modes) ----------
let serverProc = null, tlsProc = null;
async function portFree(p) {
  return await new Promise((res) => {
    const s = connect(p, "127.0.0.1");
    s.once("connect", () => { s.destroy(); res(false); });
    s.once("error", () => res(true));
  });
}
async function fetchFront(path) {
  return await new Promise((resolve, reject) => {
    const req = get({ host: "127.0.0.1", port: 443, path, servername: WORLD_HOST, headers: { Host: WORLD_HOST }, rejectUnauthorized: false, timeout: 8000 }, (r) => {
      let b = ""; r.on("data", (d) => (b += d)); r.on("end", () => resolve(b));
    });
    req.on("error", reject); req.on("timeout", () => req.destroy(new Error("front timeout")));
  });
}
async function bootLocal() {
  // Claim the TLS front BEFORE the build (standing race lesson).
  for (let i = 0; i < 40 && !(await portFree(443)); i++) await sleep(1500);
  if (await portFree(443)) {
    tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    tlsProc.stderr.on("data", (d) => process.stderr.write(d));
    await sleep(600);
    if (tlsProc.exitCode !== null) tlsProc = null;
  } else {
    console.log("[landing] port 443 still held — another crew's front; identity check will arbitrate");
  }
  console.log("[landing] building this tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
  serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env } });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { const r = await fetch(`${LOCAL_BASE}/api/health`); up = r.ok; } catch { await sleep(1000); }
  }
  if (!up) throw new Error("dist server never came up");
  if (!tlsProc) {
    for (let i = 0; i < 40 && !(await portFree(443)); i++) await sleep(1500);
    tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    tlsProc.stderr.on("data", (d) => process.stderr.write(d));
    await sleep(800);
  }
  // Identity: the front must serve THIS tree's chunks, not a sibling's.
  const mine = await (await fetch(`${LOCAL_BASE}/`)).text();
  const front = await fetchFront("/");
  const chunk = (h) => (h.match(/\/assets\/[A-Za-z0-9_-]+\.js/) || [""])[0];
  if (!chunk(mine) || chunk(mine) !== chunk(front)) {
    throw new Error(`TLS front identity mismatch (mine ${chunk(mine)} vs front ${chunk(front)}) — refusing to drive a foreign tree`);
  }
  console.log("[landing] front identity verified:", chunk(mine));
}

async function openBrowser(worldHostMode) {
  const { proc, wsUrl } = await launchChrome(PROFILE, worldHostMode ? { worldHost: WORLD_HOST } : {});
  process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc?.kill("SIGKILL"); } catch {} try { tlsProc?.kill("SIGKILL"); } catch {} });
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
    if (msg.method === "Page.screencastFrame" && screencastLive) {
      screencastFrames.push(msg.params.data);
      page.send("Page.screencastFrameAck", { sessionId: msg.params.sessionId }).catch(() => {});
    }
  });
  return proc;
}

async function captureGate(base, tag) {
  for (const [w, h, sizeTag] of [[390, 844, "phone"], [800, 1280, "tablet"]]) {
    await emulate(page, { width: w, height: h, dpr: 2 });
    await page.send("Page.navigate", { url: `${base}/` });
    await sleep(3500);
    // Fresh profile: the first-run language gate is the true first screen.
    const gate = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="lang-continue"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    if (gate) {
      await screenshot(page, `${SHOTS}/${tag}-${sizeTag}-0-lang.png`);
      await tap(page, gate.x, gate.y);
      await sleep(2500);
    }
    await screenshot(page, `${SHOTS}/${tag}-${sizeTag}-1-gate.png`);
    // second tap-stage of the OLD intro (title rush) — for the before record;
    // on the NEW landing this tap starts the sequence, so guard it: only in before modes.
    if (tag.startsWith("before")) {
      await tap(page, w / 2, h / 2);
      await sleep(4600);
      await screenshot(page, `${SHOTS}/${tag}-${sizeTag}-2-title.png`);
    }
    console.log(`[landing] captured ${tag} ${sizeTag}`);
  }
}

const weight = () => evaluate(page, `(() => {
  const rs = performance.getEntriesByType("resource");
  let img = 0, all = 0, n = 0;
  for (const r of rs) { all += r.transferSize || 0; if (r.initiatorType === "img" || /\\.(webp|png|jpg)/.test(r.name)) { img += r.transferSize || 0; n++; } }
  const nav = performance.getEntriesByType("navigation")[0];
  return JSON.stringify({ imgBytes: img, imgCount: n, allBytes: all, navTransfer: nav ? nav.transferSize : 0 });
})()`);

// ---------- modes ----------
if (MODE === "before-live") {
  await openBrowser(false);
  await captureGate(LIVE_BASE, "before-live");
  console.log("[landing] before-live done");
  process.exit(0);
}

await bootLocal();

if (MODE === "before-local") {
  await openBrowser(true);
  await captureGate(LIVE_BASE, "before-local");
  const w = await weight();
  console.log("[landing] before-local first-screen weight:", w);
  process.exit(0);
}

// ---------- AFTER: assertions + enter-flow drive ----------
await openBrowser(true);
await emulate(page, { width: 390, height: 844, dpr: 2 });
await page.send("Page.navigate", { url: `${LIVE_BASE}/` });
await sleep(4000);
// Fresh profile: the first-run language gate stands in front of the collage.
// Capture it (it should now wear the art too), then continue through it.
{
  const gate = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="lang-continue"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  if (gate) {
    await screenshot(page, `${SHOTS}/after-phone-0-lang.png`);
    await tap(page, gate.x, gate.y);
    await sleep(2500);
  }
}

await step("A1", "collage is the first screen", async () => {
  const ok = await evaluate(page, `!!document.querySelector('[data-testid="landing-collage"]')`);
  return ok ? pass() : fail("no landing-collage element");
});
await step("A2", "full title reads: The Unbound + Shatterlands subtitle", async () => {
  const txt = await bodyText();
  const sub = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-subtitle"]'); if (!el) return ""; const r = el.getBoundingClientRect(); return (r.width > 0 && r.height > 0) ? el.textContent.trim() : ""; })()`);
  return /unbound/i.test(txt) && /shatterlands/i.test(sub) ? pass(`subtitle: "${sub}"`) : fail(`subtitle="${sub}"`);
});
await step("A3", "ONE short line under the title (the kicker)", async () => {
  const k = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-kicker"]'); return el ? el.textContent.trim() : ""; })()`);
  return k && k.length > 0 && k.length <= 60 ? pass(`"${k}"`) : fail(`kicker="${k}"`);
});
await step("A4", "six race portraits loaded (the quality bar)", async () => {
  const n = await evaluate(page, `document.querySelectorAll('[data-testid="landing-race-tile"] img').length`);
  const loaded = await evaluate(page, `[...document.querySelectorAll('[data-testid="landing-race-tile"] img')].filter(i => i.complete && i.naturalWidth > 0).length`);
  return n >= 6 && loaded >= 6 ? pass(`${loaded}/${n} loaded`) : fail(`${loaded}/${n} loaded`);
});
await step("A5", "wide collage tiles loaded (battle + races-over-world)", async () => {
  const loaded = await evaluate(page, `[...document.querySelectorAll('[data-testid="landing-wide-tile"] img')].filter(i => i.complete && i.naturalWidth > 0).length`);
  return loaded >= 2 ? pass(`${loaded} wide tiles`) : fail(`${loaded} wide tiles`);
});
await step("A6", "hero panorama loaded behind the title", async () => {
  const ok = await evaluate(page, `(() => { const i = document.querySelector('[data-testid="landing-hero"] img'); return !!i && i.complete && i.naturalWidth > 0; })()`);
  return ok ? pass() : fail("hero image not loaded");
});
await step("A7", "enter control is a real, tall target (≥44px)", async () => {
  const h = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-enter"]'); if (!el) return 0; const r = el.getBoundingClientRect(); return Math.round(r.height); })()`);
  return h >= 44 ? pass(`enter height ${h}px`) : fail(`enter height ${h}px`);
});
await step("A8", "© footer line rides the landing", async () => {
  const txt = await bodyText();
  return /©|copyright|all rights reserved/i.test(txt) ? pass() : fail("no © line in body text");
});
const weightAfter = await weight();
console.log("[landing] after first-screen weight:", weightAfter);
await screenshot(page, `${SHOTS}/after-phone-1-collage.png`);
// MOTION CAPTURE (Animation Law): ~6s of screencast frames — the drift,
// embers and breathing glow must be visible as frame-to-frame change.
await step("A9", "collage MOVES — elegant, not static (screencast)", async () => {
  const { writeFile } = await import("node:fs/promises");
  const { execFileSync } = await import("node:child_process");
  screencastFrames.length = 0;
  screencastLive = true;
  await page.send("Page.startScreencast", { format: "png", everyNthFrame: 2, maxWidth: 390, maxHeight: 844 });
  await sleep(6000);
  screencastLive = false;
  await page.send("Page.stopScreencast").catch(() => {});
  if (screencastFrames.length < 4) return fail(`only ${screencastFrames.length} frames captured`);
  const framesDir = `${SHOTS}motion`;
  await mkdir(framesDir, { recursive: true });
  for (let i = 0; i < screencastFrames.length; i++) {
    await writeFile(`${framesDir}/frame-${String(i).padStart(3, "0")}.png`, Buffer.from(screencastFrames[i], "base64"));
  }
  try {
    execFileSync("ffmpeg", ["-y", "-framerate", "8", "-i", `${framesDir}/frame-%03d.png`, "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${SHOTS}after-phone-motion.mp4`], { stdio: "pipe" });
  } catch (e) { console.log("[landing] ffmpeg motion assembly failed:", String(e).slice(0, 160)); }
  const first = screencastFrames[0], mid = screencastFrames[Math.floor(screencastFrames.length / 2)], last = screencastFrames[screencastFrames.length - 1];
  const moved = first !== mid && mid !== last && first !== last;
  return moved ? pass(`${screencastFrames.length} frames, first/mid/last all differ → motion.mp4`) : fail("frames identical — the page is static");
});
await emulate(page, { width: 800, height: 1280, dpr: 2 });
await sleep(1500);
await screenshot(page, `${SHOTS}/after-tablet-1-collage.png`);
await emulate(page, { width: 390, height: 844, dpr: 2 });
await sleep(800);

// ---------- THE ROTATING SET — the ACTIVE set, pinned by ?collage=<n> ----------
// (owner ruling Oct 25/26 2026: the door is a rotating set; #1 is the
// heart-approved original, new variants join only on his grade. #3
// FIRST BOOTS approved Oct 26; #2 FLEET ASCENDANT approved Oct 26
// (~23:58) after its star-map globe was repainted off Earth — the
// active set is ALL THREE. Pins index the active set, a pin past the
// end falls back to a set member, repeat visits cycle 1 → 2 → 3.)
const ACTIVE_IDS = ["shattered-world", "fleet-ascendant", "first-boots"];
const variantOf = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-collage"]'); return el ? el.getAttribute('data-variant') : null; })()`);
for (const [n, id] of [[1, "shattered-world"], [2, "fleet-ascendant"], [3, "first-boots"]]) {
  await page.send("Page.navigate", { url: `${LIVE_BASE}/?collage=${n}` });
  await sleep(3500);
  await step(`V${n}`, `active variant ${n} (${id}) renders pinned, art loaded`, async () => {
    const v = await variantOf();
    const loaded = await evaluate(page, `[...document.querySelectorAll('[data-testid="landing-hero"] img, [data-testid="landing-race-tile"] img, [data-testid="landing-wide-tile"] img')].filter(i => i.complete && i.naturalWidth > 0).length`);
    return v === id && loaded >= 10 ? pass(`variant=${v} · ${loaded} images loaded`) : fail(`variant=${v} · ${loaded} images loaded`);
  });
  await screenshot(page, `${SHOTS}/after-phone-variant${n}.png`);
}
await page.send("Page.navigate", { url: `${LIVE_BASE}/?collage=4` });
await sleep(3500);
await step("V4", "?collage=4 (past the active set) falls back to a set member", async () => {
  const v = await variantOf();
  return ACTIVE_IDS.includes(v) ? pass(`fell back to a set member: ${v}`) : fail(`rendered ${v}`);
});
const rotSeen = [];
for (let i = 0; i < 3; i++) {
  await page.send("Page.navigate", { url: `${LIVE_BASE}/` });
  await sleep(3500);
  rotSeen.push(await variantOf());
}
await step("R1", "repeat visits cycle the whole active set (1 → 2 → 3)", async () =>
  new Set(rotSeen).size === 3 && rotSeen.every((v) => ACTIVE_IDS.includes(v))
    ? pass(rotSeen.join(" → "))
    : fail(rotSeen.join(" → ")));
// The rotation steps leave us on the door, ready for the enter flow.

// ---------- the enter flow ----------
await step("F1", "tap TAP TO ENTER → intro sequence starts (gate leaves)", async () => {
  const r = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="landing-enter"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  if (!r) return fail("no enter control");
  await tap(page, r.x, r.y);
  await sleep(2500);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="landing-collage"]')`);
  return gone ? pass() : fail("collage still mounted after tap");
});
await step("F2", "skip the voice/dark → StarMap (planet select) arrives", async () => {
  // Tapping during voice/dark finishes the sequence (the Exit-Law skip).
  for (let i = 0; i < 6; i++) {
    await tap(page, 195, 400);
    await sleep(1800);
    const hasCanvas = await evaluate(page, `!!document.querySelector('canvas')`);
    if (hasCanvas) return pass();
  }
  return fail("no canvas (StarMap) after skips");
});
await sleep(2200);
await screenshot(page, `${SHOTS}/after-phone-2-starmap.png`);
await step("F3", "claim THIS world from the StarMap → /play", async () => {
  // Planets are canvas art: hunt candidate points until the selected-world
  // sheet names this world, then tap its Claim button. Between rounds, drag
  // the globe — a world can sit rotated off the front face (this hunt
  // flaked once exactly that way: 35 taps, planet around the back).
  const rect = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const b = c.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()`);
  const candidates = [];
  for (const fx of [0.3, 0.5, 0.7, 0.22, 0.78, 0.4, 0.6]) for (const fy of [0.32, 0.45, 0.58, 0.25, 0.68]) candidates.push([rect.x + rect.w * fx, rect.y + rect.h * fy]);
  let claimed = false;
  for (let round = 0; round < 3 && !claimed; round++) {
    if (round > 0) {
      const cy = rect.y + rect.h * 0.45;
      await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: rect.x + rect.w * 0.3, y: cy, button: "left", clickCount: 1 });
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: rect.x + rect.w * 0.52, y: cy, button: "left" });
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: rect.x + rect.w * 0.74, y: cy, button: "left" });
      await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rect.x + rect.w * 0.74, y: cy, button: "left", clickCount: 1 });
      await sleep(1200);
    }
    for (const [x, y] of candidates) {
      await tap(page, x, y);
      await sleep(1100);
      const txt = await bodyText();
      if (/claim colony here/i.test(txt) && /ashen|draconian/i.test(txt)) { claimed = true; break; }
    }
  }
  if (!claimed) return fail("never selected this world on the map");
  const btn = await evaluate(page, `(() => { const els = [...document.querySelectorAll('button')]; const b = els.find(e => /claim colony here/i.test(e.textContent || "")); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!btn) return fail("claim button not found");
  await tap(page, btn.x, btn.y);
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    const url = await evaluate(page, `location.pathname`);
    if (url.includes("/play")) return pass(`landed on ${url}`);
  }
  return fail("never reached /play");
});
await sleep(5000);
await screenshot(page, `${SHOTS}/after-phone-3-play.png`);
await step("F4", "/play renders its entry surface", async () => {
  const path = await evaluate(page, `location.pathname`);
  const txt = await bodyText();
  if (!String(path).includes("/play")) return fail(`not on /play (at ${path}) — no claim happened (see F3)`);
  return txt && txt.length > 120 ? pass(`${path} · ${txt.length} chars of UI text`) : fail(`on /play but only ${txt ? txt.length : 0} chars`);
});
await step("Z", "zero JS exceptions across the whole drive", async () =>
  exceptions.length === 0 ? pass() : fail(exceptions.slice(0, 3).join(" | ")));

const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[landing] ${results.length - fails.length}/${results.length} PASS · exceptions: ${exceptions.length}`);
process.exit(fails.length ? 1 : 0);
