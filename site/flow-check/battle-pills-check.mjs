// TARGETED CHECK — BATTLE BOTTOM PILLS, DRIVEN (owner ruling, Nov 3 2026:
// "get rid of the extra buttons down there on the bottom, just the ones on
// the rail"). The side rail is the single home for battle controls; the
// window tray's battle chips (switch + restore) and the floating LEGEND
// chip duplicated it at the bottom of the battle screen.
//
// Boot/founding/battle-entry machinery is inherited verbatim from
// battle-pan-rail-check.mjs (the player's real road in). The legs below
// census the bottom band of the fullscreen battle scene at 390×844 in two
// modes: FLOW_EXPECT=base (the pills must be VISIBLE — the before proof)
// and FLOW_EXPECT=fixed (no tray battle chips, no legend chip; the icon
// key readable inside the Battle controls window; a parked window's only
// face is its rail tab, and the tab restores it; POV/MAP toggles from the
// controls window). 0 JS exceptions tolerated.
//
// Run: cd site && FLOW_EXPECT=base|fixed bun flow-check/battle-pills-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4541);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-battlepills";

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
    try { await screenshot(page, `${SHOTS}/panrail-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const manual = (note) => ({ status: "MANUAL", note });

// CORRECTED PROBE (Nov 3 2026, record-correction crew): state is read from
// the SETTLED DOM via textContent, never via innerText. innerText covers
// only rendered text — content below a scroll body's fold reads as absent
// (that is exactly how the original P2 leg produced a false red, and how a
// completion claim of "9/9" came to rest on a log that showed 7 fails).
const bodyText = () => evaluate(page, `document.body.textContent || ""`);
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
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1000);
  }
};
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
};
const dismissGotIt = async () => {
  for (let i = 0; i < 4; i++) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (!got) break;
    await tap(page, got.x, got.y);
    await sleep(800);
  }
};

// ---------- battle probe + geometry ----------
const probeInfo = () => evaluate(page, `(() => { const p = window.__unboundBattleProbe; return p ? { sceneId: p.sceneId } : null; })()`).catch(() => null);
const pui = () => evaluate(page, `window.__unboundBattleProbe.ui()`);
const pcam = () => evaluate(page, `window.__unboundBattleProbe.cam()`);
const pcamMode = async () => (await pui().catch(() => null))?.cameraMode ?? null;
const punits = () => evaluate(page, `window.__unboundBattleProbe.units().map(u => ({ id: u.id, side: u.side, squadId: u.squadId, x: u.x, y: u.y, state: u.state }))`);
const pwin = () => evaluate(page, `window.__unboundBattleProbe.windows().windows.map(w => ({ kind: w.kind, minimized: w.minimized }))`);
const canvasRect = () => evaluate(page, `(() => {
  const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]');
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
})()`);
/** world → page coords through the probe camera (battle-camera's worldToScreen). */
const worldToPage = (cam, rect, wx, wy) => ({
  x: rect.x + (wx - cam.ax) * cam.zoom * rect.w + rect.w / 2,
  y: rect.y + (wy - cam.ay) * cam.zoom * cam.ysq * rect.h + rect.h * cam.fy,
});
/** page coords → world (screenToWorld inverse), for picking empty ground. */
const pageToWorld = (cam, rect, px, py) => ({
  x: (px - rect.x - rect.w / 2) / (cam.zoom * rect.w) + cam.ax,
  y: (py - rect.y - rect.h * cam.fy) / (cam.zoom * cam.ysq * rect.h) + cam.ay,
});
/** Element by testid: rect + whether a tap at its center lands on it. */
const hit = (testid) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${testid}"]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, clear: false, blockedBy: "zero-size" };
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  const clear = top === b || b.contains(top);
  return { x: cx, y: cy, w: r.width, h: r.height, clear, blockedBy: clear ? "" : String((top && (top.className || top.tagName)) || "none").slice(0, 60) };
})()`);
const tapHit = async (testid) => {
  const h = await hit(testid);
  if (!h) return null;
  if (h.clear) await tap(page, h.x, h.y);
  return h;
};
/** hit() after scrolling the element into view (the bottom-nav strip
 *  scrolls horizontally at phone width — an off-viewport slot reads as
 *  covered until it is scrolled in, exactly as a player's thumb finds). */
const hitScrolled = async (testid) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${testid}"]'); if (b) b.scrollIntoView({ block: 'nearest', inline: 'center' }); })()`).catch(() => {});
  await sleep(500);
  let h = await hit(testid);
  // Viewport sanity: a rect read mid-relayout (right after an emulate
  // switch) can carry the OLD layout's coordinates — a tap there lands
  // in empty space. If the point sits outside the current viewport,
  // scroll center and re-read once.
  if (h) {
    const vw = await evaluate(page, `window.innerWidth`).catch(() => 0);
    const vh = await evaluate(page, `window.innerHeight`).catch(() => 0);
    if (h.x < 0 || h.y < 0 || h.x > vw || h.y > vh) {
      await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${testid}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
      await sleep(700);
      h = await hit(testid);
    }
  }
  return h;
};
/** Scroll a testid button to the viewport CENTER, then hit it. The
 *  'nearest' scroll can leave a low button tucked under the fixed
 *  bottom nav (the run-7 PH1 conviction: watch door readable but its
 *  center covered by the nav strip) — center-scrolling lifts it clear. */
const hitCentered = async (testid) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${testid}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(600);
  return hit(testid);
};
/** Find a button by visible text, center-scroll it, verify a tap at its
 *  center would actually land on it, and return its coords. */
const tapPointForText = async (text) => evaluate(page, `(() => {
  const want = ${JSON.stringify(text)}.toLowerCase();
  const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').toLowerCase().includes(want));
  if (!b) return null;
  b.scrollIntoView({ block: 'center', inline: 'center' });
  const r = b.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const el = document.elementFromPoint(x, y);
  const clear = !!el && (el === b || b.contains(el));
  return { x, y, clear };
})()`).catch(() => null);
/** A point on the battle canvas that a tap actually reaches the canvas
 *  at (elementFromPoint === the canvas) — field-report bubbles, windows
 *  and deck chrome all eat taps, and a recenter double-tap eaten by a
 *  bubble is a dismiss, not a recenter. Scans candidate fractions. */
const emptyFieldPoint = async () => {
  const rect = await canvasRect();
  if (!rect) return null;
  for (const [fx, fy] of [[0.5, 0.35], [0.35, 0.4], [0.5, 0.55], [0.3, 0.55], [0.4, 0.3], [0.25, 0.45]]) {
    const x = rect.x + rect.w * fx, y = rect.y + rect.h * fy;
    const onCanvas = await evaluate(page, `(() => { const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); return document.elementFromPoint(${x}, ${y}) === c; })()`).catch(() => false);
    if (onCanvas) return { x, y };
  }
  return null;
};
/** Double-tap recenter on verified-open field; reports whether the
 *  camera actually came home (anchor ≈ center, zoomLevel ≈ 1). */
const recenterVerified = async () => {
  const pt = await emptyFieldPoint();
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  await sleep(120);
  await tap(page, pt.x, pt.y);
  await sleep(900);
  const cam = await pcam();
  const z = (await pui()).zoomLevel;
  return Math.abs(cam.ax - 0.75) < 0.06 && Math.abs(cam.ay - 0.75) < 0.08 && Math.abs(z - 1) < 0.02;
};
/** Downscaled canvas pixel sample for diff corroboration. */
const canvasSample = () => evaluate(page, `(() => {
  const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]');
  if (!c) return null;
  const o = document.createElement('canvas'); o.width = 160; o.height = 96;
  const x = o.getContext('2d'); x.drawImage(c, 0, 0, 160, 96);
  const d = x.getImageData(0, 0, 160, 96).data;
  const out = [];
  for (let i = 0; i < d.length; i += 4) out.push(d[i], d[i + 1], d[i + 2]);
  return out;
})()`).catch(() => null);
const sampleDiff = (a, b) => {
  if (!a || !b || a.length !== b.length) return null;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 14) diff++;
  return diff / a.length;
};
/** Two-finger pinch on the canvas: gap fromGap → toGap (CSS px). */
async function pinch(cx, cy, fromGap, toGap) {
  const mk = (dx, id) => ({ x: Math.round(cx + dx), y: Math.round(cy), id });
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [mk(-fromGap / 2, 1), mk(fromGap / 2, 2)] });
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    const g = fromGap + ((toGap - fromGap) * i) / steps;
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [mk(-g / 2, 1), mk(g / 2, 2)] });
    await sleep(45);
  }
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(300);
}
/** Mouse drag (desktop): press, move with buttons held, release. */
async function mouseDrag(x1, y1, x2, y2) {
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x1, y: y1, button: "left", buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 10; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1 + ((x2 - x1) * i) / 10, y: y1 + ((y2 - y1) * i) / 10, button: "left", buttons: 1 });
    await sleep(30);
  }
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x2, y: y2, button: "left", buttons: 0, clickCount: 1 });
  await sleep(300);
}

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 15 * 60 * 1000) {
    console.log("[panrail] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (await held()) { console.error("[panrail] port 443 never freed"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[panrail] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[panrail] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[panrail] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 800, height: 1280, dpr: 2 });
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

const ACCOUNT = "PillsCrew" + String(Date.now()).slice(-6);
const GOOD_PW = "Pan!Pass2026x";

// ---------- Journey 0 — sign up, found, get in ---------------------------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "sign up; colony founded; in game (tablet 800×1280)", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  if (await inGame()) {
    await dismissDebrief();
    await dismissCard();
    return pass("session restored from the kept profile");
  }
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Pan Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- battle entry (the player's road — mic-ask-check's, verbatim route) ----------
const sheetOpen = () => evaluate(page, `(() => {
  const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3'));
  return el ? { title: el.querySelector('h3').textContent.trim(), text: (el.textContent || '').slice(0, 400) } : null;
})()`);
const clearGlobeOverlays = async () => {
  await dismissCard();
  const rows = await evaluate(page, `[...document.querySelectorAll('button')].filter(b => b.offsetParent && /Your colony|World sites|Chorus sites/.test(b.textContent)).length`).catch(() => 0);
  if (rows > 0) {
    const lb = await findBtn(/Legend/i).catch(() => null);
    if (lb) { await tap(page, lb.x, lb.y); await sleep(700); }
  }
};
const markerTaps = async () => evaluate(page, `(() => {
  const c = document.querySelector('canvas');
  if (!c || !c.__markers) return null;
  const r = c.getBoundingClientRect();
  const rank = (id) => id.startsWith('site:') ? 0 : id.startsWith('chorus:') ? 1 : 2;
  return [...c.__markers.entries()]
    .filter(([id]) => !id.startsWith('sat:'))
    .sort((a, b) => rank(a[0]) - rank(b[0]))
    .slice(0, 12)
    .map(([id, p]) => ({ id, x: r.x + p.x, y: r.y + p.y }));
})()`).catch(() => null);
const probeForSheet = async (want) => {
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  if (!geo) return null;
  await clearGlobeOverlays();
  const aimed = await markerTaps();
  const pts = aimed && aimed.length
    ? aimed.map((p) => [p.x, p.y, true])
    : [[0.30, 0.75], [0.43, 0.64], [0.5, 0.5], [0.25, 0.4], [0.68, 0.35], [0.6, 0.68], [0.38, 0.3], [0.75, 0.55], [0.2, 0.6], [0.55, 0.82]];
  for (const [fx, fy, absolute] of pts) {
    await tap(page, absolute ? fx : geo.x + geo.w * fx, absolute ? fy : geo.y + geo.h * fy);
    await sleep(700);
    const s = await sheetOpen();
    if (s) {
      if (want === "arena" && /ENTER ARENA/i.test(s.text)) return s;
      if (want === "any") return s;
      const close = await findBtn("✕", true);
      if (close) { await tap(page, close.x, close.y); await sleep(500); }
    }
  }
  return null;
};
const goBattles = async () => {
  const door = await evaluate(page, `(() => {
    const btns = [...document.querySelectorAll('button, [role="button"], a')].filter(x => x.offsetParent);
    const inLegend = (el) => { let n = el; while (n) { if (n.tagName === 'ASIDE' || /legend/i.test(String(n.className || ''))) return true; n = n.parentElement; } return false; };
    const battlesDoor = btns.find(x => /Battles|Battle/i.test(x.textContent) && !inLegend(x));
    const navArena = btns.filter(x => x.textContent.trim() === 'Arena').sort((a, b) => b.getBoundingClientRect().y - a.getBoundingClientRect().y)[0];
    const pick = battlesDoor || navArena;
    if (!pick) return null;
    const r = pick.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: pick.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  const b = door || (await findBtn(/Battles|Battle/i)) || (await findBtn(/Arena/i));
  if (b) { await tap(page, b.x, b.y); await sleep(3500); }
};
/** The arena opens battles in the command-ship POV; the player's own
 *  door to the tactical holomap is the cockpit deck's MAP button. The
 *  pan proofs run on the tactical rig, so flip through the real door. */
const toTactical = async () => {
  if ((await pcamMode()) === "tactical") return true;
  for (let i = 0; i < 6; i++) {
    const h = await hit("cockpit-cam-map");
    if (h && h.clear) {
      await tap(page, h.x, h.y);
      await sleep(700);
      if ((await pcamMode()) === "tactical") return true;
    } else if (h && !h.clear) {
      // A battle window is squatting on the deck — park it via the rail.
      await tapHit("rail-tab-squads").catch(() => null);
      await tapHit("rail-tab-controls").catch(() => null);
      await sleep(600);
    } else {
      await sleep(800);
    }
  }
  return (await pcamMode()) === "tactical";
};
/** Battles open at SLOW pace and the approach runs long: flip to
 *  realtime through the cockpit pace button (the player's own door),
 *  then wait until a friendly unit is actually on the field (touchdown
 *  done — no longer staging/descending) for the tap proofs. */
const setRealtimePace = async () => {
  for (let i = 0; i < 3; i++) {
    const ui = await pui().catch(() => null);
    if (!ui || ui.battleSpeed === "realtime") return true;
    const h = await hit("cockpit-pace");
    if (!h || !h.clear) return false;
    await tap(page, h.x, h.y);
    await sleep(600);
  }
  return (await pui().catch(() => null))?.battleSpeed === "realtime";
};
const waitFieldedUnit = async (ms = 240000) => {
  const t0 = Date.now();
  let logged = false;
  while (Date.now() - t0 < ms) {
    const units = await punits().catch(() => []);
    const fielded = units.filter((u) => u.side === "attacker" && !["dead", "staging", "descending"].includes(u.state));
    if (fielded.length > 0) return fielded;
    if (!logged && Date.now() - t0 > 30000) {
      logged = true;
      const hist = {};
      for (const u of units) hist[`${u.side}:${u.state}`] = (hist[`${u.side}:${u.state}`] || 0) + 1;
      console.log("[panrail] waitFieldedUnit: states after 30s:", JSON.stringify(hist));
    }
    await sleep(5000);
  }
  return null;
};
let battleOpen = false;
const enterBattle = async () => {
  if (await probeInfo()) { battleOpen = true; return true; }
  await dismissDebrief().catch(() => {});
  await dismissCard().catch(() => {});
  const startWords = () => bodyText().then((t) => /Practice|Spar|Call out|Launch|Start|Begin/i.test(t)).catch(() => false);
  // Primary road on a founded colony: the bottom-nav Arena slot opens
  // the Arena panel directly. Fallback: the globe's arena site sheet.
  let onPanel = false;
  const navArena = await hitScrolled("nav-arena");
  if (navArena && navArena.clear) {
    await tap(page, navArena.x, navArena.y);
    await sleep(3500);
    onPanel = await startWords();
  }
  if (!onPanel) {
    const wp = await findBtn("World", true);
    if (wp) { await tap(page, wp.x, wp.y); await sleep(3000); }
    const arenaSheet = await probeForSheet("arena");
    if (arenaSheet) {
      const b = await findBtn(/ENTER ARENA/i);
      if (b) { await tap(page, b.x, b.y); await sleep(4000); }
    }
    onPanel = await startWords();
  }
  if (!onPanel) {
    await goBattles();
    onPanel = await startWords();
  }
  if (!onPanel) {
    console.log("[panrail] enterBattle: no battle-start surface; body tail:", (await bodyText().catch(() => "")).slice(-300).replace(/\n/g, " | "));
    await screenshot(page, `${SHOTS}/enterbattle-nosurface.png`).catch(() => {});
    return false;
  }
  // The proving-ground door has a stable testid — prefer it (a text
  // hunt can return off-viewport coordinates on a tall panel, and a tap
  // there lands on whatever the viewport clamps to). Try candidates in
  // turn with a probe check after each — a human taps, looks, and tries
  // the next door; a single guessed tap kept stranding the re-entries.
  const candidates = [];
  const watch = (await hitScrolled("arena-watch-scene")) ?? null;
  if (watch && watch.clear) candidates.push({ ...watch, via: "arena-watch-scene" });
  else {
    const watchC = await hitCentered("arena-watch-scene");
    if (watchC && watchC.clear) candidates.push({ ...watchC, via: "arena-watch-scene (centered)" });
  }
  const textBtns = await evaluate(page, `(() => {
    const seen = new Set(); const out = [];
    const all = [...document.querySelectorAll('button')];
    const score = (x) => { const t = x.textContent || ''; if (/Watch practice battle/i.test(t)) return 0; if (/Start Battle|Begin Battle|Call out/i.test(t)) return 1; if (/Spar|Practice|Demo/i.test(t)) return 2; return -1; };
    for (const b of all) { const s = score(b); if (s < 0) continue; const r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue; const key = Math.round(r.left) + "," + Math.round(r.top); if (seen.has(key)) continue; seen.add(key); out.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, s, label: (b.textContent || '').slice(0, 40) }); }
    return out.sort((a, b) => a.s - b.s).slice(0, 4);
  })()`).catch(() => []);
  for (const b of textBtns ?? []) candidates.push({ ...b, via: `text:${b.label}` });
  if (candidates.length === 0) {
    console.log("[panrail] enterBattle: no start candidates; body tail:", (await bodyText().catch(() => "")).slice(-300).replace(/\n/g, " | "));
    await screenshot(page, `${SHOTS}/enterbattle-nostart.png`).catch(() => {});
    return false;
  }
  const activeTab = await evaluate(page, `document.querySelector('[aria-current="page"]')?.getAttribute('data-tab') ?? document.querySelector('[data-testid^="nav-"]')?.getAttribute('data-tab') ?? "?"`).catch(() => "?");
  console.log(`[panrail] enterBattle: start hunt on tab=${activeTab}, ${candidates.length} candidate(s)`);
  await screenshot(page, `${SHOTS}/enterbattle-hunt.png`).catch(() => {});
  let opened = false;
  for (const c of candidates) {
    // Re-aim: scroll the point's element into view, then re-read coords
    // by label when the candidate came from the text hunt.
    if (!c.via.startsWith("arena-watch-scene")) {
      const firstLine = (c.label || "").split("\n")[0].slice(0, 30).trim();
      const fresh = await tapPointForText(firstLine);
      if (fresh && fresh.clear) { c.x = fresh.x; c.y = fresh.y; }
      else if (fresh) {
        console.log(`[panrail] enterBattle: candidate ${c.via} is covered at its center — tapping anyway as a last resort`);
        c.x = fresh.x; c.y = fresh.y;
      }
    }
    console.log(`[panrail] enterBattle: trying start via ${c.via} at ${Math.round(c.x)},${Math.round(c.y)}`);
    await tap(page, c.x, c.y);
    await sleep(6000);
    for (let i = 0; i < 8 && !(await probeInfo()); i++) await sleep(1500);
    if (await probeInfo()) { opened = true; break; }
    await dismissCard().catch(() => {});
  }
  if (!opened) {
    console.log("[panrail] enterBattle: start tapped but no probe; body tail:", (await bodyText().catch(() => "")).slice(-300).replace(/\n/g, " | "));
    await screenshot(page, `${SHOTS}/enterbattle-noprobe.png`).catch(() => {});
    return false;
  }
  await dismissGotIt();
  battleOpen = true;
  return true;
};

// ---------- B0 — enter the fullscreen battle at phone size ----------
await step("B0", "a practice battle opens at 390×844; probe + canvas live", async () => {
  await emulate(page, { width: 390, height: 844, dpr: 3 });
  await sleep(1200);
  if (!(await enterBattle())) return fail("could not reach a live battle scene");
  const rect = await canvasRect();
  if (!rect) return fail("battle open (probe) but no tactical canvas");
  const fs = await evaluate(page, `!!document.querySelector('[data-testid="battle-scene-fullscreen"]')`);
  if (!fs) return fail("battle scene is not the fullscreen variant");
  return pass(`fullscreen scene live at phone size; canvas ${Math.round(rect.w)}×${Math.round(rect.h)}`);
});

// ---------- bottom-band census helpers ----------
const EXPECT = process.env.FLOW_EXPECT || "fixed";
const bottomCensus = () => evaluate(page, `(() => {
  const H = window.innerHeight;
  const els = [...document.querySelectorAll('button, a, [role="button"]')];
  const out = [];
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) continue;
    if (r.bottom < H - 180 || r.top > H) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') continue;
    out.push({ testid: el.getAttribute('data-testid') || '', text: (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 44), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) });
  }
  const tray = document.querySelector('[data-testid="window-tray"]');
  return { H, items: out, trayPresent: !!tray, trayText: tray ? (tray.textContent || '').replace(/\\s+/g, ' ').slice(0, 120) : '' };
})()`);
const trayChips = () => evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="window-switch-"], [data-testid^="window-tray-"]')].map(el => el.getAttribute('data-testid')))()`);
const legendChip = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="battle-legend"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { text: (el.textContent || '').replace(/\\s+/g, ' ').slice(0, 40), y: Math.round(r.y) }; })()`);
/** Settled-state read for the icon key inside Battle controls: poll the
 *  DOM until the Legend panel node exists inside the controls frame (or
 *  the deadline passes), then judge on the frame's full textContent —
 *  never on a single innerText snapshot taken before the window settles. */
const controlsLegendState = async (timeoutMs = 12000) => {
  const t0 = Date.now();
  for (;;) {
    const s = await evaluate(page, `(() => {
      const f = document.querySelector('[data-testid="window-battle-controls"]');
      if (!f) return { frame: false, panel: false, textHas: false };
      const tc = f.textContent || '';
      return {
        frame: true,
        panel: !!f.querySelector('[data-testid="battle-legend-panel"]'),
        textHas: /Legend/.test(tc) && /Bulwark/.test(tc) && /Warden/.test(tc) && /Friendly/.test(tc) && /Enemy/.test(tc),
      };
    })()`).catch(() => null);
    if (s && (s.panel || s.textHas)) return s;
    if (Date.now() - t0 > timeoutMs) return s || { frame: false, panel: false, textHas: false };
    await sleep(600);
  }
};
/** If a floating window's body covers a rail tab's center, do what a
 *  player does — park that window with its OWN titlebar minimize button —
 *  then re-check. (Ported from the crew-4 supplement: a covered tab is a
 *  probe-aim problem, not a product red.) */
const clearRail = async (tabTestid) => {
  for (let round = 0; round < 3; round++) {
    const info = await evaluate(page, `(() => {
      const tab = document.querySelector('[data-testid="${tabTestid}"]');
      if (!tab) return null;
      const tr = tab.getBoundingClientRect();
      const cx = tr.x + tr.width / 2, cy = tr.y + tr.height / 2;
      const top = document.elementFromPoint(cx, cy);
      if (top === tab || tab.contains(top)) return { clear: true };
      const frame = top && top.closest ? top.closest('.win-frame') : null;
      if (!frame) return { clear: false, blocker: String((top && (top.className || top.tagName)) || 'none').slice(0, 60) };
      const min = frame.querySelector('[data-testid^="window-min-"]');
      if (!min) return { clear: false, blocker: 'frame-without-min-btn', frame: frame.getAttribute('data-testid') || '' };
      const mr = min.getBoundingClientRect();
      return { clear: false, frame: frame.getAttribute('data-testid') || '', minPt: { x: mr.x + mr.width / 2, y: mr.y + mr.height / 2 } };
    })()`);
    if (!info || info.clear) return;
    console.log(`[pills] ${tabTestid} covered by frame ${info.frame || '?'} — parking it via its own minimize button`);
    if (!info.minPt) return;
    await tap(page, info.minPt.x, info.minPt.y);
    await sleep(900);
  }
};
/** Center of a button inside a window frame (by testid prefix), after
 *  scrolling it into view inside the window's own scroll body. */
const frameBtnPoint = (frameTestid, btnPrefix) => evaluate(page, `(() => {
  const f = document.querySelector('[data-testid="${frameTestid}"]');
  if (!f) return null;
  const b = f.querySelector('[data-testid^="${btnPrefix}"]');
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
})()`);

await step("P1", `BOTTOM CENSUS at battle open (expect=${EXPECT})`, async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  await sleep(1500);
  const c = await bottomCensus();
  console.log("[pills] census items:", JSON.stringify(c.items));
  console.log("[pills] tray:", c.trayPresent ? c.trayText : "(absent)");
  await screenshot(page, `${SHOTS}/pills-open-${EXPECT}.png`);
  const chips = await trayChips();
  const legend = await legendChip();
  if (EXPECT === "base") {
    if (!chips.some((x) => x.startsWith("window-switch-"))) return fail(`base: expected tray switch chips, found ${JSON.stringify(chips)}`);
    if (!legend) return fail("base: expected the LEGEND chip at bottom-left");
    return pass(`base census: switch chips ${JSON.stringify(chips)}; legend chip present ("${legend.text}"); tray="${c.trayText}"`);
  }
  if (chips.length) return fail(`fixed: tray chips still render: ${JSON.stringify(chips)}`);
  if (legend) return fail("fixed: LEGEND chip still renders at the bottom of the scene");
  const bad = c.items.filter((i) => /Battle controls|Enemy Forces/i.test(i.text));
  if (bad.length) return fail(`fixed: bottom buttons duplicating the rail remain: ${JSON.stringify(bad)}`);
  return pass(`fixed census: no switch/restore chips, no legend chip; bottom band holds only: ${c.items.map((i) => i.testid || i.text).join(" | ") || "(no buttons)"}`);
});

await step("P2", "RAIL: Battle controls tab raises its window; the icon key lives inside it (fixed)", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  await clearRail("rail-tab-controls");
  const h = await hit("rail-tab-controls");
  if (!h) return fail("controls rail tab missing");
  if (!h.clear) return fail(`controls rail tab covered by: ${h.blockedBy}`);
  await tap(page, h.x, h.y);
  await sleep(1300);
  const ctl = (await pwin()).find((w) => w.kind === "battle-controls");
  if (!ctl || ctl.minimized) return fail(`controls window did not raise: ${JSON.stringify(await pwin())}`);
  const ls = await controlsLegendState();
  if (!ls.frame) return fail("controls window frame not found in DOM");
  const hasLegend = ls.panel && ls.textHas;
  console.log("[pills] P2 legend state:", JSON.stringify(ls));
  await screenshot(page, `${SHOTS}/pills-controls-${EXPECT}.png`);
  if (EXPECT === "fixed") {
    if (!hasLegend) return fail("fixed: Legend section (Bulwark/Warden/Friendly/Enemy) not found inside Battle controls");
    return pass("controls window raised from the rail; the full icon key (Legend section) is inside it");
  }
  if (hasLegend) return pass("base: legend already inside controls (unexpected — noted)");
  return pass("base: controls raised from the rail; icon key NOT inside (it is the bottom-left chip) — as expected pre-fix");
});

await step("P3", "minimize Battle controls: its only face is the rail tab (fixed) / tray chip (base); the rail restores it", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  const ctl = (await pwin()).find((w) => w.kind === "battle-controls");
  if (!ctl || ctl.minimized) return fail("controls window is not raised (P2)");
  const pt = await frameBtnPoint("window-battle-controls", "window-min-");
  if (!pt) return fail("minimize button not found in the controls frame");
  await tap(page, pt.x, pt.y);
  await sleep(1000);
  const parked = (await pwin()).find((w) => w.kind === "battle-controls");
  if (!parked || !parked.minimized) return fail("controls window did not minimize");
  const chips = await trayChips();
  await screenshot(page, `${SHOTS}/pills-parked-${EXPECT}.png`);
  if (EXPECT === "fixed" && chips.length) return fail(`fixed: parking raised tray chips: ${JSON.stringify(chips)}`);
  if (EXPECT === "base" && !chips.some((x) => x.startsWith("window-tray-"))) return fail(`base: expected a tray restore chip, found ${JSON.stringify(chips)}`);
  await clearRail("rail-tab-controls");
  const h = await hit("rail-tab-controls");
  if (!h || !h.clear) return fail(`controls rail tab not tappable for restore (${h ? h.blockedBy : "missing"})`);
  await tap(page, h.x, h.y);
  await sleep(1200);
  const back = (await pwin()).find((w) => w.kind === "battle-controls");
  if (!back || back.minimized) return fail("rail tab did not restore the parked controls window");
  return pass(EXPECT === "fixed"
    ? "parked with NO tray chip — the rail tab alone restored the window (nothing stranded)"
    : `base: tray restore chip appeared (${JSON.stringify(chips)}); rail also restores — the duplication is real`);
});

await step("P4", "POV/MAP toggle works from its single home — the Battle controls window", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  const ctl = (await pwin()).find((w) => w.kind === "battle-controls");
  if (!ctl || ctl.minimized) return fail("controls window is not raised (P3)");
  const m0 = await pcamMode();
  const want = m0 === "tactical" ? { btn: "controls-cam-pov", mode: "command" } : { btn: "controls-cam-map", mode: "tactical" };
  const pt = await frameBtnPoint("window-battle-controls", want.btn);
  if (!pt) return fail(`${want.btn} not found in the controls window`);
  await sleep(400);
  const pt2 = await frameBtnPoint("window-battle-controls", want.btn);
  await tap(page, (pt2 ?? pt).x, (pt2 ?? pt).y);
  await sleep(1100);
  const m1 = await pcamMode();
  if (m1 !== want.mode) return fail(`camera did not flip: ${m0} → ${m1} (wanted ${want.mode})`);
  const back = await frameBtnPoint("window-battle-controls", m0 === "tactical" ? "controls-cam-map" : "controls-cam-pov");
  if (back) { await tap(page, back.x, back.y); await sleep(900); }
  return pass(`camera flipped ${m0} → ${m1} from the controls window's POV/MAP pair, and back`);
});

await step("P5", "final census: all four rail tabs present + tappable; bottom band stays clean (fixed)", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  for (const id of ["rail-tab-comms", "rail-tab-squads", "rail-tab-controls", "rail-tab-enemy-forces"]) {
    await clearRail(id);
    const h = await hit(id);
    if (!h) return fail(`rail tab ${id} missing`);
    if (!h.clear) return fail(`rail tab ${id} covered by: ${h.blockedBy}`);
  }
  const c = await bottomCensus();
  console.log("[pills] final census items:", JSON.stringify(c.items));
  await screenshot(page, `${SHOTS}/pills-final-${EXPECT}.png`);
  if (EXPECT === "fixed") {
    const chips = await trayChips();
    if (chips.length) return fail(`fixed: tray chips present at final census: ${JSON.stringify(chips)}`);
    const bad = c.items.filter((i) => /Battle controls|Enemy Forces/i.test(i.text));
    if (bad.length) return fail(`fixed: bottom rail-duplicates remain: ${JSON.stringify(bad)}`);
  }
  return pass("rail intact (4 tabs, all clear); bottom band census recorded");
});

// ---------- summary ----------
await step("Z", "0 JS exceptions across every drive", async () => {
  if (exceptions.length > 0) return fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" | ")}`);
  return pass("no Runtime.exceptionThrown, no native dialogs");
});

console.log("\n===== BATTLE BOTTOM PILLS — RESULTS =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`fails: ${fails}; exceptions: ${exceptions.length}`);
process.exit(fails);
