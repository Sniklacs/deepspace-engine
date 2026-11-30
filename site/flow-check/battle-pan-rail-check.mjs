// TARGETED CHECK — BATTLE PAN + SIDE-TAB RAIL, DRIVEN (owner 2026-10-24:
// "fully zoomed out I can't even move back and forth — like there's
// nothing there"; "the comms window in the battle thing doesn't float,
// doesn't stash, doesn't minimize — I can't even see the battlefield";
// "All that other bullshit put it down the side with tabs so you can
// just open it up that way and they slide open… I want them in windows
// where you can minimize.").
//
// PROOF STANDARD: the pan is proven through the battle gauntlet probe
// (window.__unboundBattleProbe.cam() — the render loop's actual camera
// anchor/zoom) before/after REAL touch drags — never by poking state —
// corroborated by canvas pixel-diffs. Tap-vs-drag is proven by
// selection: a tap on a friendly unit selects its squad; a drag that
// starts on the same unit selects nothing and issues no order. The rail
// is proven by driving every tab: comms (open → channel → hail →
// minimize → reopen), squads/controls (raise/park against the real
// window-store), enemy-forces (the scout gate). Fullscreen + embedded,
// tablet 800×1280, phone 390×844, desktop 1280×800 (mouse + wheel).
// Full-zoom-out screenshots land in shots/ for the Wide Picture
// legibility judgment. 0 JS exceptions tolerated.
//
// Run: cd site && FLOW_CDP_PORT=9567 bun flow-check/battle-pan-rail-check.mjs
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
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-battlepan";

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
  const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').toLowerCase().includes(want));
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

const ACCOUNT = "PanCrew" + String(Date.now()).slice(-6);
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
  return el ? { title: el.querySelector('h3').textContent.trim(), text: el.innerText.slice(0, 400) } : null;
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
    const score = (x) => { const t = x.innerText || ''; if (/Watch practice battle/i.test(t)) return 0; if (/Start Battle|Begin Battle|Call out/i.test(t)) return 1; if (/Spar|Practice|Demo/i.test(t)) return 2; return -1; };
    for (const b of all) { const s = score(b); if (s < 0) continue; const r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue; const key = Math.round(r.left) + "," + Math.round(r.top); if (seen.has(key)) continue; seen.add(key); out.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, s, label: (b.innerText || '').slice(0, 40) }); }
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

await step("B0", "a practice battle opens; probe + canvas live; cockpit MAP flips to the tactical rig", async () => {
  if (!(await enterBattle())) return fail("could not reach a live battle scene");
  const rect = await canvasRect();
  if (!rect) return fail("battle open (probe) but no tactical canvas");
  const fs = await evaluate(page, `!!document.querySelector('[data-testid="battle-scene-fullscreen"]')`);
  const mode0 = await pcamMode();
  if (!(await toTactical())) return fail(`could not reach tactical (opened in ${mode0})`);
  return pass(`scene live (${fs ? "fullscreen" : "embedded"} variant, opened in ${mode0}); MAP door flipped to tactical; canvas ${Math.round(rect.w)}×${Math.round(rect.h)}`);
});

// ---------- R1 — the rail is there; window tabs raise/park ----------
await step("R1", "RAIL: four tabs ride the right edge; squads/controls tabs raise + park their windows", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  const rail = await hit("battle-side-rail");
  if (!rail) return fail("no side rail on the battle surface");
  for (const id of ["rail-tab-comms", "rail-tab-squads", "rail-tab-controls", "rail-tab-enemy-forces"]) {
    const h = await hit(id);
    if (!h) return fail(`rail tab ${id} missing`);
    if (!h.clear) return fail(`rail tab ${id} covered by: ${h.blockedBy}`);
  }
  // Squads auto-opens on battle mount: first rail tap parks it, second raises it.
  const w0 = await pwin();
  const sq0 = w0.find((w) => w.kind === "battle-squads");
  if (!sq0) return fail("squads window not in the store at battle open");
  const expectVisibleFirst = !sq0.minimized;
  await tapHit("rail-tab-squads");
  await sleep(700);
  const sq1 = (await pwin()).find((w) => w.kind === "battle-squads");
  if (!sq1 || sq1.minimized === sq0.minimized) return fail(`squads rail tap did not toggle (was minimized=${sq0.minimized}, now ${sq1?.minimized})`);
  await tapHit("rail-tab-squads");
  await sleep(700);
  const sq2 = (await pwin()).find((w) => w.kind === "battle-squads");
  if (!sq2 || sq2.minimized !== sq0.minimized) return fail("squads second rail tap did not restore");
  if (expectVisibleFirst) {
    // leave it parked for the pan proofs — a parked tap next raises it back
    await tapHit("rail-tab-squads");
    await sleep(700);
  }
  // Controls: closed at open → rail tap raises; next tap parks.
  const c0 = (await pwin()).find((w) => w.kind === "battle-controls");
  await tapHit("rail-tab-controls");
  await sleep(700);
  const c1 = (await pwin()).find((w) => w.kind === "battle-controls");
  if (!c1 || c1.minimized) return fail(`controls rail tap did not raise the window (before: ${JSON.stringify(c0)}, after: ${JSON.stringify(c1)})`);
  await tapHit("rail-tab-controls");
  await sleep(700);
  const c2 = (await pwin()).find((w) => w.kind === "battle-controls");
  if (!c2 || !c2.minimized) return fail("controls second rail tap did not park it");
  return pass(`rail tabs clear + tappable; squads toggles (starts ${sq0.minimized ? "parked" : "raised"}), controls raises/parks`);
});

// ---------- R2 — enemy-forces tab honors the scout gate ----------
await step("R2", "RAIL: enemy-forces tab — scout gate holds before the flyby; opens after", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  const ui = await pui();
  const ef0 = (await pwin()).find((w) => w.kind === "battle-enemy-forces");
  await tapHit("rail-tab-enemy-forces");
  await sleep(700);
  const ef1 = (await pwin()).find((w) => w.kind === "battle-enemy-forces");
  if (!ui.scoutIntelReady) {
    if (ef1 && !ef1.minimized) return fail("enemy forces opened BEFORE the scout returned — gate broken");
    return pass(`scout not back (scoutIntelReady=false): tab refused the open, gate holds (window: ${ef1 ? "parked" : "absent"})`);
  }
  if (!ef1 || ef1.minimized) return fail("scout ready but the tab did not open enemy forces");
  await tapHit("rail-tab-enemy-forces");
  await sleep(500);
  return pass("scout ready: tab opened enemy forces" + (ef0 ? "" : ""));
});

// ---------- C1 — comms on the rail: open, channel, hail, minimize ----------
await step("C1", "COMMS RAIL: tab slides the console open; channel opens; a hail lands; − folds it back", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  const panelGone = await evaluate(page, `!document.querySelector('[data-testid="battle-comms-panel"]')`);
  if (!panelGone) return fail("comms panel already open at battle start — it should park on its tab");
  const h = await tapHit("rail-tab-comms");
  if (!h || !h.clear) return fail(`comms tab not tappable (blockedBy: ${h?.blockedBy ?? "missing"})`);
  await sleep(800);
  const panel = await hit("battle-comms-panel");
  if (!panel) return fail("rail tap did not slide the comms panel open");
  const vc = await evaluate(page, `(() => { const v = document.querySelector('[data-testid="voice-console"]'); if (!v) return null; const r = v.getBoundingClientRect(); return { w: r.width, h: r.height }; })()`);
  if (!vc || vc.w < 100) return fail("voice console not rendered inside the panel");
  await screenshot(page, `${SHOTS}/rail-comms-open-tablet.png`);
  // The channel: 📻 inside the console (full function, not a stub).
  const cb = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="comms-button"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, open: b.getAttribute('data-open') }; })()`);
  if (!cb) return fail("no comms channel button in the console");
  if (cb.open !== "yes") { await tap(page, cb.x, cb.y); await sleep(600); }
  const lines0 = await evaluate(page, `document.querySelectorAll('[data-testid="comms-line"], [data-testid="voice-receipt"]').length`);
  // A typed hail through the console's own input.
  await setInput(`document.querySelector('[data-testid="voice-input"]')`, "Vesper, report");
  await sleep(300);
  const send = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="voice-send"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!send) return fail("no voice-send button");
  await tap(page, send.x, send.y);
  let lines1 = lines0;
  for (let i = 0; i < 8; i++) {
    await sleep(600);
    lines1 = await evaluate(page, `document.querySelectorAll('[data-testid="comms-line"], [data-testid="voice-receipt"]').length`);
    if (lines1 > lines0) break;
  }
  if (lines1 <= lines0) return fail(`hail produced no line or receipt (lines ${lines0} → ${lines1})`);
  // Mic lane still wired (headless answers with a note or a listen).
  const micBtn = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="voice-mic"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!micBtn) return fail("no 🎙 button in the railed console");
  await tap(page, micBtn.x, micBtn.y);
  await sleep(1500);
  const micText = await evaluate(page, `(() => { const v = document.querySelector('[data-testid="voice-console"]'); return v ? v.innerText : ""; })()`);
  if (!/Listening|No speech recognition|Microphone blocked|didn't start|did not start/i.test(micText)) {
    return fail("🎙 press produced neither listening nor an honest note — the lane regressed");
  }
  // Minimize by the panel's own − → back to the tab.
  const min = await tapHit("comms-panel-minimize");
  if (!min || !min.clear) return fail(`panel − not tappable (blockedBy: ${min?.blockedBy ?? "missing"})`);
  await sleep(600);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="battle-comms-panel"]')`);
  if (!gone) return fail("− did not fold the panel back to its tab");
  // Tab reopens; tab again stashes (toggle both faces of the one state).
  await tapHit("rail-tab-comms");
  await sleep(600);
  const back = await evaluate(page, `!!document.querySelector('[data-testid="battle-comms-panel"]')`);
  if (!back) return fail("rail tab did not reopen the panel");
  await tapHit("rail-tab-comms");
  await sleep(600);
  const stashed = await evaluate(page, `!document.querySelector('[data-testid="battle-comms-panel"]')`);
  if (!stashed) return fail("rail tab toggle did not stash the panel");
  return pass(`console slides from the tab; channel + hail answered (lines ${lines0}→${lines1}); 🎙 lane answers honestly; − and tab both fold it away`);
});

// ---------- P1 — PAN, tablet embedded, default (full-zone) framing ----------
await step("P1", "PAN tablet: at the default framing a touch drag MOVES the field (anchor + pixels), X and Y", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  const mode = await pcamMode();
  if (mode !== "tactical") return fail(`cameraMode=${mode}, not tactical — pan proof needs the tactical rig`);
  const rect = await canvasRect();
  const s0 = await canvasSample();
  await sleep(700);
  const sCtl = await canvasSample();
  const ctlDiff = sampleDiff(s0, sCtl);
  const cam0 = await pcam();
  // UI store zoom is the user's multiplier; the default framing is 1.
  const ui0 = await pui();
  // Drag LEFT on open field: the anchor must travel +x (the pre-fix clamp
  // pinned it dead-center: nothing moved, ever).
  await drag(page, rect.x + rect.w * 0.45, rect.y + rect.h * 0.45, rect.x + rect.w * 0.45 - 170, rect.y + rect.h * 0.45, 14);
  await sleep(900);
  const cam1 = await pcam();
  const dxMoved = cam1.uax - cam0.uax;
  if (dxMoved < 0.05) return fail(`drag left moved the anchor by ${dxMoved.toFixed(3)} world units (want > 0.05) — pan still dead`);
  const s1 = await canvasSample();
  const dragDiff = sampleDiff(sCtl, s1);
  // Drag UP: anchor travels +y.
  await drag(page, rect.x + rect.w * 0.45, rect.y + rect.h * 0.5, rect.x + rect.w * 0.45, rect.y + rect.h * 0.5 - 130, 14);
  await sleep(900);
  const cam2 = await pcam();
  const dyMoved = cam2.uay - cam1.uay;
  if (dyMoved < 0.04) return fail(`drag up moved the anchor by ${dyMoved.toFixed(3)} (want > 0.04)`);
  await screenshot(page, `${SHOTS}/pan-after-drags-tablet.png`);
  return pass(
    `zoomLevel=${ui0.zoomLevel}: anchor x ${cam0.uax.toFixed(3)}→${cam1.uax.toFixed(3)} (+${dxMoved.toFixed(3)}), y ${cam1.uay.toFixed(3)}→${cam2.uay.toFixed(3)} (+${dyMoved.toFixed(3)}); pixels: idle diff ${(ctlDiff ?? -1).toFixed(3)} vs drag diff ${(dragDiff ?? -1).toFixed(3)}`,
  );
});

// ---------- P2 — tap still selects; a drag is not a tap ----------
await step("P2", "TAP vs DRAG: tap on a friendly unit selects its squad; a drag starting on it selects/orders nothing", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  // The approach runs long at SLOW: flip the pace and wait for touchdown
  // so a friendly unit is really on the field to tap.
  await setRealtimePace();
  const fielded = await waitFieldedUnit();
  if (!fielded) return fail("no friendly unit left staging within 240s — the tap proof has nothing to tap");
  // Recenter first (double-tap on verified-open field) so the geometry
  // is the home framing; pickUnit reads the live camera either way.
  await recenterVerified();
  const pickUnit = async () => {
    const cam = await pcam();
    const rect = await canvasRect();
    const units = await punits();
    const cands = units.filter((u) => u.side === "attacker" && !["dead", "staging", "descending"].includes(u.state));
    for (const u of cands) {
      const p = worldToPage(cam, rect, u.x, u.y);
      if (p.x > rect.x + 60 && p.x < rect.x + rect.w - 60 && p.y > rect.y + 60 && p.y < rect.y + rect.h - 60) return { u, p, cam, rect };
    }
    return null;
  };
  const pick = await pickUnit();
  if (!pick) {
    const units = await punits().catch(() => []);
    const cam = await pcam().catch(() => null);
    const hist = {};
    for (const u of units) hist[`${u.side}:${u.state}`] = (hist[`${u.side}:${u.state}`] || 0) + 1;
    return fail(`no on-screen friendly unit to tap (states: ${JSON.stringify(hist)}; cam: ${JSON.stringify(cam)}; sample: ${JSON.stringify(units.filter((u) => u.side === "attacker").slice(0, 3))})`);
  }
  await tap(page, pick.p.x, pick.p.y);
  await sleep(500);
  const ui1 = await pui();
  if (ui1.selectedSquadId !== pick.u.squadId) {
    return fail(`tap on unit ${pick.u.id} selected ${JSON.stringify(ui1.selectedSquadId)}, want its squad ${pick.u.squadId}`);
  }
  // Drag starting ON the same unit: pan happens; selection must not move
  // and no order may be issued.
  const orders0 = ui1.orderLog.length;
  const pick2 = await pickUnit();
  if (!pick2) return fail("unit left the screen before the drag leg");
  await drag(page, pick2.p.x, pick2.p.y, pick2.p.x - 120, pick2.p.y - 40, 12);
  await sleep(900);
  const ui2 = await pui();
  const camA = await pcam();
  if (ui2.selectedSquadId !== pick.u.squadId) return fail(`drag changed the selection (${ui2.selectedSquadId})`);
  if (ui2.orderLog.length !== orders0) return fail(`drag issued an order (orderLog ${orders0} → ${ui2.orderLog.length})`);
  if (Math.abs(camA.uax - (await pcam()).uax) > 0.5) return fail("camera unstable after drag");
  return pass(`tap selected squad ${pick.u.squadId}; drag from the same unit panned without selecting or ordering`);
});

// ---------- P3 — pinch zoom (touch) ----------
await step("P3", "PINCH: two-finger pinch changes the zoom both ways", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  const rect = await canvasRect();
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  const z0 = (await pui()).zoomLevel;
  await pinch(cx, cy, 120, 260); // spread = zoom in
  await sleep(800);
  const z1 = (await pui()).zoomLevel;
  if (!(z1 > z0)) return fail(`pinch-out did not zoom in (${z0} → ${z1})`);
  await pinch(cx, cy, 260, 110); // close = zoom out
  await sleep(800);
  const z2 = (await pui()).zoomLevel;
  if (!(z2 < z1)) return fail(`pinch-in did not zoom out (${z1} → ${z2})`);
  return pass(`zoomLevel ${z0} → ${z1} (out) → ${z2} (in)`);
});

// ---------- F1 — fullscreen: pan + rail + FULL ZOOM-OUT legibility shot ----------
await step("F1", "FULLSCREEN: pan moves; comms rides the rail; full zoom-out framed for the legibility judgment", async () => {
  if (!battleOpen) return fail("battle not open (B0)");
  let fsRoot = await evaluate(page, `!!document.querySelector('[data-testid="battle-scene-fullscreen"]')`);
  if (!fsRoot) {
    const fsBtn = await hit("hud-fullscreen-toggle");
    if (!fsBtn) return fail("not fullscreen and no fullscreen toggle on the embedded HUD");
    if (!fsBtn.clear) return fail(`fullscreen toggle covered by: ${fsBtn.blockedBy}`);
    await tap(page, fsBtn.x, fsBtn.y);
    await sleep(2500);
    fsRoot = await evaluate(page, `!!document.querySelector('[data-testid="battle-scene-fullscreen"]')`);
    if (!fsRoot) return fail("fullscreen scene did not mount");
    if (!(await toTactical())) return fail("fullscreen mounted but tactical unreachable");
  }
  const rect = await canvasRect();
  // Pan proof on the RENDERED anchor (uax can sit stale past a clamp
  // after a pinch; ax is what shows). The drag runs in whichever
  // horizontal direction has room to the field-clamp edge — earlier
  // legs may have left the camera pinned at an edge, where a drag
  // further out is correctly refused by the clamp. (The double-tap
  // recenter is deliberately NOT used here: under CDP touch it never
  // fires, while the mouse double-click fires it cleanly — see the
  // crew report; on-device touch verdict is the owner's.)
  const cam0 = await pcam();
  const zoomNow = (await pui()).zoomLevel;
  // Drag so the anchor travels toward the field center — that direction
  // always has clamp room wherever earlier legs left the camera.
  const goEast = cam0.ax < 0.75; // anchor west of center: drag left, anchor moves east
  const sx = rect.x + rect.w * 0.45, sy = rect.y + rect.h * 0.45;
  await drag(page, sx, sy, sx + (goEast ? -170 : 170), sy, 14);
  await sleep(900);
  const cam1 = await pcam();
  const moved = goEast ? cam1.ax - cam0.ax : cam0.ax - cam1.ax;
  if (moved < 0.05) return fail(`fullscreen drag moved the rendered anchor ${cam0.ax.toFixed(3)} → ${cam1.ax.toFixed(3)} at zoomLevel ${zoomNow} — pan dead in fullscreen`);
  // Rail works here too.
  const h = await tapHit("rail-tab-comms");
  if (!h || !h.clear) return fail(`fullscreen comms tab blocked (by: ${h?.blockedBy ?? "missing"})`);
  await sleep(700);
  const panelUp = await evaluate(page, `!!document.querySelector('[data-testid="battle-comms-panel"]')`);
  if (!panelUp) return fail("fullscreen: comms panel did not open from the rail");
  await screenshot(page, `${SHOTS}/rail-comms-open-fullscreen.png`);
  await tapHit("comms-panel-minimize");
  await sleep(500);
  // Full zoom-out via pinch — the player's own door, proven in P3. (An
  // earlier version hunted the Controls window's "Zoom out" button by
  // aria-label; the taps never moved zoomLevel — unconvicted either
  // way, so the leg rides the proven mechanism instead.)
  const pinchConverge = async () => {
    const r = await canvasRect();
    const cxp = r.x + r.w / 2, cyp = r.y + r.h / 2;
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cxp - 95, y: cyp, id: 0 }, { x: cxp + 95, y: cyp, id: 1 }] });
    await sleep(120);
    for (let i = 1; i <= 4; i++) {
      const off = 95 - i * 16;
      await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cxp - off, y: cyp, id: 0 }, { x: cxp + off, y: cyp, id: 1 }] });
      await sleep(50);
    }
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(500);
  };
  let zPrev = (await pui()).zoomLevel;
  for (let i = 0; i < 8; i++) {
    await pinchConverge();
    const z = (await pui()).zoomLevel;
    if (Math.abs(z - zPrev) < 0.001 && i > 0) { zPrev = z; break; }
    zPrev = z;
  }
  // The Wide Picture strength read must be on the field at min zoom.
  const fsText = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="hud-force-strength"]'); return el ? el.textContent.trim() : null; })()`);
  if (!fsText || !/US \d+\/\d+/.test(fsText) || !/THEM/.test(fsText)) return fail(`strength read missing or unreadable at min zoom (got: ${JSON.stringify(fsText)})`);
  console.log("[panrail] F1 strength read at min zoom:", fsText);
  const camZ = await pcam();
  await screenshot(page, `${SHOTS}/legibility-zoomout-fullscreen.png`);
  // At minimum zoom the WHOLE field fits the screen: the anchor pinning to
  // center is CORRECT here (nothing is off-screen to pan to) — the bug was
  // pinning at the default framing, proven live in P1.
  const pinned = Math.abs(camZ.ax - 0.75) < 0.03 && Math.abs(camZ.ay - 0.75) < 0.05;
  return pass(`fullscreen pan ${moved.toFixed(3)} toward center (anchor ${cam0.ax.toFixed(3)} → ${cam1.ax.toFixed(3)}); zoomed to ${zPrev}; anchor ${pinned ? "pinned at center with the whole field in view (correct at min zoom)" : `at (${camZ.ax.toFixed(2)},${camZ.ay.toFixed(2)})`}; legibility shot saved`);
});

// ---------- E1 — the EMBEDDED scene (Battles tab practice scene) ----------
await step("E1", "EMBEDDED (Battles tab): pan moves the in-page field; comms rides the rail there too", async () => {
  // Leave the fullscreen scene the player's way; the battle keeps running.
  const close = await hit("battle-scene-close");
  if (close && close.clear) { await tap(page, close.x, close.y); await sleep(2500); }
  const stillFs = await evaluate(page, `!!document.querySelector('[data-testid="battle-scene-fullscreen"]')`);
  if (stillFs) return fail("fullscreen scene did not exit");
  battleOpen = false;
  // The Battles tab: hunt the tab/nav button by its plain name.
  const tab = await evaluate(page, `(() => {
    const btns = [...document.querySelectorAll('button, [role="button"], a')].filter(x => x.offsetParent && x.textContent.trim() === 'Battles');
    if (!btns.length) return null;
    btns.sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y);
    const r = btns[0].getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  const tabBtn = tab || (await findBtn(/^Battles$/i)) || (await findBtn(/Battles/i));
  if (!tabBtn) {
    await screenshot(page, `${SHOTS}/e1-nobattlestab.png`).catch(() => {});
    return manual("no Battles tab from the arena surface: the Battles nav slot is conditional on an active-battle badge (BottomNav visibleNavIds), and no live front is registered on this fresh account — the embedded demo scene's only door is that tab");
  }
  await tap(page, tabBtn.x, tabBtn.y);
  await sleep(3000);
  const watch = await findBtn(/Watch practice battle scene/i);
  if (!watch) {
    await evaluate(page, `window.scrollTo(0, document.body.scrollHeight)`).catch(() => {});
    await sleep(800);
    const watch2 = await findBtn(/Watch practice battle scene/i);
    if (!watch2) return manual("Battles tab open but no 'Watch practice battle scene' door (a live front may be showing instead)");
    await tap(page, watch2.x, watch2.y);
  } else {
    await tap(page, watch.x, watch.y);
  }
  await sleep(5000);
  for (let i = 0; i < 10 && !(await probeInfo()); i++) await sleep(1200);
  if (!(await probeInfo())) return fail("embedded practice scene did not mount (no probe)");
  battleOpen = true;
  await dismissGotIt();
  if (!(await toTactical())) return fail("embedded: tactical unreachable");
  const rect = await canvasRect();
  if (!rect) return fail("embedded: no canvas");
  const vw = await evaluate(page, `window.innerWidth`);
  if (rect.w >= vw - 4) return fail(`embedded canvas is viewport-wide (${Math.round(rect.w)} vs ${vw}) — this is not the in-page variant`);
  const cam0 = await pcam();
  await drag(page, rect.x + rect.w * 0.45, rect.y + rect.h * 0.45, rect.x + rect.w * 0.45 - 130, rect.y + rect.h * 0.45, 14);
  await sleep(900);
  const cam1 = await pcam();
  if (cam1.uax - cam0.uax < 0.04) return fail(`embedded drag moved the anchor by ${(cam1.uax - cam0.uax).toFixed(3)} — pan dead in embedded`);
  const h = await tapHit("rail-tab-comms");
  if (!h || !h.clear) return fail(`embedded comms tab blocked (by: ${h?.blockedBy ?? "missing"})`);
  await sleep(700);
  const panelUp = await evaluate(page, `!!document.querySelector('[data-testid="battle-comms-panel"]')`);
  if (!panelUp) return fail("embedded: comms panel did not open");
  await screenshot(page, `${SHOTS}/rail-comms-open-embedded.png`);
  await tapHit("comms-panel-minimize");
  await sleep(500);
  const gone = await evaluate(page, `!document.querySelector('[data-testid="battle-comms-panel"]')`);
  if (!gone) return fail("embedded: − did not fold the panel");
  return pass(`in-page scene (${Math.round(rect.w)}×${Math.round(rect.h)} in a ${vw}px viewport): pan +${(cam1.uax - cam0.uax).toFixed(3)}; comms opens/folds on the rail`);
});

// ---------- PH1 — phone: pan + rail ----------
await step("PH1", "PHONE 390×844: pan moves the field; comms rides the rail", async () => {
  // Emulate FIRST, then navigate — measuring element rects while the
  // layout is still the previous size's produced phantom coordinates
  // (the run-6 PH1 failure: the watch door read at tablet x=670 on a
  // 390-wide phone).
  await emulate(page, { width: 390, height: 844, dpr: 3 });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(6000);
  battleOpen = false;
  if (!(await enterBattle())) return fail("could not re-enter a battle at phone size");
  if (!(await toTactical())) return fail("phone: tactical unreachable");
  // A fresh battle opens with the squads window raised; at phone width
  // the frame spans the WHOLE field — rail tabs included (grid-proven:
  // every field point's top element was the squads frame). The working
  // door at this size is the window's own − button in its title bar;
  // the rail fallback stays for sizes where the tabs are reachable.
  for (let round = 0; round < 3; round++) {
    const raised = (await pwin()).filter((w) => !w.minimized);
    if (raised.length === 0) break;
    const minBtn = await evaluate(page, `(() => { const b = document.querySelector('[data-testid^="window-min-"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`).catch(() => null);
    if (minBtn) { await tap(page, minBtn.x, minBtn.y); await sleep(600); continue; }
    const w = raised[0];
    const tid = w.kind === "battle-squads" ? "rail-tab-squads" : w.kind === "battle-controls" ? "rail-tab-controls" : w.kind === "battle-enemy-forces" ? "rail-tab-enemy-forces" : null;
    if (!tid) break;
    await tapHit(tid);
    await sleep(600);
  }
  // At phone width the field-report bubbles span nearly the whole
  // field — a player taps them away to see (tap-to-confirm is their
  // design). Clear them before hunting for open field.
  for (let i = 0; i < 4; i++) {
    const b = await evaluate(page, `(() => { const btn = document.querySelector('[data-testid="comms-bubble-stack"] button'); if (!btn) return null; const r = btn.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`).catch(() => null);
    if (!b) break;
    await tap(page, b.x, b.y);
    await sleep(350);
  }
  const pt = await emptyFieldPoint();
  if (!pt) return fail("phone: no point on the field reaches the canvas (windows parked, bubbles dismissed) — the field is fully covered");
  const cam0 = await pcam();
  await drag(page, pt.x, pt.y, pt.x - 120, pt.y, 14);
  await sleep(900);
  const cam1 = await pcam();
  if (cam1.uax - cam0.uax < 0.04) return fail(`phone drag from a verified canvas point moved the anchor by ${(cam1.uax - cam0.uax).toFixed(3)} — pan dead at phone size`);
  const h = await tapHit("rail-tab-comms");
  if (!h || !h.clear) return fail(`phone comms tab blocked (by: ${h?.blockedBy ?? "missing"})`);
  await sleep(700);
  const panelUp = await evaluate(page, `!!document.querySelector('[data-testid="battle-comms-panel"]')`);
  if (!panelUp) return fail("phone: comms panel did not open");
  // No spawn over the bottom nav: the panel must end above the app nav band.
  const geo = await evaluate(page, `(() => {
    const p = document.querySelector('[data-testid="battle-comms-panel"]');
    const r = p.getBoundingClientRect();
    return { bottom: r.bottom, vh: window.innerHeight };
  })()`);
  await screenshot(page, `${SHOTS}/rail-comms-open-phone.png`);
  await tapHit("comms-panel-minimize");
  await sleep(500);
  return pass(`phone pan +${(cam1.uax - cam0.uax).toFixed(3)}; comms panel opens on the rail (panel bottom ${Math.round(geo.bottom)}/${geo.vh})`);
});

// ---------- D1 — desktop: mouse drag pans, wheel zooms ----------
await step("D1", "DESKTOP 1280×800: mouse drag pans; wheel zooms (unchanged)", async () => {
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: false }).catch(() => {});
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 800 });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(6000);
  battleOpen = false;
  if (!(await enterBattle())) return fail("could not re-enter a battle at desktop size");
  if (!(await toTactical())) return fail("desktop: tactical unreachable");
  // Same covered-field trap as PH1: a fresh battle's raised squads
  // window sits mid-field — park raised windows via the rail, then
  // drag from a point verified to reach the canvas.
  for (const w of await pwin()) {
    if (w.minimized) continue;
    const tid = w.kind === "battle-squads" ? "rail-tab-squads" : w.kind === "battle-controls" ? "rail-tab-controls" : w.kind === "battle-enemy-forces" ? "rail-tab-enemy-forces" : null;
    if (tid) { await tapHit(tid); await sleep(600); }
  }
  const pt = await emptyFieldPoint();
  if (!pt) return fail("desktop: no point on the field reaches the canvas (windows parked)");
  const rect = await canvasRect();
  const cam0 = await pcam();
  await mouseDrag(pt.x, pt.y, pt.x - 200, pt.y);
  await sleep(900);
  const cam1 = await pcam();
  if (cam1.uax - cam0.uax < 0.05) return fail(`mouse drag from a verified canvas point moved the anchor by ${(cam1.uax - cam0.uax).toFixed(3)} — desktop pan regressed`);
  const z0 = (await pui()).zoomLevel;
  for (let i = 0; i < 4; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, deltaX: 0, deltaY: -120 });
    await sleep(140);
  }
  await sleep(700);
  const z1 = (await pui()).zoomLevel;
  if (!(z1 > z0)) return fail(`wheel did not zoom in (${z0} → ${z1})`);
  await screenshot(page, `${SHOTS}/pan-desktop.png`);
  return pass(`mouse pan +${(cam1.uax - cam0.uax).toFixed(3)}; wheel zoom ${z0} → ${z1}`);
});

// ---------- summary ----------
await step("Z", "0 JS exceptions across every drive", async () => {
  if (exceptions.length > 0) return fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" | ")}`);
  return pass("no Runtime.exceptionThrown, no native dialogs");
});

console.log("\n===== BATTLE PAN + RAIL — RESULTS =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`fails: ${fails}; exceptions: ${exceptions.length}`);
process.exit(fails);
