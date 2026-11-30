// STANCE FIX — DRIVE (Nov 1 2026): proof by play for the owner ruling
// "stance setters merge, never rebuild" (field log 2026-11-01, wreck
// drive: Bombard resurrected a released Hold).
//
// The sequence, all real taps through the battle gauntlet probe's
// read-only surface (the drive11 chassis):
//   1. Call in A3 (the REAR thunder squad); it fields and digs in on
//      arrival — the stance record reads {holdPosition: true} (the
//      arrival DEFAULT, never commanded).
//   2. Release Hold in the quick pick → record {holdPosition: false}.
//   3. Reposition up the REAR corridor; on ARRIVAL the stance must
//      STILL read released (the old scene loop re-stamped the default
//      here — the resurrection).
//   4. Set Bombard in the quick pick → fire mode applies, stance stays
//      released, the HOLD row reads un-pressed.
//   5. Reposition AGAIN → the judge must ACCEPT (the old code refused
//      here: "Holding position — release Hold in the squad's
//      quick-pick") and the squad must actually displace; on arrival
//      the stance is STILL released.
// Frames: 01 holding (arrival default) · 02 bombard set, hold released ·
// 03 after the second reposition. Exit 0 only if every assertion holds
// and the page threw no exceptions.
// Run: bun flow-check/stance-fix-drive.mjs   (FLOW_PORT/FLOW_CDP_PORT env)
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-stance-fix/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4573);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || `/tmp/flow-profile-stance-${Date.now()}`;
const USER = process.env.STANCE_USER || "SkinCrew227045";
const PASS = "Pan!Pass2026x";

const exceptions = [];
const failures = [];
let page;
const log = (...a) => console.log(`[stance ${new Date().toISOString().slice(11, 19)}]`, ...a);
const assert = (cond, label, detail = "") => {
  log(`${cond ? "ASSERT PASS" : "ASSERT FAIL"}: ${label}${detail ? " — " + detail : ""}`);
  if (!cond) failures.push(label);
};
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

// ---------- probe helpers (read-only; acts are taps) ----------
const pui = () => evaluate(page, `window.__unboundBattleProbe ? window.__unboundBattleProbe.ui() : null`).catch(() => null);
const pcam = () => evaluate(page, `window.__unboundBattleProbe ? window.__unboundBattleProbe.cam() : null`).catch(() => null);
const punits = () => evaluate(page, `window.__unboundBattleProbe ? window.__unboundBattleProbe.units().map(u => ({ id: u.id, side: u.side, kind: u.kind, squadId: u.squadId, x: u.x, y: u.y, state: u.state, hp01: u.hp01, enterAtS: u.enterAtS })) : []`).catch(() => []);
const porderTail = (n = 12) => evaluate(page, `(() => { const l = window.__unboundBattleProbe ? (window.__unboundBattleProbe.ui()?.orderLog ?? []) : []; return l.slice(-${n}).map(e => ({ squad: e.squadName, dest: e.dest, verdict: e.verdict, reason: e.reason ?? "", kind: e.kind ?? "" })); })()`).catch(() => []);
const pwin = () => evaluate(page, `window.__unboundBattleProbe ? window.__unboundBattleProbe.windows().windows.map(w => ({ kind: w.kind, minimized: w.minimized })) : []`).catch(() => []);
const probeAlive = () => evaluate(page, `!!window.__unboundBattleProbe`).catch(() => false);
const stanceOf = async () => (await pui())?.squadStance?.A3 ?? null;
const canvasRect = () => evaluate(page, `(() => {
  const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]');
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
})()`);
const worldToPage = (cam, rect, wx, wy) => ({
  x: rect.x + (wx - cam.ax) * cam.zoom * rect.w + rect.w / 2,
  y: rect.y + (wy - cam.ay) * cam.zoom * cam.ysq * rect.h + rect.h * cam.fy,
});
const hit = (testid) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${testid}"]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  const clear = top === b || b.contains(top);
  return { x: cx, y: cy, w: r.width, h: r.height, clear, blockedBy: clear ? "" : String((top && (top.className || top.tagName)) || "none").slice(0, 60) };
})()`);
const tapHit = async (testid) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${testid}"]'); if (b) b.scrollIntoView({ block: 'nearest', inline: 'center' }); })()`).catch(() => {});
  await sleep(400);
  const h = await hit(testid);
  if (h && h.clear) { await tap(page, h.x, h.y); return h; }
  return h;
};
const centerOn = async (wx, wy) => {
  for (let pass = 0; pass < 2; pass++) {
    const cam = await pcam(); const rect = await canvasRect();
    if (!cam || !rect) return false;
    const dxPx = -(wx - cam.ax) * cam.zoom * rect.w;
    const dyPx = -(wy - cam.ay) * cam.zoom * cam.ysq * rect.h;
    if (Math.abs(dxPx) < 8 && Math.abs(dyPx) < 8) return true;
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
    const sx = Math.max(rect.x + 30, Math.min(rect.x + rect.w - 30, cx - dxPx / 2));
    const sy = Math.max(rect.y + 30, Math.min(rect.y + rect.h - 30, cy - dyPx / 2));
    const ex = Math.max(rect.x + 30, Math.min(rect.x + rect.w - 30, sx + dxPx));
    const ey = Math.max(rect.y + 30, Math.min(rect.y + rect.h - 30, sy + dyPx));
    await drag(page, sx, sy, ex, ey, 14);
    await sleep(900);
  }
  const cam = await pcam(); const rect = await canvasRect();
  if (!cam || !rect) return false;
  const p = worldToPage(cam, rect, wx, wy);
  const fx = (p.x - rect.x) / rect.w, fy = (p.y - rect.y) / rect.h;
  log(`centerOn: target at frame fraction (${fx.toFixed(2)}, ${fy.toFixed(2)}), anchor (${cam.ax.toFixed(3)}, ${cam.ay.toFixed(3)})`);
  return fx > 0.1 && fx < 0.9 && fy > 0.1 && fy < 0.9;
};

// ---------- boot (house pattern; 443 fail-closed wait) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0w = Date.now();
  while ((await held()) && Date.now() - t0w < 10 * 60 * 1000) { log("port 443 held by another drive — waiting…"); await sleep(15000); }
  if (await held()) { console.error("[stance] port 443 never freed"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  log("building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[stance] dist server never came up"); process.exit(2); }
try { const h = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); log("shell /api/health:", JSON.stringify(h).slice(0, 160)); } catch {}

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});

// ---------- login (wreck crew's probe-proven sequence) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
await sleep(5000);
await dismissLanguage();
for (let attempt = 0; attempt < 2 && !(await inGame()); attempt++) {
  await dismissLanguage();
  for (let i = 0; i < 10; i++) {
    const n = await evaluate(page, `[...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In').length`).catch(() => 0);
    if (n >= 2) break;
    const tabClicked = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Log In'); if (!b) return false; b.click(); return true; })()`).catch(() => false);
    if (tabClicked) await sleep(1200);
    await sleep(800);
  }
  const filled = await evaluate(page, `(() => {
    const set = (inp, v) => { const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, v); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };
    const t = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type);
    const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password');
    if (t) set(t, ${JSON.stringify(USER)});
    if (pw) set(pw, ${JSON.stringify(PASS)});
    return { t: !!t, pw: !!pw };
  })()`).catch(() => ({ t: false, pw: false }));
  await sleep(500);
  const sb = await evaluate(page, `(() => { const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In'); const el = bs[bs.length - 1]; if (!el) return false; el.click(); return true; })()`).catch(() => false);
  log(`LOGIN attempt ${attempt + 1}: filled=${JSON.stringify(filled)} submit=${sb}`);
  if (sb) { for (let w = 0; w < 10 && !(await inGame()); w++) await sleep(1500); }
}
log((await inGame()) ? `LOGIN in game as ${USER}` : "LOGIN FAILED to reach in-game");
if (!(await inGame())) { await screenshot(page, `${SHOTS}/99-login-debug.png`); process.exit(1); }

for (let i = 0; i < 4; i++) {
  const t = await bodyText().catch(() => "");
  if (!/THE DAILY DEBRIEF/i.test(t)) break;
  const later = await findBtn("Later", true).catch(() => null);
  if (later) { await tap(page, later.x, later.y); await sleep(1200); } else break;
}

async function dismissLanguage() {
  for (let i = 0; i < 3; i++) {
    const t = await bodyText().catch(() => "");
    if (!/Choose your language/i.test(t)) return true;
    const c = await findBtn("Continue", true).catch(() => null);
    if (!c) return false;
    await tap(page, c.x, c.y);
    await sleep(1500);
  }
  return !/Choose your language/i.test(await bodyText().catch(() => ""));
}

async function clearIntroCards() {
  for (let i = 0; i < 12; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) return true;
    const acted = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => d.offsetParent && /FIRST VISIT/i.test(d.textContent || '') && (d.textContent || '').length < 900);
      const scope = card || document;
      const btns = [...scope.querySelectorAll('button')].filter(b => b.offsetParent);
      const next = btns.find(b => /Next|Got it|Done|Begin|Close|Skip/i.test(b.textContent));
      const x = btns.find(b => (b.textContent || '').trim() === '×' || (b.textContent || '').trim() === '✕' || /close/i.test(b.getAttribute('aria-label') || ''));
      const b = next || x;
      if (!b) return false;
      b.click();
      return true;
    })()`).catch(() => false);
    if (!acted) break;
    await sleep(1200);
  }
  return !/FIRST VISIT/i.test(await bodyText().catch(() => ""));
}

const tapTestId = async (id) => {
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (el) el.scrollIntoView({ inline: 'center', block: 'center' }); return !!el; })()`).catch(() => {});
  await sleep(350);
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};

// ---------- arena → proving ground ----------
await clearIntroCards();
await dismissLanguage();
await tapTestId("nav-arena");
await sleep(2500);
await clearIntroCards();
await dismissLanguage();
for (let i = 0; i < 4; i++) {
  const t = await bodyText().catch(() => "");
  if (!/THE DAILY DEBRIEF/i.test(t)) break;
  const later = await findBtn("Later", true).catch(() => null);
  if (later) { await tap(page, later.x, later.y); await sleep(1200); } else break;
}
let watched = false;
for (let i = 0; i < 10 && !watched; i++) {
  await clearIntroCards();
  await dismissLanguage();
  watched = await tapTestId("arena-watch-scene");
  if (!watched) { await tapTestId("nav-arena"); await sleep(2000); }
}
if (!watched) { log("no watch-scene button"); process.exit(1); }
let probe = false;
for (let i = 0; i < 40 && !probe; i++) { probe = await probeAlive(); if (!probe) await sleep(1500); }
log(probe ? "scene mounted (probe live)" : "SCENE NEVER MOUNTED");
if (!probe) process.exit(1);
await sleep(2000);

// park the battle windows (drive 3's lesson), then tactical + realtime
const gotIt = await findBtn("Got it", true).catch(() => null);
if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(800); }
{
  const wins = await pwin();
  log(`windows at mount: ${JSON.stringify(wins)}`);
  for (const [kind, tab] of [["battle-squads", "rail-tab-squads"], ["battle-controls", "rail-tab-controls"], ["battle-enemy-forces", "rail-tab-enemy-forces"]]) {
    const w = wins.find((x) => x.kind === kind);
    if (w && !w.minimized) {
      const h = await tapHit(tab);
      await sleep(700);
      const after = (await pwin()).find((x) => x.kind === kind);
      log(`park ${kind}: door=${h ? (h.clear ? "clear" : "blocked") : "missing"} → minimized=${after?.minimized}`);
    }
  }
}
let ui = await pui();
log(`cameraMode at open: ${ui?.cameraMode}, battleSpeed: ${ui?.battleSpeed}`);
if (ui?.cameraMode !== "tactical") {
  const h = await tapHit("cockpit-cam-map");
  await sleep(900);
  ui = await pui();
  log(`after MAP door: cameraMode=${ui?.cameraMode} (door: ${h ? (h.clear ? "clear" : "blocked by " + h.blockedBy) : "missing"})`);
}
for (let i = 0; i < 3; i++) {
  ui = await pui();
  if (!ui || ui.battleSpeed === "realtime") break;
  const h = await tapHit("cockpit-pace");
  if (!h || !h.clear) { log(`pace door not tappable: ${JSON.stringify(h)}`); break; }
  await sleep(700);
}
ui = await pui();
log(`pace now: ${ui?.battleSpeed}`);

// ---------- squad helpers (drive11's proven doors) ----------
const selectSquadChip = async (id) => {
  for (let attempt = 1; attempt <= 4; attempt++) {
    ui = await pui();
    if (ui?.selectedSquadId === id) { log(`chip select ${id}: already selected`); return true; }
    const h = await tapHit(`hud-squad-${id}`);
    await sleep(800);
    ui = await pui();
    log(`chip select ${id} attempt ${attempt}: door=${h ? (h.clear ? "clear" : "blocked by " + h.blockedBy) : "MISSING"} → selected=${ui?.selectedSquadId}`);
    if (ui?.selectedSquadId === id) return true;
  }
  return false;
};
const emptyGroundNear = async (wx, wy, box = null, span = 0.16) => {
  const units = await punits();
  const atk = units.filter((u) => u.side === "attacker" && u.state !== "dead");
  let best = null;
  for (let gx = -span; gx <= span; gx += 0.04) {
    for (let gy = -span; gy <= span; gy += 0.04) {
      const cand = { x: wx + gx, y: wy + gy };
      if (cand.x < 0.06 || cand.x > 1.44 || cand.y < 0.06 || cand.y > 1.44) continue;
      if (box && (cand.x < box[0] || cand.x > box[1] || cand.y < box[2] || cand.y > box[3])) continue;
      let dMin = Infinity;
      for (const u of atk) dMin = Math.min(dMin, Math.hypot(u.x - cand.x, u.y - cand.y));
      if (Math.hypot(cand.x - 0.7315, cand.y - 1.0304) < 0.09) continue;
      const score = dMin - Math.hypot(gx, gy) * 0.5;
      if (!best || score > best.score) best = { ...cand, dMin, score };
    }
  }
  return best;
};
const orderMove = async (wx, wy, label, box = null) => {
  const spot = await emptyGroundNear(wx, wy, box);
  if (!spot) { log(`order ${label}: no candidate ground near (${wx}, ${wy})`); return { accepted: false, spot: null }; }
  await centerOn(spot.x, spot.y);
  const cam = await pcam(); const rect = await canvasRect();
  if (!cam || !rect) { log(`order ${label}: no cam/rect after centering`); return { accepted: false, spot }; }
  const p0 = worldToPage(cam, rect, spot.x, spot.y);
  log(`order ${label}: aiming at (${wx}, ${wy}); emptiest ground (${spot.x.toFixed(2)}, ${spot.y.toFixed(2)}), nearest attacker unit ${spot.dMin.toFixed(3)} away; frame fraction (${((p0.x - rect.x) / rect.w).toFixed(2)}, ${((p0.y - rect.y) / rect.h).toFixed(2)})`);
  ui = await pui();
  if (ui?.moveArmedFor !== ui?.selectedSquadId) {
    const mv = await tapHit("quickpick-move");
    if (mv && mv.clear) { log(`order ${label}: move armed via quick pick`); await sleep(500); }
    else log(`order ${label}: quickpick-move door ${mv ? "blocked by " + mv.blockedBy : "MISSING"} — plain selected-squad tap still issues the order`);
  } else log(`order ${label}: move already armed for ${ui?.moveArmedFor}`);
  const tailBefore = await porderTail();
  const sig = (tail) => JSON.stringify(tail);
  let tailAfter = tailBefore;
  for (let tapN = 1; tapN <= 3; tapN++) {
    const camT = await pcam(); const rectT = await canvasRect();
    const p = worldToPage(camT ?? cam, rectT ?? rect, spot.x, spot.y);
    await tap(page, p.x, p.y);
    await sleep(1100);
    tailAfter = await porderTail();
    const fresh = sig(tailAfter) !== sig(tailBefore) && tailAfter.some((e) => /rear|siege|A3/i.test(e.squad || "") && e.kind === "move");
    log(`order ${label}: tap ${tapN} → receipt=${fresh ? "yes" : "no"}`);
    if (fresh) break;
    ui = await pui();
    if (ui?.selectedSquadId && ui?.moveArmedFor !== ui?.selectedSquadId) {
      const mv = await tapHit("quickpick-move");
      if (mv && mv.clear) await sleep(400);
    }
  }
  log(`order ${label}: orderLog tail after=${JSON.stringify(tailAfter.slice(-4))}`);
  const mine = tailAfter.filter((e) => /rear|siege|A3/i.test(e.squad || "") && e.kind === "move");
  const lastMine = mine[mine.length - 1];
  return { accepted: !!lastMine && lastMine.verdict === "accepted", spot, lastEntry: lastMine ?? null };
};
const quickPickPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="squad-quickpick-${id}"]')`).catch(() => false);
const ensureQuickPick = async (id) => {
  for (let attempt = 1; attempt <= 5; attempt++) {
    if (await quickPickPresent(id)) { log(`quick pick for ${id}: present (attempt ${attempt})`); return true; }
    ui = await pui();
    if (ui?.selectedSquadId !== id) {
      const h = await tapHit(`hud-squad-${id}`);
      log(`quick pick hunt ${attempt}: chip tap (door=${h ? (h.clear ? "clear" : "blocked") : "missing"})`);
    } else {
      const h = await tapHit("rail-tab-squads");
      log(`quick pick hunt ${attempt}: rail-tab-squads tap (door=${h ? (h.clear ? "clear" : "blocked") : "missing"})`);
    }
    await sleep(800);
  }
  log(`quick pick for ${id}: NEVER PRESENT`);
  return false;
};
const a3Thunder = async () => (await punits()).find((u) => u.squadId === "A3" && u.kind === "thunder") || null;
const a3States = async () => (await punits()).filter((u) => u.squadId === "A3").map((u) => `${u.kind}:${u.state}`).join(" ");
/** Wait until A3's thunder has ARRIVED: state "holding" with a stable
 *  position across two polls, after having been seen advancing (when
 *  `needAdvance` — a reposition must actually move first). */
const waitArrival = async (label, needAdvance, timeoutMs = 150000) => {
  const t0 = Date.now();
  let sawAdvance = !needAdvance;
  let lastPos = null; let stable = 0;
  while (Date.now() - t0 < timeoutMs) {
    if (!(await probeAlive())) { log(`SCENE GONE during ${label}`); return null; }
    const th = await a3Thunder();
    if (th) {
      if (th.state === "advancing") { sawAdvance = true; stable = 0; }
      if (sawAdvance && th.state === "holding") {
        if (lastPos && Math.hypot(th.x - lastPos.x, th.y - lastPos.y) < 0.004) stable++;
        else stable = 0;
        if (stable >= 2) { log(`${label}: A3 thunder arrived at (${th.x.toFixed(3)}, ${th.y.toFixed(3)}) after ${Math.round((Date.now() - t0) / 1000)}s`); return th; }
      }
      lastPos = { x: th.x, y: th.y };
    }
    await sleep(2500);
  }
  log(`${label}: NO ARRIVAL within ${timeoutMs / 1000}s (sawAdvance=${sawAdvance}, A3=[${await a3States()}])`);
  return null;
};

// ---------- 1 · CALL-IN: A3 fields and digs in (the arrival default) ----------
if (!(await selectSquadChip("A3"))) { log("could not select A3 by chip"); process.exit(5); }
const REAR_BOX = [0.64, 0.86, 0.96, 1.14];
const ADVANCE_BOX = [0.66, 0.84, 0.74, 1.0];
const callIn = await orderMove(0.75, 1.05, "call-in (rear corridor)", REAR_BOX);
log(`call-in accepted=${callIn.accepted}`);
{
  const w0 = Date.now();
  let fielded = null;
  while (Date.now() - w0 < 90000) {
    const th = await a3Thunder();
    if (th && !["staging", "descending"].includes(th.state)) { fielded = th; break; }
    await sleep(4000);
  }
  if (!fielded) { log(`A3 thunder never fielded. A3=[${await a3States()}]`); await screenshot(page, `${SHOTS}/98-no-field.png`); process.exit(4); }
  log(`A3 thunder fielded: ${fielded.id} at (${fielded.x.toFixed(3)}, ${fielded.y.toFixed(3)}) state=${fielded.state}`);
}
const arrived0 = await waitArrival("call-in arrival", false, 120000);
assert(!!arrived0, "A3 arrived at its call-in ground");
{
  const st = await stanceOf();
  log(`stance after call-in arrival: ${JSON.stringify(st)}`);
  assert(st?.holdPosition === true, "arrival default dug A3 in (uncommanded)", JSON.stringify(st));
}
await selectSquadChip("A3");
await ensureQuickPick("A3");
await screenshot(page, `${SHOTS}/01-quickpick-holding.png`);
log("FRAME 01 taken (quick pick: Holding, the arrival default)");

// ---------- 2 · RELEASE the Hold ----------
{
  let released = false;
  for (let attempt = 1; attempt <= 3 && !released; attempt++) {
    if (!(await ensureQuickPick("A3"))) break;
    const h = await tapHit("quickpick-hold");
    await sleep(800);
    const st = await stanceOf();
    log(`hold release attempt ${attempt}: door=${h ? (h.clear ? "clear" : "blocked by " + h.blockedBy) : "MISSING"} → stance=${JSON.stringify(st)}`);
    released = st?.holdPosition === false;
  }
  assert(released, "Hold released via the quick pick");
  if (!released) { log("Hold never released — the sequence cannot continue"); process.exit(6); }
}

// ---------- 3 · REPOSITION 1: arrival must NOT resurrect the Hold ----------
const posBefore1 = await a3Thunder();
const rep1 = await orderMove(0.75, 0.94, "reposition 1", ADVANCE_BOX);
assert(rep1.accepted, "reposition 1 accepted by the judge", JSON.stringify(rep1.lastEntry));
const arrived1 = await waitArrival("reposition 1 arrival", true);
assert(!!arrived1, "A3 arrived at reposition 1");
if (arrived1 && posBefore1) {
  const moved = Math.hypot(arrived1.x - posBefore1.x, arrived1.y - posBefore1.y);
  log(`reposition 1 displacement: ${moved.toFixed(3)}`);
  assert(moved > 0.03, "A3 actually displaced on reposition 1", `moved=${moved.toFixed(3)}`);
}
{
  const st = await stanceOf();
  log(`stance after reposition 1 arrival: ${JSON.stringify(st)}`);
  assert(st?.holdPosition === false, "STANCE STILL RELEASED after arrival 1 (no resurrection)", JSON.stringify(st));
}

// ---------- 4 · BOMBARD: fire mode applies, stance stays released ----------
{
  await ensureQuickPick("A3");
  const h = await tapHit("quickpick-fire-bombard");
  await sleep(900);
  ui = await pui();
  const st = await stanceOf();
  log(`after Bombard: door=${h ? (h.clear ? "clear" : "blocked by " + h.blockedBy) : "MISSING"} fireMode=${ui?.squadFireMode?.A3} stance=${JSON.stringify(st)}`);
  assert(ui?.squadFireMode?.A3 === "bombard", "Bombard fire mode applied");
  assert(st?.holdPosition === false, "STANCE STILL RELEASED after Bombard", JSON.stringify(st));
  const holdBtn = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="quickpick-hold"]'); return b ? { pressed: b.getAttribute('aria-pressed'), text: b.textContent.trim().slice(0, 40) } : null; })()`).catch(() => null);
  log(`quick pick HOLD row after Bombard: ${JSON.stringify(holdBtn)}`);
  assert(!!holdBtn && holdBtn.pressed === "false" && !/Holding/.test(holdBtn.text), "HOLD row reads released after Bombard", JSON.stringify(holdBtn));
  await screenshot(page, `${SHOTS}/02-quickpick-bombard-released.png`);
  log("FRAME 02 taken (quick pick: Bombard active, Hold released)");
}

// ---------- 5 · REPOSITION 2: the judge must still obey ----------
const posBefore2 = await a3Thunder();
const rep2 = await orderMove(0.75, 0.86, "reposition 2", ADVANCE_BOX);
{
  const tail = await porderTail();
  const holdRefusal = tail.filter((e) => /rear|siege|A3/i.test(e.squad || "") && e.verdict === "rejected" && /Holding position/i.test(e.reason || ""));
  log(`reposition 2: accepted=${rep2.accepted} lastEntry=${JSON.stringify(rep2.lastEntry)} holdRefusalsInTail=${holdRefusal.length}`);
  assert(rep2.accepted, "reposition 2 accepted by the judge (not refused by a resurrected Hold)", JSON.stringify(rep2.lastEntry));
  assert(holdRefusal.length === 0, "no 'Holding position' refusal in the order log tail", JSON.stringify(holdRefusal));
}
const arrived2 = await waitArrival("reposition 2 arrival", true);
assert(!!arrived2, "A3 arrived at reposition 2");
if (arrived2 && posBefore2) {
  const moved = Math.hypot(arrived2.x - posBefore2.x, arrived2.y - posBefore2.y);
  log(`reposition 2 displacement: ${moved.toFixed(3)}`);
  assert(moved > 0.03, "A3 actually displaced on reposition 2", `moved=${moved.toFixed(3)}`);
}
{
  const st = await stanceOf();
  log(`stance after reposition 2 arrival: ${JSON.stringify(st)}`);
  assert(st?.holdPosition === false, "STANCE STILL RELEASED after arrival 2", JSON.stringify(st));
}
await centerOn(arrived2?.x ?? 0.75, arrived2?.y ?? 0.86);
await sleep(600);
await screenshot(page, `${SHOTS}/03-after-second-reposition.png`);
log("FRAME 03 taken (A3 on its new ground, stance released)");

log(`exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
assert(exceptions.length === 0, "zero page exceptions");
log(failures.length === 0 ? "STANCE DRIVE: ALL ASSERTIONS PASS" : `STANCE DRIVE: ${failures.length} ASSERTION(S) FAILED — ${failures.join("; ")}`);
process.exit(failures.length === 0 ? 0 : 1);
