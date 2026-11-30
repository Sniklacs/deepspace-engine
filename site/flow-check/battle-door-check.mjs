// ============================================================================
// BATTLE-DOOR CHECK — the standing drive leg for the owner's Nov 5 2026
// door rulings. A FRESH stranger (wiped profile) walks the reordered door
// against a local build of the current tree, and every ruling is asserted
// as a player meets it:
//
//   1. EXIT, IMMEDIATELY — at several phone sizes, the battle's ✕ Exit is
//      visible and tappable (elementFromPoint-clean) from the FIRST frame,
//      and stays so even with the squads window open (the header reserve).
//   2. PROLOGUE FIRST — the film stands before any battle exists; the
//      meet follows it; only then does the battle mount.
//   3. TROOPS MANUAL AT START — command mode is MANUAL, line squads HOLD
//      at their muster, staged squads stay staged; across a long soak
//      nothing moves and nothing resolves.
//   4. VASKAR TEACHES — the lesson card carries real teaching (what/why),
//      including the "I won't open it for you" squads step.
//   5. POINT, DON'T OPEN — no window stands over the first frame; the
//      squads rail tab carries the highlight; the PLAYER opens the window.
//   6. NO RUSHING — the soak crosses weapons-free (T+90) and runs to
//      T+150 with the player doing NOTHING: no clock fail, no result
//      sheet, no auto-advance, and — the guided wake — not one shot
//      fired on either side (both lines' health frozen to the decimal).
//      Then the player gives his first order and the battle must WAKE:
//      the judge accepts, the squad moves, the guns answer. Asleep
//      until he acts; alive the moment he does.
//
// Run: cd site && bun flow-check/battle-door-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-battle-door/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4723);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-battle-door";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[battle-door] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {}
}
// A tap dispatch can time out when the renderer is busy (the landing is
// heavy and this box is shared): a wedged dispatch is retried by the leg
// loops, never allowed to kill the drive.
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, trimmed from door-drive) ----------
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 160) };
})()`);
const findBtn = (re) => evaluate(page, `(() => {
  const re = ${re};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  // Scroll first, THEN measure (door-drive's house rule): the world
  // sheet's Claim button settles BELOW the fold of its scrollable panel
  // (measured y≈1018 on an 844 viewport) — an unscrolled rect sends the
  // tap outside the viewport and the claim silently never happens.
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const battleProbe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`);
const bpUI = () => battleProbe(`p.ui()`);
const bpUnits = () => battleProbe(`p.units().map(u => ({ id: u.id, side: u.side, vector: u.vector, x: u.x, y: u.y, state: u.state, hp01: u.hp01 }))`);
const bpCam = () => battleProbe(`p.cam()`);
const battleCanvasRect = () => evaluate(page, `(() => { const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
const worldToPage = (cam, rect, wx, wy) => ({
  x: rect.x + (wx - cam.ax) * cam.zoom * rect.w + rect.w / 2,
  y: rect.y + (wy - cam.ay) * cam.zoom * cam.ysq * rect.h + rect.h * cam.fy,
});
const exitCheck = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="battle-scene-close"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  const uncovered = !!top && (top === el || el.contains(top));
  const inView = r.x >= 0 && r.y >= 0 && r.x + r.width <= innerWidth + 1 && r.y + r.height <= innerHeight + 1;
  return { present: true, x: cx, y: cy, w: r.width, h: r.height, uncovered, inView };
})()`);
const openFrames = () => evaluate(page, `(() => [...document.querySelectorAll('.win-frame')].filter(f => f.offsetParent !== null || f.getClientRects().length).map(f => f.getAttribute('data-kind')))()`).catch(() => []);
const cardText = () => evaluate(page, `(() => { const c = document.querySelector('[data-testid="guided-battle-card"]'); return c ? (c.innerText || '').slice(0, 1400) : ''; })()`).catch(() => "");
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);

// ---------- boot (house pattern: build + serve dist + TLS front) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[battle-door] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[battle-door] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[battle-door] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[battle-door] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
});

// ============================================================================
// APPROACH — the landing walk to the door (door-drive's proven road)
// ============================================================================
await emulate(page, { width: 390, height: 844, dpr: 2 });
await page.send("Page.navigate", { url: `${BASE}/` });
const languageGateUp = () => evaluate(page, `(() => {
  const t = document.body.innerText || '';
  if (!/Choose your language/i.test(t)) return false;
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue');
  if (!b) return false;
  const r = b.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return !!(top && (top === b || b.contains(top)));
})()`).catch(() => false);
for (let i = 0; i < 40; i++) {
  if (await languageGateUp()) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(500); }
    const cont = await findBtn(/^Continue$/i);
    if (cont) { await T(cont.x, cont.y); }
    await sleep(1800);
    break;
  }
  const t = await bodyText().catch(() => "");
  if (/TAP TO ENTER/i.test(t) && t.length > 40) break;
  await sleep(700);
}
let entered = false;
for (let attempt = 1; attempt <= 4 && !entered; attempt++) {
  const enter = await findBtn(/tap to enter/i) || await findBtn(/enter/i);
  if (enter) await T(enter.x, enter.y); else await T(195, 422);
  const waitT0 = Date.now();
  while (Date.now() - waitT0 < 6000 && !entered) {
    const sk = await findBtn(/Skip intro/i).catch(() => null);
    const pts = await planetPoints().catch(() => null);
    if (sk || (pts && pts.length)) entered = true;
    else await sleep(500);
  }
}
leg("approach: landing entered", entered);
let skipped = false;
const introT0 = Date.now();
while (Date.now() - introT0 < 90000) {
  const pts = await planetPoints().catch(() => null);
  if (pts && pts.length) break;
  if (!skipped) {
    const sk = await findBtn(/Skip intro/i).catch(() => null);
    if (sk) { await T(sk.x, sk.y); skipped = true; }
  }
  await sleep(600);
}
const stablePick = async () => {
  let prev = null;
  for (let i = 0; i < 16; i++) {
    const pts = await planetPoints().catch(() => null);
    const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
    if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 3) return cur;
    if (cur) prev = cur;
    await sleep(800);
  }
  return prev;
};
const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
// The claim is only real when the door's own memory exists: the landing
// claim writes the door stash (sessionStorage) and/or the tab navigates
// to /play. A tap the sheet didn't take (it animates; the planets drift)
// is retried — the stash is the ground truth the door itself consumes,
// verified directly against a seeded probe on 2026-11-05.
const claimLanded = () => evaluate(page, `(() => {
  try { if (sessionStorage.getItem('unbound-door-world')) return true; } catch {}
  return location.pathname.includes('/play');
})()`).catch(() => false);
let picked = false;
for (let attempt = 0; attempt < 5 && !picked; attempt++) {
  const pick = await stablePick();
  if (!pick) { await sleep(1200); continue; }
  await T(pick.x, pick.y);
  let present = false;
  for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
  if (!present) continue;
  const sheetBtn = await findBtn(/Claim Colony Here/i);
  if (!sheetBtn) continue;
  await sleep(500); // let the scroll settle before the tap is measured against it
  if (sheetBtn.y < 0 || sheetBtn.y > 844) { console.log(`[battle-door] claim attempt ${attempt + 1}: button still off-viewport (y=${Math.round(sheetBtn.y)}) — retrying`); continue; }
  await T(sheetBtn.x, sheetBtn.y);
  for (let i = 0; i < 16 && !picked; i++) { await sleep(500); picked = await claimLanded(); }
  if (!picked) console.log(`[battle-door] claim attempt ${attempt + 1}: tap taken by the sheet but no stash/navigation followed — retrying`);
}
leg("approach: world claimed, door road taken (stash verified)", picked);

// ============================================================================
// LEG 1 — PROLOGUE FIRST, then the MEET, then — only then — the battle
// ============================================================================
let prologueAt = null, meetAt = null, battleAt = null;
{
  const t0 = Date.now();
  while (Date.now() - t0 < 60000 && !battleAt) {
    const probe = await battleProbe(`p.sceneId`).catch(() => null);
    if (probe) { battleAt = Date.now(); break; }
    if (!prologueAt) {
      const skip = await byTestId("door-prologue-skip").catch(() => null);
      if (skip) {
        prologueAt = Date.now();
        leg("door order: prologue stands before any battle", true, "door-prologue-skip visible while the battle probe is still null");
        await shot("01-prologue-first");
        await T(skip.x, skip.y);
        await sleep(1500);
        continue;
      }
    }
    if (prologueAt && !meetAt) {
      const meet = await byTestId("adjutant-meet").catch(() => null);
      if (meet) {
        meetAt = Date.now();
        leg("door order: the meet follows the prologue, battle still unmounted", true);
        await shot("02-meet");
        const next = await byTestId("adjutant-meet-next");
        if (next) { await T(next.x, next.y); await sleep(900); }
        const done = await byTestId("adjutant-meet-done");
        if (done) { await T(done.x, done.y); await sleep(900); }
        continue;
      }
    }
    await sleep(700);
  }
  if (!prologueAt) leg("door order: prologue stands before any battle", false, "prologue skip never appeared within 60s of the claim");
  if (prologueAt && !meetAt) leg("door order: the meet follows the prologue", false, "adjutant-meet never appeared after the prologue");
  leg("door order: the battle mounts after the story", !!battleAt);
}

// ============================================================================
// LEG 2 — FRAME ONE: exit visible + tappable, no window standing over it
// ============================================================================
await sleep(600); // the first frames settle; nothing may arrive late either
{
  const frames = await openFrames();
  leg("frame one: no window stands over the battle", frames.length === 0, frames.length ? `open frames: ${frames.join(",")}` : "window store quiet, no .win-frame in the DOM");
  const ec = await exitCheck();
  leg("frame one (390x844): EXIT present, in viewport, uncovered", !!(ec.present && ec.inView && ec.uncovered && ec.w >= 44 && ec.h >= 40),
    JSON.stringify(ec));
  await shot("03-battle-frame-one");
}

// ============================================================================
// LEG 3 — VASKAR TEACHES + POINT, DON'T OPEN (card + squads window)
// ============================================================================
{
  let card = "";
  for (let i = 0; i < 20 && !card; i++) {
    card = await cardText();
    if (!card) await sleep(700);
  }
  leg("teaching: lesson card present with the five-squads teaching", /MAIN is your fist/i.test(card), card.replace(/\s+/g, " ").slice(0, 110));
  // Advance the read step: the next step must be the squads-window step,
  // taught as a pointing, not an opening.
  const gotIt = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="guided-battle-card"]');
    if (!card) return null;
    const b = [...card.querySelectorAll('button')].find(x => /got it/i.test(x.textContent || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(1200); }
  let stepText = "";
  for (let i = 0; i < 14 && !/open it for you/i.test(stepText); i++) {
    stepText = await cardText();
    if (!/open it for you/i.test(stepText)) await sleep(700);
  }
  leg("teaching: the squads step points instead of opening", /won't open it for you/i.test(stepText) && /glowing amber/i.test(stepText), stepText.replace(/\s+/g, " ").slice(0, 130));
}
{
  const tab = await byTestId("rail-tab-squads");
  const hl = await evaluate(page, `(() => document.querySelector('[data-testid="rail-tab-squads"]')?.getAttribute('data-highlight'))()`).catch(() => null);
  leg("point, don't open: squads tab carries the highlight", hl === "yes", `data-highlight=${hl}`);
  const framesBefore = await openFrames();
  if (tab) { await T(tab.x, tab.y); }
  await sleep(1400);
  const framesAfter = await openFrames();
  leg("point, don't open: the PLAYER's tap opens the squads window", framesBefore.length === 0 && framesAfter.includes("battle-squads"),
    `tab covered at tap time: ${tab?.covered}; before=${JSON.stringify(framesBefore)} after=${JSON.stringify(framesAfter)}`);
  await shot("04-squads-window-open");
  // The reserve: with the window open, the exit must STILL be uncovered.
  const ec = await exitCheck();
  leg("exit reserve: EXIT stays uncovered with the squads window open", !!(ec.present && ec.uncovered), JSON.stringify(ec));
  const closeBtn = await byTestId("window-close-battle-squads::battle-squads");
  if (closeBtn && !closeBtn.covered) { await T(closeBtn.x, closeBtn.y); await sleep(1000); }
  const framesClosed = await openFrames();
  leg("point, don't open: the window closes by its own chrome", !framesClosed.includes("battle-squads"), JSON.stringify(framesClosed));
}

// ============================================================================
// LEG 4 — MANUAL START + THE LONG SOAK (no rushing, no attrition mask)
// ============================================================================
let soakOk = true;
{
  const ui0 = await bpUI().catch(() => null);
  leg("manual start: command mode is MANUAL at the drill's start", ui0?.manual === true, `manual=${ui0?.manual}, speed=${ui0?.battleSpeed}`);
  const base = (await bpUnits().catch(() => null)) ?? [];
  if (!base.length) leg("manual start: battle probe readable", false, "probe returned no units — the soak legs below are void");
  const line = base.filter((u) => ["MAIN", "FLANK_LEFT", "FLANK_RIGHT"].includes(u.vector));
  const staged = base.filter((u) => ["REAR", "RESERVE"].includes(u.vector));
  leg("manual start: line squads hold at their muster", line.length > 0 && line.every((u) => u.state === "holding"),
    `${line.filter((u) => u.state === "holding").length}/${line.length} holding`);
  leg("manual start: REAR + RESERVE stay staged", staged.length > 0 && staged.every((u) => u.state === "staging"),
    `${staged.filter((u) => u.state === "staging").length}/${staged.length} staging`);
  const defHp0 = base.filter((u) => u.side === "defender").reduce((a, u) => a + u.hp01, 0);
  const atkHp0 = base.filter((u) => u.side === "attacker").reduce((a, u) => a + u.hp01, 0);
  const pos0 = new Map(base.map((u) => [u.id, { x: u.x, y: u.y }]));
  // Soak to T+150 sim-seconds (realtime pace): weapons-free (T+90) comes
  // and goes with the player doing NOTHING.
  const soakT0 = Date.now();
  let tS = 0, moved = 0, stateDrift = [], atkDead = 0, defHp1 = defHp0;
  while (Date.now() - soakT0 < 240000) {
    const ui = await bpUI().catch(() => null);
    tS = ui?.tS ?? tS;
    if (tS >= 150) break;
    await sleep(5000);
  }
  const after = (await bpUnits().catch(() => null)) ?? [];
  for (const u of after) {
    const p0 = pos0.get(u.id);
    if (p0 && Math.hypot(u.x - p0.x, u.y - p0.y) > 0.002) moved += 1;
    const b = base.find((x) => x.id === u.id);
    if (b && u.state !== b.state) stateDrift.push(`${u.id}:${b.state}->${u.state}`);
  }
  atkDead = after.filter((u) => u.side === "attacker" && u.state === "dead").length;
  defHp1 = after.filter((u) => u.side === "defender").reduce((a, u) => a + u.hp01, 0);
  const atkHp1 = after.filter((u) => u.side === "attacker").reduce((a, u) => a + u.hp01, 0);
  const resultUp = await byTestId("battle-result-exit").catch(() => null);
  leg(`soak to T+${Math.round(tS)}: nothing moved without an order`, moved === 0, `${moved} unit(s) displaced`);
  leg("soak: no unit changed state (no auto-advance, no auto-entry, no engagement)", stateDrift.length === 0, stateDrift.slice(0, 4).join(" ") || "states frozen as mustered");
  leg("soak: NO SHOT IS FIRED before the player's first order — both lines' health frozen (the guided wake)", Math.abs(defHp1 - defHp0) < 0.0001 && Math.abs(atkHp1 - atkHp0) < 0.0001 && atkDead === 0,
    `attacker hp ${atkHp0.toFixed(2)} -> ${atkHp1.toFixed(2)}, defender hp ${defHp0.toFixed(3)} -> ${defHp1.toFixed(3)}, attacker dead ${atkDead}`);
  leg("soak: no clock fail, no result sheet, battle still standing", !resultUp && !!(await battleProbe(`p.sceneId`).catch(() => null)));
  const ui1 = await bpUI().catch(() => null);
  leg("soak: still MANUAL at the end of it", ui1?.manual === true);
  await shot("05-after-soak");

  // ---- THE WAKE: the player's first order starts the battle ----
  // Open the squads window (the player's own act, again), select MAIN by
  // its row, then tap ground ahead of it through the probe's camera —
  // the judge's acceptance and the field's answer are the proof. The
  // lesson card stands over the window's list, so first the player folds
  // it to its chip by its own − control (the Window Law move, exactly
  // what the card's chrome is for).
  const foldBtn = await byTestId("tutorial-fold-min").catch(() => null);
  if (foldBtn && !foldBtn.covered) { await T(foldBtn.x, foldBtn.y); await sleep(900); }
  const tab2 = await byTestId("rail-tab-squads");
  if (tab2 && !tab2.covered) { await T(tab2.x, tab2.y); await sleep(1200); }
  const findRow = () => evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('[data-testid^="hud-squad-"]')];
    for (const b of bs) {
      const r = b.getBoundingClientRect();
      if (r.width <= 0) continue;
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (top && (top === b || b.contains(top))) return { x, y, id: b.getAttribute('data-testid') };
    }
    return null;
  })()`).catch(() => null);
  let row = await findRow();
  if (!row) { await sleep(1500); row = await findRow(); }
  let woke = false, wakeHow = "";
  if (row) {
    await T(row.x, row.y);
    await sleep(1400);
    const uiSel = await bpUI().catch(() => null);
    const unitsNow = (await bpUnits().catch(() => null)) ?? [];
    const mine = unitsNow.filter((u) => u.side === "attacker" && u.vector === "MAIN");
    const cam = await bpCam().catch(() => null);
    const rect = await battleCanvasRect().catch(() => null);
    if (uiSel?.selectedSquadId && mine.length && cam && rect) {
      const cx = mine.reduce((a, u) => a + u.x, 0) / mine.length;
      const cy = mine.reduce((a, u) => a + u.y, 0) / mine.length;
      const c = worldToPage(cam, rect, cx, cy);
      let tx = Math.max(rect.x + 60, Math.min(rect.x + rect.w - 60, c.x + (rect.x + rect.w / 2 - c.x) * 0.45));
      let ty = Math.max(rect.y + 60, Math.min(rect.y + rect.h - 60, c.y + (rect.y + rect.h / 2 - c.y) * 0.45));
      const pointFree = async (x, y) => evaluate(page, `(() => { const cv = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); const top = document.elementFromPoint(${Math.round(x)}, ${Math.round(y)}); return !!cv && !!top && (top === cv || cv.contains(top)); })()`).catch(() => false);
      if (!(await pointFree(tx, ty))) {
        const minBtn = await byTestId("window-min-battle-squads::battle-squads").catch(() => null);
        if (minBtn && !minBtn.covered) { await T(minBtn.x, minBtn.y); await sleep(1200); }
      }
      const ordersBefore = (await bpUI().catch(() => null))?.orderLog?.length ?? 0;
      const hpBefore = new Map(((await bpUnits().catch(() => null)) ?? []).map((u) => [u.id, u.hp01]));
      await T(tx, ty);
      const wakeT0 = Date.now();
      while (Date.now() - wakeT0 < 45000 && !woke) {
        await sleep(2500);
        const us = (await bpUnits().catch(() => null)) ?? [];
        const moved = us.some((u) => { const p0 = pos0.get(u.id); return p0 && Math.hypot(u.x - p0.x, u.y - p0.y) > 0.01; });
        const shot = us.some((u) => hpBefore.has(u.id) && Math.abs(u.hp01 - hpBefore.get(u.id)) > 0.0001);
        if (moved || shot) { woke = true; wakeHow = moved ? "the ordered squad is moving" : "first shots fired"; }
      }
      const ordersAfter = (await bpUI().catch(() => null))?.orderLog?.length ?? 0;
      leg("the wake: the judge accepted the player's first order", ordersAfter > ordersBefore, `orderLog ${ordersBefore} -> ${ordersAfter}`);
    } else {
      leg("the wake: MAIN selectable for the first order", false, `selected=${uiSel?.selectedSquadId}, units=${mine.length}, cam=${!!cam}, rect=${!!rect}`);
    }
  } else {
    leg("the wake: a squad row is tappable in the squads window", false, "no hud-squad row found uncovered");
  }
  leg("the wake: the battle answers the player's order (it was asleep until now)", woke, wakeHow);
  await shot("05b-awake");
}

// ============================================================================
// LEG 5 — THE EXIT AT EVERY SIZE, then out the door to the account
// ============================================================================
{
  const SIZES = [[390, 844], [360, 740], [320, 568], [430, 932]];
  for (const [w, h] of SIZES) {
    await emulate(page, { width: w, height: h, dpr: 2 });
    await sleep(900);
    const ec = await exitCheck();
    leg(`exit at ${w}x${h}: present, in viewport, uncovered, tappable size`, !!(ec.present && ec.inView && ec.uncovered && ec.w >= 44 && ec.h >= 40), JSON.stringify(ec));
    if (w === 320) await shot("06-exit-320x568");
  }
  // Out the door: tap the exit for real at the last size; the account
  // door (auth) must follow — the story already ran, nothing re-serves.
  const ec = await exitCheck();
  if (ec.present) { await T(ec.x, ec.y); }
  let authAt = false;
  for (let i = 0; i < 24 && !authAt; i++) {
    await sleep(1000);
    const probe = await battleProbe(`p.sceneId`).catch(() => null);
    const t = await bodyText().catch(() => "");
    if (!probe && /Create an account|Create Account|Sign Up|Log In/i.test(t)) authAt = true;
  }
  leg("exit works: the battle closes and the account door follows", authAt);
  await shot("07-auth-after-exit");
}

console.log(`[battle-door] exceptions seen: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
console.log(`[battle-door] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
