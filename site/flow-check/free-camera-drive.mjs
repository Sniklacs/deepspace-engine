// ============================================================================
// THE DOOR DRIVE — measures the new-player journey gate by gate (owner
// directive Nov 1 2026: "no more research pits — get people in and playing
// right away"). This drive produces the OFFICIAL BEFORE timeline for the
// first-ten-minutes door map: a FRESH account, 390×844, local build of the
// current tree, walking the exact road a stranger walks:
//
//   language gate (gate zero, over the landing) → landing collage → intro
//   (skipped at first offer) → landing StarMap pick → /play signup →
//   in-play server select (the same StarMap a second time) → founding → shell
//   → entry walls (debrief, first-visit walkthrough) → then TWO roads:
//     A) Arena tab → 🎓 Guided first battle (follow the lesson card by hand)
//     B) Beachhead → Take the ground → joystick drive → ⚔ First fight
//
// Definitions (the rerun after the door build repeats these EXACTLY):
//   t0        = the Page.navigate call to the landing root "/".
//   FIRST DRIVE (battle) = the judge accepts a move order the player issued
//             (probe ui().orderLog grows after the player's tap) — confirmed
//             by the squad's units displacing afterwards.
//   FIRST DRIVE (ground) = hero pose displaces ≥1.2m under a held joystick
//             push (the fps-ground-check 1.4 threshold).
//   FIRST FIGHT = first hitpoint change on any combatant in a live fight
//             the player is in (battle: any unit hp01 < 0.999; ground: any
//             Chorus member hp01 < 0.999 or heroHp01 < 0.999 after the
//             First-fight door starts the fight). Fight-start and the
//             player's first trigger pull are recorded as sub-gates.
//   TAPS      = every dispatched tap (lib tap / CDP touch tap). Drags and
//             form fills are counted separately, never folded into taps.
//   TEXT SCREEN = a distinct surface whose visible body text is ≥25 words
//             and whose primary content is reading (form/founding/wall).
//
// Run: cd site && bun flow-check/door-drive.mjs
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, wheel as libWheel, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-free-camera/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4717);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-door";
const W = 390, H = 844;

const exceptions = [];
let page = null;
let T0 = Date.now();
let tapCount = 0, dragCount = 0, fieldCount = 0;
let shotIdx = 0;
const timeline = [];
const marks = {};
function nowS() { return (Date.now() - T0) / 1000; }
function mark(gate, detail = "") {
  const t = Math.round(nowS() * 10) / 10;
  timeline.push({ t, gate, detail, taps: tapCount, drags: dragCount, fields: fieldCount });
  if (!(gate in marks)) marks[gate] = t;
  console.log(`[door] t=+${t.toFixed(1)}s  ${gate}${detail ? " — " + detail : ""}  (taps=${tapCount} drags=${dragCount} fields=${fieldCount})`);
  return t;
}
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
const T = async (x, y) => { tapCount += 1; await libTap(page, x, y); };
const DRAG = async (x1, y1, x2, y2, s = 12) => { dragCount += 1; await libDrag(page, x1, y1, x2, y2, s); };

// ---------- DOM helpers (house style) ----------
const bodyText = () => evaluate(page, `document.body.innerText`);
const words = (t) => (String(t || "").match(/\S+/g) || []).length;
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  // Fixed-position roots (the walkthrough float, the guided card) report
  // offsetParent === null in Blink — rect + a cover check is the honest
  // visibility test (the first official run's probe defect: it polled a
  // testid it could never see while the card ate real taps).
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 160) };
})()`);
const hitScrolled = async (id) => {
  // block:'center', NOT 'nearest': 'nearest' parks the target at the
  // viewport's bottom edge — under the fixed nav + chat dock — where the
  // cover check then (correctly) refuses every tap forever (run 3 of this
  // drive burned 65s there). A player's thumb scrolls the door to the
  // middle; so does this.
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
const tapTestId = async (id) => { const el = await hitScrolled(id); if (!el) return false; await T(el.x, el.y); return true; };
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
const languageGateUp = () => evaluate(page, `(() => {
  const t = document.body.innerText || '';
  if (!/Choose your language/i.test(t)) return false;
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue');
  if (!b) return false;
  const r = b.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return !!(top && (top === b || b.contains(top)));
})()`).catch(() => false);
const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
async function classify() {
  const t = await bodyText().catch(() => "");
  const planets = await planetPoints().catch(() => null);
  const nav = await hasBottomNav();
  let name = "unknown";
  if (/Choose your language/i.test(t)) name = "language-picker";
  else if (/Choose Your Legend|FOUNDING A COLONY/i.test(t)) name = "founding-race-select";
  else if (planets && planets.length && !nav) name = "star-map";
  else if (/Create an account/i.test(t)) name = "signup-form";
  else if (/Log In|Sign in/i.test(t) && !nav) name = "sign-in";
  else if (nav) name = "game-shell";
  return { name, text: t, wordCount: words(t) };
}

// ---------- boot (house pattern: build + serve dist + TLS front) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
// POV-CREW DEVIATION from the door-drive original (2026-11-02): the copied
// boot fuser-killed 443/tcp — on a box where sibling crews run the same
// harness, that murders THEIR live TLS front mid-drive (and theirs ours:
// attempts 1/4/5 died to cross-crew port warfare, incl. the shared CDP
// default 9555). This copy kills only its OWN serve/CDP ports and WAITS
// for 443 to free instead. Run it with unique FLOW_PORT + FLOW_CDP_PORT.
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
{
  // Bind 443 EARLY and hold it: a bare connect-check races sibling crews
  // (attempt 8 connected happily to a sibling's dying front and rendered
  // its "upstream down" page). Spawn the TLS front first; if it dies with
  // EADDRINUSE, wait and respawn until the bind is truly ours.
  let tlsProc = null;
  for (let attempt = 0; attempt < 60 && !tlsProc; attempt++) {
    const candidate = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    candidate.stderr.on("data", (d) => process.stderr.write(d));
    let exited = false;
    candidate.on("exit", () => { exited = true; });
    await sleep(4000);
    if (!exited) { tlsProc = candidate; console.log(`[pov] TLS front bound on 443 (attempt ${attempt + 1})`); }
    else { console.log(`[pov] 443 held by a sibling drive — retrying in 10s (attempt ${attempt + 1})`); await sleep(10000); }
  }
  if (!tlsProc) { console.error("[pov] could not bind 443 after ~12 min of sibling traffic; aborting"); process.exit(3); }
  globalThis.__povTlsProc = tlsProc;
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[door] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[door] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let tlsProc = globalThis.__povTlsProc;
{
  // Identity check — HASH-STRICT (free-camera run 1 lesson, 2026-11-02):
  // the inherited check only asserted the front's health body CONTAINS
  // "serverBuild" — a sibling's front passes it, and run 1 browsed the
  // beachhead crew's build (71a1d4d) end to end behind a false bind
  // (the candidate crashed after the settle check under load). Now:
  // the front must serve OUR EXACT build hash; while a sibling holds
  // 443, a dead candidate is respawned until one of ours wins the bind.
  const tls = await import("node:tls");
  const healthViaFront = () => new Promise((resolve) => {
    const s = tls.connect({ host: "127.0.0.1", port: 443, servername: WORLD_HOST, rejectUnauthorized: false }, () => {
      s.write(`GET /api/health HTTP/1.0\r\nHost: ${WORLD_HOST}\r\n\r\n`);
    });
    let body = "";
    s.on("data", (d) => { body += d.toString(); });
    s.on("end", () => resolve(body));
    s.on("error", () => resolve(""));
    setTimeout(() => { s.destroy(); resolve(body); }, 4000);
  });
  let myBuild = null;
  try { myBuild = (await (await fetch(`${LOCAL_BASE}/api/health`)).json()).serverBuild; } catch {}
  console.log(`[fc] own build hash: ${myBuild}`);
  let tlsExited = false;
  tlsProc.on("exit", () => { tlsExited = true; });
  const respawnFront = async () => {
    const candidate = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    candidate.stderr.on("data", (d) => process.stderr.write(d));
    tlsExited = false;
    candidate.on("exit", () => { tlsExited = true; });
    tlsProc = candidate;
    globalThis.__povTlsProc = candidate;
    await sleep(4000);
  };
  let frontUp = false;
  const deadline = Date.now() + 12 * 60 * 1000;
  while (!frontUp && Date.now() < deadline) {
    const body = await healthViaFront();
    if (myBuild && body.includes(`"serverBuild":"${myBuild}"`)) frontUp = true;
    else if (tlsExited) { console.log("[fc] our front is dead (sibling holds 443) — respawning"); await respawnFront(); }
    else await sleep(3000);
  }
  if (!frontUp) { console.error("[pov] TLS front never served OUR build hash — aborting"); try { tlsProc.kill("SIGKILL"); } catch {} serverProc.kill("SIGKILL"); process.exit(2); }
  console.log("[pov] TLS front identity verified (serves OUR build hash)");
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[door] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// Battle-probe helpers — hoisted above Leg 0 by the door rerun: the
// guided battle can now stand BEFORE the account (the door leg follows
// it there), and both roads share the one follower below.
const battleProbe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`);
const bpUI = () => battleProbe(`p.ui()`);
const bpUnits = () => battleProbe(`p.units().map(u => ({ id: u.id, side: u.side, squadId: u.squadId, x: u.x, y: u.y, state: u.state, hp01: u.hp01 }))`);
const bpCam = () => battleProbe(`p.cam()`);
const bpPov = () => battleProbe('p.pov ? p.pov() : null');
const bpSfxCount = () => battleProbe(`p.sfx().events.length`);
const battleCanvasRect = () => evaluate(page, `(() => { const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
const worldToPage = (cam, rect, wx, wy) => ({
  x: rect.x + (wx - cam.ax) * cam.zoom * rect.w + rect.w / 2,
  y: rect.y + (wy - cam.ay) * cam.zoom * cam.ysq * rect.h + rect.h * cam.fy,
});

// ============================================================================
// LEG 0 — the landing (the stranger's true front door)
// ============================================================================
T0 = Date.now();
mark("t0-navigate-landing", `GET ${BASE}/`);
await page.send("Page.navigate", { url: `${BASE}/` });
// GATE ZERO (found by the first run of this drive, Nov 1): before the
// collage can be touched at all, a first-run device meets the full-screen
// "Choose your language" card standing OVER the collage. English arrives
// pre-selected; the player's cost is reading it + one Continue tap. It is
// handled first here exactly as a player must handle it first.
for (let i = 0; i < 40; i++) {
  if (await languageGateUp()) {
    const t = await bodyText().catch(() => "");
    mark("gate0-language", `full-screen language card over the landing; ${words(t)} words on screen`);
    await shot("gate0-language");
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(500); }
    const cont = await findBtn("Continue", true);
    if (cont) { await T(cont.x, cont.y); mark("gate0-language-continued"); }
    await sleep(1800);
    break;
  }
  const t = await bodyText().catch(() => "");
  if (/TAP TO ENTER/i.test(t) && t.length > 40) break; // no gate on this device
  await sleep(700);
}
let collageAt = null;
for (let i = 0; i < 60 && !collageAt; i++) {
  const t = await bodyText().catch(() => "");
  const gate = await languageGateUp();
  if (!gate && /TAP TO ENTER|Tap to enter/i.test(t)) collageAt = mark("landing-collage-interactive", `${words(t)} words on the collage`);
  else await sleep(700);
}
if (!collageAt) { mark("FAIL-landing", "collage never offered a tappable TAP TO ENTER within ~42s"); await shot("landing-fail"); }
else {
  await shot("landing-collage");
  // Tap TAP TO ENTER and VERIFY the intro actually began (skip control or
  // the black sequence); an eaten tap is re-tapped, as a player's is. Every
  // attempt is counted — the count is part of the measurement.
  let entered = false;
  for (let attempt = 1; attempt <= 4 && !entered; attempt++) {
    const enter = await findBtn(/tap to enter/i) || await findBtn(/enter/i);
    if (enter) await T(enter.x, enter.y); else await T(W / 2, H / 2);
    mark(`tap-enter-attempt-${attempt}`);
    const waitT0 = Date.now();
    while (Date.now() - waitT0 < 6000 && !entered) {
      const sk = await findBtn(/Skip intro/i).catch(() => null);
      const pts = await planetPoints().catch(() => null);
      if (sk || (pts && pts.length)) entered = true;
      else await sleep(500);
    }
  }
  if (!entered) mark("FAIL-enter", "TAP TO ENTER never started the intro in 4 verified attempts");
  else mark("tap-enter-verified", "intro sequence is running");
  // Intro: skip at the first offer (method rule), record when the map is live.
  let skipped = false;
  const introT0 = Date.now();
  while (Date.now() - introT0 < 90000) {
    const pts = await planetPoints().catch(() => null);
    if (pts && pts.length) { mark("landing-starmap-interactive", `${pts.length} planets mapped`); break; }
    if (!skipped) {
      const sk = await findBtn(/Skip intro/i).catch(() => null);
      if (sk) { await T(sk.x, sk.y); skipped = true; mark("intro-skipped", "Skip intro tapped at first offer"); }
    }
    await sleep(600);
  }
  await shot("landing-starmap");
  // Pick the draconians world (same origin → /play). The planets orbit, so
  // a tap can miss its disc, and the DetailPanel slides in over ~a second:
  // poll for the panel's claim button to EXIST (up to 5s per attempt)
  // instead of one fixed sleep — run 3 missed all three taps racing this.
  // Worse: for the first seconds after mount the map plays an ignition
  // zoom — the PAINTED planet is not yet where __planets reports it
  // (runs 4–5: four clean misses on a fresh landing map, instant success
  // on the long-mounted /play map). A player taps what they SEE; the
  // probe therefore waits until the reported point is STABLE (two reads
  // 800ms apart, <3px of drift) before it taps.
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
  let picked = false;
  for (let attempt = 0; attempt < 4 && !picked; attempt++) {
    const pick = await stablePick();
    if (!pick) { await sleep(1200); continue; }
    await T(pick.x, pick.y);
    mark(`landing-planet-tapped`, `planet "${pick.id}" (attempt ${attempt + 1})`);
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (!present) continue;
    const sheetBtn = await findBtn(/Claim Colony Here/i);
    if (sheetBtn) {
      await shot("landing-planet-sheet");
      await T(sheetBtn.x, sheetBtn.y);
      mark("landing-world-entered", `sheet action "${sheetBtn.text}"`);
      picked = true;
    }
  }
  if (!picked) mark("FAIL-landing-pick", "planet sheet never offered a claim action in 4 attempts");
  // Wait for /play to render a known surface. If the StarMap persists, hand
  // over to Leg 1 quickly (its loop works any standing StarMap) instead of
  // burning a minute — probe waits are not player time and must not leak
  // into the official timeline.
  for (let i = 0; i < 14; i++) {
    const s = await classify().catch(() => null);
    if (s && s.name !== "unknown" && s.name !== "star-map") { mark("play-first-surface", `surface=${s.name}, ${s.wordCount} words`); break; }
    // THE DOOR (rerun): the claim may land the visitor in the guided
    // battle itself — that IS the first surface; name it and hand over.
    const bpScene = await battleProbe(`p.sceneId`).catch(() => null);
    if (bpScene) { mark("play-first-surface", `surface=guided-battle-door (${bpScene})`); break; }
    await sleep(1000);
  }
  await shot("play-first-surface");
}

// ============================================================================
// LEG 1 — auth + in-play server select (generic surface loop, as a player
// meets them; every NEW surface is screenshotted and word-counted)
// ============================================================================
const ACCOUNT = "DoorCrew" + String(Date.now()).slice(-6);
const seenSurfaces = new Set();
let founded = false;
let doorBattleDone = false;
{
  const legT0 = Date.now();
  // The door road runs the full battle follow inside this leg (the follow
  // window alone is 7 minutes) — the leg's patience is probe patience,
  // not a measured gate; run 11's leg finished in ~15s of its 240s.
  while (Date.now() - legT0 < 900000 && !founded) {
    // THE DOOR (rerun): the guided battle stands before the account.
    // Follow the lessons here (the same follower as the Arena road),
    // then leave by the scene's own close and let the account surface.
    const bpSceneId = await battleProbe(`p.sceneId`).catch(() => null);
    if (bpSceneId && !doorBattleDone) {
      doorBattleDone = true;
      mark("doorA-battle-before-account", `guided battle (${bpSceneId}) mounted with no account — the door`);
      mark("roadA-guided-mounted", "the door leg: claim → battle, no signup yet");
      await shot("doorA-guided-start");
      await followGuidedBattle(nowS());
      let exited = false;
      for (let i = 0; i < 8 && !exited; i++) {
        const still = await battleProbe(`p.sceneId`).catch(() => null);
        if (!still) { exited = true; break; }
        const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
        if (closeBtn && !closeBtn.covered) { await T(closeBtn.x, closeBtn.y); mark("doorA-scene-closed", "the scene's own close — the account door follows"); }
        await sleep(1200);
      }
      if (!exited) mark("FAIL-doorA-exit", "guided battle would not close to reveal the account");
      await sleep(1500);
      continue;
    }
    const s = await classify().catch(() => null);
    if (!s) { await sleep(1200); continue; }
    if (!seenSurfaces.has(s.name) && s.name !== "unknown") {
      seenSurfaces.add(s.name);
      mark(`surface:${s.name}`, `${s.wordCount} words`);
      await shot(`surface-${s.name}`);
    }
    // FC TRANSPORT PATCH (2026-11-02): the inherited follower predates
    // the assembled door order — it has no surface for the PROLOGUE at
    // battle exit or the Adjutant MEET that follows, so both classify
    // "unknown" and the loop spins to the leg deadline (runs 2+4 died
    // there). The prologue does not advance in the headless page, so
    // skip it; advance the MEET by its own buttons (Next, then the
    // appointment verb when offered).
    if (/The prologue is playing/i.test(s.text)) {
      const sk = await findBtn(/Skip intro/i).catch(() => null);
      if (sk) { await T(sk.x, sk.y); mark("prologue-skipped", "main-loop transport"); await sleep(2500); }
      continue;
    }
    if (/YOUR ADJUTANT/i.test(s.text)) {
      const b = (await findBtn(/Appoint/i).catch(() => null)) || (await findBtn(/Walk with me/i).catch(() => null)) || (await findBtn(/Next/i).catch(() => null)) || (await findBtn(/Begin|Done|Continue|Embark|Start/i).catch(() => null));
      if (b) { await T(b.x, b.y); mark("meet-advance", `"${b.text}"`); await sleep(1800); }
      continue;
    }
    if (s.name === "game-shell") { founded = true; break; }
    if (s.name === "founding-race-select") break; // handled in Leg 2
    if (s.name === "language-picker") {
      const en = await findBtn(/English/i);
      if (en) { await T(en.x, en.y); await sleep(600); }
      const cont = await findBtn(/Continue/i);
      if (cont) { await T(cont.x, cont.y); mark("language-chosen"); await sleep(2500); }
      else mark("FAIL-language", "language picker has no Continue");
      continue;
    }
    if (s.name === "star-map") {
      // A StarMap stands in /play (the Sealed System): the SECOND world
      // pick of the journey when the landing pick already happened.
      mark("inplay-server-select", "StarMap inside /play");
      let done = false;
      for (let attempt = 0; attempt < 4 && !done; attempt++) {
        const pts = await planetPoints().catch(() => null);
        if (!pts || !pts.length) { await sleep(1200); continue; }
        const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
        await T(pick.x, pick.y);
        let claim = null;
        for (let i = 0; i < 10 && !claim; i++) { await sleep(500); claim = await findBtn(/Claim Colony Here/i).catch(() => null); }
        if (!claim) claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i).catch(() => null);
        if (claim) { await T(claim.x, claim.y); mark("inplay-world-claimed", `"${claim.text}"`); done = true; }
      }
      if (!done) mark("FAIL-inplay-pick", "no claim/enter action on the in-play star map sheet");
      await sleep(2500);
      continue;
    }
    if (s.name === "signup-form" || s.name === "sign-in") {
      // The AuthScreen opens in Sign Up mode for a fresh device (mode is
      // useState("signup") in routes/play.tsx AuthScreen). If this surface
      // classified as sign-in mode, flip the tab first. (The scout run
      // looped forever here: a loose regex matched the Log In TAB before
      // the submit. The submit's true name in sign-up mode is
      // "Create Account & Enter" — auth.submitSignup.)
      if (s.name === "sign-in") {
        const tab = await findBtn("Sign Up", true).catch(() => null);
        if (tab) { await T(tab.x, tab.y); mark("auth-flipped-to-signup"); await sleep(900); }
      }
      let stuck = false;
      for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
        fieldCount += 1; await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
        fieldCount += 1; await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "D0or!CrewPass");
        await sleep(900);
        stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
      }
      if (!stuck) { mark("FAIL-signup-inputs", "sign-up inputs never stuck (hydration kept resetting them)"); break; }
      const b = await findBtn(/Create Account/i);
      if (!b) { mark("FAIL-signup-button", "no Create Account / Enter button with the form filled"); break; }
      if (b.disabled) { mark("FAIL-signup-disabled", "submit stayed disabled with both fields filled"); break; }
      await T(b.x, b.y);
      mark("auth-submitted", `"${b.text}" for ${ACCOUNT}`);
      await sleep(5000);
      continue;
    }
    await sleep(1500);
  }
}

// ============================================================================
// LEG 2 — founding (Choose Your Legend): dismiss what stands over it, pick
// the race, type the name (no default exists — the field is a hard gate),
// Found The Cradle.
// ============================================================================
{
  const s = await classify().catch(() => null);
  if (s && s.name === "founding-race-select") {
    mark("founding-screen", `${s.wordCount} words of lore + choice`);
    await shot("founding");
    // Whatever card stands over the founding screen ("Got it") gets counted.
    let gotIts = 0;
    for (let i = 0; i < 6; i++) {
      const got = await findBtn("Got it", true).catch(() => null);
      if (!got) break;
      await shot(`founding-gotit-${gotIts + 1}`);
      await T(got.x, got.y); gotIts += 1; await sleep(900);
    }
    if (gotIts) mark("founding-overlay-cards", `${gotIts} "Got it" card(s) stood over the founding screen`);
    const race = await findBtn(/draconian/i);
    if (race) { await T(race.x, race.y); mark("race-picked", `"${race.text}"`); await sleep(800); }
    fieldCount += 1;
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "DoorCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (!b) mark("FAIL-founding-button", "no Found The Cradle button");
    else if (b.disabled) mark("FAIL-founding-disabled", "Found The Cradle disabled after race + name");
    else {
      await T(b.x, b.y);
      mark("founding-submitted");
      for (let i = 0; i < 40 && !founded; i++) { await sleep(1500); founded = await hasBottomNav(); }
      if (founded) mark("in-game-shell", "bottom nav mounted");
      else mark("FAIL-founding-stuck", "still no game shell 60s after Found The Cradle");
    }
  } else if (!founded) {
    mark("FAIL-founding-absent", `founding screen never appeared (last surface: ${s ? s.name : "none"})`);
  }
}

// ============================================================================
// LEG 3 — the shell's entry walls: watch what the game puts in front of a
// brand-new founder before they may touch anything. Debrief offer and the
// Cradle first-visit walkthrough are handled AS A PLAYER handles them:
// read + advance (Next/Got it), never the ✕ — the count is the homework.
// ============================================================================
async function advanceWalkthroughs(contextLabel, firstWaitMs = 14000) {
  let cards = 0, totalWords = 0, firstSeenAt = null, firstHeader = "";
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    const card = await byTestId("walkthrough-card-float").catch(() => null);
    if (!card) {
      if (cards > 0) break;
      // Not up yet — the Cradle card fires a few seconds AFTER shell entry
      // (it queues behind the debrief's clear-air gate): wait it out.
      if (Date.now() - t0 > firstWaitMs) break;
      await sleep(700); continue;
    }
    if (firstSeenAt === null) {
      firstSeenAt = nowS();
      firstHeader = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="walkthrough-card-float"]'); return c ? (c.textContent || "").replace(/\s+/g, " ").trim().slice(0, 90) : ""; })()`).catch(() => "");
      await shot(`walkthrough-${contextLabel}-first`);
    }
    cards += 1;
    totalWords += words(card.text);
    // Advance via the card's own primary button (Next / Got it / Done / Begin).
    const btn = await evaluate(page, `(() => {
      const card = document.querySelector('[data-testid="walkthrough-card-float"]');
      if (!card) return null;
      const btns = [...card.querySelectorAll('button')].filter(b => b.offsetParent);
      const primary = btns.find(b => /next|got it|done|begin|finish|start/i.test(b.textContent)) || btns[btns.length - 1];
      if (!primary) return null;
      const r = primary.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: primary.textContent.trim().slice(0, 40), all: btns.map(b => b.textContent.trim().slice(0, 30)) };
    })()`).catch(() => null);
    if (!btn) { mark(`FAIL-walkthrough-${contextLabel}`, "walkthrough card with no tappable button"); break; }
    if (cards === 1) mark(`walkthrough-${contextLabel}-buttons`, `card buttons: ${JSON.stringify(btn.all)}`);
    await T(btn.x, btn.y);
    await sleep(1100);
  }
  if (cards > 0) mark(`walkthrough-${contextLabel}`, `${cards} cards, ~${totalWords} words total, first at t=+${firstSeenAt?.toFixed(1)}s — first card: "${firstHeader}"`);
  return cards;
}
/** Tap a testid door only when its centre is truly uncovered; if a
 *  walkthrough card stands over it, walk the card first (a player's only
 *  way through) and retry. Returns the element tapped. */
async function tapTestIdClear(id, label) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    let el = await hitScrolled(id);
    if (el && !el.covered) { await T(el.x, el.y); return el; }
    if (el && el.covered) {
      mark(`covered:${id}`, `attempt ${attempt}: centre covered — clearing the standing card first`);
      await advanceWalkthroughs(`cover-for-${label || id}`, 3000);
      el = await hitScrolled(id);
      if (el && !el.covered) { await T(el.x, el.y); return el; }
    }
    await sleep(900);
  }
  return null;
}
if (founded) {
  await sleep(2500); // let entry surfaces raise themselves
  // The two entry walls can stand STACKED (measured: the walkthrough card
  // in FRONT of the debrief window). The card is on top — it goes first.
  await advanceWalkthroughs("cradle", 8000);
  // Then the debrief, if it stands.
  const debriefProbe = await evaluate(page, `(() => {
    const t = document.body.innerText || '';
    const has = /debrief/i.test(t);
    const nav = document.querySelector('[data-testid="nav-battles"], [data-testid="bottom-nav"]');
    let navBlocked = null;
    if (nav) { const r = nav.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + 10); navBlocked = !(top && nav.contains(top)); }
    return { has, navBlocked };
  })()`).catch(() => ({ has: false, navBlocked: null }));
  if (debriefProbe.has) {
    await shot("wall-debrief");
    mark("wall-debrief-present", `nav covered by it: ${debriefProbe.navBlocked}`);
    const later = await findBtn(/Later|No debrief/i) || await findBtn("✕", true);
    if (later) { await T(later.x, later.y); mark("wall-debrief-dismissed", `"${later.text}"`); await sleep(1500); }
    else mark("FAIL-debrief-noclose", "debrief present with no Later/✕ control found");
    const gone = await evaluate(page, `(() => {
      const nav = document.querySelector('[data-testid="bottom-nav"]');
      if (!nav) return null;
      const r = nav.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + 10);
      return { navClear: !!(top && nav.contains(top)), debriefText: /debrief/i.test(document.body.innerText || '') };
    })()`).catch(() => null);
    mark("wall-debrief-aftermath", JSON.stringify(gone));
  } else {
    mark("wall-debrief-absent", "no debrief offer on a fresh founder's first entry");
  }
  await advanceWalkthroughs("cradle-post-debrief", 4000);
  // What the home surface offers a new player, verbatim.
  const homeInv = await evaluate(page, `(() => {
    const navs = [...document.querySelectorAll('[data-testid^="nav-"]')].map(b => b.getAttribute('data-testid'));
    const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 34)).filter(Boolean);
    return { navs, btnCount: btns.length, btns: btns.slice(0, 40) };
  })()`).catch(() => null);
  mark("home-inventory", JSON.stringify(homeInv).slice(0, 600));
  await shot("home-cradle");
}

/**
 * Follow the guided battle's lesson card BY HAND until DRIVE and FIGHT
 * register (or the follow window closes). One follower, two roads: the
 * Arena road (Leg 4) and the door road (Leg 1 — the battle met before
 * the account). Marks are the roadA-* set on both; the timeline's
 * first-occurrence rule keeps the door's earlier stamps canonical.
 */
async function followGuidedBattle(legStart) {
  // ---- follow the card ----
  const folT0 = Date.now();
  let driveAt = null, fightAt = null, fieldedAt = null;
  let baseOrders = null, lastCardTitle = "", sameTitleSince = Date.now(), selectAttempts = 0, moveAttempts = 0, panAttempts = 0, staleSnapped = false;
  let stallNote = "";
  // FIRST FIGHT is measured against each unit's FIRST-SEEN hp01:
  // the training scene BUILDS its defenders at hp01 × 0.5
  // (training-scene.ts), so an absolute threshold reads a fake
  // "fight" at mount (run 4's defect, caught and corrected here).
  const hpBase = new Map();
  const cardInfo = () => evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="guided-battle-card"]') || document.querySelector('[data-testid="tutorial-card-float"]');
    if (!card) return null;
    const btns = [...card.querySelectorAll('button')].map(b => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 40) }; }).filter(b => b.w > 0 && b.h > 0);
    return { text: (card.innerText || '').slice(0, 300), btns };
  })()`).catch(() => null);
  // The battle WINDOW SYSTEM has its own first-use coach marks
  // (game/tutorial/framework.ts COACH_MARKS: drag, resize, opacity,
  // appearance — a "Got it" card each) and they stand OVER the
  // guided battle's opening, next to a full-viewport Squads window.
  // Run 5's follower deadlocked here: it never cleared them.
  let coachCleared = 0, coachStuck = 0, lastCoachId = "";
  const coachSweep = async () => {
    // CoachMarks.tsx renders one chip INSIDE EVERY open window, all
    // showing the same next mark, each with its own
    // data-testid="coach-mark-got-it" button. Only the TOPMOST
    // window's chip is actually tappable; the rest sit behind other
    // windows (run 6 tapped a covered "Resize here" chip 20+ times).
    // Pick the chip whose centre elementFromPoint says is on top.
    const g = await evaluate(page, `(() => {
      const chips = [...document.querySelectorAll('[data-testid^="coach-mark-"]')].filter(el => el.querySelector && el.querySelector('[data-testid="coach-mark-got-it"]'));
      for (const chip of chips) {
        const b = chip.querySelector('[data-testid="coach-mark-got-it"]');
        const r = b.getBoundingClientRect();
        if (r.width <= 0) continue;
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        const top = document.elementFromPoint(x, y);
        if (top && (top === b || b.contains(top))) return { x, y, id: chip.getAttribute('data-testid'), title: (chip.innerText || '').split('\\n')[0] };
      }
      return null;
    })()`).catch(() => null);
    if (!g) return false;
    if (g.id === lastCoachId) { coachStuck += 1; } else { lastCoachId = g.id; coachStuck = 0; }
    if (coachStuck >= 3) { mark("roadA-coachmark-STUCK", `"${g.id}" survived 3 topmost taps — moving on without it`); return false; }
    await T(g.x, g.y); coachCleared += 1;
    mark("roadA-coachmark-cleared", `#${coachCleared}: ${g.id} "${g.title}"`);
    await sleep(1000); return true;
  };
  const deckClear = async () => {
    const covered = await evaluate(page, `(() => { const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); if (!c) return false; const r = c.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!top && top !== c && !c.contains(top); })()`).catch(() => false);
    if (!covered) return false;
    const rail = await byTestId("rail-tab-squads").catch(() => null);
    if (rail) { await T(rail.x, rail.y); mark("roadA-window-parked", "battle window covered the map centre — parked via rail-tab-squads"); await sleep(1000); return true; }
    return false;
  };
  while (Date.now() - folT0 < 420000 && !(driveAt && fightAt)) {
    if (await coachSweep()) continue;
    const [ui, units, card, sfxN] = await Promise.all([bpUI().catch(() => null), bpUnits().catch(() => null), cardInfo(), bpSfxCount().catch(() => null)]);
    if (baseOrders === null && ui && Array.isArray(ui.orderLog)) baseOrders = ui.orderLog.length;
    if (units) {
      const fielded = units.filter((u) => u.side === "attacker" && !["dead", "staging", "descending"].includes(u.state));
      if (fieldedAt === null && fielded.length) { fieldedAt = nowS(); mark("roadA-first-unit-fielded", `${fielded.length} attacker unit(s) on the field; pace=${ui?.battleSpeed}`); }
      for (const u of units) if (typeof u.hp01 === "number" && !hpBase.has(u.id)) hpBase.set(u.id, u.hp01);
      const hurt = units.filter((u) => typeof u.hp01 === "number" && hpBase.has(u.id) && u.hp01 < hpBase.get(u.id) - 0.005);
      if (fightAt === null && hurt.length) { fightAt = nowS(); mark("FIRST-FIGHT-battle", `first hp drop vs baseline: ${hurt[0].side} ${hurt[0].id} ${hpBase.get(hurt[0].id)} → ${hurt[0].hp01}`); await shot("roadA-first-fight"); }
    }
    if (card) {
      // Step identity = the card's whole visible text (the header
      // line alone stays "LESSON 1/8" across several steps, and a
      // 110-char slice cuts off exactly where a read step and its
      // do-step diverge — run 9's diagnostic proved that too).
      const title = card.text.replace(/\s+/g, " ").slice(0, 290);
      if (title !== lastCardTitle) { lastCardTitle = title; sameTitleSince = Date.now(); mark("roadA-card", `"${title}" — buttons: ${card.btns.map((b) => b.text).join(" | ") || "none"}`); }
      // 1) a confirm-style button on the card is a read-step: press it.
      const confirm = card.btns.find((b) => /got it|continue|next|begin|ready|done|start/i.test(b.text));
      if (confirm) { await T(confirm.x, confirm.y); await sleep(1400); continue; }
      // 2) do-steps: if nothing is selected, tap a fielded friendly unit.
      const stale = Date.now() - sameTitleSince > 15000;
      if (stale && !staleSnapped) {
        staleSnapped = true;
        // EYES before more blind tapping (runs 5–7 each deadlocked
        // differently): dump the whole scene state once. Armour:
        // a diagnostic failure must never kill the drive (run 8 died
        // on an undefined helper inside this block).
        try {
        const diag = await evaluate(page, `(() => {
          const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]');
          const cr = c ? c.getBoundingClientRect() : null;
          const topAt = (x, y) => { const el = document.elementFromPoint(x, y); return el ? (el.tagName + '.' + (el.className && el.className.baseVal !== undefined ? '' : String(el.className).slice(0, 40)) + ' testid=' + (el.getAttribute && el.getAttribute('data-testid'))) : 'none'; };
          const card = document.querySelector('[data-testid="guided-battle-card"]');
          const gotIt = card ? [...card.querySelectorAll('button')].find(b => /Got it/.test(b.textContent || '')) : null;
          const gr = gotIt ? gotIt.getBoundingClientRect() : null;
          return {
            cardText: card ? (card.innerText || '').replace(/\s+/g, ' ').slice(0, 400) : null,
            centreCover: cr ? topAt(cr.x + cr.width / 2, cr.y + cr.height / 2) : 'no-canvas',
            gotItCentre: gr ? topAt(gr.x + gr.width / 2, gr.y + gr.height / 2) : 'no-gotit',
            chips: [...document.querySelectorAll('[data-testid^="coach-mark-"]')].map(el => el.getAttribute('data-testid')),
            squadRows: [...document.querySelectorAll('button')].filter(b => /Squad \d/.test(b.textContent || '')).length,
          };
        })()`).catch((e) => ({ err: String(e).slice(0, 120) }));
        const wins = await battleProbe(`p.windows()`).catch(() => null);
        mark("roadA-stale-diagnostic", JSON.stringify({ diag, ui: ui && { sel: ui.selectedSquadId, orders: (ui.orderLog || []).length, speed: ui.battleSpeed }, wins }).slice(0, 900));
        await shot("roadA-stale");
        } catch (e) { mark("roadA-stale-diagnostic-FAILED", String(e).slice(0, 120)); }
      }
      if (stale && ui && !ui.selectedSquadId && units) {
        // First try the SQUADS WINDOW's own rows — Lesson 1's subject
        // is that window, and its rows are buttons testid'd
        // hud-squad-<id> (BattleScene/SquadControls.tsx). (A text
        // search for the rows finds nothing: the label is split
        // across spans — run 9's diagnostic: squadRows=0.)
        const row = await evaluate(page, `(() => {
          const bs = [...document.querySelectorAll('[data-testid^="hud-squad-"]')];
          for (const b of bs) {
            const r = b.getBoundingClientRect();
            if (r.width <= 0) continue;
            const x = r.x + r.width / 2, y = r.y + r.height / 2;
            const top = document.elementFromPoint(x, y);
            if (top && (top === b || b.contains(top))) return { x, y, text: (b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30), id: b.getAttribute('data-testid') };
          }
          return null;
        })()`).catch(() => null);
        if (row) { await T(row.x, row.y); selectAttempts += 1; mark("roadA-select-row", `tapped squad row ${row.id} "${row.text}", attempt ${selectAttempts}`); await sleep(1600); }
      }
      if (stale && ui && !ui.selectedSquadId && units && !(await evaluate(page, `!!document.querySelector('[data-testid^="coach-mark-"]')`).catch(() => false))) {
        const cam = await bpCam().catch(() => null); const rect = await battleCanvasRect().catch(() => null);
        const cand = units.filter((u) => u.side === "attacker" && !["dead", "staging", "descending"].includes(u.state));
        if (cam && rect && cand.length) {
          let tappedUnit = false;
          for (const u of cand) {
            const p = worldToPage(cam, rect, u.x, u.y);
            if (p.x > rect.x + 30 && p.x < rect.x + rect.w - 30 && p.y > rect.y + 30 && p.y < rect.y + rect.h - 30) {
              // The tap must land on the battle canvas itself, not on
              // a floating battle window parked over the unit.
              const onCanvas = await evaluate(page, `(() => { const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); const top = document.elementFromPoint(${Math.round(p.x)}, ${Math.round(p.y)}); return !!c && !!top && (top === c || c.contains(top)); })()`).catch(() => false);
              if (!onCanvas) continue;
              await T(p.x, p.y); selectAttempts += 1; tappedUnit = true;
              mark("roadA-select-attempt", `tapped unit ${u.id} (squad ${u.squadId}), attempt ${selectAttempts}`);
              await sleep(1600); break;
            }
          }
          if (!tappedUnit && panAttempts < 4) {
            // Bring the nearest candidate into frame like a player:
            // drag the map so the unit walks toward screen centre
            // (map content follows the finger), then retry next loop.
            const p0 = worldToPage(cam, rect, cand[0].x, cand[0].y);
            const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
            const dx = Math.max(-260, Math.min(260, cx - p0.x)), dy = Math.max(-260, Math.min(260, cy - p0.y));
            await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy, id: 71 }] });
            for (let k = 1; k <= 6; k++) await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx + (dx * k) / 6, y: cy + (dy * k) / 6, id: 71 }] });
            await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
            panAttempts += 1;
            mark("roadA-pan-to-unit", `dragged map by (${Math.round(dx)}, ${Math.round(dy)}) toward unit ${cand[0].id}, pan ${panAttempts}`);
            await sleep(1200);
          } else if (!tappedUnit) {
            // A battle window may be parked over the field: park it via
            // its rail tab (the gauntlet's own move) and try next loop.
            const rail = await byTestId("rail-tab-squads").catch(() => null);
            if (rail && !rail.covered) { await T(rail.x, rail.y); mark("roadA-parked-squads-window"); await sleep(900); }
          }
        }
      }
      // 3) with a squad selected, issue a move order: tap open ground
      //    partway from the squad toward the map centre. Gated on the
      //    card showing NO confirm button (a do-step, not a read
      //    step) — not on staleness: a player who just selected MAIN
      //    in Lesson 2 moves it immediately. If every candidate point
      //    is covered (the Squads window is still up), minimize that
      //    window first — the player's own move (window chrome
      //    testids: window-min-<window id>).
      const onDoStep = !(card.btns || []).some((b) => /got it|continue|begin/i.test(b.text));
      if (ui && ui.selectedSquadId && units && baseOrders !== null && onDoStep) {
        const mine = units.filter((u) => u.squadId === ui.selectedSquadId && u.state !== "dead");
        const cam = await bpCam().catch(() => null); const rect = await battleCanvasRect().catch(() => null);
        if (mine.length && cam && rect) {
          const cx = mine.reduce((a, u) => a + u.x, 0) / mine.length, cy = mine.reduce((a, u) => a + u.y, 0) / mine.length;
          const c = worldToPage(cam, rect, cx, cy);
          let tx = Math.max(rect.x + 60, Math.min(rect.x + rect.w - 60, c.x + (rect.x + rect.w / 2 - c.x) * 0.45));
          let ty = Math.max(rect.y + 60, Math.min(rect.y + rect.h - 60, c.y + (rect.y + rect.h / 2 - c.y) * 0.45));
          const pointFree = async (x, y) => evaluate(page, `(() => { const cv = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); const top = document.elementFromPoint(${Math.round(x)}, ${Math.round(y)}); return !!cv && !!top && (top === cv || cv.contains(top)); })()`).catch(() => false);
          if (!(await pointFree(tx, ty))) {
            const minBtn = await byTestId("window-min-battle-squads::battle-squads").catch(() => null);
            if (minBtn && !minBtn.covered) { await T(minBtn.x, minBtn.y); mark("roadA-window-minimized", "squads window covered the move point — minimized it"); await sleep(1200); }
            // Recompute after the minimize (camera/rect unchanged, the
            // point should now be free); if still covered, skip.
            if (!(await pointFree(tx, ty))) { await sleep(400); }
          }
          const before = (await bpUI().catch(() => null))?.orderLog?.length ?? baseOrders;
          await T(tx, ty); moveAttempts += 1;
          mark("roadA-move-attempt", `move tap for squad ${ui.selectedSquadId} (attempt ${moveAttempts})`);
          await sleep(2500);
          const after = (await bpUI().catch(() => null))?.orderLog?.length ?? before;
          if (after > before) {
            driveAt = nowS();
            mark("FIRST-DRIVE-battle", `judge accepted the move order (orderLog ${before} → ${after})`);
            await shot("roadA-first-drive");
          }
        }
      }
      if (Date.now() - sameTitleSince > 120000 && !driveAt) { stallNote = `card stuck on "${lastCardTitle}" after ${selectAttempts} select + ${moveAttempts} move attempts`; break; }
    }
    await sleep(900);
  }
  if (!driveAt) mark("roadA-drive-not-reached", stallNote || "no accepted move order within the 7-minute follow window");
  if (!fightAt) mark("roadA-fight-not-reached", "no hitpoint change within the follow window");
  mark("roadA-leg-done", `leg ${((nowS() - legStart)).toFixed(1)}s; sfx events seen: ${await bpSfxCount().catch(() => "?")}`);
  return { driveAt, fightAt };
}

// ============================================================================
// POV LEGS (appended for the POV-lift proof, 2026-11-01): from the founded
// shell the door legs leave behind — Arena → "Watch practice battle"
// (fullscreen demo battle, opens in command-ship POV) → matched frames
// (staging / contact / mid-fight) → POV control checks. Probe reads go
// through window.__unboundBattleProbe; all acts are real taps.
// ============================================================================
const povUI = () => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; const u = p.ui(); return { cameraMode: u.cameraMode, zoomLevel: u.zoomLevel, gunnerId: u.gunnerId ?? null, manual: u.manual, orderCount: (u.orderLog || []).length, lastOrders: (u.orderLog || []).slice(-3).map(e => ({ kind: e.kind, verdict: e.verdict, dest: e.dest })) }; })()`).catch(() => null);
const povUnits = () => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return p.units().map(u => ({ id: u.id, side: u.side, kind: u.kind, x: Math.round(u.x * 1000) / 1000, y: Math.round(u.y * 1000) / 1000, hp01: Math.round(u.hp01 * 1000) / 1000, state: u.state, squadId: u.squadId })); })()`).catch(() => null);
const probeLive2 = () => evaluate(page, `!!window.__unboundBattleProbe`).catch(() => false);

// ---------- POV LEG 1: arena → watch practice battle ----------
{
  // The shell may still carry session-2 deferred walls (D3: they fire on
  // the founder's later page loads). Clear them the player's way first.
  if (typeof advanceWalkthroughs === "function") { try { await advanceWalkthroughs("pov-prep", 6000); } catch {} }
  const debriefLater = await findBtn(/Later/i).catch(() => null);
  if (debriefLater) { await T(debriefLater.x, debriefLater.y); mark("pov-debrief-later"); await sleep(1200); }
  // Entry retries (2026-11-02): the arena scene mount is the heaviest
  // render in the flow; under multi-crew box load a CDP call inside it
  // can time out (attempt 10 died inside tapTestId). Retry the whole
  // entry — every step is idempotent from the shell or the arena page.
  let started = false;
  for (let entryTry = 0; entryTry < 3 && !started; entryTry++) {
    if (entryTry > 0) { mark("pov-arena-entry-retry", `attempt ${entryTry + 1}`); await sleep(5000); }
    const tab = await evaluate(page, `(() => { const el = document.getElementById('nav-tab-arena'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (tab) await T(tab.x, tab.y).catch(() => {});
    else { const b = await findBtn("Arena", true).catch(() => null); if (b) await T(b.x, b.y).catch(() => {}); }
    await sleep(3000);
    started = await tapTestId("arena-watch-scene").catch(() => false);
    if (!started) {
      const b = await findBtn(/Watch practice battle|Practice battle/i).catch(() => null);
      if (b) { await T(b.x, b.y).catch(() => {}); started = true; }
    }
  }
  mark("pov-arena-watch", `started=${started}`);
  if (!started) { await shot("pov-arena-fail"); mark("FAIL-pov-arena", "watch practice battle never started"); }
  else {
    const t0 = Date.now();
    let live = false;
    while (Date.now() - t0 < 60000 && !live) { live = await probeLive2(); if (!live) await sleep(1000); }
    mark("pov-battle-probe", `live=${live}`);
    if (!live) await shot("pov-battle-fail");
    else {
      // ---------- POV LEG 2: ensure command (POV) mode ----------
      await sleep(2500);
      let ui = await povUI();
      mark("pov-mode-at-mount", `cameraMode=${ui ? ui.cameraMode : "?"}`);
      if (ui && ui.cameraMode !== "command") {
        const rail = await byTestId("rail-tab-controls").catch(() => null);
        if (rail) { await T(rail.x, rail.y); await sleep(1500); }
        const ok = await tapTestId("controls-cam-pov");
        mark("pov-toggle", `viaControlsWindow tapped=${ok}`);
        await sleep(3500);
        ui = await povUI();
        mark("pov-mode-after-toggle", `cameraMode=${ui ? ui.cameraMode : "?"}`);
        const rail2 = await byTestId("rail-tab-controls").catch(() => null);
        if (rail2) { await T(rail2.x, rail2.y); await sleep(800); }
      }
      // ---------- FC LEGS: FREE CAMERA proof (owner rulings, Nov 2 2026) --
      // Replaces the old POV LEG 3–5 in this copy. The ship's position is
      // read ONLY through the probe's pov(); every act is a real finger
      // (touch drag / wheel). Legs: seat+stillness, DOM surface (no deck,
      // no zoom buttons, no altitude readout), drag-scroll to the enemy
      // line, lift-hold, 15 s hold-still, wheel-zoom to 500 ft + back-up
      // panoramic, wheel-zoom to 50 ft close-in, moved functions (POV/Map
      // in the Controls window, adjutant in the Squads window).
      const projFC = (cam, rect, wx, wy) => {
        const fx = Math.sin(cam.heading), fy = -Math.cos(cam.heading);
        const rx = Math.cos(cam.heading), ry = Math.sin(cam.heading);
        const dx = wx - cam.x, dy = wy - cam.y, dz = -cam.h;
        const xc = dx * rx + dy * ry;
        const zc = dx * fx + dy * fy;
        const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
        const depth = zc * cp - dz * sp;
        const up = zc * sp + dz * cp;
        if (depth <= 0.02) return { visible: false, depth };
        const f = rect.h / 2 / Math.tan(0.5); // vfov 1.0 (POV_DEFAULTS)
        return { visible: true, sx: rect.w / 2 + (f * xc) / depth, sy: rect.h / 2 - (f * up) / depth, depth };
      };
      const clearGlassFC = async () => {
        for (let i = 0; i < 3; i++) {
          const got = await findBtn("Got it", true).catch(() => null);
          if (!got) break;
          await T(got.x, got.y);
          await sleep(900);
        }
        const closePt = await evaluate(page, `(() => {
          const win = document.querySelector('[data-testid="window-battle-squads"]');
          if (!win) return null;
          const b = win.querySelector('[data-testid^="window-close-"]');
          if (!b) return null;
          const r = b.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          if (!(top === b || b.contains(top))) return null;
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        })()`).catch(() => null);
        if (closePt) { await T(closePt.x, closePt.y); await sleep(1200); }
      };
      await clearGlassFC();
      await sleep(2000);

      // ---- FC-1: the opening seat, perfectly still + the DOM surface ----
      const seat = await bpPov();
      const dom = await evaluate(page, `(() => ({
        deck: !!document.querySelector('[data-testid="cockpit-deck"]'),
        frame: !!document.querySelector('[data-testid="cockpit-frame"]'),
        label: ((document.querySelector('[data-testid="cockpit-cam-label"]') || {}).textContent || "").trim(),
        zoomBtns: [...document.querySelectorAll('button')].filter(b => /Zoom (in|out)/.test(b.getAttribute('aria-label') || '')).length,
        recenterBtns: [...document.querySelectorAll('button')].filter(b => /Recenter/.test(b.getAttribute('aria-label') || '')).length,
        rail: !!document.querySelector('[data-testid="battle-side-rail"]')
      }))()`).catch(() => null);
      mark("fc-dom-surface", JSON.stringify(dom));
      await sleep(4000);
      const seat2 = await bpPov();
      mark("fc-seat-still", `seat=${JSON.stringify(seat)} after4s=${JSON.stringify(seat2)} identical=${!!seat && !!seat2 && seat.x === seat2.x && seat.y === seat2.y && seat.h === seat2.h}`);
      await shot("fc-staging-clean");

      // ---- FC-2: drag-scroll from the own line to the enemy line ----
      // Grab convention (map-style): drag DOWN pulls the field down and
      // the ship advances north. Repeat like a player scrolling a map.
      const dragStartEl = await evaluate(page, `(() => { const el = document.elementFromPoint(${Math.round(W / 2)}, ${Math.round(H * 0.5)}); return el ? el.tagName + '/' + (el.getAttribute && el.getAttribute('aria-label') || '') : null; })()`).catch(() => null);
      mark("fc-drag-start-surface", String(dragStartEl));
      let povNow = seat2;
      let dragsUsed = 0;
      while (dragsUsed < 8 && povNow && povNow.y > 0.95) {
        await DRAG(W * 0.5, H * 0.42, W * 0.5, H * 0.68, 14);
        dragsUsed += 1;
        await sleep(400);
        povNow = await bpPov();
        mark("fc-drag-step", `#${dragsUsed} pov=${JSON.stringify(povNow)}`);
      }
      {
        const us = await povUnits();
        const rect = await battleCanvasRect();
        const def = (us || []).filter((u) => u.side === "defender" && u.state !== "dead");
        const cen = def.length ? { x: def.reduce((s, u) => s + u.x, 0) / def.length, y: def.reduce((s, u) => s + u.y, 0) / def.length } : null;
        const p = povNow && rect && cen ? projFC(povNow, rect, cen.x, cen.y) : null;
        const inFrame = p && p.visible && p.sx >= 0 && p.sx <= rect.w && p.sy >= 0 && p.sy <= rect.h;
        mark("fc-enemy-line", `drags=${dragsUsed} povY=${povNow ? povNow.y : "?"} defenderCentroid=${JSON.stringify(cen)} projected=${JSON.stringify(p)} inFrame=${!!inFrame}`);
        await shot("fc-enemy-line");
      }

      // ---- FC-3: lift — the view holds exactly (no momentum tail) ----
      const lift1 = await bpPov();
      await sleep(3000);
      const lift2 = await bpPov();
      mark("fc-lift-hold", `atLift=${JSON.stringify(lift1)} after3s=${JSON.stringify(lift2)} identical=${!!lift1 && !!lift2 && lift1.x === lift2.x && lift1.y === lift2.y}`);

      // ---- FC-3.5: wait until the sim actually advances (the practice
      // battle opens in APPROACH; the attackers land at touchdown and
      // then move). FC-4's hold must run while troops are moving.
      {
        const cenOf = (us) => { const a = (us || []).filter((u) => u.side === "attacker" && u.state !== "dead"); return a.length ? a.reduce((s, u) => s + u.y, 0) / a.length : null; };
        const c0 = cenOf(await povUnits());
        let waited = 0; let cN = c0;
        while (waited < 100) {
          await sleep(5000); waited += 5;
          cN = cenOf(await povUnits());
          if (c0 !== null && cN !== null && Math.abs(cN - c0) > 0.02) break;
        }
        mark("fc-advance-wait", `attackerCentroidY ${c0} -> ${cN} after ${waited}s`);
      }

      // ---- FC-4: HOLD-STILL — 15 s hands-off at the enemy line ----
      const holdUnits1 = await povUnits();
      const atkCen = (us) => { const a = (us || []).filter((u) => u.side === "attacker" && u.state !== "dead"); return a.length ? { x: a.reduce((s, u) => s + u.x, 0) / a.length, y: a.reduce((s, u) => s + u.y, 0) / a.length } : null; };
      const holdCen1 = atkCen(holdUnits1);
      await sleep(15000);
      const holdPov = await bpPov();
      const holdCen2 = atkCen(await povUnits());
      mark("fc-hold-still-15s", `before=${JSON.stringify(lift2)} after=${JSON.stringify(holdPov)} identical=${!!lift2 && !!holdPov && lift2.x === holdPov.x && lift2.y === holdPov.y} attackerCentroid ${JSON.stringify(holdCen1)} -> ${JSON.stringify(holdCen2)}`);

      // ---- FC-5/6: wheel OUT to the 500 ft ceiling, back up, panoramic ----
      await libWheel(page, W * 0.5, H * 0.45, 120, 6);
      await sleep(600);
      let zui = await povUI();
      let wheelTopUps = 0;
      while (zui && zui.zoomLevel > 0.61 && wheelTopUps < 4) { await libWheel(page, W * 0.5, H * 0.45, 120, 3); wheelTopUps += 1; await sleep(500); zui = await povUI(); }
      mark("fc-wheel-out", `zoomLevel=${zui ? zui.zoomLevel : "?"} topUps=${wheelTopUps}`);
      await sleep(3500); // altitude ease settles into its deadband snap
      let povHi = await bpPov();
      mark("fc-altitude-500", `pov=${JSON.stringify(povHi)} hFt=${povHi ? Math.round(povHi.h * 500) : "?"}`);
      // Back up like the owner: drag UP (field follows the finger up,
      // the ship retreats south) until the pan clamp stops it.
      let backDrags = 0;
      let prevY = povHi ? povHi.y : null;
      while (backDrags < 8) {
        await DRAG(W * 0.5, H * 0.78, W * 0.5, H * 0.34, 14);
        backDrags += 1;
        await sleep(400);
        const p2 = await bpPov();
        mark("fc-backup-step", `#${backDrags} pov=${JSON.stringify(p2)}`);
        if (!p2) break;
        if (prevY !== null && Math.abs(p2.y - prevY) < 0.005) { povHi = p2; break; }
        prevY = p2.y; povHi = p2;
      }
      {
        const us = await povUnits();
        const rect = await battleCanvasRect();
        const sideStats = (side) => {
          const list = (us || []).filter((u) => u.side === side && u.state !== "dead");
          if (!list.length || !povHi || !rect) return { n: 0, inFrame: 0, centroid: null, centroidIn: false };
          const cen = { x: list.reduce((s, u) => s + u.x, 0) / list.length, y: list.reduce((s, u) => s + u.y, 0) / list.length };
          let inF = 0;
          for (const u of list) { const p = projFC(povHi, rect, u.x, u.y); if (p.visible && p.sx >= 0 && p.sx <= rect.w && p.sy >= 0 && p.sy <= rect.h) inF += 1; }
          const cp = projFC(povHi, rect, cen.x, cen.y);
          return { n: list.length, inFrame: inF, centroid: cen, centroidIn: !!(cp.visible && cp.sx >= 0 && cp.sx <= rect.w && cp.sy >= 0 && cp.sy <= rect.h), centroidProj: cp };
        };
        const pill = await byTestId("hud-force-strength").catch(() => null);
        mark("fc-panoramic", `backDrags=${backDrags} pov=${JSON.stringify(povHi)} attackers=${JSON.stringify(sideStats("attacker"))} defenders=${JSON.stringify(sideStats("defender"))} countsPill=${pill ? JSON.stringify(pill.text) : "?"}`);
        await shot("fc-panoramic");
      }

      // ---- FC-7: wheel IN to the 50 ft close-in ----
      await libWheel(page, W * 0.5, H * 0.45, -120, 16);
      await sleep(600);
      zui = await povUI();
      wheelTopUps = 0;
      while (zui && zui.zoomLevel < 3.99 && wheelTopUps < 4) { await libWheel(page, W * 0.5, H * 0.45, -120, 4); wheelTopUps += 1; await sleep(500); zui = await povUI(); }
      await sleep(3000);
      const povLo = await bpPov();
      mark("fc-close-in", `zoomLevel=${zui ? zui.zoomLevel : "?"} pov=${JSON.stringify(povLo)} hFt=${povLo ? Math.round(povLo.h * 500) : "?"}`);
      await shot("fc-close-in");

      // ---- FC-8: the moved functions, tapped in their rail homes ----
      // Run-6 lessons: window taps go through tapTestId (scroll + cover
      // aware) and coach cards are dismissed first — bare-coordinate
      // taps landed on the window covering the rail tab.
      await clearGlassFC();
      const posBeforeWindows = await bpPov();
      const ctlOpened = await tapTestId("rail-tab-controls");
      await sleep(1500);
      await clearGlassFC();
      const mapBtn = await byTestId("controls-cam-map").catch(() => null);
      mark("fc-moved-povmap", `controlsTab=${ctlOpened} mapBtn=${mapBtn ? JSON.stringify(mapBtn.text) : null}`);
      await shot("fc-controls-window");
      const mapTapped = await tapTestId("controls-cam-map");
      if (mapTapped) {
        await sleep(1200);
        const m1 = await povUI();
        mark("fc-moved-map-tap", `cameraMode=${m1 ? m1.cameraMode : "?"}`);
        const povTapped = await tapTestId("controls-cam-pov");
        await sleep(1500);
        const m2 = await povUI();
        const posAfter = await bpPov();
        mark("fc-moved-pov-tap", `tapped=${povTapped} cameraMode=${m2 ? m2.cameraMode : "?"} povPosBefore=${JSON.stringify(posBeforeWindows)} povPosAfter=${JSON.stringify(posAfter)} unmoved=${!!posBeforeWindows && !!posAfter && posBeforeWindows.x === posAfter.x && posBeforeWindows.y === posAfter.y}`);
      } else mark("fc-moved-map-tap", "map button not tappable even scroll-aware");
      await tapTestId("rail-tab-controls").catch(() => false); // park it
      await sleep(800);
      const sqOpened = await tapTestId("rail-tab-squads");
      await sleep(1500);
      const adjSection = await byTestId("battle-squads-adjutant").catch(() => null);
      const crewInfo = await battleProbe(`(() => { const u = p.ui(); return { crew: (u.crew || []).length, adjutantId: u.adjutantId || null }; })()`).catch(() => null);
      mark("fc-moved-adjutant", `squadsOpened=${sqOpened} crew=${JSON.stringify(crewInfo)} section=${adjSection ? JSON.stringify(adjSection.text) : null}`);
      await shot("fc-squads-adjutant");
      {
        const picks = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="squads-adjutant-pick-"]')].map(b => { const r = b.getBoundingClientRect(); return { id: b.getAttribute('data-testid'), disabled: !!b.disabled, x: r.x + r.width / 2, y: r.y + r.height / 2, text: (b.textContent || '').trim().slice(0, 40) }; }))()`).catch(() => []);
        const adjBefore = await battleProbe(`p.ui().adjutantId`).catch(() => null);
        const tapPick = (picks || []).find((p) => !p.disabled);
        mark("fc-adjutant-picks", `adjutantIdBefore=${JSON.stringify(adjBefore)} picks=${JSON.stringify(picks)}`);
        if (tapPick) {
          await T(tapPick.x, tapPick.y);
          await sleep(1200);
          const adjAfter = await battleProbe(`p.ui().adjutantId`).catch(() => null);
          mark("fc-adjutant-tap", `tapped=${tapPick.id} adjutantId ${JSON.stringify(adjBefore)} -> ${JSON.stringify(adjAfter)}`);
        } else if (!picks || !picks.length) {
          mark("fc-adjutant-tap", "no picks rendered — this battle carries no player crew (arena watch demo), so the appointment section is correctly absent");
        } else {
          mark("fc-adjutant-tap", "no enabled pick — sole crew member is already the appointed adjutant (button correctly disabled)");
        }
      }
      await tapTestId("rail-tab-squads").catch(() => false); // park it
      await sleep(800);
      await shot("fc-final-field");

    }
  }
}

mark("pov-drive-done", `taps=${tapCount} exceptions=${exceptions.length}${exceptions.length ? " :: " + exceptions.slice(0, 3).join(" | ") : ""}`);
await writeFile(`${SHOTS}/fc-timeline.json`, JSON.stringify({ timeline, exceptions }, null, 2)).catch(() => {});
console.log(`POV-DRIVE DONE — exceptions: ${exceptions.length}`);
process.exit(exceptions.length ? 5 : 0);
