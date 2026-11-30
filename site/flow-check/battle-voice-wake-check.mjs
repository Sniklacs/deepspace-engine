// ============================================================================
// BATTLE VOICE-WAKE CHECK — the owner's Nov 10 2026 battle repro, driven
// end to end at phone size (390×844, touch) on a FRESH wiped profile
// against a locally served build of the current tree:
//
//   The owner played production's guided first battle, typed
//   "Squad 1 — weapons free" ✓ and "charge the line" ✓ (receipts green),
//   his squads busted through — and NOBODY FIRED. Counts froze 40/40.
//
//   The break (found from code, proven here): the guided wake watched the
//   order log for a non-comms accepted entry, but the typed/voice fire
//   orders logged NOTHING (only the quick-pick and move doors logged),
//   and the charge door logged its acceptance as kind "comms" — the one
//   kind the wake excludes. Movement was never gated, so his squads
//   moved and broke through while the fire loop slept.
//
//   Legs:
//   1. HEALTH — /api/health serverBuild equals the tree's git HEAD;
//      the drive refuses to trust any later leg otherwise.
//   2. DOOR — the battle-door walk: prologue → meet → guided battle.
//   3. ASLEEP — before any order: past weapons-free (T>90), both lines'
//      health frozen, nothing engaged (the drill's own law, kept).
//   3b. TELESCOPE — pinch fully out on this same board: command POV
//      rises to the 1,000 ft ceiling and the look levels overhead
//      (Defect 3's mechanism, read through the probe's pov()).
//   4. THE OWNER'S TWO ORDERS AT HIS TEMPO — "squad 1 weapons free"
//      then "squad 1 charge the line", typed back-to-back through the
//      real Comms console. Weapons free lands as an ACCEPTED kind-"order"
//      entry (the kind the guided wake honors) and the battle wakes:
//      BOTH sides take damage, counts move. His charge is ANSWERED by
//      the judge — executed, or refused with the commitment rule stated
//      (first blood commits within ~2s in this geometry; see the tempo
//      trap note at the leg). Charge EXECUTION is then proven on the
//      unblooded RESERVE in the same battle: accepted, called in, and
//      driving on the line while the guns fire around it.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.82 bun flow-check/battle-voice-wake-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-voice-wake/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4731);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-voice-wake";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[voice-wake] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from battle-door-check) ----------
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
const battleProbe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`);
const bpUI = () => battleProbe(`p.ui()`);
const bpCam = () => battleProbe(`p.cam()`);
const bpUnits = () => battleProbe(`p.units().map(u => ({ id: u.id, side: u.side, vector: u.vector, squadId: u.squadId, x: u.x, y: u.y, state: u.state, hp01: u.hp01 }))`);
const hpTotals = (units) => ({
  atk: units.filter((u) => u.side === "attacker").reduce((a, u) => a + u.hp01, 0),
  def: units.filter((u) => u.side === "defender").reduce((a, u) => a + u.hp01, 0),
  atkAlive: units.filter((u) => u.side === "attacker" && u.state !== "dead").length,
  defAlive: units.filter((u) => u.side === "defender" && u.state !== "dead").length,
});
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
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9561}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[voice-wake] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[voice-wake] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.1";
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, BIND_IP); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[voice-wake] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[voice-wake] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
leg("health: serverBuild is the tree HEAD", shellHealth?.serverBuild === HEAD, `serverBuild=${shellHealth?.serverBuild} HEAD=${HEAD}`);
if (shellHealth?.serverBuild !== HEAD) {
  console.error("[voice-wake] refusing to trust any later leg against a stale build");
  try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {}
  process.exit(2);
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
});

// ============================================================================
// PRE-ARRIVAL — other harnesses' leftovers must not kill this drive the
// way they killed earlier battle drives: a consented wave-2+ account
// gets the consent envelope RE-SERVED at /play visits, and the consent
// dialog paints over every covered control it touches. The guided
// battle is a pre-auth surface, so a waved-through profile never sees
// either — but a profile that already went through account creation
// re-serves both. Runs on BOTH domains before the landing walk.
// ============================================================================
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(5000);
await evaluate(page, `history.length`);
await evaluate(page, `(() => { try {
  const raw = localStorage.getItem('unbound:account:devices');
  const j = raw ? JSON.parse(raw) : {};
  for (const [k2, v] of Object.entries(j)) if (v && typeof v === 'object') j[k2] = { ...v, consented: true, enrolled: true };
  localStorage.setItem('unbound:account:devices', JSON.stringify(j));
} catch {} return true; })()`).catch(() => {});
await evaluate(page, `(() => { const k = Object.keys(localStorage).find(x => x.startsWith('unbound:consent')); if (k) localStorage.setItem(k, JSON.stringify({ suppress: true })); return true; })()`).catch(() => {});

// ============================================================================
// APPROACH — the landing walk to the door (battle-door-check's proven road)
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
  await sleep(500);
  if (sheetBtn.y < 0 || sheetBtn.y > 844) continue;
  await T(sheetBtn.x, sheetBtn.y);
  for (let i = 0; i < 16 && !picked; i++) { await sleep(500); picked = await claimLanded(); }
}
leg("approach: world claimed, door road taken (stash verified)", picked);

// ============================================================================
// DOOR — prologue, meet, then the guided battle
// ============================================================================
let battleAt = null;
{
  const t0 = Date.now();
  let prologueDone = false, meetDone = false;
  while (Date.now() - t0 < 90000 && !battleAt) {
    const probe = await battleProbe(`p.sceneId`).catch(() => null);
    if (probe) { battleAt = Date.now(); break; }
    if (!prologueDone) {
      const skip = await byTestId("door-prologue-skip").catch(() => null);
      if (skip) { await T(skip.x, skip.y); prologueDone = true; await sleep(1500); continue; }
    }
    if (prologueDone && !meetDone) {
      const meet = await byTestId("adjutant-meet").catch(() => null);
      if (meet) {
        const next = await byTestId("adjutant-meet-next");
        if (next) { await T(next.x, next.y); await sleep(900); }
        const done = await byTestId("adjutant-meet-done");
        if (done) { await T(done.x, done.y); meetDone = true; await sleep(900); }
        continue;
      }
    }
    await sleep(700);
  }
  leg("door: the guided battle mounts after prologue + meet", !!battleAt);
}
await sleep(800);

// ============================================================================
// ASLEEP — past weapons-free with NO order, both lines frozen
// ============================================================================
let base = null;
{
  const ui0 = await bpUI().catch(() => null);
  const units0 = (await bpUnits().catch(() => null)) ?? [];
  base = hpTotals(units0);
  leg("asleep: the drill starts full-strength on both sides", units0.length > 0 && base.atkAlive > 0 && base.defAlive > 0,
    `attacker ${base.atkAlive} units hp ${base.atk.toFixed(2)} · defender ${base.defAlive} units hp ${base.def.toFixed(2)} · manual=${ui0?.manual}`);
  const t0 = Date.now();
  let tS = ui0?.tS ?? 0;
  while (Date.now() - t0 < 150000 && tS < 95) {
    const ui = await bpUI().catch(() => null);
    tS = ui?.tS ?? tS;
    if (tS >= 95) break;
    await sleep(3000);
  }
  const after = hpTotals((await bpUnits().catch(() => null)) ?? []);
  leg(`asleep: past weapons-free (T+${Math.round(tS)}) with no order, NO shot fired — health frozen`,
    Math.abs(after.atk - base.atk) < 0.0001 && Math.abs(after.def - base.def) < 0.0001,
    `attacker hp ${base.atk.toFixed(2)} -> ${after.atk.toFixed(2)} · defender hp ${base.def.toFixed(2)} -> ${after.def.toFixed(2)}`);
  await shot("01-asleep-past-weapons-free");
}

// ============================================================================
// TELESCOPE — the owner's camera complaint, on this same board: pinch
// the fingers closed (zoom out) and the pull-back must READ AS A
// TELESCOPE — in command POV the ship rises to her 1,000 ft ceiling and
// the look LEVELS (pitch → overhead, horizon out of the frame), never
// the plane-sink under a sky band. Mode-aware: on the tactical rig the
// same travel must reach the widened 0.25×fit framing.
// ============================================================================
const pinch = async (cx, cy, fromGap, toGap) => {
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
};
const bpPov = () => battleProbe(`p.pov()`);
{
  const fold = await byTestId("tutorial-fold-min").catch(() => null);
  if (fold && !fold.covered) { await T(fold.x, fold.y); await sleep(900); }
  const ui0 = await bpUI().catch(() => null);
  const mode = ui0?.cameraMode ?? "command";
  const pov0 = await bpPov().catch(() => null);
  // Two hard closing pinches: gap 260 -> 40 twice over.
  await pinch(195, 380, 260, 40);
  await pinch(195, 380, 260, 40);
  await sleep(3500); // the altitude/pitch eases settle (kp 2.6/s, kl 5/s)
  if (mode === "command") {
    const pov1 = await bpPov().catch(() => null);
    leg("telescope (command POV): full pinch-out RISES to the ceiling band and LEVELS the look",
      !!(pov1 && pov1.h > 1.5 && pov1.pitch > 1.2),
      `seat h=${pov0?.h?.toFixed(2)} pitch=${pov0?.pitch?.toFixed(2)} -> h=${pov1?.h?.toFixed(2)} pitch=${pov1?.pitch?.toFixed(2)} (ceiling h=2.0, level pitch=1.57)`);
  } else {
    const cam1 = await bpCam().catch(() => null);
    leg(`telescope (${mode}): full pinch-out reaches the widened wide framing`,
      !!(cam1 && cam1.zoom < 0.35), `cam zoom -> ${cam1?.zoom?.toFixed(3)} (fit is 0.667; telescope floor is 0.25x fit = 0.167)`);
  }
  await shot("02b-telescope-full-out");
  // Restore the working seat for the order legs: spread back open.
  await pinch(195, 380, 40, 260);
  await pinch(195, 380, 40, 260);
  await sleep(2500);
}

// ============================================================================
// THE CONSOLE — open Comms by its rail tab; type through the real door
// ============================================================================
const openConsole = async () => {
  const existing = await byTestId("voice-input").catch(() => null);
  if (existing && !existing.covered) return true;
  const tab = await byTestId("rail-tab-comms").catch(() => null);
  if (tab) { await T(tab.x, tab.y); await sleep(1200); }
  for (let i = 0; i < 8; i++) {
    const el = await byTestId("voice-input").catch(() => null);
    if (el && !el.covered) return true;
    if (el && el.covered) {
      // The guided lesson card can stand over the panel — fold it to its
      // chip by its own − control (the Window Law move, as battle-door
      // does) and look again.
      const fold = await byTestId("tutorial-fold-min").catch(() => null);
      if (fold && !fold.covered) { await T(fold.x, fold.y); await sleep(900); }
    }
    await sleep(800);
  }
  const el = await byTestId("voice-input").catch(() => null);
  return !!(el && !el.covered);
};
const typeOrder = async (line) => {
  const ok = await setInput(`document.querySelector('[data-testid="voice-input"]')`, line);
  if (!ok) return false;
  await sleep(300);
  const send = await byTestId("voice-send").catch(() => null);
  if (!send) return false;
  await T(send.x, send.y);
  await sleep(1200);
  return true;
};
const orderLog = async () => (await bpUI().catch(() => null))?.orderLog ?? [];
// The log PREPENDS (newest first) and is CAPPED AT 8 ENTRIES
// (MAX_ORDER_LOG): a length-difference read goes blind the moment the
// cap saturates — which the fight's own reports do within seconds
// (proven on this drive's fourth run, where a demonstrably dispatched
// charge read as "no entries"). Entries carry monotonic ids; fresh
// means id-greater, the only read that stays honest at the cap.
const freshEntries = (log1, log0) => {
  const maxId = log0.reduce((a, e) => Math.max(a, e.id ?? -1), -1);
  return log1.filter((e) => (e.id ?? -1) > maxId);
};
const fmtEntries = (es) => JSON.stringify(es.map((e) => `${e.kind ?? "move"}:${e.verdict}:${e.dest ?? ""}`));
leg("console: the Comms console opens on the rail tab", await openConsole());
await shot("02-console-open");

// ============================================================================
// THE OWNER'S TWO ORDERS, AT HIS TEMPO — weapons free, then charge the
// line, typed back-to-back through the real console (his screenshots
// show both receipts from one breath of play, before any fight existed).
// The tempo matters and the drive's second run proved why: leave a
// soaking gap between them and the now-WORKING firefight commits MAIN
// first — the standing rule then honestly refuses a fresh charge
// ("casualties mean commitment"). Back-to-back is his sequence; the
// fight that follows is the proof.
// ============================================================================
{
  const before = (await bpUnits().catch(() => null)) ?? [];
  const main0 = before.filter((u) => u.side === "attacker" && u.vector === "MAIN");
  const c0 = main0.length
    ? { x: main0.reduce((a, u) => a + u.x, 0) / main0.length, y: main0.reduce((a, u) => a + u.y, 0) / main0.length }
    : null;
  const hp0 = hpTotals(before);
  const uiStr0 = (await bpUI().catch(() => null))?.forceStrength ?? null;
  const log0 = await orderLog();
  const typedWf = await typeOrder("squad 1 weapons free");
  const logMid = await orderLog();
  const freshWf = freshEntries(logMid, log0);
  const wakeEntry = freshWf.find((e) => e.verdict === "accepted" && e.kind === "order" && /WEAPONS FREE/.test(e.dest ?? ""));
  leg("weapons free (typed): the order lands as an accepted kind-order entry — the kind the guided wake honors",
    typedWf && !!wakeEntry, `new entries: ${fmtEntries(freshWf)}`);
  await shot("03-weapons-free-typed");
  const typedCh = await typeOrder("squad 1 charge the line");
  const log1 = await orderLog();
  const freshCh = freshEntries(log1, logMid);
  const chargeEntry = freshCh.find((e) => e.verdict === "accepted" && e.kind === "order" && /CHARGE/.test(e.dest ?? ""));
  const chargeRejected = freshCh.find((e) => e.verdict === "rejected" && /CHARGE/.test(e.dest ?? ""));
  // THE TEMPO TRAP (this drive's runs 2+3 found it; field-logged for the
  // owner's grade): in the drill's point-blank geometry, weapons-free
  // draws first blood within ~2s, and first blood COMMITS the squad
  // (owner ruling 2026-10-14) — a fresh charge then refuses BY RULE
  // with the reason stated. So the owner's second order passes this leg
  // on either TRUE answer — executed, or refused with its rule in the
  // log — and fails only on silence. Execution itself is proven on the
  // unblooded RESERVE below, in the same battle.
  leg("charge (typed, the owner's second order): the judge ANSWERS — executed, or refused with the commitment rule stated",
    typedCh && !!(chargeEntry || (chargeRejected && /committed/i.test(chargeRejected.reason ?? ""))),
    `new entries: ${fmtEntries(freshCh)}${chargeRejected ? ` · refusal reason: ${chargeRejected.reason ?? ""}` : ""}`);
  await shot("04-charge-typed");
  // CHARGE EXECUTION — the RESERVE (Squad 5, squadId A4) is staged and
  // unblooded: its typed charge must be ACCEPTED and the squad must be
  // called in and drive on the line, exactly as the owner's squads
  // busted through in his report — now with the guns awake around them.
  const res0 = before.filter((u) => u.squadId === "A4");
  const rc0 = res0.length
    ? { x: res0.reduce((a, u) => a + u.x, 0) / res0.length, y: res0.reduce((a, u) => a + u.y, 0) / res0.length }
    : null;
  const log2 = await orderLog();
  const typedRes = await typeOrder("squad 5 charge the line");
  const log3 = await orderLog();
  const freshRes = freshEntries(log3, log2);
  const resEntry = freshRes.find((e) => e.verdict === "accepted" && e.kind === "order" && /CHARGE/.test(e.dest ?? ""));
  // The 8-slot log churns hard in a live fight: the accepted entry can
  // be evicted by its own outcome cascade before the snapshot lands
  // (run 5: the read showed CHARGE HELD + three BREAKTHROUGHs and no
  // room left for the acceptance). Those outcome reports are only ever
  // written by an EXECUTED charge resolution — they are the stronger
  // proof, so the leg takes either.
  const resOutcome = freshRes.find((e) => /BREAKTHROUGH|CHARGE HELD/.test(e.dest ?? ""));
  leg("charge (typed, unblooded RESERVE): ACCEPTED as a kind-order entry — the charge door executes",
    typedRes && !!(resEntry || resOutcome), `new entries: ${fmtEntries(freshRes)}`);
  // THE FIGHT — everything the owner's board refused to do: the charged
  // squad drives, BOTH sides take damage, the counts come off 40/40.
  let drove = false, bothHurt = false, countsMoved = false, detail = "";
  const t0 = Date.now();
  while (Date.now() - t0 < 150000 && !(drove && bothHurt && countsMoved)) {
    await sleep(3000);
    const now = (await bpUnits().catch(() => null)) ?? [];
    const res1 = now.filter((u) => u.squadId === "A4");
    if (rc0 && res1.length) {
      const c1 = { x: res1.reduce((a, u) => a + u.x, 0) / res1.length, y: res1.reduce((a, u) => a + u.y, 0) / res1.length };
      if (Math.hypot(c1.x - rc0.x, c1.y - rc0.y) > 0.05 || res1.some((u) => u.state !== "staging")) drove = true;
    }
    const hp = hpTotals(now);
    if (hp.atk < hp0.atk - 0.01 && hp.def < hp0.def - 0.01) bothHurt = true;
    const ui = await bpUI().catch(() => null);
    const fs = ui?.forceStrength;
    const atkMoved = !!(fs && uiStr0 && fs.attacker.alive < uiStr0.attacker.alive);
    const defMoved = !!(fs?.defender && uiStr0?.defender && fs.defender.alive < uiStr0.defender.alive);
    if (atkMoved || defMoved) countsMoved = true;
    detail = `RESERVE drove=${drove} · both sides hurt=${bothHurt} (attacker hp ${hp0.atk.toFixed(2)} -> ${hp.atk.toFixed(2)} · defender hp ${hp0.def.toFixed(2)} -> ${hp.def.toFixed(2)}) · US ${uiStr0?.attacker.alive}/${uiStr0?.attacker.total} -> ${fs?.attacker.alive}/${fs?.attacker.total} · THEM ${uiStr0?.defender?.alive}/${uiStr0?.defender?.total} -> ${fs?.defender?.alive}/${fs?.defender?.total}`;
  }
  leg("the charge drives: the RESERVE is called in and moves on the line under the typed order", drove, detail);
  leg("BOTH sides take damage — the guns answer on both lines", bothHurt, detail);
  leg("the owner's frozen board is gone: the strength counts MOVE on at least one side", countsMoved, detail);
  await shot("05-the-fight");
}

console.log(`[voice-wake] exceptions seen: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
console.log(`[voice-wake] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
