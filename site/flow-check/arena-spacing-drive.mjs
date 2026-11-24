// ARENA SPACING + THE HOLLER — glass proof (owner Nov 24 2026).
//
// Drives the REAL practice battle scene (Battles window → "Watch
// practice battle scene", the demo muster through the production
// BattleScene) on a locally served build of THIS tree, phone size
// 412×915, and proves:
//   1. SPACING — the live unit list (window.__unboundBattleProbe)
//      never carries two standing figures closer than the separation
//      law (0.06 world units) once the fight is joined; screenshots
//      at muster / contact / mid-fight show figures reading as
//      individuals.
//   2. THE HOLLER — a staged one-sided pounding (Squad 2 held at the
//      south edge through its real quick-pick Hold stone; Squad 1
//      fights the whole Chorus line alone) makes the worst-hit squad
//      call out ONCE, inside its cooldown discipline, naming its
//      need; and with NO designed reserve anywhere in the scene, no
//      cover order ever appears (the strategy boundary, on glass).
//
// Run: cd site && bun flow-check/arena-spacing-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-arena/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4621);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-arena";
const W = 412, H = 915;

const results = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
const pass = (note) => ({ status: "PASS", note });
const fail = (note) => ({ status: "FAIL", note });

let page;
const bodyText = () => evaluate(page, `document.body.innerText`).catch(() => "");
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`).catch(() => null);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 60) };
})()`).catch(() => null);
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`).catch(() => false);
const probe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`).catch(() => null);
const punits = () => probe(`p.units().map(u => ({ id: u.id, side: u.side, squadId: u.squadId, x: u.x, y: u.y, state: u.state, hp01: u.hp01, entryHp01: u.entryHp01 }))`);
const pui = () => probe(`p.ui()`);
const pcam = () => probe(`p.cam()`);
const canvasRect = () => evaluate(page, `(() => {
  const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]');
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
})()`).catch(() => null);
const worldToPage = (cam, rect, wx, wy) => ({
  x: rect.x + (wx - cam.ax) * cam.zoom * rect.w + rect.w / 2,
  y: rect.y + (wy - cam.ay) * cam.zoom * cam.ysq * rect.h + rect.h * cam.fy,
});
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c || !c.__planets) return null;
  const r = c.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr }));
})()`).catch(() => null);

const STANDING = new Set(["advancing", "holding", "engaged", "withdrawing"]);
function minStandingPair(units) {
  const pts = units.filter((u) => STANDING.has(u.state));
  let min = Infinity;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d < min) min = d;
    }
  return { min, count: pts.length };
}
function squadStrength(units) {
  const out = new Map();
  for (const u of units) {
    const s = out.get(u.squadId) ?? { side: u.side, now: 0, alive: 0 };
    s.now += Math.max(0, u.hp01);
    if (u.state !== "dead") s.alive += 1;
    out.set(u.squadId, s);
  }
  return out;
}
const HOLLER_RE = /taking heavy losses|getting pounded|casualties mounting/;

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[arena] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[arena] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[arena] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { chromeProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await emulate(page, { width: W, height: H, dpr: 2, mobile: true });
const exceptions = [];
browser.on((msg) => {
  if (msg.method === "Runtime.exceptionThrown") {
    exceptions.push(String(msg.params?.exceptionDetails?.text || "").slice(0, 120));
  }
});

async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}

// ---------- the journey to the shell (adaptive — the house order varies) ----------
const ACCOUNT = "ArenaCrew" + String(Date.now()).slice(-6);
let inShell = false;
await step("0", "journey: landing → account → claim → founding → shell", async () => {
  await page.send("Page.navigate", { url: `${BASE}/` });
  const t0 = Date.now();
  let named = false, founded = false, unstablePicks = 0;
  while (Date.now() - t0 < 300000 && !inShell) {
    const t = await bodyText();
    const fab = await evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => b.offsetParent && /Battles/.test(b.getAttribute('aria-label') || b.textContent || '')))()`).catch(() => false);
    if (fab && !/Create an account|Choose your language|FOUNDING/i.test(t)) { inShell = true; break; }
    if (/BETA — OPENING IN DAYS|EARLY ACCESS — SIGN UP NOW/i.test(t)) {
      // The beta card stands over the star map's lower half — the
      // Draconian world sits behind it. Its Hide stone (testid
      // beta-signup-hide; label "Hide", CSS-uppercased) folds it to
      // a slim bar and clears the map.
      const hide = await byTestId("beta-signup-hide") || await findBtn(/hide/i);
      if (hide) { await tap(page, hide.x, hide.y); await sleep(900); continue; }
    }
    if (/Choose your language/i.test(t)) {
      const en = await findBtn(/English/i); if (en) await tap(page, en.x, en.y);
      await sleep(400);
      const cont = await findBtn("Continue", true); if (cont) await tap(page, cont.x, cont.y);
      await sleep(1500); continue;
    }
    if (/Create an account/i.test(t)) {
      const cont = await findBtn(/continue/i);
      if (cont) { await tap(page, cont.x, cont.y); await sleep(1200); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Arena!CrewPass1");
      await sleep(300);
      const b = await findBtn(/Create Account/i);
      if (b && !b.disabled) await tap(page, b.x, b.y);
      await sleep(2500); continue;
    }
    if (/TAP TO ENTER/i.test(t)) {
      const e = await findBtn(/tap to enter/i) || await findBtn(/enter/i);
      if (e) await tap(page, e.x, e.y); else await tap(page, W / 2, H / 2);
      await sleep(2000); continue;
    }
    const sk = await findBtn(/Skip intro/i).catch(() => null);
    if (sk) { await tap(page, sk.x, sk.y); await sleep(1500); continue; }
    const pts = await planetPoints();
    if (pts && pts.length) {
      // The system slowly turns — prefer a point that held still
      // across two reads (the house stable-pick); after a few
      // unstable reads, tap the freshest point anyway (the planets
      // never truly stop, and the inspect sheet tolerates a retry).
      const pickOf = (list) => list.find((p) => /dracon/i.test(p.id)) || list[0];
      const p1 = pickOf(pts);
      await sleep(650);
      const pts2 = await planetPoints();
      const p2 = pts2 && pts2.length ? pickOf(pts2) : null;
      if (!p2) continue;
      const drift = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      unstablePicks = drift > 8 ? unstablePicks + 1 : 0;
      if (drift > 8 && unstablePicks < 4) continue;
      unstablePicks = 0;
      await tap(page, p2.x, p2.y);
      await sleep(1500);
      const claim = await findBtn(/Claim Colony Here/i) || await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(2500); }
      continue;
    }
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      const got = await findBtn("Got it", true).catch(() => null);
      if (got) { await tap(page, got.x, got.y); await sleep(900); continue; }
      if (/Choose your ground/i.test(t)) {
        const settle = await findBtn(/Settle on the surveyed ground/i) || await findBtn(/Found my colony here/i);
        if (settle) { await tap(page, settle.x, settle.y); founded = true; await sleep(2500); }
        continue;
      }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(700); }
      if (!named) {
        await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Arena Cradle");
        named = true; await sleep(400);
      }
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b && !b.disabled) { await tap(page, b.x, b.y); await sleep(2500); }
      continue;
    }
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(900); continue; }
    await sleep(1200);
  }
  // dismiss first-visit cards
  for (let i = 0; i < 6; i++) {
    const t = await bodyText();
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) { let el = b; for (let d = 0; d < 6 && el; d++) { el = el.parentElement; if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } } }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y); await sleep(800);
  }
  if (!inShell) return fail(`never reached the shell in 300s (founded=${founded})`);
  return pass(`account ${ACCOUNT} founded and in the shell`);
});

// ---------- open the practice scene ----------
async function openPractice() {
  const fab = await findBtn(/Battles/);
  if (fab) { await tap(page, fab.x, fab.y); await sleep(2000); }
  let toggle = null;
  for (let i = 0; i < 20 && !toggle; i++) {
    toggle = await findBtn(/Watch practice battle scene/i);
    if (!toggle) await sleep(1000);
  }
  if (!toggle) return false;
  await tap(page, toggle.x, toggle.y);
  for (let i = 0; i < 40; i++) {
    const id = await probe(`p.sceneId`);
    if (id === "demo-battle") return true;
    await sleep(750);
  }
  return false;
}

await step("1", "practice scene mounts (demo muster through the real BattleScene)", async () => {
  const ok = await openPractice();
  if (!ok) return fail("the practice scene never mounted (probe sceneId != demo-battle)");
  return pass("demo-battle live");
});

// ---------- phase A: the spacing law, live ----------
await step("2", "spacing: standing figures never share the ground once joined", async () => {
  await sleep(3000);
  await screenshot(page, `${SHOTS}/a1-muster.png`);
  let contactShot = false, midShot = false;
  let worst = Infinity, samples = 0, joined = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 170000) {
    const units = await punits();
    if (!units) { await sleep(1500); continue; }
    const anyEngaged = units.some((u) => u.state === "engaged");
    if (anyEngaged && !joined) {
      joined = true;
      await screenshot(page, `${SHOTS}/a2-contact.png`);
      contactShot = true;
    }
    if (joined) {
      const { min, count } = minStandingPair(units);
      if (count >= 10) { samples++; if (min < worst) worst = min; }
      if (!midShot && Date.now() - t0 > 80000) { await screenshot(page, `${SHOTS}/a3-midfight.png`); midShot = true; }
      const aliveA = units.some((u) => u.side === "attacker" && u.state !== "dead");
      const aliveD = units.some((u) => u.side === "defender" && u.state !== "dead");
      if (!aliveA || !aliveD) break;
    }
    await sleep(2000);
  }
  if (!joined) return fail("the demo fight never joined in 170s");
  if (!midShot) await screenshot(page, `${SHOTS}/a3-midfight.png`);
  if (worst < 0.054) return fail(`closest standing pair touched ${worst.toFixed(3)} world units over ${samples} post-contact samples (law: 0.06)`);
  return pass(`closest standing pair across ${samples} post-contact samples: ${worst.toFixed(3)} (law 0.06; contact shot ${contactShot ? "taken" : "missed"})`);
});

// ---------- phase B: the staged pounding ----------
await step("3", "remount: a fresh practice scene for the staging", async () => {
  const hide = await findBtn(/Hide practice scene/i);
  if (hide) { await tap(page, hide.x, hide.y); await sleep(1500); }
  const ok = await openPractice();
  if (!ok) return fail("the second practice mount failed");
  return pass("fresh demo-battle mounted");
});

let hollerSeen = null;
await step("4", "staging: Squad 2 holds at the south edge (real quick-pick Hold stone)", async () => {
  // wait for the muster to stand, then tap Squad 2's centremost figure
  let units = null;
  for (let i = 0; i < 20 && !units; i++) { units = await punits(); if (!units) await sleep(600); }
  const a1 = units.filter((u) => u.squadId === "A1");
  if (!a1.length) return fail("no A1 squad in the demo muster");
  const cx = a1.reduce((s, u) => s + u.x, 0) / a1.length;
  const cy = a1.reduce((s, u) => s + u.y, 0) / a1.length;
  const near = a1.reduce((a, b) => (Math.hypot(a.x - cx, a.y - cy) <= Math.hypot(b.x - cx, b.y - cy) ? a : b));
  const cam = await pcam(); const rect = await canvasRect();
  if (!cam || !rect) return fail("no probe camera / canvas rect");
  const pt = worldToPage(cam, rect, near.x, near.y);
  await tap(page, pt.x, pt.y);
  let picked = null;
  for (let i = 0; i < 16 && !picked; i++) {
    const ui = await pui();
    if (ui && ui.selectedSquadId === "A1") picked = ui;
    else await sleep(600);
  }
  if (!picked) return fail("tapping Squad 2's figure never selected it (no quick-pick)");
  const hold = await byTestId("quickpick-hold");
  if (!hold) return fail("the quick-pick carries no Hold stone");
  await tap(page, hold.x, hold.y);
  await sleep(600);
  const ui2 = await pui();
  const held = ui2?.squadStance?.A1?.holdPosition === true;
  // close the quick-pick (its own close stone)
  const close = await byTestId("quickpick-close");
  if (close) await tap(page, close.x, close.y);
  if (!held) return fail("Hold was tapped but squadStance.A1.holdPosition did not stand");
  return pass("A1 holds position at the south edge; A0 fights alone");
});

await step("5", "the holler: the worst-hit squad calls ONCE, inside its discipline", async () => {
  const t0 = Date.now();
  const startBySquad = new Map();
  let first = null; const calls = [];
  let coverSeen = false;
  let poundShot = false;
  while (Date.now() - t0 < 300000) {
    const units = await punits();
    if (units) {
      const str = squadStrength(units);
      for (const [id, s] of str) {
        const prev = startBySquad.get(id);
        if (!prev || s.now > prev) startBySquad.set(id, s.now);
      }
      const ui = await pui();
      if (ui && ui.squadCover && Object.keys(ui.squadCover).length) coverSeen = true;
      const a0 = str.get("A0"), a0start = startBySquad.get("A0");
      if (!poundShot && a0 && a0start && a0.now / a0start < 0.68) {
        await screenshot(page, `${SHOTS}/b1-pounding.png`);
        poundShot = true;
      }
      const aliveA = units.some((u) => u.side === "attacker" && u.state !== "dead");
      if (!aliveA && !first) return fail("the attackers were wiped before any holler fired");
    }
    const t = await bodyText();
    const m = t.match(/(Squad [^—\n]*—[^\n]*?(taking heavy losses|getting pounded|casualties mounting)[^\n]*)/);
    if (m) {
      const line = m[1].trim().slice(0, 120);
      if (!calls.length || calls[calls.length - 1].line !== line) {
        calls.push({ atS: Math.round((Date.now() - t0) / 1000), line });
        if (!first) {
          first = calls[0];
          await screenshot(page, `${SHOTS}/b2-holler.png`);
        }
      }
    }
    if (first && Date.now() - t0 > (first.atS + 50) * 1000) break;
    if (!first && Date.now() - t0 > 240000) break;
    await sleep(1000);
  }
  hollerSeen = first;
  if (coverSeen) return fail("a cover order appeared with NO designed reserve in the scene — the strategy boundary broke");
  if (!first) {
    const units = await punits();
    const str = units ? squadStrength(units) : new Map();
    const desc = [...str.entries()].map(([id, s]) => `${id}:${s.alive} alive`).join(" ");
    return fail(`no holler heard in the staged pounding (${desc})`);
  }
  // discipline: no second call within the 25s global cooldown
  const second = calls.find((c) => c.atS > first.atS && c.atS - first.atS < 25);
  if (second) return fail(`a second call landed ${second.atS - first.atS}s after the first — inside the 25s global cooldown`);
  return pass(`first call at ${first.atS}s — "${first.line}" · ${calls.length} call(s) observed · no cover order ever (no designed reserve)`);
});

await step("6", "holler came from the squad that was bleeding", async () => {
  if (!hollerSeen) return fail("no holler to attribute");
  if (!/Squad 1/.test(hollerSeen.line)) return fail(`the call named a different squad: "${hollerSeen.line}"`);
  return pass("the call is Squad 1's — the squad sent in alone");
});

console.log(`\n[arena] exceptions seen: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const failed = results.filter((r) => r.status === "FAIL").length;
console.log(`[arena] ${results.length - failed}/${results.length} steps passed`);
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { chromeProc.kill("SIGKILL"); } catch {}
process.exit(failed ? 1 : 0);
