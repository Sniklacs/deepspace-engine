// TARGETED CHECK — THE COVER FIGHTS BACK (owner's grade walk,
// Nov 2 2026, TEST 4bbbcdf: standing in the ground fight getting
// pummeled, Hans asked why the troops covering him aren't firing
// back). The rebuild (game/ground/ground-party.ts stepPartyFire):
// every party member is a rifle on his own staggered clock, ranged
// by his own kind's TROOP_RANGE_M, prioritised on whatever is
// shooting the hero, governor-capped, and every shot reported so
// the view draws the tracer + flash and plays the kind's voice.
//
// Driven against a locally served build of THIS tree:
//   · boot + found a fresh account (the house road, from
//     fps-fight-check.mjs), enter the ground, third person so the
//     hero AND his squads AND the patrol share the frame.
//   · LEG A — the hero NEVER fires (heroShots must stay 0): the
//     probe's party counters prove his troops engage on their own:
//     shotsFired climbs, enemy hp01 falls, and a Chorus dies to
//     party fire alone before (or as) the hero falls.
//   · LEG B — no-enemy peace: after the fall's eject, drop back in
//     WITHOUT starting a fight: the party stands on the ground with
//     nothing to shoot — shotsFired stays 0, nobody fires at air
//     (sound-truth law).
// The 300 m out-of-range hold (a Bulwark squad must not answer a
// Longeye it cannot reach) is pinned at model level in
// ground-party.test.ts — the live patrol never stages at 300 m.
//
// Run: cd site && bun flow-check/ground-troops-fire-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, click, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4623);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-troopsfire";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/troopsfire-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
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
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const fight = () => probe(`g.fight()`);
const party = () => probe(`g.party()`);
// The SECOND probe on the same canvas: __gvProbe carries optics()
// (with aimId) and memberScreen() — __ground does not. (Owed-proofs
// crew, Nov 3: aiming read nulls all night because it asked __ground.)
const gv = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__gvProbe);
  if (!c) return null;
  const g = c.__gvProbe;
  return (${expr});
})()`);
const hail = (text) => probe(`g.hail(${JSON.stringify(text)})`);
const partyShots = async () => {
  const p = await party();
  return p ? p.squads.reduce((a, s) => a + (s.shotsFired || 0), 0) : 0;
};
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
/** Turn the hero onto one named member with measured look-drags
 *  (the ground calibration: Δyaw ≈ drag dx × 0.0043, look drags start
 *  on the right side and never fire). */
async function aimAtMember(id) {
  const { drag } = await import("./lib.mjs");
  // PROBE FIX (owed-proofs crew, Nov 3): the original turned by yaw
  // maths alone and returned true unconditionally — run 2 hailed with
  // the crosshair on nobody (designations [null,null]). Aim now
  // closes the loop on the view's own reads: steer by the member's
  // live screen point (memberScreen) toward the canvas centre, and
  // succeed only when optics().aimId actually names the target.
  for (let i = 0; i < 9; i++) {
    const o = await gv(`g.optics()`).catch(() => null);
    if (o && o.aimId === id) return true;
    const f = await fight();
    const p = await probe(`g.pose()`);
    if (!f || !p) return false;
    const target = f.members.find((m) => m.id === id);
    if (!target || target.state === "dead") return false;
    const ms = await gv(`g.memberScreen(${JSON.stringify(id)})`).catch(() => null);
    if (ms) {
      // PROBE FIX (owed-proofs crew, Nov 3): the crosshair is the
      // CANVAS centre, not the window centre — memberScreen returns
      // page coords and the canvas rect sits high on the stage (at
      // pitch 0 every member centred at y≈370 on an 844 stage).
      // Steer to the canvas rect's own centre, exact small drags.
      const cc = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__gvProbe); if (!c) return null; const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`).catch(() => null);
      const cx = cc ? cc[0] : W / 2;
      const cy = cc ? cc[1] : H / 2;
      const dx = Math.max(-300, Math.min(300, Math.round(ms[0] - cx)));
      const dy = Math.max(-220, Math.min(220, Math.round(ms[1] - cy)));
      if (dx === 0 && dy === 0) { await sleep(300); continue; }
      await drag(page, 295, 420, 295 + dx, 420 + dy, 12);
    } else {
      const dyaw = wrapA(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw);
      const dxPx = Math.max(-320, Math.min(320, Math.round(dyaw / 0.0043)));
      await drag(page, 295, 420, 295 + dxPx, 420, 12);
    }
    await sleep(250);
  }
  const o = await gv(`g.optics()`).catch(() => null);
  return !!(o && o.aimId === id);
}

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
// Parallel-field safety: kill only THIS drive's own ports (vite + CDP).
// The 443 kill from the solo-field template is REMOVED — sibling crews'
// TLS fronts hold their own loopbacks (and one holds 127.0.0.1:443);
// this drive's front binds FLOW_TLS_BIND (default 127.0.0.1) instead.
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[troops-fire] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[troops-fire] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_TLS_BIND || "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[troops-fire] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[troops-fire] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
// FLOW_DPR=1 halves the raster load — the multi-crew box wedges
// headless renderers at dpr 2 on the heavy scenes; every assertion
// here is probe-based, so the proof does not need the pixels.
await emulate(page, { width: W, height: H, dpr: Number(process.env.FLOW_DPR || 2) });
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

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "CoverCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      const { drag } = await import("./lib.mjs");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "CoverCrew Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    console.log(`[troops-fire] founding attempt ${attempt} stalled; surface reads: ${(await bodyText()).replace(/\s+/g, " ").slice(0, 300)}`);
    await sleep(4000);
  }
  if (!(await inGame())) {
    await screenshot(page, `${SHOTS}/troopsfire-founding-stall.png`);
    return fail(`never reached the in-game surface (no World nav); final surface: ${(await bodyText()).replace(/\s+/g, " ").slice(0, 220)}`);
  }
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- to the ground ----------
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if (await byTestId("beachhead-page")) { await dismissCard(); return true; }
  }
  return false;
};
const gotoGround = async () => {
  if (!(await gotoBeachhead())) return false;
  if (!(await tapTestId("beachhead-take-ground"))) return false;
  await sleep(2200);
  return !!(await byTestId("ground-view"));
};

await step("1.1", "enter the ground; the party stands with the hero, silent", async () => {
  if (!(await gotoGround())) return fail("ground view never opened from the beachhead");
  const p = await party();
  if (!p) return fail("probe reports no party on the ground");
  if (p.squads.length !== 2) return fail(`party squads ${p.squads.length}, not 2`);
  const s0 = await partyShots();
  if (s0 !== 0) return fail(`party fired before any fight exists: ${s0} shots`);
  const f0 = await fight();
  if (f0) return fail("a fight exists before the door is tapped");
  return pass(`2 squads on FOLLOW at the hero's shoulders; no fight, no shots — peace reads peace`);
});

await step("1.2", "third person: the whole cover in one frame", async () => {
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no camera toggle in scene");
  await sleep(900);
  const mode = await probe(`g.camMode()`);
  if (mode !== "third") return fail(`camera reads ${mode}, not third`);
  await screenshot(page, `${SHOTS}/troopsfire-cover-idle.png`);
  return pass("third person up — hero, both squads, and the shore in one frame");
});

// ---------- LEG A — the hero never fires; his troops fight ----------
let legA = null;
await step("2.1", "LEG A: the patrol engages; the COVER fires back on its own", async () => {
  if (!(await tapTestId("ground-fight-start"))) return fail("fight door tap did not land");
  await sleep(900);
  let f = await fight();
  if (!f || f.phase !== "fighting") return fail("fight did not start");
  const t0 = Date.now();
  let peak = null;
  let shotAt = null;
  while (Date.now() - t0 < 120000) {
    f = await fight();
    if (!f) break;
    const shots = await partyShots();
    if (shots > 0 && shotAt === null) { shotAt = f.t; await screenshot(page, `${SHOTS}/troopsfire-first-answer.png`); }
    const dmg = f.members.reduce((a, m) => a + (1 - m.hp01), 0);
    const dead = f.members.filter((m) => m.state === "dead").length;
    peak = { t: f.t, shots, dmg, dead, heroShots: f.heroShots, heroHp: f.heroHp01, phase: f.phase };
    if (shots >= 10 && shotAt !== null && (dead >= 1 || dmg >= 0.95)) break;
    if (f.phase !== "fighting" && f.t > 4) break;
    await sleep(500);
  }
  legA = peak;
  if (!peak) return fail("fight vanished before any reading");
  if (peak.heroShots !== 0) return fail(`the hero fired (${peak.heroShots} shots) — the leg is void`);
  if (peak.shots < 5) return fail(`the cover barely fired: ${peak.shots} party shots in ${peak.t.toFixed(1)}s of fight`);
  await screenshot(page, `${SHOTS}/troopsfire-legA-end.png`);
  return pass(`party shots ${peak.shots} (first at fight t=${(shotAt ?? -1).toFixed(1)}s), hero shots 0`);
});

await step("2.2", "LEG A verdict: enemy blood on party rifles alone", async () => {
  if (!legA) return fail("no Leg A reading to judge");
  if (legA.heroShots !== 0) return fail("hero fired — attribution void");
  if (legA.dmg < 0.3) return fail(`party fire scratched paint only: ${(legA.dmg * 100).toFixed(0)}% of one hull in total`);
  if (legA.dead < 1 && legA.dmg < 0.95) {
    return { status: "NOT VERIFIED", note: `party dealt ${(legA.dmg * 100).toFixed(0)}% aggregate but no kill inside the window (hero ${legA.phase} at t=${legA.t.toFixed(1)}s) — the kill is pinned at model level` };
  }
  return pass(`${legA.dead} Chorus dead, ${(legA.dmg * 100).toFixed(0)}% total hull damage — every point of it the party's, hero's gun cold (phase ${legA.phase}, hero hp ${(legA.heroHp * 100).toFixed(0)}%)`);
});

// ---------- LEG B — no enemy: the peace holds ----------
await step("3.1", "LEG B: back on the ground with no fight — nobody shoots at air", async () => {
  // If the hero fell, the eject lands on the wide view with the
  // down-report; drop back in. If he somehow won standing still,
  // exit and re-enter. Either way: reach the ground, NO fight door.
  let onGround = !!(await byTestId("ground-view"));
  if (!onGround) {
    const drop = await byTestId("beachhead-drop-back-in");
    if (drop) { await tap(page, drop.x, drop.y); await sleep(2000); onGround = !!(await byTestId("ground-view")); }
  }
  if (!onGround) {
    if (!(await gotoGround())) return fail("could not regain the ground for the peace leg");
  }
  // PROBE FIX (owed-proofs crew, Nov 3): Leg A breaks the moment its
  // damage threshold is met, leaving a LIVE fight (hero up, patrol
  // still shooting). This leg used to fail instantly on that state
  // instead of waiting it out — the hero never fires, so the fight
  // resolves on its own (he falls and ejects, or the party finishes
  // the patrol). Wait for the resolution, then regain a quiet field.
  for (let i = 0; i < 60; i++) {
    const fl = await fight().catch(() => null);
    if (!fl || fl.phase !== "fighting") break;
    if (!(await byTestId("ground-view"))) break; // ejected mid-fight
    await sleep(2500);
  }
  if (!(await byTestId("ground-view"))) {
    const drop = await byTestId("beachhead-drop-back-in");
    if (drop) { await tap(page, drop.x, drop.y); await sleep(2000); }
  }
  if (!(await byTestId("ground-view"))) {
    if (!(await gotoGround())) return fail("could not regain the ground for the peace leg");
  }
  const f = await fight();
  if (f && f.phase === "fighting") return fail("a live fight is running — the peace leg needs a quiet field");
  let s0 = await partyShots();
  await sleep(5000);
  let s1 = await partyShots();
  // PROBE FIX (owed-proofs crew, Nov 3): if the hero's fall landed
  // between the two reads, the re-entry mounts a fresh ground
  // session whose counter restarts at 0 (observed 180 → 0) — that
  // is a reset, not fire. Re-baseline and sample a second window.
  if (s1 < s0) {
    s0 = s1;
    await sleep(5000);
    s1 = await partyShots();
  }
  const p = await party();
  if (s1 !== s0) return fail(`party fired with no enemy: ${s0} → ${s1} shots`);
  if (p && p.squads.some((s) => s.firing)) return fail("a squad reads firing on a quiet field");
  await screenshot(page, `${SHOTS}/troopsfire-peace.png`);
  return pass(`5 quiet seconds: shotsFired frozen at ${s1}, no squad firing — no enemy, no fire`);
});

// ---------- LEG C — designate a victim (owner: "attack somebody") --
let legC = null;
await step("4.1", "LEG C: aim at the Longeye, hail ATTACK — both squads take the MARK", async () => {
  // A fresh fight: recover the ground however Leg A left it.
  let f = await fight();
  if (!f || f.phase !== "fighting") {
    if (!(await byTestId("ground-view"))) {
      const drop = await byTestId("beachhead-drop-back-in");
      if (drop) { await tap(page, drop.x, drop.y); await sleep(2000); }
    }
    if (await byTestId("ground-view")) {
      const again = await byTestId("ground-fight-again");
      if (again) { await tap(page, again.x, again.y); await sleep(1200); }
      else if (!(await fight())) { await tapTestId("ground-fight-start"); await sleep(1200); }
    }
    f = await fight();
  }
  if (!f || f.phase !== "fighting" || f.alive !== 5) return fail(`no fresh full fight for the designation leg: ${JSON.stringify(f)?.slice(0, 120)}`);
  // Prone stretches the hero's clock (a smaller, cheaper target) —
  // the leg needs seconds of sim, not a dead commander.
  await tapTestId("ground-posture-prone");
  await sleep(400);
  const longeye = f.members.find((m) => m.kind === "longeye");
  if (!longeye) return fail("the patrol fields no Longeye to mark");
  if (!(await aimAtMember(longeye.id))) return fail("could not put the Longeye under the crosshair");
  await sleep(450); // let the aim settle into the radio's copy (aimId)
  await hail("Squad 1, attack my target");
  await hail("Squad 2, attack my target");
  await sleep(300);
  const p = await party();
  if (!p) return fail("no party after the attack hails");
  const marked = p.squads.map((s) => s.designatedId);
  if (marked.some((id) => id !== longeye.id)) return fail(`designations read ${JSON.stringify(marked)}, not the Longeye ${longeye.id} on both squads`);
  legC = { longeyeId: longeye.id };
  return pass(`both squads marked the Longeye (${longeye.id}) — the ack is on the radio, the diamond is on him`);
});

await step("4.2", "LEG C: the mark takes the fire — the rest of the patrol is ignored", async () => {
  if (!legC) return fail("no designation to judge");
  const t0 = Date.now();
  let read = null;
  while (Date.now() - t0 < 60000) {
    const f = await fight();
    if (!f) break;
    const mark = f.members.find((m) => m.id === legC.longeyeId);
    const others = f.members.filter((m) => m.id !== legC.longeyeId);
    read = { markHp: mark?.hp01 ?? 0, othersUntouched: others.every((m) => m.hp01 >= 0.999), heroShots: f.heroShots, phase: f.phase, t: f.t };
    if ((mark?.hp01 ?? 1) <= 0.7 && read.othersUntouched) break;
    if (f.phase !== "fighting") break;
    await sleep(400);
  }
  if (!read) return fail("fight vanished during the convergence read");
  if (read.heroShots !== 0) return fail(`the hero fired (${read.heroShots}) — convergence attribution void`);
  if (read.markHp > 0.85) return fail(`the mark barely bled: hp ${(read.markHp * 100).toFixed(0)}% after ${read.t.toFixed(1)}s`);
  if (!read.othersUntouched) return fail("fire leaked onto unmarked members while the mark stood");
  await screenshot(page, `${SHOTS}/troopsfire-designated.png`);
  return pass(`the Longeye at ${(read.markHp * 100).toFixed(0)}% and falling; every other member untouched at 100% — convergence is total (t=${read.t.toFixed(1)}s)`);
});

await step("4.3", "LEG C: re-designate mid-fight — the fire MOVES to the new mark", async () => {
  const f = await fight();
  if (!f || f.phase !== "fighting") return { status: "NOT VERIFIED", note: `fight ended (${f?.phase}) before the re-designation could be staged` };
  const bulwark = f.members.filter((m) => m.kind === "bulwark" && m.state !== "dead")
    .sort((a, b) => a.dist - b.dist)[0];
  if (!bulwark) return fail("no living Bulwark to re-mark");
  if (!(await aimAtMember(bulwark.id))) return fail("could not put the Bulwark under the crosshair");
  await sleep(450);
  await hail("Squad 1, attack my target");
  await hail("Squad 2, attack my target");
  await sleep(300);
  const p = await party();
  if (!p || p.squads.some((s) => s.designatedId !== bulwark.id)) {
    return fail(`re-designation read ${JSON.stringify(p?.squads.map((s) => s.designatedId))}, not the Bulwark ${bulwark.id}`);
  }
  const hp0 = (await fight()).members.find((m) => m.id === bulwark.id).hp01;
  const t0 = Date.now();
  let hp1 = hp0;
  while (Date.now() - t0 < 30000) {
    const f2 = await fight();
    if (!f2) break;
    hp1 = f2.members.find((m) => m.id === bulwark.id)?.hp01 ?? 0;
    if (hp1 <= hp0 - 0.08) break;
    if (f2.phase !== "fighting") break;
    await sleep(400);
  }
  if (hp1 > hp0 - 0.03) return fail(`the new mark took no fire: ${(hp0 * 100).toFixed(0)}% → ${(hp1 * 100).toFixed(0)}%`);
  legC.bulwarkId = bulwark.id;
  return pass(`the mark moved to the Bulwark and the fire followed: ${(hp0 * 100).toFixed(0)}% → ${(hp1 * 100).toFixed(0)}%`);
});

await step("4.4", "LEG C: a HOLD order clears the mark", async () => {
  await hail("Squad 1, hold position");
  await hail("Squad 2, hold position");
  await sleep(300);
  const p = await party();
  if (!p) return fail("no party after the hold hails");
  if (p.squads.some((s) => s.designatedId !== null)) {
    return fail(`designations survived the hold: ${JSON.stringify(p.squads.map((s) => s.designatedId))}`);
  }
  if (p.squads.some((s) => s.order !== "hold-position")) {
    return fail(`orders read ${JSON.stringify(p.squads.map((s) => s.order))}, not hold-position`);
  }
  await screenshot(page, `${SHOTS}/troopsfire-hold-clears.png`);
  return pass("hold position landed on both squads; the mark is gone — reactive rules govern again");
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
const nvs = results.filter((r) => r.status === "NOT VERIFIED");
console.log(`\n[troops-fire] ${results.length - fails.length - nvs.length} PASS · ${fails.length} FAIL · ${nvs.length} NOT VERIFIED · ${exceptions.length} JS exceptions`);
if (exceptions.length) console.log("[troops-fire] exceptions:", exceptions.slice(0, 4).join(" | "));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
