// ============================================================================
// PROLOGUE-MUTE DRIVE — the owner's emergency order (Nov 8 2026):
// "When the prologue plays or is showing, stop the music. Stop the
// fucking music." Driven at phone size (412×915, touch) against a
// local build of THIS tree, stamp-asserted (serve-dist reports the
// worktree's own HEAD; the drive refuses verdicts on any other stamp).
//
//   M0 · STAMP — /api/health serverBuild == git HEAD of this tree.
//   M1 · THE MUSIC PLAYS — landing gate → tap to enter → the intro
//        sequence runs untouched (no taps: a tap skips it) → the
//        intro music (intro-track-1/2, detached Audio elements read
//        through the Audio-constructor probe) is PLAYING and ADVANCING
//        over the StarMap.
//   M2 · ENTER + FOUND — world pick (same origin, SPA) → signup →
//        founding → the shell, music still playing.
//   M3 · THE FILM STANDS, THE MUSIC STOPS — the every-login prologue
//        serves; BOTH intro tracks read paused with currentTime
//        FROZEN across a 1.5 s window; the film's own narration reads
//        PLAYING (its woven bed untouched — the claim is not its
//        business).
//   M4 · SKIP RESTORES — tap the film's Skip; the track that was
//        playing RESUMES (playing + advancing again).
//   M5 · THE REPLAY DOOR OBEYS TOO — Settings → "Watch the Prologue":
//        film stands, tracks stop again; Skip, tracks resume again.
//   M6 · NEVER ON → STAYS OFF — a second profile that never started
//        the landing music: the film serves, no intro track plays;
//        after Skip, still none plays (a release never conjures
//        music that was not on).
//
// Per-crew loopback isolation via env: FLOW_PORT, FLOW_CDP_PORT,
// FLOW_BIND_IP (export NO_PROXY to match). No shared 443.
// Run: cd site && FLOW_PORT=4757 FLOW_CDP_PORT=9757 \
//   FLOW_BIND_IP=127.0.0.117 NO_PROXY=127.0.0.1,127.0.0.117,localhost \
//   bun flow-check/prologue-mute-drive.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-prologue-mute/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4741);
const BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.31";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILES = {
  shell: process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-prologue-mute-a",
  door: "/home/hatch/workspace/.flow-profile-prologue-mute-b",
};
const STAMP = String(Date.now()).slice(-6);
const ACCOUNT = "MuteCrew" + STAMP;
const DOOR_ACCOUNT = "MuteDoor" + STAMP;
const GOOD_PW = "Prologue!Pass2026x";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[prologue-mute] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from prologue-package-check) ----------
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
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
const lsGet = (key) => evaluate(page, `(() => { try { return localStorage.getItem(${JSON.stringify(key)}); } catch { return null; } })()`).catch(() => null);
const ssGet = (key) => evaluate(page, `(() => { try { return sessionStorage.getItem(${JSON.stringify(key)}); } catch { return null; } })()`).catch(() => null);
const segSelected = (testid) => evaluate(page, `(() => {
  const box = document.querySelector('[data-testid="${testid}"]');
  if (!box) return null;
  const sel = box.querySelector('[role="tab"][aria-selected="true"]');
  return sel ? sel.textContent.trim() : null;
})()`);
const segTap = (testid, label) => evaluate(page, `(() => {
  const box = document.querySelector('[data-testid="${testid}"]');
  if (!box) return null;
  const b = [...box.querySelectorAll('[role="tab"], button')].find(x => x.textContent.trim() === ${JSON.stringify(label)});
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
const scrollToBtn = (text) => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => (x.innerText || "").trim().startsWith(${JSON.stringify(text)}));
  if (!b) return false;
  b.scrollIntoView({ block: "center" });
  return true;
})()`).catch(() => false);
const scrollToTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return false;
  el.scrollIntoView({ block: "center" });
  return true;
})()`).catch(() => false);
const btnPoint = (text) => evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => (x.innerText || "").trim().startsWith(${JSON.stringify(text)}));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`).catch(() => null);
async function waitReady(ms = 180000) {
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
      // The SMALLEST matching div: textContent is recursive, so the
      // first match in document order can be the app root — whose
      // first ✕ belongs to something else entirely (run 4's leg-A
      // anomaly: a sheet stood open over the served film).
      const cards = [...document.querySelectorAll('div')].filter(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      cards.sort((a, b) => (a.getBoundingClientRect().width * a.getBoundingClientRect().height) - (b.getBoundingClientRect().width * b.getBoundingClientRect().height));
      const card = cards[0];
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await T(x.x, x.y);
    await sleep(1000);
  }
};
// What actually stands over the film's Skip, in the page's own words.
const coverReport = () => evaluate(page, `(() => {
  const skip = document.querySelector('[data-testid="door-prologue-skip"]');
  const sheetOpen = !!document.querySelector('[data-testid="cradle-sheet-change-avatar"]');
  if (!skip) return JSON.stringify({ skip: false, sheetOpen });
  const r = skip.getBoundingClientRect();
  let top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const chain = [];
  for (let i = 0; i < 4 && top; i++) { chain.push(top.getAttribute && (top.getAttribute('data-testid') || top.className.toString().slice(0, 40) || top.tagName)); top = top.parentElement; }
  return JSON.stringify({ skip: true, covered: !(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === skip || skip.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))), sheetOpen, chain });
})()`).catch(() => "cover-report-err");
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
    await T(x.x, x.y);
    await sleep(1200);
  }
};

// ---------- the audio probe (the sound-silence-check pattern) ----------
// The intro music lives in DETACHED elements (new Audio(src), never
// appended) — querySelectorAll is blind to them. Wrap the Audio
// constructor before any page script runs and register every element;
// the report reads each element's REAL state (paused / currentTime /
// volume), never a code claim.
const AUDIO_PROBE_INIT = `(() => {
  const probe = { mediaEls: [], plays: [] };
  window.__muteProbe = probe;
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) {
    probe.plays.push({ src: (this.currentSrc || this.src || "").split("/").pop(), t: Math.round(performance.now()) });
    return origPlay.apply(this, a);
  };
  const NativeAudio = window.Audio;
  function WrappedAudio(...args) {
    const el = new NativeAudio(...args);
    probe.mediaEls.push(el);
    return el;
  }
  WrappedAudio.prototype = NativeAudio.prototype;
  window.Audio = WrappedAudio;
})();`;
const mediaReport = () => evaluate(page, `(() => {
  const p = window.__muteProbe || { mediaEls: [], plays: [] };
  const els = [...(p.mediaEls || []), ...document.querySelectorAll("audio")];
  const seen = new Set(); const out = [];
  for (const el of els) {
    if (seen.has(el)) continue; seen.add(el);
    out.push({ src: (el.currentSrc || el.src || "").split("/").pop(), paused: el.paused, ended: el.ended, ct: Math.round(el.currentTime * 100) / 100, vol: el.volume });
  }
  return { media: out, plays: p.plays || [] };
})()`).catch(() => ({ media: [], plays: [] }));
const introTracks = async () => (await mediaReport()).media.filter((m) => /^intro-track-\d\.m4a$/.test(m.src));
const anyTrackPlaying = (tracks) => tracks.some((m) => !m.paused && !m.ended);
// Wait until some intro track is playing AND advancing (two reads).
const awaitMusicPlaying = async (ms = 40000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const a = await introTracks();
    const live = a.find((m) => !m.paused && !m.ended);
    if (live) {
      await sleep(1300);
      const b = await introTracks();
      const liveB = b.find((m) => m.src === live.src && !m.paused && !m.ended);
      if (liveB && liveB.ct > live.ct + 0.6) return { ok: true, src: live.src, from: live.ct, to: liveB.ct };
    }
    await sleep(900);
  }
  return { ok: false };
};
// Assert every intro track is stopped with a FROZEN clock.
const awaitMusicStopped = async (ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const a = await introTracks();
    if (a.length && a.every((m) => m.paused || m.ended)) {
      await sleep(1500);
      const b = await introTracks();
      const frozen = b.length === a.length && b.every((m, i) => (m.paused || m.ended) && Math.abs(m.ct - a[i].ct) < 0.05);
      if (frozen) return { ok: true, tracks: b };
    }
    await sleep(700);
  }
  const last = await introTracks();
  return { ok: false, tracks: last };
};

// ---------- boot (isolated ports: NO fuser, NO shared 443) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") {
  for (const p of Object.values(PROFILES)) await rm(p, { recursive: true, force: true });
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[prologue-mute] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[prologue-mute] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND_IP } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, BIND_IP); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[prologue-mute] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[prologue-mute] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

async function withBrowser(profile, fn) {
  const { proc, wsUrl } = await launchChrome(profile, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  await page.send("Page.enable").catch(() => {});
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: AUDIO_PROBE_INIT }).catch(() => {});
  browser.on((msg) => {
    if (!page || msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
  });
  await emulate(page, { width: 412, height: 915, dpr: 2 });
  try { await fn(); } finally {
    try { proc.kill("SIGKILL"); } catch {}
    page = null;
    // Reap fully before any next launch: a SIGKILLed Chrome can
    // hold the CDP port for seconds, and the next launchChrome then
    // dies with "chrome devtools did not come up" (run final2,
    // Part 2). Wait until the port stops answering.
    const cdpPort = process.env.FLOW_CDP_PORT || "9555";
    for (let i = 0; i < 25; i++) {
      let answering = false;
      try { const r = await fetch(`http://127.0.0.1:${cdpPort}/json/version`); answering = r.status > 0; } catch { answering = false; }
      if (!answering) break;
      await sleep(1000);
    }
  }
}

// The film stands — or it doesn't. Shared by every leg.
const filmUp = async () => !!(await byTestId("door-prologue").catch(() => null));
const skipFilm = async () => {
  const skip = await byTestId("door-prologue-skip").catch(() => null);
  if (!skip) return false;
  // Never tap THROUGH a covering surface and call it a skip: a
  // covered Skip is a finding, not a pass (run 4, leg A).
  if (skip.covered) return false;
  await T(skip.x, skip.y);
  await sleep(1600);
  return !(await filmUp());
};
// After a FIRST serving on a device that has never met the adjutant,
// the MEET follows the film (its own once-rule). A probe that forgets
// it aims every later tap at the meet's overlay — dismiss it by its
// own Skip, as a player would. (Run 1's E/A/B/C reds were exactly
// this probe defect; the door leg, which handled the meet, was green.)
const dismissMeet = async () => {
  for (let i = 0; i < 10; i++) {
    const skip = await byTestId("adjutant-meet-skip").catch(() => null);
    if (!skip) { await sleep(600); continue; }
    await T(skip.x, skip.y);
    await sleep(1200);
    if (!(await byTestId("adjutant-meet").catch(() => null))) return true;
  }
  return !(await byTestId("adjutant-meet").catch(() => null));
};
// Wait for the film to stand, keeping clear air honest: a FIRST VISIT
// card blocks the serve seam, so dismiss it as a player would; the
// Debrief does not block the seam and is left alone.
const awaitFilm = async (ms = 45000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await filmUp()) return true;
    await dismissCard();
    await sleep(900);
  }
  return filmUp();
};
// Wait to be SURE the film never stands (the toggle-off / no-double
// legs): poll the whole window, dismissing walkthrough cards so the
// seam always has its clear air.
const awaitNoFilm = async (ms = 25000) => {
  const t0 = Date.now();
  let ever = false;
  while (Date.now() - t0 < ms) {
    if (await filmUp()) ever = true;
    await dismissCard();
    await sleep(900);
  }
  return !ever;
};

// ---------- shared flows ----------
async function foundFromAuth(account, colonyName) {
  // Assumes the AuthScreen is up (signed out, /play). Signs up, picks
  // the world if a star map stands, walks the founding sheet.
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (b) { await T(b.x, b.y); await sleep(5000); }
  console.log(`[prologue-mute] [diag] foundFromAuth(${account}) after Create Account: ${(await bodyText().catch(() => "")).slice(0, 130)}`);
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(3000); }
  }
  let pts = await planetPoints().catch(() => null);
  if (pts && pts.length) {
    // The server-select map TURNS: a point read once is stale by the
    // time the tap lands (runs 2–3 died here — the planet had swung
    // away). Aim like claimRoad: only tap a planet whose measured
    // position is STABLE across two reads. Then wait out the world
    // check ("Still checking… — one moment.") for the founding sheet.
    const stablePick = async () => {
      let prev = null;
      for (let i = 0; i < 24; i++) {
        const cur0 = await planetPoints().catch(() => null);
        const cur = cur0 && cur0.length ? (cur0.find((p) => /dracon/i.test(p.id)) || cur0[0]) : null;
        if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 3) return cur;
        if (cur) prev = cur;
        await sleep(800);
      }
      return prev;
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      const pick = await stablePick();
      if (pick) await T(pick.x, pick.y);
      let moved = false;
      for (let i = 0; i < 20 && !moved; i++) {
        await sleep(1200);
        const tt = await bodyText().catch(() => "");
        moved = /FOUNDING A COLONY|Choose Your Legend/i.test(tt) || (await inGame().catch(() => false));
      }
      if (moved) break;
    }
    const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    if (claim) { await T(claim.x, claim.y); await sleep(3000); }
  }
  t = await bodyText();
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await T(got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await T(race.x, race.y); await sleep(1000); }
    // THE NAME (convicted by probe6 + the RaceSelect source): the
    // sheet's Found button is DISABLED until a Cradle name is typed
    // (owner rule, Oct 1 2026: no pre-filled default). The name
    // input is BELOW the fold at phone size, so aim inside the
    // sheet: scroll it into view, tap it, then type with real keys
    // — the value-setter alone never reaches this controlled input
    // (it has an onChange but the mount order defeats the generic
    // finder: two text inputs can stand on the road, and the first
    // match is not this one).
    const namePt = await evaluate(page, `(() => {
      const inp = [...document.querySelectorAll('input')].find(i => i.offsetParent && /Give your Cradle its name/i.test(i.placeholder || ''));
      if (!inp) return null;
      inp.scrollIntoView({ block: 'center' });
      const r = inp.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (namePt) {
      await T(namePt.x, namePt.y);
      await sleep(400);
      await page.send("Input.insertText", { text: colonyName }).catch(() => {});
      await sleep(600);
    }
    const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await T(fb.x, fb.y); await sleep(6000); }
  }
  console.log(`[prologue-mute] [diag] foundFromAuth(${account}) at return: ${(await bodyText().catch(() => "")).slice(0, 130)}`);
  // Patient ending: the shell can take a while to mount on this
  // box; one inGame() read after 6 s read slow mounts as failures
  // (runs final3/final4). Poll for up to 45 s.
  for (let i = 0; i < 30; i++) { if (await inGame().catch(() => false)) return true; await sleep(1500); }
  return false;
}

async function openCradleSheet() {
  const idn = await byTestId("ribbon-identity").catch(() => null);
  if (idn) await T(idn.x, idn.y);
  await sleep(1200);
  return !!idn;
}

// Close whatever sheet stands open (a player taps its ✕ before doing
// anything else). Leg C flips the toggle INSIDE Settings and then
// logs out — a probe that aims at the ribbon through the open sheet
// fails its own navigation, not the product (run 6).
const closeSheets = async () => {
  for (let i = 0; i < 3; i++) {
    const pt = await evaluate(page, `(() => {
      const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.getAttribute('aria-label') === 'Close');
      const b = bs[bs.length - 1];
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!pt) return;
    await T(pt.x, pt.y);
    await sleep(700);
  }
};

async function logOut() {
  await closeSheets();
  if (!(await openCradleSheet())) return false;
  await scrollToBtn("Log Out");
  await sleep(500);
  await scrollToBtn("Log Out");
  await sleep(600);
  const row = await btnPoint("Log Out");
  if (!row) return false;
  await T(row.x, row.y);
  await sleep(2500);
  const t = await bodyText().catch(() => "");
  return /Create an account|Log In/i.test(t);
}

async function logIn(account) {
  // The AuthScreen's Log In tab first, then the form's own submit —
  // the submit is the "Log In" button BELOW the password field.
  const tab = await findBtn("Log In", true).catch(() => null);
  if (tab) { await T(tab.x, tab.y); await sleep(1200); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const submit = await evaluate(page, `(() => {
    const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password');
    if (!pw) return null;
    const pwY = pw.getBoundingClientRect().y;
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Log In' && x.getBoundingClientRect().y > pwY);
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  await sleep(5000);
  return true;
}

const openSettings = async () => {
  // The direct door first (settings-door build, Nov 8 2026): the
  // ribbon's labeled ⚙ Settings pill. The old road (identity tile →
  // Cradle sheet → the Settings row) is the map that door replaced —
  // aiming there on the merged tree reads as a false product red.
  const door = await byTestId("settings-door").catch(() => null);
  if (door) {
    await T(door.x, door.y);
    await sleep(1300);
    await scrollToTestId("settings-prologue-autoplay");
    await sleep(400);
    if (await byTestId("settings-watch-prologue").catch(() => null)) return true;
  }
  if (!(await openCradleSheet())) return false;
  await scrollToBtn("Settings");
  await sleep(500);
  await scrollToBtn("Settings");
  await sleep(600);
  const row = await btnPoint("Settings");
  if (!row) return false;
  await T(row.x, row.y);
  await sleep(1300);
  await scrollToTestId("settings-prologue-autoplay");
  await sleep(400);
  return !!(await byTestId("settings-watch-prologue").catch(() => null));
};

// ============================================================================
// PART 1 — THE LANDING ROAD: music playing, then the film stops it
// ============================================================================
const HEAD_SHA = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: new URL("..", import.meta.url).pathname }).toString().trim();
leg("M0 stamp: /api/health serverBuild == this tree's HEAD", !!shellHealth && shellHealth.serverBuild === HEAD_SHA, `health=${shellHealth?.serverBuild ?? "?"} head=${HEAD_SHA}`);

await withBrowser(PROFILES.shell, async () => {
  await page.send("Page.navigate", { url: `${BASE}/` });
  // GATE ZERO (convicted by probe2, runs 1–5): on a fresh profile
  // the LANGUAGE GATE (z-90, full screen) stands over the collage —
  // every tap on the enter door dies on it, so the sequence never
  // begins and no music ever starts. Answer it first, exactly like
  // the parent check's claimRoad: English, then Continue.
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
  // The door tap, RETRIED until the sequence actually begins (the
  // parent check's shape): one tap can die on the collage's own
  // layers; "begun" = the gate text is gone or the voice clip's
  // element exists in the probe.
  let entered = false;
  for (let attempt = 1; attempt <= 4 && !entered; attempt++) {
    const door = await byTestId("landing-enter").catch(() => null);
    const enter = door || await findBtn(/tap to enter/i).catch(() => null) || await findBtn(/enter/i).catch(() => null);
    if (enter) await T(enter.x, enter.y);
    const waitT0 = Date.now();
    while (Date.now() - waitT0 < 6000 && !entered) {
      await sleep(600);
      const rep = await mediaReport().catch(() => null);
      const t = await bodyText().catch(() => "");
      entered = !!((rep && rep.media.some((m) => /intro-hell/.test(m.src))) || (t && !/TAP TO ENTER/i.test(t)));
    }
  }
  leg("M1 landing: language gate answered and the enter door opened the sequence", entered);
  if (!entered) { await shot("m1-no-gate"); return; }
  // NO TAPS from here until the StarMap stands: any tap during the
  // sequence skips it (finish() stops the music — the player's right,
  // not this drive's road). Voice → dark → reveal: the music starts.
  const m1 = await awaitMusicPlaying(45000);
  leg("M1 music: an intro track is PLAYING and ADVANCING after the reveal", m1.ok, m1.ok ? `${m1.src} ct ${m1.from} -> ${m1.to}` : `no live intro track within 45s — census at failure: ${JSON.stringify((await mediaReport()).media)}`);
  await shot("m1-music-playing");
  if (!m1.ok) return;

  // The StarMap (phase done) — pick this world, same origin: the SPA
  // road into /play. The document (and its music) survives the trip.
  let pts = null;
  for (let i = 0; i < 30 && !(pts && pts.length); i++) { pts = await planetPoints().catch(() => null); if (!(pts && pts.length)) await sleep(1000); }
  leg("M2 landing: the StarMap stands with the music up", !!(pts && pts.length));
  if (!(pts && pts.length)) { await shot("m2-no-starmap"); return; }
  const stablePick = async () => {
    let prev = null;
    for (let i = 0; i < 24; i++) {
      const cur0 = await planetPoints().catch(() => null);
      const cur = cur0 && cur0.length ? (cur0.find((p) => /dracon/i.test(p.id)) || cur0[0]) : null;
      if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 3) return cur;
      if (cur) prev = cur;
      await sleep(800);
    }
    return prev;
  };
  // The pick loop, claimRoad's exact shape (the parent check's
  // proven door road): tap the planet → the inspect sheet's
  // "Claim Colony Here" button → the door stash is set and the
  // app lands on /play. Earlier cuts of this drive waited on body
  // text instead and never landed (runs final2/final3): a tap
  // during the portal monitor's "checking" window only sets the
  // checking hint, so the loop must keep re-tapping until the
  // sheet actually stands.
  const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
  const claimLanded = () => evaluate(page, `(() => {
    try { if (sessionStorage.getItem('unbound-door-world')) return true; } catch {}
    return location.pathname.includes('/play');
  })()`).catch(() => false);
  let inShellRoad = false;
  for (let attempt = 0; attempt < 5 && !inShellRoad; attempt++) {
    const pick = await stablePick();
    if (!pick) { await sleep(1200); continue; }
    await T(pick.x, pick.y);
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (!present) continue;
    const sheetBtn = await findBtn(/Claim Colony Here/i).catch(() => null);
    if (!sheetBtn) continue;
    await sleep(500);
    if (sheetBtn.y < 0 || sheetBtn.y > 915) continue;
    await T(sheetBtn.x, sheetBtn.y);
    for (let i = 0; i < 16 && !inShellRoad; i++) { await sleep(500); inShellRoad = !!(await claimLanded()); }
  }
  leg("M2 enter: the world pick lands on the /play road", inShellRoad);
  if (!inShellRoad) { await shot("m2-no-play"); return; }
  // ---- M3: THE DOOR SERVING — the film stands here, before any
  // account exists (the parent check's door order: claim → film →
  // meet → battle → auth → founding). The fork's first cut called
  // foundFromAuth straight after the claim and timed out against
  // the standing film (run final4). The music assertions ride
  // THIS serving: it is the every-login film, at the door.
  const served = await awaitFilm(60000);
  leg("M3 film: the prologue serves at the door", served);
  if (!served) { await shot("m3-no-film"); return; }
  const m3 = await awaitMusicStopped(20000);
  leg("M3 music: BOTH intro tracks STOPPED, clocks frozen, while the film stands", m3.ok, JSON.stringify(m3.tracks || []));
  const narr = await evaluate(page, `(() => { const a = document.querySelector('[data-testid="door-prologue-audio"]'); if (!a) return null; return { paused: a.paused, ct: Math.round(a.currentTime * 10) / 10, vol: a.volume }; })()`).catch(() => null);
  const beginDoor = await byTestId("door-prologue-begin").catch(() => null);
  leg("M3 narration: the film's own audio is alive (playing, or honestly waiting on its begin door)", !!narr && (!narr.paused || !!beginDoor), narr ? `paused=${narr.paused} ct=${narr.ct} vol=${narr.vol}` : "no narration element");
  await shot("m3-film-up-music-stopped");

  // ---- M4: Skip restores exactly what was playing ----
  const skipped = await skipFilm();
  leg("M4 film: Skip lowers the film", skipped);
  const m4 = await awaitMusicPlaying(12000);
  leg("M4 music: the playing track RESUMES after Skip (playing + advancing)", m4.ok, m4.ok ? `${m4.src} ct ${m4.from} -> ${m4.to}` : "no resume within 12s");
  await shot("m4-after-skip");

  // ---- the rest of the door story, the parent's order ----
  let meetStood = false;
  for (let i = 0; i < 40 && !meetStood; i++) { meetStood = !!(await byTestId("adjutant-meet").catch(() => null)); if (!meetStood) await sleep(700); }
  leg("M4 story: the Adjutant meet follows the film", meetStood);
  if (meetStood) {
    const meetSkip = await byTestId("adjutant-meet-skip").catch(() => null);
    if (meetSkip) { await T(meetSkip.x, meetSkip.y); await sleep(1800); }
  }
  let battleStood = false;
  for (let i = 0; i < 60 && !battleStood; i++) { battleStood = !!(await byTestId("battle-scene-close").catch(() => null)); if (!battleStood) await sleep(700); }
  leg("M4 story: the door battle mounts after the meet", battleStood);
  if (battleStood) {
    const closeBtn = await byTestId("battle-scene-close").catch(() => null);
    if (closeBtn) { await T(closeBtn.x, closeBtn.y); await sleep(2500); }
  }
  const tAuth = await bodyText().catch(() => "");
  leg("M4 story: the account card follows the battle exit", /Create an account|Log In/i.test(tAuth), tAuth.slice(0, 80));
  const founded = await foundFromAuth(ACCOUNT, "Mute Cradle");
  leg("M2 founded: account founded and in game", founded, `account=${ACCOUNT}`);
  if (!founded) { await shot("m2-not-founded"); return; }
  const stillUp = await introTracks();
  console.log(`[prologue-mute] [diag] music state over the founded shell: ${JSON.stringify(stillUp)}`);
  await dismissDebrief();
  await dismissCard();

  // ---- M5: the Settings replay door obeys the same claim ----
  const settingsOk = await openSettings();
  leg("M5 replay door: Settings stands with its Watch the Prologue button", settingsOk);
  if (settingsOk) {
    const watch = await byTestId("settings-watch-prologue").catch(() => null);
    if (watch) await T(watch.x, watch.y);
    const replayed = await awaitFilm(20000);
    leg("M5 film: the Settings replay stands the film up", replayed);
    if (replayed) {
      // DIAGNOSTIC (run-1 finding): a foreign media read once showed
      // an impossible clock (ct 713 on a 190 s file) — dump the whole
      // probe picture at the moment the replay stands, so any future
      // anomaly carries its own evidence (durations + play log).
      const diag = await mediaReport();
      console.log(`[prologue-mute] [diag] at replay stand: ${JSON.stringify(diag.media)} plays=${JSON.stringify(diag.plays.slice(-6))}`);
      const m5 = await awaitMusicStopped(20000);
      leg("M5 music: STOPPED again under the replay", m5.ok, JSON.stringify(m5.tracks || []));
      await shot("m5-replay-music-stopped");
      const skipped5 = await skipFilm();
      leg("M5 film: Skip lowers the replay", skipped5);
      const m5b = await awaitMusicPlaying(12000);
      leg("M5 music: RESUMES after the replay's Skip", m5b.ok, m5b.ok ? `${m5b.src} ct ${m5b.from} -> ${m5b.to}` : "no resume within 12s");
    }
  }
});

// ============================================================================
// PART 2 — NEVER ON → STAYS OFF: no landing music ever started here
// ============================================================================
await withBrowser(PROFILES.door, async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const firstReady = await waitReady(180000);
  let founded = false;
  if (firstReady) founded = await foundFromAuth(DOOR_ACCOUNT, "Mute Door Cradle");
  leg("M6 founded: second account founded and in game (no landing visit)", founded, `account=${DOOR_ACCOUNT}`);
  if (!founded) { await shot("m6-not-founded"); return; }
  const before = await introTracks();
  leg("M6 music: no intro track playing before the film (none ever started)", !anyTrackPlaying(before), JSON.stringify(before));
  const served = await awaitFilm(45000);
  leg("M6 film: the prologue serves on this profile too", served);
  if (!served) { await shot("m6-no-film"); return; }
  await shot("m6-film-up-no-music");
  const skipped = await skipFilm();
  leg("M6 film: Skip lowers the film", skipped);
  await sleep(3000);
  const after = await introTracks();
  leg("M6 music: the release conjured NOTHING — still no intro track playing", !anyTrackPlaying(after), JSON.stringify(after));
  await dismissMeet();
});

console.log(`[prologue-mute] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
console.log(`[prologue-mute] ${failures === 0 ? "ALL LEGS PASS" : `${failures} LEG(S) FAILED`}`);
process.exit(failures === 0 ? 0 : 1);
