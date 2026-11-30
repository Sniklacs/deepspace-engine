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
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(process.env.FLOW_SHOTS_DIR || "./shots-prologue-door/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4717);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
// PRIVATE PORTS (prologue-flow crew re-drive, per the coordination
// note): crews share 127.0.0.1:443 and fuser-kill each other's fronts —
// this drive serves its own stack on FLOW_TLS_PORT (default stays 443
// for other crews' copies) and navigates the localhost origin, which
// the app serves identically.
const TLS_PORT = Number(process.env.FLOW_TLS_PORT || 443);
const BASE = TLS_PORT === 443 ? `https://${WORLD_HOST}` : `https://localhost:${TLS_PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-prologue-door";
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
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, `${TLS_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[door] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[door] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_TLS_PORT: String(TLS_PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(TLS_PORT, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[door] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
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
const bpSfxCount = () => battleProbe(`p.sfx().events.length`);
const battleCanvasRect = () => evaluate(page, `(() => { const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
const worldToPage = (cam, rect, wx, wy) => ({
  x: rect.x + (wx - cam.ax) * cam.zoom * rect.w + rect.w / 2,
  y: rect.y + (wy - cam.ay) * cam.zoom * cam.ysq * rect.h + rect.h * cam.fy,
});

// ============================================================================
// THE PROLOGUE BATTERY (Nov 1 2026 directive: battle exit → the prologue →
// the account). PROLOGUE_MODE=watch (default): the door battle is followed
// as usual, exited by its own close, and the prologue is verified as a
// PLAYING film — the real audio element, really advancing — then ridden
// by seeks through its caption/shot seams to its natural end on the
// signup step. PROLOGUE_MODE=skip: the battle is exited at once (a bail),
// the prologue's Skip is taken, and a reload proves it never re-serves.
// ============================================================================
const PRO_MODE = process.env.PROLOGUE_MODE || "watch";
const prologueRoot = () => evaluate(page, `!!document.querySelector('[data-testid="door-prologue"]')`).catch(() => false);
const prologueAudio = () => evaluate(page, `(() => { const a = document.querySelector('[data-testid="door-prologue-audio"]'); if (!a) return null; let buf = 0; try { if (a.buffered && a.buffered.length) buf = a.buffered.end(a.buffered.length - 1); } catch { /* */ } return { paused: a.paused, t: a.currentTime, ready: a.readyState, dur: a.duration || 0, buf, src: (a.getAttribute('src') || '') }; })()`).catch(() => null);
const prologueCaption = () => evaluate(page, `(() => { const c = document.querySelector('[data-testid="door-prologue-caption"]'); return c ? (c.textContent || '').trim() : null; })()`).catch(() => null);
const prologueShotSrc = () => evaluate(page, `(() => { const r = document.querySelector('[data-testid="door-prologue"]'); if (!r) return null; const imgs = [...r.querySelectorAll('img')]; return imgs.length ? (imgs[imgs.length - 1].getAttribute('src') || '') : null; })()`).catch(() => null);
const prologueSeenFlag = () => evaluate(page, `(() => { try { return window.localStorage.getItem('unbound-door-prologue-seen'); } catch { return 'ERR'; } })()`).catch(() => null);
const meetRoot = () => evaluate(page, `!!document.querySelector('[data-testid="adjutant-meet"]')`).catch(() => false);

async function waitForValue(fn, want, ms, step = 700) {
  const t0 = Date.now();
  let v = null;
  while (Date.now() - t0 < ms) {
    v = await fn().catch(() => null);
    if (want(v)) return v;
    await sleep(step);
  }
  return v;
}

/** Coach-mark sweep, lite: clear the topmost "Got it" chip if one stands. */
async function coachSweepLite() {
  const g = await evaluate(page, `(() => {
    const chips = [...document.querySelectorAll('[data-testid^="coach-mark-"]')].filter(el => el.querySelector && el.querySelector('[data-testid="coach-mark-got-it"]'));
    for (const chip of chips) {
      const b = chip.querySelector('[data-testid="coach-mark-got-it"]');
      const r = b.getBoundingClientRect();
      if (r.width <= 0) continue;
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (top && (top === b || b.contains(top))) return { x, y };
    }
    return null;
  })()`).catch(() => null);
  if (!g) return false;
  await T(g.x, g.y);
  await sleep(900);
  return true;
}

/** Leave the guided battle NOW, as a player does, and keep leaving until
 *  the STORY (or the account) actually stands in its place. Three doors,
 *  in the order a player meets them: the result screen's exit (the fight
 *  already ended), the scene's own ✕ (reachable once the opening Squads
 *  window is parked — it covers the header at mount), and the window
 *  chrome that clears the cover. The probe alone cannot be trusted for
 *  "closed": it reports the scene gone while the result screen still
 *  stands, so exit is only believed when the prologue or the auth
 *  surface is actually on screen. */
async function exitBattleNow() {
  for (let i = 0; i < 20; i++) {
    if (await prologueRoot()) return true;
    const s = await classify().catch(() => null);
    if (s && (s.name === "signup-form" || s.name === "sign-in" || s.name === "game-shell")) return true;
    if (await coachSweepLite()) continue;
    const resultExit = await byTestId("battle-result-exit").catch(() => null);
    if (resultExit && !resultExit.covered) { await T(resultExit.x, resultExit.y); mark("prologue-exit-via-result", "the fight had already ended — left by the result screen's exit"); await sleep(1500); continue; }
    const closeBtn = await byTestId("battle-scene-close").catch(() => null);
    if (closeBtn && !closeBtn.covered) { await T(closeBtn.x, closeBtn.y); mark("prologue-exit-via-scene-close", "left by the scene's own ✕"); await sleep(1500); continue; }
    // The ✕ is covered (the Squads window squats on the header at
    // mount): park the window the player's way and retry.
    const rail = await byTestId("rail-tab-squads").catch(() => null);
    if (rail && !rail.covered) { await T(rail.x, rail.y); await sleep(900); continue; }
    const minBtn = await byTestId("window-min-battle-squads::battle-squads").catch(() => null);
    if (minBtn && !minBtn.covered) { await T(minBtn.x, minBtn.y); await sleep(900); continue; }
    await sleep(1000);
  }
  return (await prologueRoot()) || false;
}

/** After the battle closes: the prologue must present and PROVABLY play. */
async function assertProloguePlaying(label) {
  const up = await waitForValue(prologueRoot, (v) => v === true, 12000);
  if (!up) { mark(`FAIL-prologue-${label}-absent`, "door-prologue never mounted after the battle exit"); return false; }
  mark(`prologue-${label}-presented`, "the story event stands where the account used to follow the battle directly");
  await shot(`prologue-${label}-presented`);
  // Autoplay may be refused even with sticky activation: the begin door
  // is the designed fallback — take it, and say so on the record.
  // First give the element time to actually start: a play() promise is
  // pending (element paused, ready 0) while the first bytes arrive, and
  // on a slow harness pipe that can take seconds — sampling paused at
  // +0.5s graded two good runs as failures before this wait existed.
  await waitForValue(prologueAudio, (v) => !!v && (!v.paused || v.ready >= 3), 25000, 700);
  const beginEarly = await byTestId("door-prologue-begin").catch(() => null);
  if (beginEarly) await waitForValue(prologueAudio, (v) => !!v && !v.paused, 4000, 700);
  let st = await prologueAudio();
  if (st && st.paused) {
    const begin = await byTestId("door-prologue-begin").catch(() => null);
    if (begin && !begin.covered) { await T(begin.x, begin.y); mark(`prologue-${label}-begin-tapped`, "autoplay was refused — the film waited on its 'hear the story' door, as designed"); await sleep(1200); st = await prologueAudio(); }
  }
  if (!st) { mark(`FAIL-prologue-${label}-noaudio`, "no door-prologue-audio element in the DOM"); return false; }
  if (st.paused) { mark(`FAIL-prologue-${label}-paused`, `audio present but paused (ready=${st.ready})`); return false; }
  mark(`prologue-${label}-audio`, `src=${st.src} ready=${st.ready} dur=${(st.dur || 0).toFixed(1)}s — the narration element is live`);
  const t1 = (await prologueAudio())?.t ?? 0;
  await sleep(3200);
  const t2 = (await prologueAudio())?.t ?? 0;
  if (!(t2 > t1 + 1.5)) { mark(`FAIL-prologue-${label}-frozen`, `audio clock did not advance in real time (${t1.toFixed(1)} → ${t2.toFixed(1)})`); return false; }
  mark(`prologue-${label}-playing`, `audio clock advancing in real time: ${t1.toFixed(1)}s → ${t2.toFixed(1)}s`);
  const cap = await waitForValue(prologueCaption, (v) => !!v && v.length > 3, 10000);
  mark(`prologue-${label}-caption`, cap ? `caption on screen: "${cap}"` : "no caption in its window yet");
  return true;
}

/** Seek the film to a seam and verify shot + caption agree with the cut. */
async function prologueSeek(toS, wantCaption, wantShot, label) {
  // Give the progressive download a short head start, then seek
  // directly: the dist server DOES answer Range (206, proven by curl
  // against serve-dist), so a seek into unbuffered territory fetches
  // its own bytes. The long buffer-first wait this replaces stalled
  // forever whenever the harness's proxy chain trickled the download
  // (three runs: the 30.5s seek landed, every later one starved).
  await waitForValue(prologueAudio, (v) => !!v && v.buf >= Math.min(toS + 20, (v.dur || 293) - 1), 10000, 1000);
  await evaluate(page, `(() => { const a = document.querySelector('[data-testid="door-prologue-audio"]'); if (a) { a.currentTime = ${toS}; } return true; })()`).catch(() => {});
  const st = await waitForValue(prologueAudio, (v) => !!v && Math.abs(v.t - toS) < 6, 45000, 1000);
  if (!st || Math.abs(st.t - toS) >= 6) { mark(`FAIL-prologue-seek-${label}`, `seek to ${toS}s did not land (t=${st ? st.t.toFixed(1) : "?"})`); return false; }
  await sleep(900);
  const cap = await prologueCaption();
  const src = await prologueShotSrc();
  const capOk = wantCaption ? !!cap && cap.includes(wantCaption) : true;
  const shotOk = wantShot ? !!src && src.includes(wantShot) : true;
  mark(`prologue-seek-${label}`, `t=${st.t.toFixed(1)}s caption="${cap}" shot=${src} — ${capOk && shotOk ? "AGREE with the film's cut" : "MISMATCH (caption ok=" + capOk + ", shot ok=" + shotOk + ")"}`);
  await shot(`prologue-seek-${label}`);
  return capOk && shotOk;
}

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
      if (await prologueRoot()) mark("FAIL-prologue-early", "the prologue showed while the battle still stood — it belongs AFTER the exit");
      if (PRO_MODE === "seek") {
        // THE SEEK RUN: bail young, then verify the film's CUT while the
        // page is fresh — four seeks where caption and artwork must
        // agree with the recorded windows — then leave by the Skip.
        const out = await exitBattleNow();
        mark("prologue-seek-battle-exit", out ? "left the battle by its own doors" : "battle would not close");
        if (await assertProloguePlaying("seek")) {
          await prologueSeek(30.5, "Ashtar", "ashtar", "ashtar");
          await prologueSeek(139.5, "gates were shut", "satellite", "satellite");
          await prologueSeek(196.8, "Nothing on her world", "oracles-blessing", "oracle");
          await prologueSeek(286.2, "no one will tell you", "radiant-transcended", "endcard");
          const cardText = await evaluate(page, `(() => { const r = document.querySelector('[data-testid="door-prologue"]'); return r ? (r.textContent || '') : ''; })()`).catch(() => "");
          mark("prologue-seek-endcard", /SHATTERLANDS/.test(cardText || "") ? "the film's end card stands: THE UNBOUND — SHATTERLANDS" : "end card title NOT on screen in the final window");
          const skipBtn = await byTestId("door-prologue-skip").catch(() => null);
          if (skipBtn && !skipBtn.covered) { await T(skipBtn.x, skipBtn.y); mark("prologue-seek-skip", "left the story by its Skip after the cut checks"); }
          const goneVal = await waitForValue(prologueRoot, (v) => v === false, 8000, 400);
          mark("prologue-seek-lands", goneVal === false ? "prologue gone — the account follows" : "prologue STILL UP after the skip");
          await shot("prologue-seek-auth");
        }
        mark("drive-complete", `exceptions: ${exceptions.length}`);
        const rep = { build: shellHealth, account: ACCOUNT, mode: PRO_MODE, viewport: "390x844 @dpr2, touch", marks, counts: { taps: tapCount, drags: dragCount, fields: fieldCount }, exceptions: exceptions.slice(0, 20), timeline };
        await writeFile(`${SHOTS}/timeline.json`, JSON.stringify(rep, null, 2));
        console.log("\n[door] ===== TIMELINE (prologue seek run) =====");
        for (const e of timeline) console.log(`  +${String(e.t.toFixed(1)).padStart(7)}s  ${e.gate}${e.detail ? " — " + e.detail : ""}`);
        console.log(`[door] totals: taps=${tapCount} drags=${dragCount} fields=${fieldCount} exceptions=${exceptions.length}`);
        process.exit(0);
      }
      if (PRO_MODE === "skip") {
        // THE SKIP RUN: bail out of the battle at once — the exit itself
        // is the trigger, finished fight or not.
        const out = await exitBattleNow();
        mark("prologue-skip-battle-exit", out ? "left the battle by its own doors" : "battle would not close");
        if (await assertProloguePlaying("skip")) {
          const skipBtn = await byTestId("door-prologue-skip").catch(() => null);
          if (!skipBtn) mark("FAIL-prologue-skip-nobtn", "no door-prologue-skip control — the Exit Law fails");
          else {
            await T(skipBtn.x, skipBtn.y);
            mark("prologue-skip-tapped", "the Skip stood from the first second and was taken");
            const goneVal = await waitForValue(prologueRoot, (v) => v === false, 6000, 400);
            mark("prologue-skip-lands", goneVal === false ? "prologue gone after the skip" : "prologue STILL UP after the skip");
            const s = await waitForValue(classify, (v) => !!v && (v.name === "signup-form" || v.name === "sign-in"), 12000, 600);
            mark("prologue-skip-auth", s ? `the account follows the story: surface=${s.name}` : "no auth surface after the skipped prologue");
            await shot("prologue-skip-auth");
          }
        }
        mark("prologue-skip-seen-flag", `localStorage unbound-door-prologue-seen = ${JSON.stringify(await prologueSeenFlag())}`);
        // A reload must NOT re-serve battle or prologue: the door is
        // spent and the story is seen — straight to the account.
        await page.send("Page.navigate", { url: `${BASE}/play` });
        await sleep(6000);
        const again = { prologue: await prologueRoot(), scene: await battleProbe(`p.sceneId`).catch(() => null), surface: (await classify().catch(() => null))?.name };
        mark("prologue-skip-reload", `after reload: prologue=${again.prologue} battle=${!!again.scene} surface=${again.surface} — ${!again.prologue && !again.scene ? "never re-served" : "RE-SERVED (defect)"}`);
        // This run's work is done — write the report and exit.
        mark("drive-complete", `exceptions: ${exceptions.length}`);
        const rep = { build: shellHealth, account: ACCOUNT, mode: PRO_MODE, viewport: "390x844 @dpr2, touch", marks, counts: { taps: tapCount, drags: dragCount, fields: fieldCount }, exceptions: exceptions.slice(0, 20), timeline };
        await writeFile(`${SHOTS}/timeline.json`, JSON.stringify(rep, null, 2));
        console.log("\n[door] ===== TIMELINE (prologue skip run) =====");
        for (const e of timeline) console.log(`  +${String(e.t.toFixed(1)).padStart(7)}s  ${e.gate}${e.detail ? " — " + e.detail : ""}`);
        console.log(`[door] totals: taps=${tapCount} drags=${dragCount} fields=${fieldCount} exceptions=${exceptions.length}`);
        process.exit(0);
      }
      await followGuidedBattle(nowS());
      const exited = await exitBattleNow();
      if (!exited) mark("FAIL-doorA-exit", "guided battle would not close to reveal the story");
      else mark("doorA-scene-closed", "the battle is left — the story follows");
      // ===== THE PROLOGUE (watch run): presented, playing, ridden to
      // its natural end on the signup step.
      if (await assertProloguePlaying("watch")) {
        await prologueSeek(30.5, "Ashtar", "ashtar", "ashtar");
        await prologueSeek(139.5, "gates were shut", "satellite", "satellite");
        await prologueSeek(196.8, "Nothing on her world", "oracles-blessing", "oracle");
        await prologueSeek(286.2, "no one will tell you", "radiant-transcended", "endcard");
        const cardText = await evaluate(page, `(() => { const r = document.querySelector('[data-testid="door-prologue"]'); return r ? (r.textContent || '') : ''; })()`).catch(() => "");
        mark("prologue-endcard-title", /SHATTERLANDS/.test(cardText) ? "the film's end card stands: THE UNBOUND — SHATTERLANDS" : "end card title NOT on screen in the final window");
        await evaluate(page, `(() => { const a = document.querySelector('[data-testid="door-prologue-audio"]'); if (a) a.currentTime = 291.2; return true; })()`).catch(() => {});
        const endedVal = await waitForValue(prologueRoot, (v) => v === false, 25000, 600);
        mark("prologue-watch-end", endedVal === false ? "the film ended on its own last frame and handed over" : "the film did NOT end after its final seconds");
        const s = await waitForValue(classify, (v) => !!v && (v.name === "signup-form" || v.name === "sign-in"), 12000, 600);
        mark("prologue-watch-auth", s ? `the account follows the story: surface=${s.name}` : "no auth surface after the watched prologue");
        await shot("prologue-watch-auth");
        mark("prologue-watch-seen-flag", `localStorage unbound-door-prologue-seen = ${JSON.stringify(await prologueSeenFlag())}`);
      }
      await sleep(1500);
      continue;
    }
    // THE MEET (merged door order, prologue-flow crew Nov 2 2026): after
    // the prologue the Adjutant's meet stands where classify() has no
    // name for it ("unknown") — without this branch the loop spins on
    // the meet until the leg deadline, the exact wall the field log
    // records for the pov-drive copy. Walk it out by its own doors.
    if (await meetRoot()) {
      mark("meet-presented", "the Adjutant introduces himself after the prologue");
      await shot("meet-presented");
      const nx = await byTestId("adjutant-meet-next").catch(() => null);
      if (nx && !nx.covered) { await T(nx.x, nx.y); mark("meet-next"); await sleep(900); }
      const dn = await byTestId("adjutant-meet-done").catch(() => null);
      if (dn && !dn.covered) { await T(dn.x, dn.y); mark("meet-finished", "the meet's own finish — the account follows"); await sleep(1500); }
      else mark("FAIL-meet-finish", "the meet stood with no tappable finish");
      continue;
    }
    const s = await classify().catch(() => null);
    if (!s) { await sleep(1200); continue; }
    if (!seenSurfaces.has(s.name) && s.name !== "unknown") {
      seenSurfaces.add(s.name);
      mark(`surface:${s.name}`, `${s.wordCount} words`);
      await shot(`surface-${s.name}`);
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
  // PROLOGUE FORK: the follow window is cut from the door harness's
  // 420 s to 90 s — this fork's business is the story AFTER the exit;
  // the drive (Lesson 1 done, Lesson 2 underway) is all it needs from
  // the battle, and the fight timing is the door harness's own measure.
  while (Date.now() - folT0 < 90000 && !(driveAt && fightAt)) {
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
// LEG 4 — ROAD A: Arena tab → 🎓 Guided first battle. Follow the lesson
// card BY HAND (confirm read-steps; DO the do-steps with real taps through
// the battle probe's camera) until DRIVE and FIGHT register.
// ============================================================================
if (founded) {
  const legStart = nowS();
  mark("roadA-start", "Arena road, from the Cradle home");
  if (await tapTestId("nav-arena")) mark("roadA-nav-arena");
  let arenaUp = false;
  for (let i = 0; i < 20 && !arenaUp; i++) { await sleep(1200); arenaUp = !!(await byTestId("arena-panel")); }
  if (!arenaUp) mark("FAIL-roadA-arena", "Arena panel never mounted after the nav tap");
  else {
    mark("roadA-arena-open", `+${(nowS() - legStart).toFixed(1)}s from home`);
    await shot("roadA-arena-top");
    const gate = await byTestId("arena-war-room-gate");
    mark("roadA-roster-gate", gate ? `fresh player HAS the muster gate: "${gate.text}" (roster is empty — Deploy your squads is closed to them)` : "no muster gate — a fresh player already holds a roster");
    const gb = await tapTestIdClear("arena-guided-battle", "guided");
    if (!gb) mark("FAIL-roadA-guided-door", "no tappable arena-guided-battle door on the Arena panel");
    else {
      await shot("roadA-proving-ground");
      mark("roadA-guided-tapped", `"${gb.text}"`);
      let mounted = false;
      for (let i = 0; i < 40 && !mounted; i++) {
        await sleep(1200);
        mounted = !!(await battleProbe(`p.sceneId`).catch(() => null)) && !!(await battleCanvasRect().catch(() => null));
      }
      if (!mounted) { mark("FAIL-roadA-scene", "guided battle scene/card never mounted within ~48s"); await shot("roadA-scene-fail"); }
      else {
        mark("roadA-guided-mounted", `+${(nowS() - legStart).toFixed(1)}s from home`);
        await shot("roadA-guided-start");
        // THE PROLOGUE DRIVE: persistence + never-again. The replay must
        // resume where the pre-account battle left the school (Lesson 2
        // or later — Lesson 1 was finished before the account existed),
        // and closing THIS battle must not re-serve the prologue: the
        // story beat belongs to the door, once per player.
        let cardText = "";
        for (let i = 0; i < 25 && !/LESSON/i.test(cardText); i++) {
          await sleep(1200);
          if (await coachSweepLite()) continue;
          cardText = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="guided-battle-card"]') || document.querySelector('[data-testid="tutorial-card-float"]'); return c ? (c.innerText || '').replace(/\\s+/g, ' ').slice(0, 200) : ''; })()`).catch(() => "");
        }
        const lm = cardText.match(/LESSON\s+(\d+)\s*\/\s*(\d+)/i);
        mark("prologue-replay-resume", lm ? `Arena replay opens at LESSON ${lm[1]}/${lm[2]} — ${Number(lm[1]) >= 2 ? "tutorial persistence intact (Lesson 1 finished pre-account)" : "RESUMED AT LESSON 1 — persistence suspect"}` : `no lesson header read (card: "${cardText.slice(0, 80)}")`);
        await shot("prologue-replay-card");
        const out = await exitBattleNow();
        mark("prologue-replay-exit", out ? "left the replay battle by its own doors" : "replay battle would not close");
        await sleep(2500);
        const rePro = await prologueRoot();
        mark("prologue-replay-nomore", rePro ? "DEFECT: the prologue re-served on a replay exit" : "no prologue on the replay exit — the story stays told");
      }
    }
  }
}

// ============================================================================
// LEG 5 — ROAD B: Beachhead → Take the ground → DRIVE by joystick →
// ⚔ First fight. Re-enter /play fresh (the account persists), from the shell.
// ============================================================================
const gProbe = (expr) => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); if (!c) return null; const g = c.__ground; return (${expr}); })()`);
const pose = () => gProbe(`g.pose()`);
const gFight = () => gProbe(`g.fight()`);
const holdTouch = async (x1, y1, x2, y2, holdMs) => {
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1, id: 1 }] });
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps, id: 1 }] });
    await sleep(40);
  }
  await sleep(holdMs);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
if (founded && process.env.PROLOGUE_ROAD_B === "1") {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  let back = false;
  for (let i = 0; i < 40 && !back; i++) { await sleep(1200); back = await hasBottomNav(); }
  mark("roadB-reentry", back ? "shell re-mounted after reload" : "shell did NOT re-mount after reload");
  if (back) {
    await sleep(2000);
    // The debrief may re-offer after idle — clear the air the player's way.
    const later = await findBtn(/Later|No debrief/i).catch(() => null);
    if (later) { await T(later.x, later.y); await sleep(1000); }
    // THE DOOR (rerun): D3 held the Cradle walkthrough back in session 1,
    // so in session 2 it stands over the home — the deferred introduction,
    // exactly as designed. Clear it here, as a returning player clears
    // what stands in front of them before marching; in run 2 the
    // beachhead sweep below spent itself on the CRADLE's cards under the
    // beachhead's name and the beachhead's own walkthrough was left
    // standing over the ground (joystick hold displaced 0.00m under it).
    await advanceWalkthroughs("cradle-reentry");
    const legStart = nowS();
    mark("roadB-start", "Beachhead road, from the Cradle home");
    if (await tapTestId("nav-beachhead")) mark("roadB-nav-beachhead");
    let bhUp = false;
    for (let i = 0; i < 20 && !bhUp; i++) { await sleep(1200); bhUp = !!(await byTestId("beachhead-page")); }
    if (!bhUp) mark("FAIL-roadB-beachhead", "beachhead page never mounted");
    else {
      mark("roadB-beachhead-open", `+${(nowS() - legStart).toFixed(1)}s from home`);
      await advanceWalkthroughs("beachhead", 8000);
      await shot("roadB-beachhead");
      if (await tapTestIdClear("beachhead-take-ground", "take-ground")) mark("roadB-take-ground-tapped");
      let groundUp = false;
      for (let i = 0; i < 20 && !groundUp; i++) { await sleep(1100); groundUp = !!(await byTestId("ground-view")) && !!(await pose().catch(() => null)); }
      if (!groundUp) mark("FAIL-roadB-ground", "ground view / probe never came up");
      else {
        mark("roadB-on-the-ground", `+${(nowS() - legStart).toFixed(1)}s from home`);
        await shot("roadB-ground");
        // DRIVE: hold the joystick; poll for the 1.2m crossing WHILE holding.
        const p0 = await pose();
        await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 90, y: 640, id: 1 }] });
        for (let i = 1; i <= 6; i++) { await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 90, y: 640 - (62 * i) / 6, id: 1 }] }); await sleep(40); }
        let driveAt = null;
        const holdT0 = Date.now();
        while (Date.now() - holdT0 < 4200) {
          const p = await pose().catch(() => null);
          if (p && p0 && Math.hypot(p.x - p0.x, p.z - p0.z) >= 1.2) { driveAt = nowS(); break; }
          await sleep(280);
        }
        await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        if (driveAt) { mark("FIRST-DRIVE-ground", `hero displaced ≥1.2m under the thumb at t=+${driveAt.toFixed(1)}s`); await shot("roadB-first-drive"); }
        else {
          const p1 = await pose().catch(() => null);
          mark("FAIL-roadB-drive", `joystick hold displaced ${p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2) : "?"}m (< 1.2m)`);
        }
        // FIGHT: the First fight door, then aim + fire by hand.
        if (await tapTestIdClear("ground-fight-start", "fight-door")) mark("roadB-fight-door-tapped");
        let f = null;
        for (let i = 0; i < 16; i++) { await sleep(800); f = await gFight().catch(() => null); if (f && f.phase === "fighting") break; }
        if (!f || f.phase !== "fighting") mark("FAIL-roadB-fight-start", `fight never started (probe: ${JSON.stringify(f)})`);
        else {
          mark("roadB-fight-started", `${f.members.length} Chorus; nearest ${Math.min(...f.members.map((m) => m.dist)).toFixed(0)}m; fight clock t=${f.t}`);
          await shot("roadB-fight-started");
          const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
          const aimAtNearest = async () => {
            for (let i = 0; i < 4; i++) {
              const ff = await gFight(); if (!ff) return false;
              const alive = ff.members.filter((m) => m.state !== "dead" && m.state !== "dying");
              if (!alive.length) return false;
              const target = alive.reduce((a, b) => (a.dist <= b.dist ? a : b));
              const p = await pose();
              const dyaw = wrapA(Math.atan2(target.x - p.x, target.z - p.z) - p.yaw);
              if (Math.abs(dyaw) < 0.03) return true;
              const dxPx = Math.max(-320, Math.min(320, Math.round(dyaw / 0.0043)));
              await DRAG(295, 420, 295 + dxPx, 420, 12);
              await sleep(220);
            }
            return true;
          };
          const holdFire = async (ms) => {
            const pad = await byTestId("ground-fire");
            if (!pad) return false;
            await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pad.x, y: pad.y, id: 7 }] });
            await sleep(ms);
            await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
            return true;
          };
          let firstPull = null, firstBlood = null;
          const fightT0 = Date.now();
          while (Date.now() - fightT0 < 240000 && !firstBlood) {
            await aimAtNearest();
            await holdFire(900);
            await sleep(400);
            const ff = await gFight().catch(() => null);
            const pulls = await gProbe(`g.shotsFired()`).catch(() => null);
            if (firstPull === null && pulls > 0) { firstPull = nowS(); mark("roadB-first-trigger-pull", `shotsFired=${pulls}`); }
            if (ff && (ff.members.some((m) => m.hp01 < 0.999) || ff.heroHp01 < 0.999)) {
              firstBlood = nowS();
              const hurtM = ff.members.find((m) => m.hp01 < 0.999);
              mark("FIRST-FIGHT-ground", `fight clock t=${ff.t}s; ${hurtM ? `member ${hurtM.kind} hp01=${hurtM.hp01}` : ""} heroHp01=${ff.heroHp01}; heroShots=${ff.heroShots} heroHits=${ff.heroHits}`);
              await shot("roadB-first-fight");
            }
          }
          if (!firstBlood) mark("FAIL-roadB-fight", "no hitpoint change within 4 minutes of aiming + firing");
          mark("roadB-leg-done", `leg ${(nowS() - legStart).toFixed(1)}s`);
        }
      }
    }
  }
}

// ============================================================================
// REPORT
// ============================================================================
mark("drive-complete", `exceptions: ${exceptions.length}`);
const report = {
  build: shellHealth,
  account: ACCOUNT,
  viewport: "390x844 @dpr2, touch",
  marks,
  counts: { taps: tapCount, drags: dragCount, fields: fieldCount },
  exceptions: exceptions.slice(0, 20),
  timeline,
};
await writeFile(`${SHOTS}/timeline.json`, JSON.stringify(report, null, 2));
console.log("\n[door] ===== TIMELINE =====");
for (const e of timeline) console.log(`  +${String(e.t.toFixed(1)).padStart(7)}s  ${e.gate}${e.detail ? " — " + e.detail : ""}`);
console.log(`[door] totals: taps=${tapCount} drags=${dragCount} fields=${fieldCount} exceptions=${exceptions.length}`);
console.log(`[door] timeline written to ${SHOTS}/timeline.json`);
process.exit(0);
