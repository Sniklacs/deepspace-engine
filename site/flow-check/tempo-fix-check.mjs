// ============================================================================
// TEMPO-FIX CHECK — the owner's ruling 2026-11-12, option B (guided-drill
// exemption), driven end to end at phone size (390×844, touch) on a
// FRESH wiped profile against a locally served build of the current tree:
//
//   THE TEMPO TRAP (field-logged Nov 11): in the guided drill's
//   point-blank geometry, "weapons free" draws first blood within ~2s,
//   and first blood COMMITS a squad (owner ruling 2026-10-14) — so the
//   player's natural next order, "charge the line", was REFUSED in his
//   FIRST battle, looking like the game ignored him. Option B: in the
//   guided scene only, the commitment refusal does not gate charging or
//   re-vectoring. Real battles keep the rule exactly.
//
//   This drive is the battle-voice-wake drive's machinery with the trap
//   sequence as its heart (that drive's leg 4 accepted EITHER answer
//   from the judge; this one demands the post-fix answer):
//
//   Legs:
//   1. HEALTH — /api/health serverBuild equals the tree's git HEAD.
//   2. DOOR — prologue → meet → guided battle.
//   3. ASLEEP — past weapons-free with no order, health frozen (kept).
//   4. FIRST BLOOD — type "all squads weapons free" through the real
//      Comms console; the drill wakes and HP MOVES on both sides: the
//      squads are now committed under the standing rule — the exact
//      state that sprang the trap.
//   5. THE CHARGE AFTER FIRST BLOOD — type "all squads charge the
//      line": fresh ACCEPTED kind-"order" CHARGE entries must land and
//      NO fresh entry may be a commitment refusal. Under the old judge
//      every blooded squad's charge refused here.
//   6. THE SQUADS MOVE — a line squad's centroid advances on the line
//      (or breakthrough reports land) after the charge.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.88 bun flow-check/tempo-fix-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-tempo-fix/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4732);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-tempo-fix";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[tempo-fix] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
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
  console.log("[tempo-fix] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[tempo-fix] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[tempo-fix] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[tempo-fix] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
leg("health: serverBuild is the tree HEAD", shellHealth?.serverBuild === HEAD, `serverBuild=${shellHealth?.serverBuild} HEAD=${HEAD}`);
if (shellHealth?.serverBuild !== HEAD) {
  console.error("[tempo-fix] refusing to trust any later leg against a stale build");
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
// THE DOOR ROAD — the current sanctioned road (the tutorial-rebuild and
// voice-commands drives' pattern, green on this base): language gate →
// seed the door claim stash → /play → prologue → meet → guided battle.
//
// (The battle-voice-wake drive's full landing walk — planets, claim
// sheet — diverged on the current tree: its claim read now lands a
// fresh profile in the FOUNDING flow ("Choose Your Legend"), where its
// door loop waits forever for a battle that founding never reaches.
// First run of this drive died exactly there; the screenshot is in
// shots-tempo-fix/01-asleep-past-weapons-free.png. Probe defect, not a
// product defect — field-logged.)
// ============================================================================
await emulate(page, { width: 390, height: 844, dpr: 2 });
await page.send("Page.navigate", { url: `${BASE}/` });
await sleep(4000);
{
  const gateText = await bodyText().catch(() => "");
  if (/Choose your language/i.test(gateText || "")) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/^Continue$/i);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
}
await evaluate(page, `(() => { try { sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); sessionStorage.removeItem('unbound-door-spent'); } catch {} return true; })()`);
await page.send("Page.navigate", { url: `${BASE}/play` });
// Existence-only taps for the door controls (the voice-commands drive's
// tapTestId, verbatim semantics): the prologue/meet controls can sit
// under layers an elementFromPoint "covered" test dislikes, and a
// covered-gated loop starves here — run 2 of this drive died on exactly
// that self-inflicted gate, 120 s without a single tap landing.
const tapDoor = async (testid) => {
  const r = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`).catch(() => null);
  if (!r) return false;
  await T(r.x, r.y);
  return true;
};
let battleAt = null;
{
  const t0 = Date.now();
  while (Date.now() - t0 < 120000 && !battleAt) {
    const probe = await battleProbe(`p.sceneId`).catch(() => null);
    if (probe) { battleAt = Date.now(); break; }
    if (await tapDoor("door-prologue-skip")) { await sleep(1500); continue; }
    if (await tapDoor("adjutant-meet-next")) { await sleep(900); continue; }
    if (await tapDoor("adjutant-meet-done")) { await sleep(1200); continue; }
    if (await tapDoor("adjutant-meet-skip")) { await sleep(1200); continue; }
    await sleep(800);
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
// THE TEMPO SEQUENCE — the ruling's exact shape:
//   1. "all squads weapons free" (typed through the real console);
//   2. WAIT FOR FIRST BLOOD — HP moves on both sides. Under the standing
//      rule the squads are now COMMITTED: the exact state in which the
//      old judge refused the charge (the battle-voice-wake drive's leg 4
//      accepted that refusal as a true answer and proved execution only
//      on the unblooded reserve);
//   3. "all squads charge the line" — under option B the blooded squads'
//      charges must now be ACCEPTED, with NO commitment refusal among
//      the fresh entries, and the squads must MOVE.
// ============================================================================
{
  const before = (await bpUnits().catch(() => null)) ?? [];
  const main0 = before.filter((u) => u.side === "attacker" && u.vector === "MAIN");
  const c0 = main0.length
    ? { x: main0.reduce((a, u) => a + u.x, 0) / main0.length, y: main0.reduce((a, u) => a + u.y, 0) / main0.length }
    : null;
  const hp0 = hpTotals(before);
  const log0 = await orderLog();
  const typedWf = await typeOrder("all squads weapons free");
  const logMid = await orderLog();
  const freshWf = freshEntries(logMid, log0);
  leg("weapons free (typed, ALL SQUADS): the collective order lands — fresh entries answer it",
    typedWf && freshWf.length > 0, `new entries: ${fmtEntries(freshWf)}`);
  await shot("03-weapons-free-typed");
  // FIRST BLOOD — poll until both sides' health has moved. Only then is
  // the trap state real: blooded squads, commitment standing.
  let blooded = false, hpNow = hp0;
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 120000 && !blooded) {
      await sleep(2500);
      hpNow = hpTotals((await bpUnits().catch(() => null)) ?? []);
      if (hpNow.atk < hp0.atk - 0.01 && hpNow.def < hp0.def - 0.01) blooded = true;
    }
  }
  leg("first blood: after weapons free, BOTH sides take damage — the squads stand committed under the standing rule",
    blooded,
    `attacker hp ${hp0.atk.toFixed(2)} -> ${hpNow.atk.toFixed(2)} · defender hp ${hp0.def.toFixed(2)} -> ${hpNow.def.toFixed(2)}`);
  await shot("04-first-blood");
  // THE CHARGE AFTER FIRST BLOOD — the trap's second order. The 8-slot
  // log churns in a live fight and the fan-out writes one entry per
  // squad, so poll briefly: read until a fresh accepted CHARGE entry or
  // a fresh commitment refusal shows (either settles the question), or
  // the window runs out. Outcome reports (BREAKTHROUGH / CHARGE HELD)
  // are written only by an EXECUTED charge — they count as acceptance
  // proof, as in the voice-wake drive.
  const logPre = await orderLog();
  const typedCh = await typeOrder("all squads charge the line");
  let freshCh = [], chargeAccepted = null, chargeOutcome = null, commitRefusals = [];
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 30000 && !chargeAccepted && !chargeOutcome && commitRefusals.length === 0) {
      await sleep(1500);
      const log1 = await orderLog();
      freshCh = freshEntries(log1, logPre);
      chargeAccepted = freshCh.find((e) => e.verdict === "accepted" && /CHARGE/.test(e.dest ?? ""));
      chargeOutcome = freshCh.find((e) => /BREAKTHROUGH|CHARGE HELD/.test(e.dest ?? ""));
      commitRefusals = freshCh.filter((e) => e.verdict === "rejected" && /committed/i.test(e.reason ?? ""));
    }
  }
  leg("charge AFTER first blood (typed, ALL SQUADS): ACCEPTED — the guided exemption carries the blooded squads",
    typedCh && !!(chargeAccepted || chargeOutcome), `new entries: ${fmtEntries(freshCh)}`);
  leg("NO commitment refusal answers the charge — the tempo trap is disarmed in the drill",
    commitRefusals.length === 0,
    commitRefusals.length ? `refusals: ${JSON.stringify(commitRefusals.map((e) => e.reason))}` : `new entries: ${fmtEntries(freshCh)}`);
  await shot("05-charge-after-first-blood");
  // THE SQUADS MOVE — MAIN's centroid must advance on the line (its y
  // falls toward the enemy) after the accepted charge, or breakthrough
  // reports keep landing. Dead units stay in the centroid read via the
  // probe's unit list exactly as the voice-wake drive read it.
  let drove = false, detail = "";
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 120000 && !drove) {
      await sleep(3000);
      const now = (await bpUnits().catch(() => null)) ?? [];
      const main1 = now.filter((u) => u.side === "attacker" && u.vector === "MAIN");
      if (c0 && main1.length) {
        const c1 = { x: main1.reduce((a, u) => a + u.x, 0) / main1.length, y: main1.reduce((a, u) => a + u.y, 0) / main1.length };
        if (c1.y < c0.y - 0.03 || Math.hypot(c1.x - c0.x, c1.y - c0.y) > 0.05) drove = true;
        detail = `MAIN centroid (${c0.x.toFixed(3)}, ${c0.y.toFixed(3)}) -> (${c1.x.toFixed(3)}, ${c1.y.toFixed(3)})`;
      }
    }
  }
  leg("the charged squads MOVE: MAIN's centroid advances on the line after first blood", drove, detail);
  await shot("06-the-charge-drives");
}

console.log(`[tempo-fix] exceptions seen: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
console.log(`[tempo-fix] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
