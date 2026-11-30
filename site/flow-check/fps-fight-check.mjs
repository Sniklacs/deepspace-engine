// TARGETED CHECK — THE FIRST FIGHT (owner Oct 24 2026: "we'll add a
// weapon and we'll go to town fighting" — BUILD ORDER step 2 of
// design/fps-endgame.md).
//
// Driven at phone size (390×844, real touch events) on a fresh profile
// against a locally served build of THIS tree, then a desktop leg:
//
//   · the ground carries a "First fight" door (≥44px); tapping it
//     starts the fight — the probe (canvas.__ground.fight()) reports
//     the deterministic state: five Chorus, spawned outside the 45m
//     weapons band.
//   · the patrol ADVANCES on the hero (probe distances shrink).
//   · FPS stays honest with the squad live (probe fps).
//   · AIM + FIRE: measured look-drags put the nearest Chorus under the
//     crosshair; holding the FIRE pad shoots — the probe's judge
//     counters (heroShots / heroHits, a member's hp01) prove the
//     damage runs the judge's numbers, not a parallel toy.
//   · a Chorus DIES under fire (member state "dead").
//   · the hero TAKES FIRE (hp01 drops) and, left standing exposed,
//     FALLS — the ground ejects him: the overlay closes and the wide
//     view carries the down-report banner with the drop-back-in door.
//   · re-entry works end to end: banner → ground → a fresh fight.
//   · third person: the armed hero figure on the ground.
//   · DESKTOP: Space fires; a mouse hold fires while it aims; exit.
//
// Run: cd site && bun flow-check/fps-fight-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, click, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4613);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-fpsfight";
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
    try { await screenshot(page, `${SHOTS}/fpsfight-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notVerified = (note) => ({ status: "NOT VERIFIED", note });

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
// The ground probe: the ground canvas carries __ground (pose/fps/camMode/scene/fight).
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const fight = () => probe(`g.fight()`);
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
// Turn the hero onto the nearest living Chorus with measured drags
// (the ground calibration: Δyaw ≈ drag dx × 0.0043). Touch drags look
// without firing — only the pad / mouse / Space shoot.
async function aimAtNearest() {
  for (let i = 0; i < 4; i++) {
    const f = await fight();
    if (!f) return false;
    const alive = f.members.filter((m) => m.state !== "dead" && m.state !== "dying");
    if (!alive.length) return false;
    const target = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
    const p = await pose();
    const dyaw = wrapA(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw);
    if (Math.abs(dyaw) < 0.03) return true;
    const dxPx = Math.max(-320, Math.min(320, Math.round(dyaw / 0.0043)));
    await drag(page, 295, 420, 295 + dxPx, 420, 12);
    await sleep(220);
  }
  return true;
}
const holdFire = async (ms) => {
  const pad = await byTestId("ground-fire");
  if (!pad) return false;
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pad.x, y: pad.y, id: 7 }] });
  await sleep(ms);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return true;
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[fps-fight] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[fps-fight] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[fps-fight] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[fps-fight] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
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
const ACCOUNT = "FightCrew" + String(Date.now()).slice(-6);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "FightCrew Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the first fight, by thumb ----------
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
await step("1.1", "enter the ground; the First fight door stands in the scene", async () => {
  if (!(await gotoGround())) return fail("ground view never opened from the beachhead");
  const door = await byTestId("ground-fight-start");
  if (!door) return fail("no First fight door on the ground");
  if (door.h < 44) return fail(`fight door under the 44px floor: ${door.h}px`);
  const noFight = await fight();
  if (noFight) return fail("a fight exists before the door is tapped");
  return pass(`door "${door.text}" at ${Math.round(door.w)}×${Math.round(door.h)}px`);
});
await step("1.2", "the door starts the fight: five Chorus, spawned outside the band", async () => {
  if (!(await tapTestId("ground-fight-start"))) return fail("fight door tap did not land");
  await sleep(900);
  const f = await fight();
  if (!f) return fail("probe reports no fight after the door tap");
  if (f.phase !== "fighting") return fail(`phase reads ${f.phase}, not fighting`);
  if (f.members.length !== 5) return fail(`squad size ${f.members.length}, not 5`);
  const kinds = f.members.map((m) => m.kind).sort().join("/");
  const minDist = Math.min(...f.members.map((m) => m.dist));
  if (minDist < 45) return fail(`nearest Chorus spawned inside the weapons band: ${minDist.toFixed(0)}m`);
  const hud = await byTestId("ground-fight-hud");
  if (!hud) return fail("fight HUD (hero bar + foes count) not on screen");
  const pad = await byTestId("ground-fire");
  if (!pad || pad.w < 44 || pad.h < 44) return fail(`fire pad missing or under the floor: ${pad ? Math.round(pad.w) + "×" + Math.round(pad.h) : "absent"}`);
  return pass(`squad ${kinds}; nearest ${minDist.toFixed(0)}m out; HUD up; fire pad ${Math.round(pad.w)}×${Math.round(pad.h)}px`);
});
await step("1.3", "the patrol advances on the hero", async () => {
  const near0 = Math.min(...(await fight()).members.map((m) => m.dist));
  await sleep(6000);
  const f1 = await fight();
  const near1 = Math.min(...f1.members.map((m) => m.dist));
  if (near1 > near0 - 4) return fail(`nearest Chorus barely closed: ${near0.toFixed(0)}m → ${near1.toFixed(0)}m in ~6s`);
  return pass(`nearest closed ${near0.toFixed(0)}m → ${near1.toFixed(0)}m and coming`);
});
await step("1.4", "frame rate holds with the squad live", async () => {
  await sleep(1200);
  const fps = await probe(`g.fps()`);
  if (!fps || fps < 15) return fail(`frame rate under the floor with entities live: ${fps} fps`);
  return pass(`${fps} fps at 390×844 with five Chorus on the ground (emulated CPU render)`);
});
let wonSeen = false;
await step("1.5", "aim + hold FIRE: the judge's numbers come back (shots, hits, a hp01 falls)", async () => {
  const t0 = Date.now();
  let f = await fight();
  while (Date.now() - t0 < 90000) {
    if (!f || f.phase !== "fighting") break;
    if (f.heroHits > 0 && f.members.some((m) => m.hp01 < 0.999)) break;
    await aimAtNearest();
    await holdFire(1900);
    await sleep(250);
    f = await fight();
  }
  if (!f) return fail("fight vanished mid-combat");
  if (f.heroShots < 3) return fail(`the fire pad barely shot: ${f.heroShots} shots`);
  if (f.heroHits < 1) return fail("no shot ever landed (heroHits 0) — aim or hit resolution broken");
  const hurt = f.members.filter((m) => m.hp01 < 0.999);
  if (!hurt.length) return fail("hits registered but no member's hp01 moved");
  await aimAtNearest();
  await screenshot(page, `${SHOTS}/fps-fight-combat.png`);
  return pass(`${f.heroShots} shots, ${f.heroHits} judge-scored hits; ${hurt.map((m) => `${m.kind} hp ${(m.hp01 * 100).toFixed(0)}%`).join(", ")}`);
});
await step("1.6", "a Chorus dies under fire", async () => {
  const t0 = Date.now();
  let f = await fight();
  let deadBefore = f ? f.members.filter((m) => m.state === "dead" || m.state === "dying").length : 0;
  while (Date.now() - t0 < 150000) {
    f = await fight();
    if (!f) return fail("fight vanished mid-combat");
    if (f.phase === "won") { wonSeen = true; break; }
    if (f.phase !== "fighting") break; // fallen — the fall leg takes it from here
    const dead = f.members.filter((m) => m.state === "dead" || m.state === "dying").length;
    if (dead > deadBefore) break;
    await aimAtNearest();
    await holdFire(2100);
    await sleep(200);
  }
  f = await fight();
  if (!f) return fail("fight vanished");
  const dead = f.members.filter((m) => m.state === "dead");
  if (!dead.length && !wonSeen) {
    if (f.phase === "fallen") return notVerified(`the hero fell before scoring a kill (hero hp 0, ${f.heroHits} hits landed) — kill racing proved in 1.5's damage; the fall leg follows`);
    return fail(`no Chorus died in the window (hits ${f.heroHits}, best hp ${Math.min(...f.members.map((m) => m.hp01)).toFixed(2)})`);
  }
  return pass(`down: ${dead.map((m) => m.kind).join(", ") || "the squad (won)"}; hero hp ${(f.heroHp01 * 100).toFixed(0)}%${wonSeen ? "; the fight is WON" : ""}`);
});
await step("1.7", "the hero takes fire — and standing exposed, he FALLS", async () => {
  let f = await fight();
  if (!f) return fail("fight vanished");
  if (f.phase === "won") {
    wonSeen = true;
    const panel = await byTestId("ground-won");
    if (!panel) return fail("fight won but no victory panel stands on the ground");
    await screenshot(page, `${SHOTS}/fps-fight-won.png`);
    if (!(await tapTestId("ground-fight-again"))) return fail("no Fight-again door on the victory panel");
    await sleep(900);
    f = await fight();
    if (!f || f.phase !== "fighting" || f.alive !== 5) return fail("Fight again did not deal a fresh squad");
  }
  if (!f || f.phase === "fallen") {
    // He already fell during the kill leg — the fall itself is proven;
    // the eject + report are graded in 1.8.
    return pass(`he fell under their fire during the kill leg (hero hp 0)`);
  }
  // Stand in the open and take it. No return fire. The patrol is
  // already at its standoff rings or closing — five rifles (or what
  // is left of them) finish a standing man.
  const hpStart = f.heroHp01;
  const t0 = Date.now();
  while (Date.now() - t0 < 180000) {
    f = await fight();
    if (!f) return fail("fight vanished while exposed");
    if (f.phase === "fallen") break;
    if (f.phase === "won") { wonSeen = true; return fail("he won while standing still and not firing — the patrol cannot shoot?"); }
    await sleep(1500);
  }
  if (!f || f.phase !== "fallen") return fail(`he never fell standing exposed (hp ${(f?.heroHp01 * 100).toFixed(0)}% after 180s)`);
  await screenshot(page, `${SHOTS}/fps-fight-fallen.png`);
  return pass(`took fire standing (hp ${(hpStart * 100).toFixed(0)}% → 0) and fell where he stood at (${f.fallAt ? `${f.fallAt.x.toFixed(0)}, ${f.fallAt.z.toFixed(0)}` : "?"})`);
});
await step("1.8", "THE EJECT: the wide view receives him — down-report + drop back in", async () => {
  // The fall holds a beat on the ground, then the overlay closes by
  // itself (the eject). Poll for the world outside the ground.
  const t0 = Date.now();
  let banner = null;
  while (Date.now() - t0 < 20000) {
    if (!(await byTestId("ground-view"))) {
      banner = await byTestId("beachhead-down-report");
      if (banner) break;
    }
    await sleep(800);
  }
  if (await byTestId("ground-view")) return fail("the ground never closed — no eject after the fall");
  if (!(await byTestId("beachhead-view"))) return fail("the wide view is not underneath after the eject");
  if (!banner) return fail("no down-report banner on the wide view");
  if (!/down/i.test(banner.text)) return fail(`banner does not report the fall: "${banner.text.slice(0, 80)}"`);
  await screenshot(page, `${SHOTS}/fps-fight-downreport.png`);
  const dropIn = await byTestId("beachhead-drop-back-in");
  if (!dropIn || dropIn.h < 44) return fail(`drop-back-in door missing or under the floor: ${dropIn ? dropIn.h + "px" : "absent"}`);
  if (!(await tapTestId("beachhead-drop-back-in"))) return fail("drop-back-in tap did not land");
  await sleep(1800);
  if (!(await byTestId("ground-view"))) return fail("drop back in did not reopen the ground");
  if (!(await tapTestId("ground-fight-start"))) return fail("no fresh First fight door after re-entry");
  let f = null;
  for (let i = 0; i < 8; i++) {
    await sleep(800);
    f = await fight();
    if (f && f.phase === "fighting" && f.alive === 5) break;
  }
  if (!f || f.phase !== "fighting" || f.alive !== 5) return fail(`re-entered fight is not a fresh full squad: ${JSON.stringify(f)?.slice(0, 160)}`);
  return pass(`banner: "${banner.text.slice(0, 60)}…"; dropped back in to a fresh squad of ${f.alive}`);
});
await step("1.9", "third person: the hero stands armed on the ground, rifle on the figure", async () => {
  if ((await probe(`g.camMode()`)) !== "first") return fail("probe does not read first person");
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no camera toggle in scene");
  await sleep(900);
  if ((await probe(`g.camMode()`)) !== "third") return fail("toggle did not reach third person");
  await aimAtNearest();
  await sleep(600);
  await screenshot(page, `${SHOTS}/fps-fight-third.png`);
  if (!(await tapTestId("ground-cam-toggle"))) return fail("camera toggle gone in third person");
  await sleep(700);
  const exitBtn = await byTestId("ground-exit");
  if (!exitBtn || exitBtn.h < 44) return fail("exit missing or under the floor mid-fight");
  if (!(await tapTestId("ground-exit"))) return fail("exit tap did not land");
  await sleep(1000);
  if (await byTestId("ground-view")) return fail("ground view still open after exit");
  return pass("armed figure screenshotted in third person; exited mid-fight, overlay gone");
});

// ---------- Journey 2 — desktop: Space + mouse fire ----------
await step("2.1", "desktop leg: Space fires, a mouse hold fires while it drags, exit by click", async () => {
  await emulate(page, { width: 1280, height: 800, dpr: 1, mobile: false });
  await sleep(800);
  const door = await byTestId("beachhead-take-ground");
  if (!door) return fail("door missing at desktop size");
  await click(page, door.x, door.y);
  await sleep(2000);
  if (!(await byTestId("ground-view"))) return fail("ground view never opened on desktop");
  const startBtn = await byTestId("ground-fight-start");
  if (!startBtn) return fail("no First fight door on desktop");
  await click(page, startBtn.x, startBtn.y);
  await sleep(900);
  let f = await fight();
  if (!f || f.phase !== "fighting") return fail("fight did not start on desktop");
  // Trigger pulls are the probe's shotsFired (heroShots counts only
  // shots the judge was asked to resolve — an un-aimed pull at an
  // out-of-crosshair patrol still fires the gun).
  const pulls = () => probe(`g.shotsFired()`);
  const pulls0 = await pulls();
  // Space: hold 1.2s.
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", code: "Space", key: " " });
  await sleep(1200);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", code: "Space", key: " " });
  await sleep(300);
  const spaceShots = (await pulls()) - pulls0;
  if (spaceShots < 2) return fail(`Space barely fired: ${spaceShots} trigger pulls`);
  // Mouse hold on the scene: fires while the drag aims.
  const p0 = await pose();
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 800, y: 400, button: "left", clickCount: 1 });
  for (let i = 1; i <= 8; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 800 - i * 10, y: 400, button: "left" });
    await sleep(120);
  }
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 720, y: 400, button: "left", clickCount: 1 });
  await sleep(300);
  const mouseShots = (await pulls()) - pulls0 - spaceShots;
  const p1 = await pose();
  if (mouseShots < 1) return fail(`mouse hold never fired (${mouseShots} trigger pulls)`);
  if (Math.abs(p1.yaw - p0.yaw) < 0.1) return fail("mouse hold fired but the drag did not aim");
  await screenshot(page, `${SHOTS}/fps-fight-desktop.png`);
  const exitBtn = await byTestId("ground-exit");
  await click(page, exitBtn.x, exitBtn.y);
  await sleep(1000);
  if (await byTestId("ground-view")) return fail("ground view still open after desktop exit");
  return pass(`Space ${spaceShots} trigger pulls; mouse hold ${mouseShots} pulls and Δyaw ${Math.abs(p1.yaw - p0.yaw).toFixed(2)}; exited clean`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
const nvs = results.filter((r) => r.status === "NOT VERIFIED");
console.log(`\n[fps-fight] ${results.length - fails.length - nvs.length} PASS · ${fails.length} FAIL · ${nvs.length} NOT VERIFIED · ${exceptions.length} JS exceptions`);
if (exceptions.length) console.log("[fps-fight] exceptions:", exceptions.slice(0, 4).join(" | "));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
